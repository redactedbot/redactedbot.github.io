import { getMediaInputKind, isSupportedMediaFile } from './media-input.js';
import { createWaveformPeaks, createWaveformPeaksFromChannels, WAVEFORM_MAX_BARS } from './waveform.js';
import { trimBoundarySilence } from './silence.js';

const FFMPEG_CORE_BASE = 'https://cdn.jsdelivr.net/npm/@ffmpeg/core@0.12.10/dist/esm';
const IS_IOS_DEVICE = /iPad|iPhone|iPod/.test(navigator.userAgent)
  || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);

const $ = (id) => document.getElementById(id);
const els = {
  fileInput: $('fileInput'), dropZone: $('dropZone'), selectedFile: $('selectedFile'), fileName: $('fileName'), fileMeta: $('fileMeta'), selectedFilesList: $('selectedFilesList'), addMoreFiles: $('addMoreFiles'), removeFile: $('removeFile'),
  format: $('format'), formatDescription: $('formatDescription'), qualityCard: $('qualityCard'), qualityLabel: $('qualityLabel'), qualityControl: $('qualityControl'), quality: $('quality'), qualityValue: $('qualityValue'), qualityHelp: $('qualityHelp'), mp3ModeWrap: $('mp3ModeWrap'), mp3Mode: $('mp3Mode'), robloxLayoutCard: $('robloxLayoutCard'), robloxLayout: $('robloxLayout'), robloxLayoutHelp: $('robloxLayoutHelp'),
  targetLufs: $('targetLufs'), targetDbfs: $('targetDbfs'), ceilingHelp: $('ceilingHelp'), processButton: $('processButton'), processButtonText: $('processButtonText'),
  progressPanel: $('progressPanel'), progressStage: $('progressStage'), progressPercent: $('progressPercent'), progressBar: $('progressBar'), progressDetail: $('progressDetail'),
  errorPanel: $('errorPanel'), errorMessage: $('errorMessage'), resultPanel: $('resultPanel'), resultLufs: $('resultLufs'), resultPeak: $('resultPeak'), resultRate: $('resultRate'), resultProfile: $('resultProfile'), resultTonalEq: $('resultTonalEq'), resultRms: $('resultRms'), resultCrest: $('resultCrest'), resultDc: $('resultDc'), resultDuration: $('resultDuration'), resultLayout: $('resultLayout'), resultStatus: $('resultStatus'), resultStatusText: $('resultStatusText'), resultAudio: $('resultAudio'), waveformCanvas: $('waveformCanvas'), playerPlay: $('playerPlay'), playerPlayIcon: $('playerPlayIcon'), playerPlayText: $('playerPlayText'), playerSeek: $('playerSeek'), playerCurrent: $('playerCurrent'), playerDuration: $('playerDuration'), downloadLink: $('downloadLink'), processAnother: $('processAnother')
};

let selectedFiles = [];
let selectedFile = null;
let ffmpeg = null;
let ffmpegPromise = null;
let ffmpegCoreBlobURLs = [];
let currentOutputUrl = null;
let currentWaveformPeaks = null;
let currentWaveformDuration = null;
let activeWorker = null;
let activeLogHandler = null;
let activeProgressHandler = null;
let busy = false;
const qualitySelections = new Map();
let qualityUIFormat = null;

const ROBLOX_CHANNEL_LAYOUTS = Object.freeze({
  mono: { label: 'Mono · 1 channel', channels: 1, filter: null, help: 'One standard mono channel. Recommended for ordinary mono audio.' },
  stereo: { label: 'Stereo 2.0 · 2 channels', channels: 2, filter: 'pan=stereo|FL=c0|FR=c0', help: 'The mono source is placed equally in the left and right channels (dual mono).' },
  '3.0': { label: '3.0 · 3 channels', channels: 3, filter: 'pan=3.0|FL=0*c0|FR=0*c0|FC=c0', help: 'The mono source is routed to the front-center channel. Left and right channels are silent.' },
  '5.1': { label: '5.1 surround · 6 channels', channels: 6, filter: 'pan=5.1|FL=0*c0|FR=0*c0|FC=c0|LFE=0*c0|BL=0*c0|BR=0*c0', help: 'The mono source is routed to the center channel. LFE, left/right, and rear channels are silent.' }
});


function humanBytes(bytes) {
  if (!Number.isFinite(bytes) || bytes < 0) return '—';
  const units = ['B', 'KB', 'MB', 'GB'];
  let value = bytes, unit = 0;
  while (value >= 1024 && unit < units.length - 1) { value /= 1024; unit++; }
  return `${value.toFixed(unit === 0 ? 0 : 1)} ${units[unit]}`;
}

function formatDuration(seconds) {
  const total = Math.max(0, Math.floor(seconds || 0));
  const hours = Math.floor(total / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  const secs = total % 60;
  return hours ? `${hours}:${String(minutes).padStart(2, '0')}:${String(secs).padStart(2, '0')}` : `${minutes}:${String(secs).padStart(2, '0')}`;
}

function drawWaveform() {
  const canvas = els.waveformCanvas;
  if (!canvas) return;
  const bounds = canvas.getBoundingClientRect();
  if (!bounds.width || !bounds.height) return;
  const scale = Math.min(window.devicePixelRatio || 1, 2);
  const pixelWidth = Math.max(1, Math.round(bounds.width * scale));
  const pixelHeight = Math.max(1, Math.round(bounds.height * scale));
  if (canvas.width !== pixelWidth || canvas.height !== pixelHeight) {
    canvas.width = pixelWidth;
    canvas.height = pixelHeight;
  }
  const context = canvas.getContext('2d');
  if (!context) return;
  context.setTransform(1, 0, 0, 1, 0, 0);
  context.clearRect(0, 0, pixelWidth, pixelHeight);
  context.fillStyle = '#0d0509';
  context.fillRect(0, 0, pixelWidth, pixelHeight);

  const waveform = currentWaveformPeaks;
  if (!waveform || waveform.length < 2) {
    context.fillStyle = '#593040';
    context.fillRect(0, Math.floor(pixelHeight / 2), pixelWidth, 1);
    return;
  }

  const audio = els.resultAudio;
  const duration = Number.isFinite(audio.duration) && audio.duration > 0 ? audio.duration : 0;
  const current = Number.isFinite(audio.currentTime) ? Math.max(0, audio.currentTime) : 0;
  const waveformDuration = Number.isFinite(currentWaveformDuration) && currentWaveformDuration > 0
    ? currentWaveformDuration : duration;
  const playedUntil = waveformDuration > 0 ? Math.min(1, current / waveformDuration) * pixelWidth : 0;
  const peakCount = Math.floor(waveform.length / 2);
  const center = pixelHeight / 2;
  const halfHeight = pixelHeight * 0.48;
  let waveformScale = 0;
  for (let index = 0; index < peakCount; index++) {
    waveformScale = Math.max(waveformScale, Math.abs(waveform[index * 2]), Math.abs(waveform[index * 2 + 1]));
  }
  waveformScale = waveformScale || 1;

  for (let x = 0; x < pixelWidth; x++) {
    const firstPeak = Math.floor(x * peakCount / pixelWidth);
    const afterLastPeak = Math.min(peakCount, Math.max(firstPeak + 1, Math.ceil((x + 1) * peakCount / pixelWidth)));
    let minimum = Infinity;
    let maximum = -Infinity;
    for (let peak = firstPeak; peak < Math.min(peakCount, afterLastPeak); peak++) {
      minimum = Math.min(minimum, waveform[peak * 2]);
      maximum = Math.max(maximum, waveform[peak * 2 + 1]);
    }
    if (!Number.isFinite(minimum) || !Number.isFinite(maximum)) continue;
    const top = center - maximum / waveformScale * halfHeight;
    const bottom = center - minimum / waveformScale * halfHeight;
    context.fillStyle = x + 0.5 <= playedUntil ? '#ec456a' : '#623044';
    context.fillRect(x, top, 1, Math.max(1, bottom - top));
  }
}

function syncPlayerUI() {
  const audio = els.resultAudio;
  const hasSource = Boolean(audio.currentSrc || audio.src);
  const duration = Number.isFinite(audio.duration) && audio.duration > 0 ? audio.duration : 0;
  const current = Number.isFinite(audio.currentTime) ? Math.max(0, audio.currentTime) : 0;
  const fraction = duration > 0 ? Math.min(1, current / duration) : 0;

  els.playerPlay.disabled = busy || !hasSource;
  els.playerSeek.disabled = busy || !hasSource || duration <= 0;
  els.playerPlayIcon.textContent = audio.paused ? '▶' : 'Ⅱ';
  els.playerPlayText.textContent = audio.paused ? 'Play' : 'Pause';
  els.playerPlay.setAttribute('aria-label', audio.paused ? 'Play audio' : 'Pause audio');
  els.playerCurrent.textContent = formatDuration(current);
  els.playerDuration.textContent = formatDuration(duration);
  els.playerSeek.value = String(Math.round(fraction * 1000));
  els.playerSeek.style.setProperty('--player-progress', `${fraction * 100}%`);
  drawWaveform();
}

function stopPreviewPlayback() {
  if (!els.resultAudio.paused) els.resultAudio.pause();
}

function setProcessingLock(locked) {
  const workspace = document.querySelector('.workspace');
  const controls = document.querySelectorAll('button, input, select, textarea');
  for (const control of controls) {
    if (locked && !control.disabled) control.dataset.processingWasDisabled = 'false';
    if (locked && control.disabled) control.dataset.processingWasDisabled = 'true';
    control.disabled = locked || control.dataset.lockedDisabled === 'true' || control.dataset.processingWasDisabled === 'true';
    if (!locked) delete control.dataset.processingWasDisabled;
  }
  if (workspace) {
    workspace.inert = locked;
    workspace.setAttribute('aria-busy', String(locked));
  }
  document.querySelectorAll('input[type="range"]').forEach((slider) => {
    slider.disabled = locked || slider.dataset.lockedDisabled === 'true' || slider.dataset.processingWasDisabled === 'true';
    if (locked) slider.setAttribute('aria-disabled', 'true');
    else slider.removeAttribute('aria-disabled');
  });
  els.dropZone.setAttribute('aria-disabled', String(locked));
  els.dropZone.tabIndex = locked ? -1 : 0;
  els.downloadLink.setAttribute('aria-disabled', String(locked));
  els.downloadLink.tabIndex = locked ? -1 : 0;
  if (locked) {
    els.downloadLink.removeAttribute('href');
    els.downloadLink.style.pointerEvents = 'none';
    stopPreviewPlayback();
    els.resultAudio.pause();
    els.resultAudio.removeAttribute('src');
    els.resultAudio.load();
  } else {
    els.downloadLink.style.pointerEvents = '';
    updateQualityUI();
    syncPlayerUI();
  }
  els.processButton.disabled = locked || selectedFiles.length === 0;
}

async function togglePlayback() {
  const audio = els.resultAudio;
  if (busy || !audio.src) return;
  if (audio.paused) {
    try {
      if (busy || !audio.src) return;
      await audio.play();
    } catch {
      els.playerPlayText.textContent = 'Tap to play';
    }
  } else {
    audio.pause();
  }
  syncPlayerUI();
}

function setError(message) {
  els.errorMessage.textContent = message;
  els.errorPanel.hidden = false;
}

function clearError() {
  els.errorPanel.hidden = true;
  els.errorMessage.textContent = '';
}

function setProgress(stage, percent, detail = '') {
  const safePercent = Math.max(0, Math.min(100, Math.round(percent)));
  els.progressPanel.hidden = false;
  els.progressStage.textContent = stage;
  els.progressPercent.textContent = `${safePercent}%`;
  els.progressBar.style.width = `${safePercent}%`;
  els.progressDetail.textContent = detail;
  els.progressDetail.hidden = detail.length === 0;
}

const queueWaveformCache = new Map();
let queueWaveformContext = null;
let queueWaveformDecodeQueue = Promise.resolve();
let queueWaveformId = 0;
let queueDragIndex = null;

function drawQueueWaveform(canvas, peaks) {
  const scale = Math.min(window.devicePixelRatio || 1, 2);
  const width = Math.max(1, Math.floor(canvas.clientWidth * scale));
  const height = Math.max(1, Math.floor(canvas.clientHeight * scale));
  if (canvas.width !== width || canvas.height !== height) { canvas.width = width; canvas.height = height; }
  const context = canvas.getContext('2d');
  if (!context) return;
  context.clearRect(0, 0, width, height);
  context.fillStyle = '#10070c';
  context.fillRect(0, 0, width, height);
  const center = height / 2;
  context.strokeStyle = '#3b202a';
  context.lineWidth = 1;
  context.beginPath();
  context.moveTo(0, center);
  context.lineTo(width, center);
  context.stroke();
  if (!peaks?.length) {
    context.fillStyle = '#805064';
    for (let x = 3; x < width; x += 7) context.fillRect(x, center - 1, 2, 2);
    return;
  }
  const peakCount = Math.floor(peaks.length / 2);
  const halfHeight = Math.max(1, height * 0.46);
  let waveformScale = 0;
  for (let index = 0; index < peakCount; index++) {
    waveformScale = Math.max(waveformScale, Math.abs(peaks[index * 2]), Math.abs(peaks[index * 2 + 1]));
  }
  waveformScale = waveformScale || 1;
  context.fillStyle = '#d94b78';
  for (let x = 0; x < width; x++) {
    const first = Math.floor(x * peakCount / width);
    const after = Math.min(peakCount, Math.max(first + 1, Math.ceil((x + 1) * peakCount / width)));
    let minimum = Infinity;
    let maximum = -Infinity;
    for (let index = first; index < Math.min(peakCount, after); index++) {
      minimum = Math.min(minimum, peaks[index * 2]);
      maximum = Math.max(maximum, peaks[index * 2 + 1]);
    }
    if (!Number.isFinite(minimum) || !Number.isFinite(maximum)) continue;
    const top = center - maximum / waveformScale * halfHeight;
    const bottom = center - minimum / waveformScale * halfHeight;
    context.fillRect(x, top, 1, Math.max(1, bottom - top));
  }
}

async function decodeQueueWaveformWithFFmpeg(file) {
  const id = ++queueWaveformId;
  const extension = (file.name.match(/\\.([a-z0-9]+)$/i)?.[1] || 'media').toLowerCase().replace(/[^a-z0-9]/g, '') || 'media';
  const inputName = `queue-waveform-${id}.${extension}`;
  const outputName = `queue-waveform-${id}.f32`;
  const engine = await ensureFFmpeg({ quiet: true });
  try {
    await engine.writeFile(inputName, new Uint8Array(await file.arrayBuffer()));
    const code = await engine.exec(['-hide_banner', '-loglevel', 'error', '-i', inputName, '-map', '0:a:0', '-vn', '-sn', '-dn', '-ac', '2', '-ar', '24000', '-f', 'f32le', '-acodec', 'pcm_f32le', outputName]);
    if (code !== 0) throw new Error('The audio stream could not be decoded for its waveform.');
    const bytes = await engine.readFile(outputName);
    if (!(bytes instanceof Uint8Array) || bytes.byteLength < 8 || bytes.byteLength % 8 !== 0) throw new Error('The decoded waveform data is incomplete.');
    const interleaved = bytes.byteOffset % 4 === 0
      ? new Float32Array(bytes.buffer, bytes.byteOffset, bytes.byteLength / 4)
      : new Float32Array(bytes.slice().buffer);
    const left = new Float32Array(interleaved.length / 2);
    const right = new Float32Array(interleaved.length / 2);
    for (let index = 0; index < left.length; index++) {
      left[index] = interleaved[index * 2];
      right[index] = interleaved[index * 2 + 1];
    }
    return { peaks: createWaveformPeaksFromChannels([left, right], 32768), duration: left.length / 24000 };
  } finally {
    try { await engine.deleteFile(inputName); } catch {}
    try { await engine.deleteFile(outputName); } catch {}
  }
}

function loadQueueWaveform(file) {
  if (queueWaveformCache.has(file)) return;
  queueWaveformCache.set(file, { status: 'loading', peaks: null });
  const task = queueWaveformDecodeQueue.then(async () => {
    let result;
    try {
      const AudioContextClass = window.AudioContext || window.webkitAudioContext;
      if (!AudioContextClass) throw new Error('Browser decoding is unavailable.');
      if (!queueWaveformContext || queueWaveformContext.state === 'closed') queueWaveformContext = new AudioContextClass();
      const buffer = await queueWaveformContext.decodeAudioData(await file.arrayBuffer());
      const channels = Array.from({ length: buffer.numberOfChannels }, (_, channel) => buffer.getChannelData(channel));
      result = { peaks: createWaveformPeaksFromChannels(channels, 32768), duration: buffer.duration };
    } catch {
      result = await decodeQueueWaveformWithFFmpeg(file);
    }
    if (!selectedFiles.includes(file)) {
      queueWaveformCache.delete(file);
      return;
    }
    queueWaveformCache.set(file, { status: 'ready', ...result });
    renderSelectedFiles();
  }).catch(() => {
    if (!selectedFiles.includes(file)) {
      queueWaveformCache.delete(file);
      return;
    }
    queueWaveformCache.set(file, { status: 'unavailable', peaks: null });
    renderSelectedFiles();
  });
  queueWaveformDecodeQueue = task;
}

function redrawQueueWaveforms() {
  for (const item of els.selectedFilesList.children) {
    const file = selectedFiles[Number(item.dataset.index)];
    const canvas = item.querySelector('.queue-waveform');
    if (file && canvas) drawQueueWaveform(canvas, queueWaveformCache.get(file)?.peaks);
  }
}

function renderSelectedFiles() {
  selectedFile = selectedFiles[0] || null;
  els.selectedFilesList.replaceChildren();
  selectedFiles.forEach((file, index) => {
    const item = document.createElement('li');
    item.className = 'selected-file-item';
    item.dataset.index = String(index);
    const details = document.createElement('div');
    details.className = 'selected-file-item-details';
    const topLine = document.createElement('div');
    topLine.className = 'queue-file-heading';
    const name = document.createElement('strong');
    name.textContent = file.name;
    const meta = document.createElement('span');
    const kind = getMediaInputKind(file);
    const waveform = queueWaveformCache.get(file);
    const durationText = waveform?.duration ? formatDuration(waveform.duration) : '';
    meta.textContent = `${humanBytes(file.size)} · ${file.type || (kind === 'video' ? 'Video file' : 'Audio file')}${durationText ? ` · ${durationText}` : kind === 'video' ? ' · video audio' : ''}`;
    topLine.append(name);
    const canvas = document.createElement('canvas');
    canvas.className = 'queue-waveform';
    canvas.setAttribute('role', 'img');
    canvas.setAttribute('aria-label', `Waveform preview for ${file.name}`);
    if (waveform?.status === 'loading') canvas.title = 'Creating waveform preview…';
    else if (waveform?.status === 'unavailable') canvas.title = 'Waveform preview is not supported for this file type; playback order still works.';
    details.append(topLine, meta, canvas);
    const actions = document.createElement('div');
    actions.className = 'selected-file-actions';
    const moveUp = document.createElement('button');
    moveUp.type = 'button'; moveUp.className = 'queue-button'; moveUp.textContent = '↑';
    moveUp.setAttribute('aria-label', `Move ${file.name} earlier`);
    moveUp.disabled = index === 0 || busy;
    moveUp.addEventListener('click', () => moveSelectedFile(index, -1));
    const moveDown = document.createElement('button');
    moveDown.type = 'button'; moveDown.className = 'queue-button'; moveDown.textContent = '↓';
    moveDown.setAttribute('aria-label', `Move ${file.name} later`);
    moveDown.disabled = index === selectedFiles.length - 1 || busy;
    moveDown.addEventListener('click', () => moveSelectedFile(index, 1));
    const drag = document.createElement('button');
    drag.type = 'button'; drag.className = 'queue-button queue-drag-handle'; drag.textContent = '⠿';
    drag.setAttribute('aria-label', `Drag ${file.name} to change playback order`);
    drag.title = 'Drag to reorder';
    drag.addEventListener('pointerdown', (event) => {
      if (busy || event.button > 0) return;
      event.preventDefault();
      queueDragIndex = index;
      item.classList.add('is-dragging');
      try { drag.setPointerCapture(event.pointerId); } catch {}
    });
    const remove = document.createElement('button');
    remove.type = 'button'; remove.className = 'queue-button queue-remove'; remove.textContent = '×';
    remove.setAttribute('aria-label', `Remove ${file.name}`);
    remove.addEventListener('click', () => removeSelectedFile(index));
    actions.append(moveUp, moveDown, drag, remove);
    item.append(details, actions);
    els.selectedFilesList.append(item);
    drawQueueWaveform(canvas, waveform?.peaks);
    if (!waveform) loadQueueWaveform(file);
  });
  els.fileName.textContent = selectedFiles.length
    ? `${selectedFiles.length} file${selectedFiles.length === 1 ? '' : 's'} in playback order` : 'No files selected';
  els.fileMeta.textContent = selectedFiles.length
    ? `Drag a waveform to change playback order · ${humanBytes(selectedFiles.reduce((total, file) => total + file.size, 0))} total`
    : 'Add files and arrange their playback order.';
  els.selectedFile.hidden = selectedFiles.length === 0;
  els.dropZone.hidden = selectedFiles.length > 0;
  els.processButton.disabled = busy || selectedFiles.length === 0;
  els.processButtonText.textContent = selectedFiles.length
    ? `Process ${selectedFiles.length} file${selectedFiles.length === 1 ? '' : 's'} in order`
    : 'Choose audio or video files to begin';
}

function reorderSelectedFile(from, to) {
  if (busy || from === to || from < 0 || to < 0 || from >= selectedFiles.length || to >= selectedFiles.length) return;
  const [file] = selectedFiles.splice(from, 1);
  selectedFiles.splice(to, 0, file);
  renderSelectedFiles();
  const moved = els.selectedFilesList.children[to];
  if (moved) moved.classList.add('is-dragging');
  clearError(); stopPreviewPlayback(); els.resultPanel.hidden = true;
}

document.addEventListener('pointermove', (event) => {
  if (queueDragIndex == null || busy) return;
  const target = document.elementFromPoint(event.clientX, event.clientY)?.closest('.selected-file-item');
  if (!target) return;
  const nextIndex = Number(target.dataset.index);
  if (!Number.isInteger(nextIndex) || nextIndex === queueDragIndex) return;
  reorderSelectedFile(queueDragIndex, nextIndex);
  queueDragIndex = nextIndex;
});
document.addEventListener('pointerup', () => {
  queueDragIndex = null;
  document.querySelectorAll('.selected-file-item.is-dragging').forEach((item) => item.classList.remove('is-dragging'));
});
document.addEventListener('pointercancel', () => {
  queueDragIndex = null;
  document.querySelectorAll('.selected-file-item.is-dragging').forEach((item) => item.classList.remove('is-dragging'));
});

function moveSelectedFile(index, direction) {
  if (busy) return;
  const target = index + direction;
  if (target < 0 || target >= selectedFiles.length) return;
  [selectedFiles[index], selectedFiles[target]] = [selectedFiles[target], selectedFiles[index]];
  renderSelectedFiles();
  clearError(); stopPreviewPlayback(); els.resultPanel.hidden = true;
}

function removeSelectedFile(index) {
  if (busy) return;
  const [removed] = selectedFiles.splice(index, 1);
  if (removed) queueWaveformCache.delete(removed);
  renderSelectedFiles();
  clearError(); stopPreviewPlayback();
  els.resultPanel.hidden = true; els.progressPanel.hidden = true;
  currentWaveformPeaks = null;
  currentWaveformDuration = null;
}

function updateFile(file) {
  if (busy || !file) return;
  clearError();
  if (!isSupportedMediaFile(file)) {
    setError(`“${file.name}” is not a supported audio or video file.`);
    return;
  }
  if (selectedFiles.some((item) => item.name === file.name && item.size === file.size && item.lastModified === file.lastModified)) return;
  selectedFiles.push(file);
  stopPreviewPlayback();
  if (currentOutputUrl) { URL.revokeObjectURL(currentOutputUrl); currentOutputUrl = null; }
  els.resultAudio.removeAttribute('src'); els.resultAudio.load();
  els.downloadLink.removeAttribute('href');
  currentWaveformPeaks = null; currentWaveformDuration = null;
  els.resultPanel.hidden = true; els.progressPanel.hidden = true;
  renderSelectedFiles();
}

function resetFileSelection() {
  if (busy) return;
  stopPreviewPlayback();
  selectedFiles = []; selectedFile = null; currentWaveformPeaks = null; currentWaveformDuration = null;
  queueWaveformCache.clear();
  els.fileInput.value = '';
  renderSelectedFiles();
  els.progressPanel.hidden = true; els.resultPanel.hidden = true; clearError();
  if (currentOutputUrl) { URL.revokeObjectURL(currentOutputUrl); currentOutputUrl = null; }
  els.resultAudio.removeAttribute('src'); els.resultAudio.load();
  els.downloadLink.removeAttribute('href');
}

function qualityDisplayValue(format, value) {
  if (format === 'ogg') return `Q${value}`;
  if (format === 'flac' || format === 'roblox-flac') return `L${value}`;
  if (format === 'mp3') return `V${value}`;
  return `${value}k`;
}

function updateRobloxLayoutHelp() {
  const layout = ROBLOX_CHANNEL_LAYOUTS[els.robloxLayout.value];
  els.robloxLayoutHelp.textContent = layout?.help || 'Choose one of the documented Roblox channel layouts.';
}

function updateQualityUI() {
  const format = els.format.value;
  const configs = {
    ogg: { min: 0, max: 10, step: 1, value: 6, label: 'Vorbis quality', description: 'Lossy · Quality scale 0 to 10 · Default Q6', help: 'Q0 is the lowest quality; Q10 is the highest quality.' },
    wav: { fixed: true, description: 'Lossless · 32-bit floating-point PCM', help: 'WAV exports full-precision floating-point audio. There is no quality slider.' },
    flac: { min: 0, max: 12, step: 1, value: 5, label: 'Compression level', description: 'Lossless · 24-bit audio · Compression 0 to 12', help: 'Higher levels make smaller files and take longer to encode; audio quality is unchanged.' },
    'roblox-flac': { fixed: true, label: 'Roblox upload preset', description: 'Lossless FLAC · 24-bit · 48 kHz · supported channel layouts', help: 'Uses fixed FLAC compression level 12. The compression setting changes file size and encoding time, not audio quality or loudness.' },
    mp3: { min: 0, max: 9, step: 1, value: 2, label: 'MP3 VBR quality', description: 'Lossy · VBR quality 0 to 9, or 320 kbps CBR', help: 'VBR 0 is highest quality; VBR 9 prioritizes smaller files. CBR can be set to 320 kbps.' },
    m4a: { min: 64, max: 320, step: 16, value: 192, label: 'AAC bitrate', description: 'Lossy · AAC bitrate 64 to 320 kbps', help: 'Higher bitrates generally preserve more detail and create larger files.' },
    opus: { min: 32, max: 256, step: 8, value: 128, label: 'Opus bitrate', description: 'Lossy · Opus bitrate 32 to 256 kbps', help: 'Higher bitrates generally preserve more detail and create larger files.' }
  };
  const config = configs[format];
  if (!config) return;

  if (qualityUIFormat) {
    const previousValue = Number(els.quality.value);
    if (Number.isFinite(previousValue)) qualitySelections.set(qualityUIFormat, previousValue);
  }

  els.formatDescription.textContent = config.description;
  els.robloxLayoutCard.hidden = format !== 'roblox-flac';
  updateRobloxLayoutHelp();
  els.qualityLabel.textContent = config.label || 'Quality';
  els.qualityCard.classList.toggle('disabled', Boolean(config.fixed));
  els.qualityControl.hidden = Boolean(config.fixed) || format === 'mp3' && els.mp3Mode.value === '320';
  els.mp3ModeWrap.hidden = format !== 'mp3';
  els.quality.disabled = Boolean(config.fixed) || (format === 'mp3' && els.mp3Mode.value === '320');
  els.qualityHelp.textContent = config.help;
  if (config.fixed) {
    els.quality.min = 0; els.quality.max = 0; els.quality.step = 1; els.quality.value = 0;
    els.qualityValue.textContent = '—';
  } else {
    const savedValue = qualitySelections.get(format);
    const validSavedValue = Number.isInteger(savedValue)
      && savedValue >= config.min
      && savedValue <= config.max
      && (savedValue - config.min) % config.step === 0;
    const selectedValue = validSavedValue ? savedValue : config.value;
    els.quality.min = String(config.min);
    els.quality.max = String(config.max);
    els.quality.step = String(config.step);
    els.quality.value = String(selectedValue);
    qualitySelections.set(format, selectedValue);
    els.qualityValue.textContent = qualityDisplayValue(format, selectedValue);
  }
  qualityUIFormat = format;
  updateCeilingHelp();
}
function updateCeilingHelp() {
  const format = els.format.value;
  if (['ogg', 'wav', 'opus'].includes(format)) {
    els.ceilingHelp.textContent = 'Leave blank to preserve floating-point headroom; enter a value to limit peaks.';
  } else {
    els.ceilingHelp.textContent = 'Leave blank to use the automatic −0.1 dBFS ceiling for this format.';
  }
}

function getSettings() {
  const format = els.format.value;
  const quality = Number(els.quality.value);
  let qualityValue = quality;
  if (format === 'roblox-flac') qualityValue = 12;
  else if (format === 'mp3' && els.mp3Mode.value === '320') qualityValue = 320;

  const qualityRanges = {
    ogg: [0, 10], wav: [0, 0], flac: [0, 12], 'roblox-flac': [12, 12],
    mp3: [0, els.mp3Mode.value === '320' ? 320 : 9],
    m4a: [64, 320], opus: [32, 256]
  };
  const qualityRange = qualityRanges[format];
  const qualitySteps = { ogg: 1, wav: 1, flac: 1, 'roblox-flac': 1, mp3: 1, m4a: 16, opus: 8 };
  if (!qualityRange || !Number.isFinite(qualityValue)
      || qualityValue < qualityRange[0] || qualityValue > qualityRange[1]
      || (format !== 'mp3' && qualityValue % qualitySteps[format] !== 0)
      || (format === 'mp3' && els.mp3Mode.value !== '320' && !Number.isInteger(qualityValue))
      || (format === 'mp3' && els.mp3Mode.value === '320' && qualityValue !== 320)) {
    throw new Error('The selected export quality is outside its supported range.');
  }
  if (format !== 'wav' && !Number.isInteger(qualityValue)) {
    throw new Error('Choose a valid whole-number export quality or bitrate.');
  }

  if (els.targetLufs.value.trim() === '' || !Number.isFinite(Number(els.targetLufs.value))) {
    throw new Error('Enter a target loudness between −30 and +20 LUFS.');
  }
  const targetLufs = Number(els.targetLufs.value);
  if (targetLufs < -30 || targetLufs > 20) throw new Error('Target loudness must be between −30 and +20 LUFS.');

  const channelLayout = format === 'roblox-flac' ? els.robloxLayout.value : 'mono';
  if (format === 'roblox-flac' && !Object.hasOwn(ROBLOX_CHANNEL_LAYOUTS, channelLayout)) {
    throw new Error('Choose a supported Roblox channel layout.');
  }

  const targetDbfs = els.targetDbfs.value.trim();
  if (targetDbfs !== '' && (!Number.isFinite(Number(targetDbfs)) || Number(targetDbfs) < -30 || Number(targetDbfs) > 0)) {
    throw new Error('Peak ceiling must be between −30 and 0 dBFS.');
  }
  return { format, quality: qualityValue, targetLufs, targetDbfs, channelLayout };
}

async function fetchAsBlobURL(url, mime) {
  const response = await fetch(url, { cache: 'force-cache' });
  if (!response.ok) throw new Error(`Could not load the audio engine (${response.status}). Check your connection and try again.`);
  const buffer = await response.arrayBuffer();
  const blobURL = URL.createObjectURL(new Blob([buffer], { type: mime }));
  ffmpegCoreBlobURLs.push(blobURL);
  return blobURL;
}

class FFmpegBrowserClient {
  constructor() {
    this.worker = new Worker(new URL('./ffmpeg-worker.js', import.meta.url), { type: 'module' });
    this.nextId = 1;
    this.pending = new Map();
    this.listeners = { log: new Set(), progress: new Set() };
    this.worker.onmessage = ({ data }) => {
      if (data.type === 'log' || data.type === 'progress') {
        for (const callback of this.listeners[data.type]) callback(data.data);
        return;
      }
      const pending = this.pending.get(data.id);
      if (!pending) return;
      this.pending.delete(data.id);
      if (data.type === 'error') pending.reject(new Error(data.data || 'FFmpeg worker error.'));
      else pending.resolve(data.data);
    };
    this.worker.onerror = (event) => {
      for (const pending of this.pending.values()) pending.reject(new Error(event.message || 'FFmpeg worker failed.'));
      this.pending.clear();
    };
  }

  request(type, data = {}, transfer = []) {
    return new Promise((resolve, reject) => {
      const id = this.nextId++;
      this.pending.set(id, { resolve, reject });
      try {
        this.worker.postMessage({ id, type, data }, transfer);
      } catch (error) {
        this.pending.delete(id);
        reject(error);
      }
    });
  }

  on(event, callback) { this.listeners[event]?.add(callback); }
  off(event, callback) { this.listeners[event]?.delete(callback); }
  load(config) { return this.request('load', config); }
  exec(args, timeout = -1) { return this.request('exec', { args, timeout }); }
  writeFile(path, data) { return this.request('writeFile', { path, data }, data instanceof Uint8Array ? [data.buffer] : []); }
  readFile(path, encoding = 'binary') { return this.request('readFile', { path, encoding }); }
  deleteFile(path) { return this.request('deleteFile', { path }); }
  terminate() {
    for (const pending of this.pending.values()) pending.reject(new Error('FFmpeg worker terminated.'));
    this.pending.clear();
    this.worker.terminate();
  }
}

async function ensureFFmpeg(options = {}) {
  if (ffmpeg) return ffmpeg;
  if (ffmpegPromise) return ffmpegPromise;
  ffmpegPromise = (async () => {
    let instance = null;
    try {
      if (!options.quiet) setProgress('Loading audio engine', 2, 'Downloading the browser-based audio engine the first time it is used');
      const coreURL = await fetchAsBlobURL(`${FFMPEG_CORE_BASE}/ffmpeg-core.js`, 'text/javascript');
      const wasmURL = await fetchAsBlobURL(`${FFMPEG_CORE_BASE}/ffmpeg-core.wasm`, 'application/wasm');
      instance = new FFmpegBrowserClient();
      await instance.load({ coreURL, wasmURL });
      
      
      for (const url of ffmpegCoreBlobURLs) URL.revokeObjectURL(url);
      ffmpegCoreBlobURLs = [];
      ffmpeg = instance;
      return instance;
    } catch (error) {
      if (instance) instance.terminate();
      for (const url of ffmpegCoreBlobURLs) URL.revokeObjectURL(url);
      ffmpegCoreBlobURLs = [];
      throw error;
    }
  })();
  try { return await ffmpegPromise; }
  catch (error) { ffmpegPromise = null; throw error; }
}
function bindFfmpegEvents(instance, onRate, onLog = null) {
  if (activeLogHandler) instance.off('log', activeLogHandler);
  if (activeProgressHandler) instance.off('progress', activeProgressHandler);
  activeLogHandler = ({ message }) => {
    const text = String(message || '');
    if (onLog) onLog(text);
    const match = text.match(/\b(\d{4,6})\s*Hz\b/i);
    if (match && onRate) onRate(Number(match[1]));
  };
  activeProgressHandler = ({ progress }) => {
    if (busy && Number.isFinite(progress)) {
      const pct = 92 + Math.max(0, Math.min(1, progress)) * 7;
      setProgress('Encoding your master', pct, 'Writing the selected export format');
    }
  };
  instance.on('log', activeLogHandler);
  instance.on('progress', activeProgressHandler);
}

function waitForMeasurement(worker, samples, sampleRate) {
  return new Promise((resolve, reject) => {
    const onMessage = (event) => {
      const message = event.data;
      if (message.type === 'measured') { cleanup(); resolve(message.result); }
      else if (message.type === 'error') { cleanup(); reject(new Error(message.message || 'Could not measure the encoded audio.')); }
    };
    const onError = (event) => { cleanup(); reject(new Error(event.message || 'Audio measurement worker failed.')); };
    const cleanup = () => {
      worker.removeEventListener('message', onMessage);
      worker.removeEventListener('error', onError);
    };
    worker.addEventListener('message', onMessage);
    worker.addEventListener('error', onError);
    worker.postMessage({ type: 'measure', samples: samples.buffer, sampleRate }, [samples.buffer]);
  });
}

async function measureEncodedOutput(engine, outputName) {
  const decodedName = 'level-check.f32';
  let decodedSampleRate = null;
  const captureSampleRate = ({ message }) => {
    const match = String(message || '').match(/Audio:.*?\b(\d{4,6})\s*Hz\b/i);
    if (match) {
      const rate = Number(match[1]);
      if (rate >= 8000 && rate <= 384000) decodedSampleRate = rate;
    }
  };
  try {
    try { await engine.deleteFile(decodedName); } catch {}
    engine.on('log', captureSampleRate);
    let decodeCode;
    try {
      decodeCode = await engine.exec([
        '-hide_banner', '-loglevel', 'info', '-i', outputName,
        '-map', '0:a:0', '-vn', '-sn', '-dn', '-ac', '1',
        '-f', 'f32le', '-acodec', 'pcm_f32le', decodedName
      ]);
    } finally {
      engine.off('log', captureSampleRate);
    }
    if (decodeCode !== 0) throw new Error('The finished export could not be decoded for its level check.');
    if (!decodedSampleRate) throw new Error('The decoded export sample rate could not be identified.');
    let decodedBytes = await engine.readFile(decodedName);
    if (!(decodedBytes instanceof Uint8Array) || decodedBytes.byteLength < 4 || decodedBytes.byteLength % 4 !== 0) {
      throw new Error('The finished export returned incomplete data during its level check.');
    }
    const samples = decodedBytes.byteOffset % Float32Array.BYTES_PER_ELEMENT === 0
      ? new Float32Array(decodedBytes.buffer, decodedBytes.byteOffset, decodedBytes.byteLength / Float32Array.BYTES_PER_ELEMENT)
      : new Float32Array(decodedBytes.slice().buffer);
    decodedBytes = null;
    try { await engine.deleteFile(decodedName); } catch {}
    const sampleCount = samples.length;
    const waveformPeaks = createWaveformPeaks(samples, WAVEFORM_MAX_BARS);
    const measurementWorker = new Worker(new URL('./processor.js', import.meta.url), { type: 'module' });
    try {
      const metrics = await waitForMeasurement(measurementWorker, samples, decodedSampleRate);
      return {
        ...metrics,
        sampleRate: decodedSampleRate,
        durationSeconds: sampleCount / decodedSampleRate,
        sampleCount,
        waveformPeaks,
      };
    } finally {
      measurementWorker.terminate();
    }
  } finally {
    engine.off('log', captureSampleRate);
    try { await engine.deleteFile(decodedName); } catch {}
  }
}

function outputExtension(format) {
  return format === 'roblox-flac' ? 'flac' : format;
}

function outputFormatLabel(format) {
  return format === 'roblox-flac' ? 'Roblox FLAC' : format.toUpperCase();
}

function outputConfig(settings, sampleRate) {
  const { format, quality } = settings;
  const extension = outputExtension(format);
  const outputName = `mastered-audio.${extension}`;
  if (!Number.isInteger(sampleRate) || sampleRate < 8000 || sampleRate > 384000) {
    throw new Error('The processing sample rate is invalid.');
  }
  const args = ['-hide_banner', '-loglevel', 'error', '-f', 'f32le', '-ar', String(sampleRate), '-ac', '1'];
  
  args.push('-i', 'master.f32', '-map_metadata', '-1', '-fflags', '+bitexact');
  if (format === 'roblox-flac') {
    const layout = ROBLOX_CHANNEL_LAYOUTS[settings.channelLayout || 'mono'];
    if (!layout) throw new Error('Choose a supported Roblox channel layout.');
    if (layout.filter) args.push('-af', layout.filter);
  }
  if (format === 'ogg') args.push('-c:a', 'libvorbis', '-q:a', String(quality));
  else if (format === 'wav') args.push('-c:a', 'pcm_f32le');
  else if (format === 'flac' || format === 'roblox-flac') args.push('-c:a', 'flac', '-sample_fmt', 's32', '-bits_per_raw_sample', '24', '-compression_level', String(format === 'roblox-flac' ? 12 : Math.round(quality)));
  else if (format === 'mp3') {
    args.push('-c:a', 'libmp3lame');
    if (quality > 10) args.push('-b:a', `${Math.round(quality)}k`);
    else args.push('-q:a', String(Math.round(quality)));
  } else if (format === 'm4a') args.push('-c:a', 'aac', '-b:a', `${Math.round(quality)}k`, '-movflags', '+faststart');
  else if (format === 'opus') args.push('-c:a', 'libopus', '-b:a', `${Math.round(quality)}k`);
  else throw new Error('That export format is not supported.');
  args.push(outputName);
  return { args, outputName };
}

function mimeFor(format) {
  return ({ ogg: 'audio/ogg', wav: 'audio/wav', flac: 'audio/flac', 'roblox-flac': 'audio/flac', mp3: 'audio/mpeg', m4a: 'audio/mp4', opus: 'audio/ogg' })[format] || 'application/octet-stream';
}

function waitForWorker(worker, samples, sourceRate, settings) {
  return new Promise((resolve, reject) => {
    const onMessage = (event) => {
      const message = event.data;
      if (message.type === 'progress') setProgress(message.stage, message.percent, message.detail);
      else if (message.type === 'complete') { cleanup(); resolve(message.result); }
      else if (message.type === 'error') { cleanup(); reject(new Error(message.message)); }
    };
    const onError = (event) => { cleanup(); reject(new Error(event.message || 'Audio processing worker failed.')); };
    const cleanup = () => {
      worker.removeEventListener('message', onMessage);
      worker.removeEventListener('error', onError);
    };
    worker.addEventListener('message', onMessage);
    worker.addEventListener('error', onError);
    const tracks = Array.isArray(samples) ? samples : [samples];
    const trackBuffers = tracks.map((track) => track.buffer);
    worker.postMessage({ type: 'process', tracks: trackBuffers, sourceRate, settings }, trackBuffers);
  });
}

async function processSelectedFile() {
  if (!selectedFiles.length || busy) return;
  const filesToProcess = [...selectedFiles];
  clearError();
  els.resultPanel.hidden = true;
  let settings;
  try { settings = getSettings(); }
  catch (error) { setError(error.message); return; }
  busy = true;
  els.resultPanel.hidden = true;
  currentWaveformPeaks = null;
  currentWaveformDuration = null;
  els.resultAudio.pause();
  els.resultAudio.removeAttribute('src');
  els.resultAudio.load();
  els.downloadLink.removeAttribute('href');
  els.downloadLink.style.pointerEvents = 'none';
  if (currentOutputUrl) {
    URL.revokeObjectURL(currentOutputUrl);
    currentOutputUrl = null;
  }
  setProcessingLock(true);
  els.processButtonText.textContent = 'Processing audio…';
  els.progressPanel.hidden = false;
  const masterName = 'master.f32';
  const verifyName = 'level-check.f32';
  let worker = null;
  try {
    await queueWaveformDecodeQueue;
    const engine = await ensureFFmpeg();
    let sourceRate = null;
    const decodedParts = [];
    const mediaKinds = filesToProcess.map(getMediaInputKind);
    setProgress('Reading source files', 7, `${filesToProcess.length} files · playback order preserved`);
    for (let index = 0; index < filesToProcess.length; index++) {
      const file = filesToProcess[index];
      const mediaKind = mediaKinds[index];
      const fileExt = (file.name.match(/\.([a-z0-9]+)$/i)?.[1] || 'audio').toLowerCase().replace(/[^a-z0-9]/g, '') || 'audio';
      const inputName = `audio-source-${index}.${fileExt}`;
      const rawName = `decoded-source-${index}.f32`;
      let hasAudioStream = false;
      let detectedRate = null;
      bindFfmpegEvents(
        engine,
        (rate) => { if (!detectedRate && rate >= 8000 && rate <= 384000) detectedRate = rate; },
        (message) => { if (/\bAudio:/i.test(message)) hasAudioStream = true; }
      );
      setProgress('Reading source audio', 8 + Math.round(index / filesToProcess.length * 3),
        `File ${index + 1} of ${filesToProcess.length}: ${file.name}`);
      await engine.writeFile(inputName, new Uint8Array(await file.arrayBuffer()));
      setProgress(mediaKind === 'video' ? 'Extracting audio from video' : 'Decoding audio',
        10 + Math.round(index / filesToProcess.length * 3), `File ${index + 1} of ${filesToProcess.length} · ${file.name}`);
      const decodeArgs = ['-hide_banner', '-loglevel', 'info', '-i', inputName,
        '-map', '0:a:0', '-vn', '-sn', '-dn', '-ac', '1'];
      if (sourceRate) decodeArgs.push('-ar', String(sourceRate));
      decodeArgs.push('-f', 'f32le', '-acodec', 'pcm_f32le', rawName);
      const decodeCode = await engine.exec(decodeArgs);
      if (decodeCode !== 0) {
        if (mediaKind === 'video' && !hasAudioStream) throw new Error(`No audio track was found in “${file.name}”.`);
        throw new Error(`The audio track in “${file.name}” could not be decoded. Check that the file is supported.`);
      }
      if (!sourceRate) sourceRate = detectedRate;
      if (!sourceRate) throw new Error(`The sample rate for “${file.name}” could not be identified.`);
      const decodedBytes = await engine.readFile(rawName);
      if (!(decodedBytes instanceof Uint8Array) || decodedBytes.byteLength < 4 || decodedBytes.byteLength % 4 !== 0) {
        throw new Error(`The decoded audio in “${file.name}” is empty or incomplete.`);
      }
      const part = decodedBytes.byteOffset % Float32Array.BYTES_PER_ELEMENT === 0
        ? new Float32Array(decodedBytes.buffer, decodedBytes.byteOffset, decodedBytes.byteLength / Float32Array.BYTES_PER_ELEMENT)
        : new Float32Array(decodedBytes.slice().buffer);
      if (!part.length) throw new Error(`The audio track in “${file.name}” contains no samples.`);
      decodedParts.push(part);
      try { await engine.deleteFile(rawName); } catch {}
      try { await engine.deleteFile(inputName); } catch {}
    }
    const trimmedParts = decodedParts.map((part, index) => trimBoundarySilence(part, sourceRate, {
      trimStart: index > 0,
      trimEnd: index < decodedParts.length - 1,
      minimumSilenceMs: 20,
      removeAllSilence: true,
    })).filter((part) => part.samples.length > 0);
    const combinedLength = trimmedParts.reduce((total, part) => total + part.samples.length, 0);
    if (!combinedLength || !sourceRate) throw new Error('No audio samples were decoded from the selected files.');
    const trackSamples = trimmedParts.map((part) => part.samples.slice());
    decodedParts.length = 0;
    trimmedParts.length = 0;
    setProgress('Combining playback order', 12,
      `${filesToProcess.length} files · ${formatDuration(combinedLength / sourceRate)} · ${sourceRate.toLocaleString()} Hz`);
    worker = new Worker(new URL('./processor.js', import.meta.url), { type: 'module' });
    activeWorker = worker;
    const processed = await waitForWorker(worker, trackSamples, sourceRate, {
      format: settings.format,
      targetLufs: settings.targetLufs,
      targetDbfs: settings.targetDbfs,
      mobileMemoryMode: IS_IOS_DEVICE,
    });
    worker.terminate();
    worker = null;
    activeWorker = null;

    
    
    let masteredSamples = new Float32Array(processed.samples);
    processed.samples = null;
    const config = outputConfig(settings, processed.sampleRate);
    const args = [...config.args];

    let gainCorrectionDb = 0;
    let finalMetrics = null;
    const maxLevelPasses = 8;
    for (let pass = 0; pass < maxLevelPasses; pass++) {
      const adjustedSamples = new Float32Array(masteredSamples.length);
      const linearGain = 10 ** (gainCorrectionDb / 20);
      for (let i = 0; i < masteredSamples.length; i++) adjustedSamples[i] = masteredSamples[i] * linearGain;

      try { await engine.deleteFile(masterName); } catch {}
      try { await engine.deleteFile(config.outputName); } catch {}
      await engine.writeFile(masterName, new Uint8Array(adjustedSamples.buffer));
      setProgress(
        pass === 0 ? 'Encoding your master' : 'Matching exported levels',
        92 + pass,
        pass === 0
          ? `Exporting ${outputFormatLabel(settings.format)} · ${processed.sampleRate.toLocaleString()} Hz`
          : `Checking ${outputFormatLabel(settings.format)} decode and applying a level correction`
      );
      const encodeCode = await engine.exec(args);
      if (encodeCode !== 0) throw new Error(`The ${outputFormatLabel(settings.format)} encoder did not finish successfully. Try another export format.`);

      setProgress('Verifying exported levels', 96, `Measuring the decoded ${outputFormatLabel(settings.format)} file`);
      finalMetrics = await measureEncodedOutput(engine, config.outputName);

      const loudnessError = settings.targetLufs - finalMetrics.measuredLufs;
      const peakHeadroom = processed.ceiling == null ? Infinity : processed.ceiling - finalMetrics.measuredPeak;
      const peakIsSafe = processed.ceiling == null || peakHeadroom >= -0.02;
      if (Math.abs(loudnessError) <= 0.05 && peakIsSafe) break;

      const correctionDb = Math.min(loudnessError, peakHeadroom);
      if (pass === maxLevelPasses - 1 || Math.abs(correctionDb) < 0.01) break;
      gainCorrectionDb += Math.max(-6, Math.min(6, correctionDb));
    }

    try { await engine.deleteFile(masterName); } catch {}
    let outputBytes = await engine.readFile(config.outputName);
    try { await engine.deleteFile(config.outputName); } catch {}
    if (!(outputBytes instanceof Uint8Array) || !outputBytes.byteLength) throw new Error('The export completed without creating an output file.');
    let outputBlob = new Blob([outputBytes], { type: mimeFor(settings.format) });
    outputBytes = null;
    masteredSamples = null;
    if (currentOutputUrl) URL.revokeObjectURL(currentOutputUrl);
    currentOutputUrl = URL.createObjectURL(outputBlob);
    outputBlob = null;
    const downloadName = `Audio.${outputExtension(settings.format)}`;
    els.downloadLink.href = currentOutputUrl;
    els.downloadLink.download = downloadName;
    els.resultAudio.src = currentOutputUrl;
    els.resultAudio.load();
    syncPlayerUI();
    els.resultLufs.textContent = `${finalMetrics.measuredLufs >= 0 ? '+' : ''}${finalMetrics.measuredLufs.toFixed(2)} LUFS`;
    els.resultPeak.textContent = `${finalMetrics.measuredPeak.toFixed(2)} dBFS`;
    els.resultRms.textContent = `${finalMetrics.measuredRms.toFixed(2)} dBFS`;
    els.resultCrest.textContent = `${finalMetrics.crestFactor.toFixed(2)} dB`;
    els.resultDc.textContent = `${finalMetrics.dcOffsetDbfs.toFixed(2)} dBFS`;
    els.resultRate.textContent = `${finalMetrics.sampleRate.toLocaleString()} Hz`;
    els.resultLayout.textContent = (ROBLOX_CHANNEL_LAYOUTS[settings.format === 'roblox-flac' ? settings.channelLayout : 'mono'] || ROBLOX_CHANNEL_LAYOUTS.mono).label;
    els.resultDuration.textContent = `${finalMetrics.durationSeconds.toFixed(2)} s`;
    els.resultProfile.textContent = processed.profile;
    const trackTonalCorrections = processed.trackTonalCorrections || [processed.tonalCorrection || { bassDb: 0, trebleDb: 0 }];
    els.resultTonalEq.textContent = trackTonalCorrections
      .map((correction, index) => `Track ${index + 1}: bass ${correction.bassDb.toFixed(1)} dB · treble ${correction.trebleDb.toFixed(1)} dB`)
      .join(' | ');
    els.resultPanel.hidden = false;
    currentWaveformPeaks = finalMetrics.waveformPeaks;
    currentWaveformDuration = finalMetrics.durationSeconds;
    syncPlayerUI();

    const loudnessError = settings.targetLufs - finalMetrics.measuredLufs;
    const loudnessMet = Math.abs(loudnessError) <= 0.05;
    const peakMet = processed.ceiling == null || finalMetrics.measuredPeak <= processed.ceiling + 0.02;
    const fullyVerified = loudnessMet && peakMet;
    const ceilingLimited = !loudnessMet && processed.ceiling != null
      && finalMetrics.measuredPeak >= processed.ceiling - 0.05 && loudnessError > 0;
    els.resultStatus.classList.toggle('warning', !fullyVerified);
    els.resultStatusText.textContent = fullyVerified ? 'Targets verified' : 'Review levels';
    els.progressPanel.hidden = true;
    els.processButtonText.textContent = 'Master created';
  } catch (error) {
    setError(error?.message || 'Something went wrong while processing this file.');
    els.progressPanel.hidden = true;
  } finally {
    try { if (worker) worker.terminate(); } catch {}
    activeWorker = null;
    if (ffmpeg) {
      const cleanupNames = [masterName, verifyName, `mastered-audio.${outputExtension(settings.format)}`];
      for (let index = 0; index < filesToProcess.length; index++) {
        const extension = (filesToProcess[index].name.match(/\.([a-z0-9]+)$/i)?.[1] || 'audio').toLowerCase().replace(/[^a-z0-9]/g, '') || 'audio';
        cleanupNames.push(`audio-source-${index}.${extension}`, `decoded-source-${index}.f32`);
      }
      for (const filename of cleanupNames) {
        try { await ffmpeg.deleteFile(filename); } catch {}
      }
    }
    busy = false;
    setProcessingLock(false);
    renderSelectedFiles();
    if (selectedFile && els.processButtonText.textContent !== 'Master created') els.processButtonText.textContent = 'Try processing again';
  }
}
els.fileInput.addEventListener('change', (event) => {
  for (const file of Array.from(event.target.files || [])) updateFile(file);
  event.target.value = '';
});
els.dropZone.addEventListener('click', () => { if (!busy) els.fileInput.click(); });
els.dropZone.addEventListener('keydown', (event) => {
  if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); if (!busy) els.fileInput.click(); }
});
for (const type of ['dragenter', 'dragover']) els.dropZone.addEventListener(type, (event) => { event.preventDefault(); if (!busy) els.dropZone.classList.add('dragging'); });
for (const type of ['dragleave', 'drop']) els.dropZone.addEventListener(type, (event) => { event.preventDefault(); els.dropZone.classList.remove('dragging'); });
els.dropZone.addEventListener('drop', (event) => {
  for (const file of Array.from(event.dataTransfer?.files || [])) updateFile(file);
});
els.addMoreFiles.addEventListener('click', () => { if (!busy) els.fileInput.click(); });
els.removeFile.addEventListener('click', resetFileSelection);
els.processAnother.addEventListener('click', resetFileSelection);
els.format.addEventListener('change', () => {
  stopPreviewPlayback();
  updateQualityUI();
});
els.mp3Mode.addEventListener('change', () => {
  stopPreviewPlayback();
  updateQualityUI();
});
els.robloxLayout.addEventListener('change', () => {
  stopPreviewPlayback();
  updateRobloxLayoutHelp();
});
els.targetLufs.addEventListener('input', stopPreviewPlayback);
els.targetDbfs.addEventListener('input', stopPreviewPlayback);
els.quality.addEventListener('input', () => {
  stopPreviewPlayback();
  const format = els.format.value, value = Number(els.quality.value);
  qualitySelections.set(format, value);
  els.qualityValue.textContent = qualityDisplayValue(format, value);
});
els.playerPlay.addEventListener('click', togglePlayback);
els.resultAudio.addEventListener('play', () => {
  if (busy) {
    els.resultAudio.pause();
    els.resultAudio.removeAttribute('src');
    els.resultAudio.load();
    return;
  }
  syncPlayerUI();
});
for (const eventName of ['pointerdown', 'pointermove', 'touchstart', 'keydown', 'input', 'change']) {
  document.addEventListener(eventName, (event) => {
    if (!busy || !event.target?.matches?.('input[type="range"]')) return;
    event.preventDefault();
    event.stopImmediatePropagation();
    if (event.target === els.playerSeek) syncPlayerUI();
  }, true);
}

els.playerSeek.addEventListener('input', () => {
  if (busy) return;
  const duration = els.resultAudio.duration;
  if (!Number.isFinite(duration) || duration <= 0) return;
  const fraction = Number(els.playerSeek.value) / 1000;
  els.playerCurrent.textContent = formatDuration(duration * fraction);
  els.playerSeek.style.setProperty('--player-progress', `${fraction * 100}%`);
});
els.playerSeek.addEventListener('change', () => {
  if (busy) return;
  const duration = els.resultAudio.duration;
  if (Number.isFinite(duration) && duration > 0) {
    els.resultAudio.currentTime = duration * (Number(els.playerSeek.value) / 1000);
  }
});
for (const eventName of ['loadedmetadata', 'durationchange', 'timeupdate', 'play', 'pause', 'ended', 'emptied']) {
  els.resultAudio.addEventListener(eventName, syncPlayerUI);
}
els.processButton.addEventListener('click', processSelectedFile);
window.addEventListener('resize', drawWaveform);
window.addEventListener('orientationchange', drawWaveform);

updateQualityUI();
syncPlayerUI();

window.addEventListener('pagehide', (event) => {
  if (event.persisted) return;
  if (queueWaveformContext && queueWaveformContext.state !== 'closed') {
    try { queueWaveformContext.close(); } catch {}
  }
  if (currentOutputUrl) URL.revokeObjectURL(currentOutputUrl);
  if (activeWorker) activeWorker.terminate();
  if (ffmpeg) {
    try { ffmpeg.terminate(); } catch {}
  }
  for (const url of ffmpegCoreBlobURLs) URL.revokeObjectURL(url);
  ffmpegCoreBlobURLs = [];
});
