import test from 'node:test';
import assert from 'node:assert/strict';
import { access, readFile } from 'node:fs/promises';

const root = new URL('../', import.meta.url);
const read = (path) => readFile(new URL(path, root), 'utf8');

test('Vercel-ready entry point and runtime files exist', async () => {
  for (const path of ['index.html', 'styles.css', 'app.js', 'processor.js', 'ffmpeg-worker.js', 'media-input.js', 'waveform.js', 'silence.js', 'vercel.json', 'docs/vercel-deployment.md', 'tests/waveform.test.mjs', 'tests/silence.test.mjs', 'tests/audio-math.test.mjs', 'tests/media-input.test.mjs']) {
    await assert.doesNotReject(access(new URL(path, root)), path);
  }
});

test('install manifest opens and scopes the app at the site root', async () => {
  const manifest = JSON.parse(await read('assets/manifest.webmanifest'));
  assert.equal(manifest.start_url, '/');
  assert.equal(manifest.scope, '/');
  assert.ok(manifest.icons.some((icon) => icon.src === 'brand/redacted-bot-mark.svg'));
});

test('custom seek slider uses the CSS class that actually styles it', async () => {
  const [html, css] = await Promise.all([read('index.html'), read('styles.css')]);
  assert.match(html, /id="playerSeek" class="player-seek"/);
  assert.match(css, /\.player-seek\s*\{/);
});

test('index links to the correct runtime and brand assets', async () => {
  const html = await read('index.html');
  for (const path of ['styles.css', 'app.js', 'assets/brand/redacted-bot-mark.svg', 'assets/manifest.webmanifest']) {
    assert.ok(html.includes(path), `index.html should reference ${path}`);
    await assert.doesNotReject(access(new URL(path, root)), path);
  }
});

test('audio and video uploads are accepted and video uses its first audio stream', async () => {
  const [html, app, helper] = await Promise.all([
    read('index.html'), read('app.js'), read('media-input.js')
  ]);
  assert.match(html, /accept="audio\/\*,video\/\*/);
  assert.match(html, /Choose an audio or video file/);
  assert.match(html, /Video audio is extracted automatically/);
  assert.match(app, /getMediaInputKind, isSupportedMediaFile/);
  assert.match(app, /-map', '0:a:0'/);
  assert.match(app, /'-vn'/);
  assert.match(app, /Extracting audio from video/);
  assert.match(app, /No audio track was found in/);
  assert.match(app, /hasAudioStream/);
  assert.match(app, /hasAudioStream = true/);
  assert.match(helper, /VIDEO_EXTENSIONS/);
  assert.match(helper, /export function getMediaInputKind/);
});

test('removed header and disclosures stay absent from the page', async () => {
  const html = await read('index.html');
  const css = await read('styles.css');
  assert.doesNotMatch(html, /AUDIO TOOLS|Audio processor|Adjust loudness and export an audio file/);
  assert.doesNotMatch(html, /Adaptive processing is enabled/);
  assert.doesNotMatch(html, /Your audio is processed locally/);
  assert.doesNotMatch(html, /This version exports mono audio/);
  assert.doesNotMatch(html, /class="intro"|class="processing-note"|class="privacy-note"|class="fine-print"/);
  assert.doesNotMatch(css, /\.intro|\.processing-note|\.privacy-note|\.fine-print/);
});

test('page keeps the dark audio-workspace palette and includes a full-track waveform', async () => {
  const [css, html, manifestText, app, processor] = await Promise.all([
    read('styles.css'), read('index.html'), read('assets/manifest.webmanifest'),
    read('app.js'), read('processor.js')
  ]);
  const metadata = JSON.parse(manifestText);
  assert.equal(metadata.background_color, '#0a0407');
  assert.equal(metadata.theme_color, '#0a0407');
  assert.match(html, /name="theme-color" content="#0a0407"/);
  assert.match(css, /--page: #0b080b/);
  assert.match(css, /--accent: #d7476b/);
  assert.match(html, /class="section-caption"/);
  assert.match(html, /class="waveform-label"/);
  assert.match(html, /id="waveformCanvas" class="waveform-canvas"/);
  assert.ok(app.includes("import { createWaveformPeaks, createWaveformPeaksFromChannels, WAVEFORM_MAX_BARS } from './waveform.js'"));
  assert.match(app, /const waveformPeaks = createWaveformPeaks\(samples, WAVEFORM_MAX_BARS\)/);
  assert.match(app, /currentWaveformDuration = finalMetrics\.durationSeconds/);
  assert.match(app, /currentWaveformDuration > 0/);
  assert.match(app, /function drawWaveform\(\)/);
  assert.match(css, /\.waveform-canvas\s*\{/);
  assert.match(app, /currentWaveformPeaks = finalMetrics\.waveformPeaks/);
});

test('processing locks every editing and playback control until processing ends', async () => {
  const app = await read('app.js');
  for (const snippet of [
    'function setProcessingLock(locked)',
    "document.querySelectorAll('button, input, select, textarea')",
    "workspace.inert = locked",
    "document.querySelectorAll('input[type=\"range\"]')",
    "event.target?.matches?.('input[type=\"range\"]')",
    "event.stopImmediatePropagation()",
    "els.dropZone.setAttribute('aria-disabled', String(locked))",
    "els.downloadLink.setAttribute('aria-disabled', String(locked))",
    "els.resultAudio.removeAttribute('src')",
    "els.resultAudio.addEventListener('play'",
    'if (busy || !audio.src) return;',
    'if (busy) return;',
    'setProcessingLock(true)',
    'setProcessingLock(false)',
    'aria-busy',
    'els.playerPlay.disabled = busy || !hasSource',
    'els.playerSeek.disabled = busy || !hasSource'
  ]) assert.ok(app.includes(snippet), 'app.js should contain: ' + snippet);
});

test('waveform is derived from decoded export samples and drawn at physical-pixel resolution', async () => {
  const app = await read('app.js');
  const waveform = await read('waveform.js');
  assert.ok(app.includes("import { createWaveformPeaks, createWaveformPeaksFromChannels, WAVEFORM_MAX_BARS } from './waveform.js'"));
  assert.ok(app.includes('const waveformPeaks = createWaveformPeaks(samples, WAVEFORM_MAX_BARS)'));
  assert.ok(app.includes('Math.ceil((x + 1) * peakCount / pixelWidth)'));
  assert.ok(app.includes('els.progressDetail.hidden = detail.length === 0'));
  assert.ok(app.includes('const pixelWidth = Math.max(1, Math.round(bounds.width * scale))'));
  assert.ok(app.includes('const firstPeak = Math.floor(x * peakCount / pixelWidth)'));
  assert.ok(app.includes('context.fillRect(x, top, 1, Math.max(1, bottom - top))'));
  assert.ok(app.includes('const sampleCount = samples.length'));
  assert.match(waveform, /maximumBars = WAVEFORM_MAX_BARS/);
  assert.ok(waveform.includes('waveform[bar * 2] = minimum'));
  assert.ok(waveform.includes('waveform[bar * 2 + 1] = maximum'));
});

test('layout reflows at tablet, phone and short landscape sizes without fixed-height clipping', async () => {
  const css = await read('styles.css');
  assert.match(css, /width: min\(calc\(100% - 36px\), 1040px\)/);
  assert.match(css, /grid-template-columns: repeat\(4, minmax\(0, 1fr\)\)/);
  assert.match(css, /@media \(max-width: 900px\)/);
  assert.match(css, /@media \(max-width: 560px\)/);
  assert.match(css, /@media \(orientation: landscape\) and \(max-height: 640px\)/);
  const shortLandscapeRules = css.slice(css.indexOf('@media (orientation: landscape) and (max-height: 640px)'));
  assert.doesNotMatch(shortLandscapeRules, /\.settings-grid \{ grid-template-columns: repeat\(4/);
  assert.match(css, /min-height: 100svh/);
  assert.doesNotMatch(css, /^\s*height:\s*100vh\b/m);
  assert.doesNotMatch(css, /backdrop-filter/i);
});


test('iPad Safari uses the lower-memory audio path', async () => {
  const [app, processor, css] = await Promise.all([
    read('app.js'), read('processor.js'), read('styles.css')
  ]);
  assert.match(app, /const IS_IOS_DEVICE = \/iPad\|iPhone\|iPod\//);
  assert.match(app, /mobileMemoryMode: IS_IOS_DEVICE/);
  assert.match(app, /engine\.deleteFile\(rawName\)/);
  assert.match(app, /engine\.deleteFile\(inputName\)/);
  assert.match(app, /decodedBytes = null/);
  assert.doesNotMatch(app, /decodedBytes\.buffer\.slice/);
  assert.match(app, /masteredSamples = null/);
  assert.match(app, /outputBytes = null/);
  assert.match(processor, /settings\.mobileMemoryMode/);
  assert.match(processor, /chooseOutputSampleRate\(sourceRate, ext\)/);
  assert.match(processor, /if \(format === 'ogg'\) return Math\.min\(sourceRate, 192000\)/);
  assert.doesNotMatch(processor, /mobileRateLimit/);
  assert.match(processor, /settings\.mobileMemoryMode \? 8 : 30/);
  assert.match(processor, /analyzeProfile\(mono, fs, analysisSeconds\)/);
  assert.match(processor, /upperAbs = null/);
  assert.match(processor, /combinedEst = null/);
  assert.match(css, /@media \(orientation: landscape\) and \(max-height: 640px\)/);
  assert.doesNotMatch(css, /backdrop-filter/i);
});

test('audio player keeps playback and seeking without custom volume controls', async () => {
  const [html, app, css] = await Promise.all([
    read('index.html'), read('app.js'), read('styles.css')
  ]);
  assert.match(html, /id="playerPlay"/);
  assert.match(html, /id="playerSeek"/);
  assert.match(html, /id="playerCurrent"/);
  assert.match(html, /id="playerDuration"/);
  assert.match(html, /id="resultAudio" class="audio-engine"/);
  assert.doesNotMatch(html, /playerMute|playerVolume|player-volume|player-mute/i);
  assert.doesNotMatch(app, /playerMute|playerVolume|previewGainNode|previewAudioContext|setPreviewVolume|ensurePreviewAudioGraph|createGain\(/);
  assert.doesNotMatch(css, /player-volume|player-mute|playerVolume/);
  assert.doesNotMatch(html, /<audio[^>]*\bcontrols\b/i);
  assert.match(app, /async function togglePlayback\(\)/);
  assert.match(app, /for \(const eventName of \['loadedmetadata', 'durationchange', 'timeupdate'/);
  assert.match(app, /els\.playerSeek\.addEventListener\('change'/);
  assert.match(app, /function stopPreviewPlayback\(\)/);
  assert.match(app, /els\.targetLufs\.addEventListener\('input', stopPreviewPlayback\)/);
  assert.match(app, /els\.targetDbfs\.addEventListener\('input', stopPreviewPlayback\)/);
  assert.match(app, /els\.format\.addEventListener\('change', \(\) => \{/);
  assert.match(css, /\.audio-player/);
  assert.match(css, /\.player-seek/);
});


test('automatic tonal EQ is applied and shown in the export results', async () => {
  const [html, app, processor, architecture] = await Promise.all([
    read('index.html'), read('app.js'), read('processor.js'), read('docs/architecture.md')
  ]);
  assert.match(html, /id="resultTonalEq"/);
  assert.match(app, /resultTonalEq\.textContent/);
  assert.match(processor, /function analyzeProfile/);
  assert.match(processor, /estimateTonalCorrections/);
  assert.match(processor, /applyTonalCorrections/);
  assert.match(architecture, /aggregate tonal profile/);
  assert.match(architecture, /combined mono mix/);
  assert.match(architecture, /cannot identify or independently equalize vocal and instrumental stems/);
});

test('every export downloads with the Audio filename and completion has no detail footer', async () => {
  const [app, html] = await Promise.all([read('app.js'), read('index.html')]);
  assert.match(app, /const downloadName = `Audio\.\$\{outputExtension\(settings\.format\)\}`/);
  assert.match(app, /els\.progressPanel\.hidden = true/);
  assert.doesNotMatch(app, /completionDetail|outputSize/);
  assert.doesNotMatch(html, /id="resultNote"/);
  assert.match(html, /aria-label="Full waveform of the exported audio, fitted to the available width"/);
});

test('Roblox FLAC method selector creates only Creator Hub documented channel layouts', async () => {
  const [html, app, formatsText] = await Promise.all([
    read('index.html'), read('app.js'), read('config/export-formats.json')
  ]);
  const formats = JSON.parse(formatsText);
  assert.match(html, /id="robloxLayoutCard" hidden/);
  assert.match(html, /id="robloxLayout"/);
  assert.match(html, /option value="mono"/);
  assert.match(html, /option value="stereo"/);
  assert.ok(html.includes('<option value="3.0">'));
  assert.ok(html.includes('<option value="5.1">'));
  assert.match(app, /els\.robloxLayoutCard\.hidden = format !== 'roblox-flac'/);
  assert.match(app, /const channelLayout = format === 'roblox-flac' \? els\.robloxLayout\.value : 'mono'/);
  assert.match(app, /pan=stereo\|FL=c0\|FR=c0/);
  assert.match(app, /pan=3\.0\|FL=0\*c0\|FR=0\*c0\|FC=c0/);
  assert.match(app, /pan=5\.1\|FL=0\*c0\|FR=0\*c0\|FC=c0\|LFE=0\*c0\|BL=0\*c0\|BR=0\*c0/);
  assert.match(app, /args\.push\('-af', layout\.filter\)/);
  assert.match(app, /els\.resultLayout\.textContent/);
  assert.deepEqual(formats['roblox-flac'].channelLayouts, { mono: 1, stereo: 2, '3.0': 3, '5.1': 6 });
  assert.equal(formats['roblox-flac'].defaultChannelLayout, 'mono');
});

test('application DOM lookups are backed by HTML IDs', async () => {
  const [html, app] = await Promise.all([read('index.html'), read('app.js')]);
  const htmlIds = new Set([...html.matchAll(/\bid="([^"]+)"/g)].map((match) => match[1]));
  const lookups = [...app.matchAll(/\$\('([^']+)'\)/g)].map((match) => match[1]);
  const missing = [...new Set(lookups)].filter((id) => !htmlIds.has(id));
  assert.deepEqual(missing, []);
});

test('FFmpeg receives a sample rate selected from the source and codec', async () => {
  const [app, processor] = await Promise.all([read('app.js'), read('processor.js')]);
  assert.match(app, /function outputConfig\(settings, sampleRate\)/);
  assert.match(app, /'-ar', String\(sampleRate\)/);
  assert.match(app, /outputConfig\(settings, processed\.sampleRate\)/);
  assert.doesNotMatch(app, /'-ar', '44100'/);
  assert.doesNotMatch(app, /sampleRateIndex/);
  assert.match(processor, /export function chooseOutputSampleRate\(sourceRate, format\)/);
  assert.match(processor, /if \(format === 'roblox-flac'\) return 48000/);
  assert.match(processor, /if \(format === 'ogg'\) return Math\.min\(sourceRate, 192000\)/);
  assert.match(processor, /\['wav', 'flac'\]\.includes\(format\)\) return sourceRate/);
});

test('encoded exports are measured after decoding', async () => {
  const app = await read('app.js');
  const processor = await read('processor.js');
  assert.match(app, /async function measureEncodedOutput/);
  assert.match(app, /Verifying exported levels/);
  assert.match(app, /const maxLevelPasses = 8/);
  assert.match(app, /Targets verified/);
  assert.match(app, /waitForMeasurement\(/);
  assert.match(app, /const captureSampleRate/);
  const measurementStart = app.indexOf('async function measureEncodedOutput');
  const measurementEnd = app.indexOf('\nfunction outputConfig', measurementStart);
  const measurementFunction = app.slice(measurementStart, measurementEnd);
  assert.ok(measurementFunction.includes(String.raw`Audio:.*?\b(\d{4,6})\s*Hz\b`));
  assert.ok(!measurementFunction.includes("'-ar'"));
  assert.match(app, /sampleRate: decodedSampleRate/);
  assert.match(app, /const sampleCount = samples.length/);
  assert.match(app, /durationSeconds: sampleCount \/ decodedSampleRate/);
  assert.match(app, /finalMetrics.sampleRate.toLocaleString\(\)/);
  assert.match(processor, /type === 'measure'/);
  assert.match(processor, /measuredLufs: measureLufs\(samples, sampleRate\)/);
  assert.match(processor, /\.{3}measureSampleStats\(samples\)/);
  assert.match(processor, /BS1770_PRE_FILTER/);
  assert.match(processor, /relativeGate = .* - 10/);
});


test('quality selections survive the post-processing UI refresh and remain format-specific', async () => {
  const app = await read('app.js');
  assert.match(app, /const qualitySelections = new Map\(\)/);
  assert.match(app, /qualitySelections\.set\(format, value\)/);
  assert.match(app, /const savedValue = qualitySelections\.get\(format\)/);
  assert.match(app, /'roblox-flac': 1/);
  assert.match(app, /'roblox-flac': \{ fixed: true, label: 'Roblox upload preset'/);
  assert.match(app, /format === 'roblox-flac'\) qualityValue = 12/);
  assert.match(app, /'roblox-flac': \[12, 12\]/);
  assert.match(app, /qualityControl\.hidden = Boolean\(config\.fixed\)/);
  assert.match(app, /format === 'roblox-flac' \? 12 : Math\.round\(quality\)/);
  assert.match(app, /format === 'roblox-flac' \? 12 : Math\.round\(quality\)/);
  assert.match(app, /qualityDisplayValue\(format, value\)/);
  assert.match(app, /els\.qualityLabel\.textContent = config\.label \|\| 'Quality'/);
  assert.doesNotMatch(app, /els\.quality\.value = String\(config\.value\)/);
});

test('OGG settings accept Q0-Q10 and pass the selected value to libvorbis', async () => {
  const [app, formatsText] = await Promise.all([
    read('app.js'), read('config/export-formats.json')
  ]);
  const ogg = JSON.parse(formatsText).ogg.quality;
  assert.equal(ogg.min, 0);
  assert.equal(ogg.max, 10);
  assert.deepEqual(ogg.values, [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
  assert.match(app, /ogg: \{ min: 0, max: 10, step: 1, value: 6/);
  assert.match(app, /ogg: \[0, 10\]/);
  assert.match(app, /args\.push\('-c:a', 'libvorbis', '-q:a', String\(quality\)\)/);
});

test('Pages deployment is gated by the repository verification job', async () => {
  const workflow = await read('.github/workflows/deploy-pages.yml');
  assert.match(workflow, /validate:/);
  assert.match(workflow, /run: npm run verify/);
  assert.match(workflow, /deploy:\n\s+needs: validate/);
});

test('FFmpeg engine startup releases resources after a load failure', async () => {
  const app = await read('app.js');
  assert.match(app, /if \(instance\) instance\.terminate\(\)/);
  assert.match(app, /for \(const url of ffmpegCoreBlobURLs\) URL\.revokeObjectURL\(url\)/);
  assert.match(app, /this\.pending\.delete\(id\);\s*reject\(error\)/);
});

test('FFmpeg worker resets the core after successful and failed commands', async () => {
  const worker = await read('ffmpeg-worker.js');
  assert.match(worker, /try \{\s*ffmpegCore\.exec\(\.\.\.data\.args\);\s*result = ffmpegCore\.ret;\s*\} finally \{\s*ffmpegCore\.reset\(\);\s*\}/);
});

test('format reference contains all supported export formats', async () => {
  const formats = JSON.parse(await read('config/export-formats.json'));
  assert.deepEqual(Object.keys(formats).filter((key) => key !== 'sampleRatePolicy').sort(), ['flac', 'm4a', 'mp3', 'ogg', 'opus', 'roblox-flac', 'wav']);
  assert.equal(formats.ogg.quality.default, 6);
  assert.equal(formats.wav.bitDepth, 32);
  assert.equal(formats['roblox-flac'].lossless, true);
  assert.equal(formats['roblox-flac'].bitDepth, 24);
  assert.equal(formats['roblox-flac'].sampleRateHz, 48000);
  assert.equal(formats['roblox-flac'].channels, 1);
  assert.equal(formats['roblox-flac'].compressionLevel, 12);
  assert.equal(formats['roblox-flac'].compressionLevel, 12);
});


test('track mastering analyzes and applies tonal correction to every queued track independently', async () => {
  const [app, processor] = await Promise.all([read('app.js'), read('processor.js')]);
  assert.match(app, /const trackSamples = trimmedParts\.map\(\(part\) => part\.samples\.slice\(\)\)/);
  assert.match(app, /worker\.postMessage\(\{ type: 'process', tracks: trackBuffers/);
  assert.match(processor, /const sourceTracks = \(Array\.isArray\(input\) \? input : \[input\]\)/);
  assert.match(processor, /const trackInfo = analyzeProfile\(track, effectiveRate/);
  assert.match(processor, /track = applyTonalCorrections\(track, effectiveRate, correction\)/);
  assert.match(processor, /trackTonalCorrections\.push\(/);
});

test('queue and export waveforms use high-resolution signed multichannel peak envelopes', async () => {
  const [app, waveform] = await Promise.all([read('app.js'), read('waveform.js')]);
  assert.match(app, /createWaveformPeaksFromChannels\(channels, 32768\)/);
  assert.match(app, /createWaveformPeaksFromChannels\(\[left, right\], 32768\)/);
  assert.doesNotMatch(waveform, /Math\.max\(-1, Math\.min\(1, minimum\)\)/);
});

test('combined-track joins trim short boundary silences and discard silent queue items', async () => {
  const [app, silence] = await Promise.all([read('app.js'), read('silence.js')]);
  assert.match(app, /minimumSilenceMs: 20/);
  assert.match(app, /removeAllSilence: true/);
  assert.match(app, /filter\(\(part\) => part\.samples\.length > 0\)/);
  assert.match(silence, /options\.removeAllSilence === true/);
});

test('project source files contain no comments or console output', async () => {
  const paths = [
    'app.js', 'processor.js', 'ffmpeg-worker.js', 'media-input.js',
    'waveform.js', 'silence.js', 'scripts/audit-project.mjs',
    'tests/audio-math.test.mjs', 'tests/config.test.mjs',
    'tests/media-input.test.mjs', 'tests/project.test.mjs',
    'tests/silence.test.mjs', 'tests/waveform.test.mjs'
  ];
  const [sourceFiles, styles, html] = await Promise.all([
    Promise.all(paths.map(read)), read('styles.css'), read('index.html')
  ]);
  const source = sourceFiles.join('\n');
  assert.doesNotMatch(source, /^\s*\/\//m);
  assert.doesNotMatch(source, /\/\*[\s\S]*?\*\//);
  assert.doesNotMatch(source, /\bconsole\s*\.\s*(log|info|warn|error|debug|trace)\s*\(/);
  assert.doesNotMatch(styles, /\/\*[\s\S]*?\*\//);
  assert.doesNotMatch(html, /<!--|-->/);
});


test('combined tracks trim short boundary silences and remove silent queued files', async () => {
  const [app, silence] = await Promise.all([read('app.js'), read('silence.js')]);
  assert.match(app, /trimBoundarySilence\(part, sourceRate, \{/);
  assert.match(app, /trimStart: index > 0/);
  assert.match(app, /trimEnd: index < decodedParts\.length - 1/);
  assert.match(app, /minimumSilenceMs: 20/);
  assert.match(app, /removeAllSilence: true/);
  assert.match(app, /filter\(\(part\) => part\.samples\.length > 0\)/);
  assert.match(silence, /thresholdDb.*: -60/);
  assert.match(silence, /firstActiveFrame/);
  assert.match(silence, /lastActiveFrame/);
});

test('queue waveforms support multichannel decoding and a FFmpeg fallback', async () => {
  const [app, waveform] = await Promise.all([read('app.js'), read('waveform.js')]);
  assert.match(app, /createWaveformPeaksFromChannels\(channels, 32768\)/);
  assert.match(app, /decodeQueueWaveformWithFFmpeg/);
  assert.match(app, /'-map', '0:a:0'/);
  assert.match(app, /queueWaveformDecodeQueue/);
  assert.match(waveform, /export function createWaveformPeaksFromChannels/);
});

test('Vercel serves the static project root and runs verification during build', async () => {
  const config = JSON.parse(await read('vercel.json'));
  const packageJson = JSON.parse(await read('package.json'));
  assert.equal(config.framework, 'other');
  assert.equal(config.outputDirectory, '.');
  assert.equal(config.buildCommand, 'npm run build');
  assert.equal(packageJson.scripts.build, 'npm run verify');
  assert.equal(packageJson.scripts.verify, 'npm run check && npm test && npm run audit');
});

test('deployment documentation does not claim background jobs are already available', async () => {
  const [deployment, architecture] = await Promise.all([
    read('docs/vercel-deployment.md'), read('docs/architecture.md')
  ]);
  assert.match(deployment, /does not make a job survive a closed tab/i);
  assert.match(deployment, /persistent background-processing service is a later integration step/i);
  assert.match(architecture, /A persistent background-processing service is not yet connected/i);
});


test('multiple audio and video files can be queued and reordered before a single combined export', async () => {
  const [html, app, css] = await Promise.all([read('index.html'), read('app.js'), read('styles.css')]);
  assert.match(html, /id="fileInput" type="file" multiple/);
  assert.match(html, /id="selectedFilesList"/);
  assert.match(app, /let selectedFiles = \[\]/);
  assert.match(app, /function renderSelectedFiles\(\)/);
  assert.match(app, /function moveSelectedFile\(index, direction\)/);
  assert.match(app, /function removeSelectedFile\(index\)/);
  assert.match(app, /const filesToProcess = \[\.\.\.selectedFiles\]/);
  assert.match(app, /const decodedParts = \[\]/);
  assert.match(app, /decodeArgs\.push\('-ar', String\(sourceRate\)\)/);
  assert.match(app, /const trackSamples = trimmedParts\.map\(\(part\) => part\.samples\.slice\(\)\)/);
  assert.match(app, /moveUp\.addEventListener\('click', \(\) => moveSelectedFile\(index, -1\)\)/);
  assert.match(app, /moveDown\.addEventListener\('click', \(\) => moveSelectedFile\(index, 1\)\)/);
  assert.match(app, /moveUp\.addEventListener\('click', \(\) => moveSelectedFile\(index, -1\)\)/);
  assert.match(app, /moveDown\.addEventListener\('click', \(\) => moveSelectedFile\(index, 1\)\)/);
  assert.match(app, /const downloadName = `Audio\.\$\{outputExtension\(settings\.format\)\}`/);
  assert.match(css, /\.selected-files-list/);
  assert.match(css, /\.selected-file-item/);
});
