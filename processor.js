




const EPS = 1e-12;
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const dbToAmp = (db) => 10 ** (db / 20);
const ampToDb = (amp) => amp <= 0 ? -120 : 20 * Math.log10(amp);

export function rms(data) {
  if (!data.length) return 0;
  let sum = 0;
  for (let i = 0; i < data.length; i++) sum += data[i] * data[i];
  return Math.sqrt(sum / data.length);
}

export function maxAbs(data) {
  let peak = 0;
  for (let i = 0; i < data.length; i++) peak = Math.max(peak, Math.abs(data[i]));
  return peak;
}

export function percentile(source, p) {
  if (!source.length) return 0;
  const a = source instanceof Float32Array ? new Float32Array(source) : Float32Array.from(source);
  const k = clamp(Math.floor((a.length - 1) * p), 0, a.length - 1);
  let left = 0, right = a.length - 1;
  while (left < right) {
    const mid = (left + right) >>> 1;
    const x = a[left], y = a[mid], z = a[right];
    const pivot = Math.max(Math.min(x, y), Math.min(Math.max(x, y), z));
    let i = left, j = right;
    while (i <= j) {
      while (a[i] < pivot) i++;
      while (a[j] > pivot) j--;
      if (i <= j) {
        const t = a[i]; a[i] = a[j]; a[j] = t;
        i++; j--;
      }
    }
    if (k <= j) right = j;
    else if (k >= i) left = i;
    else break;
  }
  return a[k];
}

function movingAverage(data, size) {
  const n = data.length;
  if (!n) return new Float32Array(0);
  const width = Math.max(1, Math.floor(size));
  if (width === 1) return new Float32Array(data);
  const left = Math.floor((width - 1) / 2);
  const right = width - left - 1;
  let sum = 0;
  for (let j = -left; j <= right; j++) sum += data[clamp(j, 0, n - 1)];
  const out = new Float32Array(n);
  out[0] = sum / width;
  for (let i = 1; i < n; i++) {
    const removeAt = clamp(i - left - 1, 0, n - 1);
    const addAt = clamp(i + right, 0, n - 1);
    sum += data[addAt] - data[removeAt];
    out[i] = sum / width;
  }
  return out;
}

function maximumFilter(data, size) {
  const n = data.length;
  if (!n) return new Float32Array(0);
  const width = Math.max(1, Math.floor(size));
  if (width === 1) return new Float32Array(data);
  const left = Math.floor((width - 1) / 2);
  const right = width - left - 1;
  const q = new Int32Array(n);
  let head = 0, tail = 0, next = 0;
  const out = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const desiredRight = Math.min(n - 1, i + right);
    while (next <= desiredRight) {
      while (tail > head && data[q[tail - 1]] <= data[next]) tail--;
      q[tail++] = next++;
    }
    const minIndex = Math.max(0, i - left);
    while (tail > head && q[head] < minIndex) head++;
    out[i] = data[q[head]];
    if (head > n / 2) {
      q.copyWithin(0, head, tail);
      tail -= head;
      head = 0;
    }
  }
  return out;
}

function biquadCoefficients(type, freq, fs, q = Math.SQRT1_2) {
  const f = clamp(freq, 1, fs * 0.49);
  const w0 = 2 * Math.PI * f / fs;
  const c = Math.cos(w0), s = Math.sin(w0), alpha = s / (2 * q);
  let b0, b1, b2;
  if (type === 'low') {
    b0 = (1 - c) / 2; b1 = 1 - c; b2 = (1 - c) / 2;
  } else {
    b0 = (1 + c) / 2; b1 = -(1 + c); b2 = (1 + c) / 2;
  }
  const a0 = 1 + alpha;
  return { b0: b0 / a0, b1: b1 / a0, b2: b2 / a0, a1: (-2 * c) / a0, a2: (1 - alpha) / a0 };
}

function onePassBiquad(data, c) {
  const out = new Float32Array(data.length);
  let x1 = 0, x2 = 0, y1 = 0, y2 = 0;
  for (let i = 0; i < data.length; i++) {
    const x = data[i];
    const y = c.b0 * x + c.b1 * x1 + c.b2 * x2 - c.a1 * y1 - c.a2 * y2;
    out[i] = y;
    x2 = x1; x1 = x; y2 = y1; y1 = y;
  }
  return out;
}

function zeroPhaseBiquad(data, c) {
  const n = data.length;
  if (n < 4) return new Float32Array(data);
  const pad = Math.min(24, n - 1);
  let extended = new Float32Array(n + pad * 2);
  for (let i = 0; i < pad; i++) extended[i] = data[pad - i];
  extended.set(data, pad);
  for (let i = 0; i < pad; i++) extended[pad + n + i] = data[n - 2 - i];
  let filtered = onePassBiquad(extended, c);
  extended = null;
  filtered.reverse();
  filtered = onePassBiquad(filtered, c);
  filtered.reverse();
  const result = filtered.slice(pad, pad + n);
  filtered = null;
  return result;
}

function highpassZero(data, freq, fs) { return zeroPhaseBiquad(data, biquadCoefficients('high', freq, fs)); }
function lowpassZero(data, freq, fs) { return zeroPhaseBiquad(data, biquadCoefficients('low', freq, fs)); }
function bandpassZero(data, low, high, fs) {
  return lowpassZero(highpassZero(data, low, fs), high, fs);
}
function highpassOne(data, freq, fs, q = Math.SQRT1_2) { return onePassBiquad(data, biquadCoefficients('high', freq, fs, q)); }
function lowpassOne(data, freq, fs) { return onePassBiquad(data, biquadCoefficients('low', freq, fs)); }

function shelf(data, freq, gainDb, fs, shelfType = 'low') {
  if (gainDb === 0) return data;
  const A = 10 ** (gainDb / 40);
  const w0 = 2 * Math.PI * freq / fs;
  const cw = Math.cos(w0), sw = Math.sin(w0);
  const alpha = sw / Math.SQRT2;
  const twoSqrtAAlpha = 2 * Math.sqrt(A) * alpha;
  let b0, b1, b2, a0, a1, a2;
  if (shelfType === 'low') {
    b0 = A * ((A + 1) - (A - 1) * cw + twoSqrtAAlpha);
    b1 = 2 * A * ((A - 1) - (A + 1) * cw);
    b2 = A * ((A + 1) - (A - 1) * cw - twoSqrtAAlpha);
    a0 = (A + 1) + (A - 1) * cw + twoSqrtAAlpha;
    a1 = -2 * ((A - 1) + (A + 1) * cw);
    a2 = (A + 1) + (A - 1) * cw - twoSqrtAAlpha;
  } else {
    b0 = A * ((A + 1) + (A - 1) * cw + twoSqrtAAlpha);
    b1 = -2 * A * ((A - 1) + (A + 1) * cw);
    b2 = A * ((A + 1) + (A - 1) * cw - twoSqrtAAlpha);
    a0 = (A + 1) - (A - 1) * cw + twoSqrtAAlpha;
    a1 = 2 * ((A - 1) - (A + 1) * cw);
    a2 = (A + 1) - (A - 1) * cw - twoSqrtAAlpha;
  }
  const c = { b0: b0 / a0, b1: b1 / a0, b2: b2 / a0, a1: a1 / a0, a2: a2 / a0 };
  return onePassBiquad(data, c);
}

function bassTreble(data, bassDb, trebleDb, gainDb, fs) {
  let out = shelf(data, 250, bassDb, fs, 'low');
  out = shelf(out, 4000, trebleDb, fs, 'high');
  if (gainDb !== 0) {
    const g = dbToAmp(gainDb);
    for (let i = 0; i < out.length; i++) out[i] *= g;
  }
  return out;
}

function leveler(signal, fs, threshold, lookaheadMs = 5, smoothMs = 45) {
  let abs = new Float32Array(signal.length);
  for (let i = 0; i < signal.length; i++) abs[i] = Math.abs(signal[i]);
  let env = maximumFilter(abs, Math.max(1, Math.floor(lookaheadMs * fs / 1000)));
  abs = null;
  let gain = new Float32Array(signal.length);
  for (let i = 0; i < signal.length; i++) gain[i] = Math.min(1, threshold / Math.max(env[i], EPS));
  env = null;
  let smoothed = movingAverage(gain, Math.max(1, Math.floor(smoothMs * fs / 1000)));
  gain = null;
  const out = new Float32Array(signal.length);
  for (let i = 0; i < signal.length; i++) out[i] = signal[i] * smoothed[i];
  smoothed = null;
  return out;
}

function fft(real, imag) {
  const n = real.length;
  let j = 0;
  for (let i = 1; i < n; i++) {
    let bit = n >> 1;
    while (j & bit) { j ^= bit; bit >>= 1; }
    j ^= bit;
    if (i < j) {
      let t = real[i]; real[i] = real[j]; real[j] = t;
      t = imag[i]; imag[i] = imag[j]; imag[j] = t;
    }
  }
  for (let len = 2; len <= n; len <<= 1) {
    const angle = -2 * Math.PI / len;
    const wr0 = Math.cos(angle), wi0 = Math.sin(angle);
    for (let i = 0; i < n; i += len) {
      let wr = 1, wi = 0;
      const half = len >> 1;
      for (let k = 0; k < half; k++) {
        const even = i + k, odd = even + half;
        const tr = wr * real[odd] - wi * imag[odd];
        const ti = wr * imag[odd] + wi * real[odd];
        real[odd] = real[even] - tr; imag[odd] = imag[even] - ti;
        real[even] += tr; imag[even] += ti;
        const nextWr = wr * wr0 - wi * wi0;
        wi = wr * wi0 + wi * wr0; wr = nextWr;
      }
    }
  }
}

function spectralFlatnessMedian(data) {
  const nfft = 2048, hop = 512;
  if (data.length < nfft) return 0.08;
  const frames = Math.max(1, Math.floor((data.length - nfft) / hop) + 1);
  const real = new Float64Array(nfft), imag = new Float64Array(nfft);
  const win = new Float64Array(nfft);
  for (let i = 0; i < nfft; i++) win[i] = 0.5 - 0.5 * Math.cos(2 * Math.PI * i / (nfft - 1));
  const flat = new Float32Array(frames);
  for (let frame = 0; frame < frames; frame++) {
    const start = frame * hop;
    for (let i = 0; i < nfft; i++) { real[i] = data[start + i] * win[i]; imag[i] = 0; }
    fft(real, imag);
    let logSum = 0, sum = 0, count = nfft / 2 + 1;
    for (let k = 0; k < count; k++) {
      const p = Math.max(real[k] * real[k] + imag[k] * imag[k], 1e-20);
      logSum += Math.log(p); sum += p;
    }
    const g = Math.exp(logSum / count), a = sum / count;
    flat[frame] = g / Math.max(a, 1e-20);
  }
  return percentile(flat, 0.5);
}

function detectBandwidth(data, fs, maximumSeconds = 30) {
  const nfft = 4096, hop = 2048;
  if (data.length < nfft) return fs / 2;
  const maxSamples = Math.min(data.length, fs * maximumSeconds);
  const start = Math.max(0, Math.floor((data.length - maxSamples) / 2));
  const seg = data.subarray(start, start + maxSamples);
  const frames = Math.max(1, Math.floor((seg.length - nfft) / hop) + 1);
  const bins = nfft / 2 + 1;
  const mags = new Float32Array(frames * bins);
  const real = new Float64Array(nfft), imag = new Float64Array(nfft);
  const win = new Float64Array(nfft);
  for (let i = 0; i < nfft; i++) win[i] = 0.5 - 0.5 * Math.cos(2 * Math.PI * i / (nfft - 1));
  for (let frame = 0; frame < frames; frame++) {
    const off = frame * hop;
    for (let i = 0; i < nfft; i++) { real[i] = seg[off + i] * win[i]; imag[i] = 0; }
    fft(real, imag);
    const base = frame * bins;
    for (let k = 0; k < bins; k++) mags[base + k] = Math.hypot(real[k], imag[k]);
  }
  const column = new Float32Array(frames);
  const p95 = new Float32Array(bins);
  let peak = 0;
  for (let k = 0; k < bins; k++) {
    for (let frame = 0; frame < frames; frame++) column[frame] = mags[frame * bins + k];
    p95[k] = percentile(column, 0.95);
    peak = Math.max(peak, p95[k]);
  }
  const ref = Math.max(peak, 1e-12);
  let last = -1;
  for (let k = 0; k < bins; k++) if (20 * Math.log10(Math.max(p95[k], 1e-12) / ref) > -55) last = k;
  return last < 0 ? fs / 2 : last * fs / nfft;
}

function resampleSinc(data, sourceRate, targetRate) {
  if (sourceRate === targetRate || !data.length) return new Float32Array(data);
  const outLength = Math.max(1, Math.round(data.length * targetRate / sourceRate));
  const out = new Float32Array(outLength);
  const ratio = sourceRate / targetRate;
  const cutoff = Math.min(1, targetRate / sourceRate) * 0.96;
  const radius = 10;
  for (let i = 0; i < outLength; i++) {
    const pos = i * ratio;
    const center = Math.floor(pos);
    let sum = 0, weightSum = 0;
    for (let k = center - radius + 1; k <= center + radius; k++) {
      if (k < 0 || k >= data.length) continue;
      const d = (k - pos) * cutoff;
      const sinc = Math.abs(d) < 1e-9 ? 1 : Math.sin(Math.PI * d) / (Math.PI * d);
      const windowPos = (k - pos) / radius;
      if (Math.abs(windowPos) >= 1) continue;
      const window = 0.5 + 0.5 * Math.cos(Math.PI * windowPos);
      const w = cutoff * sinc * window;
      sum += data[k] * w; weightSum += w;
    }
    out[i] = weightSum ? sum / weightSum : 0;
  }
  return out;
}

function upsample2(data) {
  const n = data.length;
  const out = new Float32Array(n * 2);
  for (let i = 0; i < n; i++) {
    out[2 * i] = data[i];
    const a = data[i], b = data[Math.min(n - 1, i + 1)];
    out[2 * i + 1] = (a + b) * 0.5;
  }
  return out;
}

function downsample2(data, wantedLength) {
  const n = wantedLength;
  const out = new Float32Array(n);
  
  const taps = 13, half = (taps - 1) / 2;
  for (let i = 0; i < n; i++) {
    const center = i * 2;
    let sum = 0, norm = 0;
    for (let t = -half; t <= half; t++) {
      const ix = center + t;
      if (ix < 0 || ix >= data.length) continue;
      const x = t;
      const sinc = x === 0 ? 0.5 : Math.sin(Math.PI * 0.5 * x) / (Math.PI * x);
      const r = (t + half) / (taps - 1);
      const win = 0.42 - 0.5 * Math.cos(2 * Math.PI * r) + 0.08 * Math.cos(4 * Math.PI * r);
      const w = sinc * win;
      sum += data[ix] * w; norm += w;
    }
    out[i] = norm ? sum / norm : data[center] || 0;
  }
  return out;
}

function analyzeProfile(mono, fs, maximumSeconds = 30) {
  const sliceLen = Math.min(mono.length, fs * maximumSeconds);
  const startIdx = Math.max(0, Math.floor((mono.length - sliceLen) / 2));
  const seg = mono.subarray(startIdx, startIdx + sliceLen);
  const sub = bandpassZero(seg, 36, 130, fs);
  const lowmid = bandpassZero(seg, 130, 650, fs);
  const presence = bandpassZero(seg, 650, 4200, fs);
  const air = highpassZero(seg, 4200, fs);
  const subRms = rms(sub) + EPS;
  const lowmidRms = rms(lowmid) + EPS;
  const presenceRms = rms(presence) + EPS;
  const airRms = rms(air) + EPS;
  const totalRms = rms(seg) + EPS;
  const subRatio = subRms / (lowmidRms + presenceRms);
  const warmthRatio = lowmidRms / presenceRms;
  const brightnessRatio = airRms / (lowmidRms + presenceRms);

  const upper = new Float32Array(seg.length);
  for (let i = 0; i < seg.length; i++) upper[i] = lowmid[i] + presence[i] + air[i];
  const absUpper = new Float32Array(seg.length);
  const absSub = new Float32Array(seg.length);
  for (let i = 0; i < seg.length; i++) { absUpper[i] = Math.abs(upper[i]); absSub[i] = Math.abs(sub[i]); }
  const fastEnv = movingAverage(absUpper, Math.max(1, Math.floor(0.003 * fs)));
  const slowEnv = movingAverage(absUpper, Math.max(1, Math.floor(0.065 * fs)));
  const activeThreshold = percentile(slowEnv, 0.25);
  const crestRatios = [];
  const stride = Math.max(1, Math.floor(fs / 12000));
  for (let i = 0; i < seg.length; i += stride) if (slowEnv[i] > activeThreshold + EPS) crestRatios.push(fastEnv[i] / (slowEnv[i] + EPS));
  const transientCrest = crestRatios.length ? percentile(Float32Array.from(crestRatios), 0.92) : 1.5;

  const subFast = movingAverage(absSub, Math.max(1, Math.floor(0.008 * fs)));
  const subSlow = movingAverage(absSub, Math.max(1, Math.floor(0.120 * fs)));
  const subPunchValues = new Float32Array(Math.ceil(seg.length / stride));
  let p = 0;
  for (let i = 0; i < seg.length; i += stride) subPunchValues[p++] = subFast[i] / (subSlow[i] + EPS);
  const subPunch = percentile(subPunchValues.subarray(0, p), 0.92);
  const flatness = spectralFlatnessMedian(air);
  const noisyHighs = flatness > 0.08;
  let percussiveFactor = clamp((transientCrest - 1.45) / (2.75 - 1.45), 0, 1);
  if (subPunch > 1.65) percussiveFactor = Math.max(percussiveFactor, clamp((subPunch - 1.50) / 1.0, 0.45, 0.85));
  const absSeg = new Float32Array(seg.length);
  for (let i = 0; i < seg.length; i++) absSeg[i] = Math.abs(seg[i]);
  const crestDb = 20 * Math.log10((percentile(absSeg, 0.998) + EPS) / totalRms);
  const dynamicFactor = clamp((crestDb - 8) / 14, 0, 1);
  let character;
  if (subRatio > 0.60 && (percussiveFactor > 0.42 || subPunch > 1.65)) character = '808 / Bass-Heavy & Percussive';
  else if (subRatio > 0.60) character = 'Sub-Heavy / Synth & Bass';
  else if (brightnessRatio > 0.40 && (percussiveFactor > 0.48 || noisyHighs)) character = 'Bright & Percussive (Drums / Cymbals / Plucks)';
  else if (brightnessRatio > 0.40) character = 'Bright / High-Harmonic (Strings / Brass / Lead)';
  else if (warmthRatio > 1.35 && percussiveFactor < 0.35) character = 'Warm & Sustained (Piano / Strings / Pad / Vocals)';
  else if (warmthRatio > 1.25) character = 'Warm Midrange (Acoustic Guitar / Keys / Horns)';
  else if (percussiveFactor > 0.50) character = 'Transient-Rich / Rhythmic';
  else character = 'Balanced Full-Range Mix';
  return { character, sub_ratio: subRatio, warmth_ratio: warmthRatio, brightness_ratio: brightnessRatio, percussive_factor: percussiveFactor, dynamic_factor: dynamicFactor, noisy_highs: noisyHighs };
}

export function estimateTonalCorrections(info = {}, sampleRate = 48000) {
  const subRatio = Math.max(0, Number(info.sub_ratio) || 0);
  const warmthRatio = Math.max(0, Number(info.warmth_ratio) || 0);
  const brightnessRatio = Math.max(0, Number(info.brightness_ratio) || 0);
  const percussive = clamp(Number(info.percussive_factor) || 0, 0, 1);
  const noisyHighs = info.noisy_highs === true;

  const bassExcess = clamp((subRatio - 0.58) / 0.95, 0, 1);
  const warmthProtection = clamp((warmthRatio - 0.90) / 1.25, 0, 1);
  const bassProtection = 1 - 0.12 * percussive;
  const bassCut = Math.min(2.4, 2.35 * bassExcess * (1 - 0.28 * warmthProtection) * bassProtection);

  const trebleExcess = clamp((brightnessRatio - 0.36) / 0.72, 0, 1);
  const transientProtection = Math.max(0.35, 1 - 0.48 * percussive - (noisyHighs ? 0.20 : 0));
  const trebleCut = sampleRate >= 16000
    ? Math.min(2.0, 2.0 * trebleExcess * transientProtection)
    : 0;

  return {
    bassDb: bassCut < 0.05 ? 0 : -bassCut,
    trebleDb: trebleCut < 0.05 ? 0 : -trebleCut,
  };
}

export function applyTonalCorrections(signal, sampleRate, correction = {}) {
  const requestedBass = Number.isFinite(correction.bassDb) ? correction.bassDb : 0;
  const requestedTreble = Number.isFinite(correction.trebleDb) ? correction.trebleDb : 0;
  const bassDb = clamp(requestedBass, -2.4, 0);
  const trebleDb = clamp(requestedTreble, -2.0, 0);
  let output = signal;

  if (bassDb < -0.05) {
    output = shelf(output, Math.min(145, sampleRate * 0.28), bassDb, sampleRate, 'low');
  }
  if (trebleDb < -0.05 && sampleRate >= 16000) {
    output = shelf(output, Math.min(6200, sampleRate * 0.36), trebleDb, sampleRate, 'high');
  }
  return output;
}

function adaptiveProfile(targetLufs, info) {
  const t = clamp((targetLufs + 14) / 17.2, 0, 1);
  const over = clamp((targetLufs - 5) / 10, 0, 1);
  const warmthPreserve = clamp((info.warmth_ratio - 0.90) / 0.85, 0, 1);
  const harshGuard = clamp((info.brightness_ratio - 0.22) / 0.35, 0, 1);
  const subExcess = clamp((info.sub_ratio - 0.55) / 0.65, 0, 1);
  const perc = info.percussive_factor, dyn = info.dynamic_factor;
  const baseMid = -3.5 - 6.5 * t;
  const midCut = baseMid * (1 - 0.58 * warmthPreserve);
  const baseHighBass = -6 - 10 * t;
  const highBassCut = baseHighBass * (1 - 0.50 * warmthPreserve);
  const trebleDb = 1.5 * (1 - 0.85 * harshGuard) - 1.8 * harshGuard * t;
  let satDrive = (0.45 + 1.75 * t + 0.25 * over) * (1 - 0.32 * harshGuard - 0.18 * warmthPreserve);
  satDrive = Math.max(0.35, satDrive);
  const releaseScale = 1 + 0.55 * (1 - perc) + 0.25 * dyn;
  return {
    sub_shelf_db: (0.6 + 1.9 * t) * (1 - 0.35 * subExcess),
    mid_bass_cut_db: midCut, high_bass_cut_db: highBassCut, treble_db: trebleDb,
    harsh_guard: harshGuard, warmth_preserve: warmthPreserve,
    upper_pre_boost_db: 1 + 5.5 * t, sat_drive: satDrive,
    sub_soft_knee: (0.05 + 0.20 * t) * (1 + 0.25 * subExcess),
    sub_p90_mult: 0.94 - 0.16 * t, sub_rms_mult: 1.85 - 0.40 * t,
    sub_smooth_ms: (150 - 40 * t) * (1 + 0.20 * (1 - perc)),
    carve_strength: (0.10 + 0.30 * t + 0.08 * over) * (0.65 + 0.55 * perc),
    carve_floor: 0.85 - 0.25 * t - 0.05 * over,
    stage1_push_db: 0.6 + 1.8 * t + 0.4 * over,
    stage1_release_ms: (75 - 30 * t) * releaseScale,
    stage2_target_lufs: -12 + 6 * t + over,
    stage2_max_push_db: 0.8 + 1.8 * t + 0.5 * over,
    stage2_release_ms: (48 - 26 * t) * releaseScale,
  };
}

function dynamicDeharsh(upper, fs, harshGuard) {
  const highCutoff = Math.min(10500, fs * 0.46);
  if (harshGuard <= 0.05 || fs <= 8400 || highCutoff <= 3900) return upper;
  let sib = bandpassZero(upper, 3800, highCutoff, fs);
  let abs = new Float32Array(sib.length);
  for (let i = 0; i < sib.length; i++) abs[i] = Math.abs(sib[i]);
  let env = movingAverage(maximumFilter(abs, Math.max(1, Math.floor(0.003 * fs))), Math.max(1, Math.floor(0.018 * fs)));
  abs = null;
  const threshold = percentile(env, 0.88);
  if (threshold <= 1e-9) return upper;
  const out = new Float32Array(upper.length);
  for (let i = 0; i < upper.length; i++) {
    const excess = Math.max(0, env[i] - threshold);
    const reduction = clamp((excess / (env[i] + 1e-9)) * (0.55 * harshGuard), 0, 0.42);
    out[i] = upper[i] - sib[i] * reduction;
  }
  sib = null;
  env = null;
  return out;
}

function cleanSubBass(subBand, upperRef, fs, profile) {
  const subRms = rms(subBand);
  if (subRms <= 1e-9) return new Float32Array(subBand);
  const upperRms = rms(upperRef) + 1e-9;
  const currentRatio = subRms / upperRms;
  const desiredRatio = clamp(currentRatio, 0.82, 1.35);
  const scale = desiredRatio / currentRatio;
  let balanced = new Float32Array(subBand.length);
  let abs = new Float32Array(subBand.length);
  for (let i = 0; i < subBand.length; i++) { balanced[i] = subBand[i] * scale; abs[i] = Math.abs(balanced[i]); }
  let envProbe = maximumFilter(abs, Math.max(1, Math.floor(0.020 * fs)));
  abs = null;
  const p90 = percentile(envProbe, 0.90);
  const threshold = Math.max(p90 * profile.sub_p90_mult, rms(balanced) * profile.sub_rms_mult);
  envProbe = null;
  let leveled = leveler(balanced, fs, threshold, 12, profile.sub_smooth_ms);
  balanced = null;
  const peak = maxAbs(leveled);
  if (peak > 0) {
    let normalized = new Float32Array(leveled.length);
    for (let i = 0; i < leveled.length; i++) normalized[i] = leveled[i] / peak;
    let up = upsample2(normalized);
    normalized = null;
    const knee = profile.sub_soft_knee;
    for (let i = 0; i < up.length; i++) up[i] = up[i] / Math.sqrt(1 + knee * up[i] * up[i]);
    let down = downsample2(up, leveled.length);
    up = null;
    for (let i = 0; i < leveled.length; i++) leveled[i] = down[i] * peak;
    down = null;
  }
  const cleaned = highpassZero(leveled, 36, fs);
  leveled = null;
  return cleaned;
}

function limiterStage(signal, fs, pushDb, releaseMs = 60) {
  if (pushDb <= 0) return signal;
  const peak = maxAbs(signal);
  if (!peak) return signal;
  const gain = dbToAmp(pushDb) / peak;
  let boosted = new Float32Array(signal.length);
  for (let i = 0; i < signal.length; i++) boosted[i] = signal[i] * gain;
  let up = upsample2(boosted);
  boosted = null;
  let limited = leveler(up, fs * 2, 0.96, 2.5, releaseMs);
  up = null;
  const out = downsample2(limited, signal.length);
  limited = null;
  return out;
}









export function measureSampleStats(signal) {
  if (!signal || !signal.length) {
    return { measuredPeak: -120, measuredRms: -120, crestFactor: 0, dcOffsetDbfs: -120 };
  }
  let peak = 0;
  let sumSquares = 0;
  let sum = 0;
  for (let i = 0; i < signal.length; i++) {
    const sample = signal[i];
    if (!Number.isFinite(sample)) throw new Error('The audio contains invalid samples and cannot be measured.');
    const absolute = Math.abs(sample);
    if (absolute > peak) peak = absolute;
    sumSquares += sample * sample;
    sum += sample;
  }
  const rmsLevel = Math.sqrt(sumSquares / signal.length);
  const measuredPeak = ampToDb(peak);
  const measuredRms = ampToDb(rmsLevel);
  const mean = sum / signal.length;
  return {
    measuredPeak,
    measuredRms,
    crestFactor: peak > 0 && rmsLevel > 0 ? measuredPeak - measuredRms : 0,
    dcOffsetDbfs: ampToDb(Math.abs(mean)),
  };
}

const BS1770_REFERENCE_RATE = 48000;



const BS1770_PRE_FILTER = {
  b: [1.53512485958697, -2.69169618940638, 1.19839281085285],
  a: [1, -1.69065929318241, 0.73248077421585],
};
const BS1770_RLB_FILTER = {
  b: [1, -2, 1],
  a: [1, -1.99004745483398, 0.99007225036621],
};

function redesignBiquad(reference, sampleRate) {
  
  
  
  
  
  
  const ratio = sampleRate / BS1770_REFERENCE_RATE;
  const u = 1 - ratio;
  const v = 1 + ratio;
  const transform = ([p0, p1, p2]) => [
    p0 * v * v + p1 * u * v + p2 * u * u,
    2 * p0 * u * v + p1 * (u * u + v * v) + 2 * p2 * u * v,
    p0 * u * u + p1 * u * v + p2 * v * v,
  ];
  const b = transform(reference.b);
  const a = transform(reference.a);
  if (!Number.isFinite(a[0]) || Math.abs(a[0]) < 1e-20) {
    throw new Error('The loudness meter could not design its weighting filters.');
  }
  return {
    b0: b[0] / a[0], b1: b[1] / a[0], b2: b[2] / a[0],
    a1: a[1] / a[0], a2: a[2] / a[0],
  };
}

function kWeightMono(signal, sampleRate) {
  let pre = onePassBiquad(signal, redesignBiquad(BS1770_PRE_FILTER, sampleRate));
  const weighted = onePassBiquad(pre, redesignBiquad(BS1770_RLB_FILTER, sampleRate));
  pre = null;
  return weighted;
}







export function measureLufs(signal, fs) {
  if (!signal || !Number.isFinite(fs) || fs < 8000 || fs > 384000) {
    throw new Error('A valid audio signal and sample rate are required for loudness measurement.');
  }
  const length = signal.length;
  if (!length) return -70;

  const weighted = kWeightMono(signal, fs);
  const standardBlock = Math.max(1, Math.round(fs * 0.4));
  const blockSize = Math.min(length, standardBlock);
  const hopSize = blockSize === standardBlock
    ? Math.max(1, Math.round(standardBlock * 0.25))
    : blockSize;
  if (!blockSize) return -70;

  
  
  let rollingEnergy = 0;
  for (let i = 0; i < blockSize; i++) {
    const sample = weighted[i];
    if (!Number.isFinite(sample)) throw new Error('The audio contains invalid samples and cannot be measured.');
    rollingEnergy += sample * sample;
  }

  const blockEnergies = [];
  const blockLoudness = [];
  let start = 0;
  while (start + blockSize <= length) {
    const meanSquare = Math.max(0, rollingEnergy / blockSize);
    const blockLufs = meanSquare > 0 ? -0.691 + 10 * Math.log10(meanSquare) : -Infinity;
    blockEnergies.push(meanSquare);
    blockLoudness.push(blockLufs);

    const nextStart = start + hopSize;
    if (nextStart + blockSize > length) break;
    for (let i = 0; i < hopSize; i++) {
      const outgoing = weighted[start + i];
      const incoming = weighted[start + blockSize + i];
      rollingEnergy += incoming * incoming - outgoing * outgoing;
    }
    start = nextStart;
  }

  
  let absoluteEnergy = 0;
  let absoluteCount = 0;
  for (let i = 0; i < blockEnergies.length; i++) {
    if (blockLoudness[i] > -70) {
      absoluteEnergy += blockEnergies[i];
      absoluteCount++;
    }
  }
  if (!absoluteCount) return -70;

  const absoluteMean = absoluteEnergy / absoluteCount;
  const relativeGate = -0.691 + 10 * Math.log10(absoluteMean) - 10;

  
  let gatedEnergy = 0;
  let gatedCount = 0;
  for (let i = 0; i < blockEnergies.length; i++) {
    if (blockLoudness[i] > -70 && blockLoudness[i] > relativeGate) {
      gatedEnergy += blockEnergies[i];
      gatedCount++;
    }
  }
  if (!gatedCount) return -70;
  const finalMean = gatedEnergy / gatedCount;
  return finalMean > 0 ? -0.691 + 10 * Math.log10(finalMean) : -70;
}

function finalLufsAndCeiling(signal, fs, targetLufs, targetDbfs) {
  const currentLufs = measureLufs(signal, fs);
  const gain = dbToAmp(targetLufs - currentLufs);
  let gained = new Float32Array(signal.length);
  for (let i = 0; i < signal.length; i++) gained[i] = signal[i] * gain;
  if (targetDbfs == null) return gained;
  const targetAmp = dbToAmp(targetDbfs);
  if (maxAbs(gained) <= targetAmp) return gained;
  let up = upsample2(gained);
  gained = null;
  let limited = leveler(up, fs * 2, targetAmp * 0.992, 4.5, 36);
  up = null;
  let out = downsample2(limited, signal.length);
  limited = null;
  const peak = maxAbs(out);
  if (peak > targetAmp) {
    const g = targetAmp / peak;
    for (let i = 0; i < out.length; i++) out[i] *= g;
  }
  return out;
}

function nearestSupportedSampleRate(sourceRate, supportedRates) {
  let nearest = supportedRates[0];
  let nearestDistance = Math.abs(sourceRate - nearest);
  for (let i = 1; i < supportedRates.length; i++) {
    const candidate = supportedRates[i];
    const distance = Math.abs(sourceRate - candidate);
    if (distance < nearestDistance || (distance === nearestDistance && candidate > nearest)) {
      nearest = candidate;
      nearestDistance = distance;
    }
  }
  return nearest;
}





export function chooseOutputSampleRate(sourceRate, format) {
  if (!Number.isFinite(sourceRate) || sourceRate < 8000 || sourceRate > 384000) {
    throw new Error('A valid source sample rate is required.');
  }

  if (format === 'roblox-flac') return 48000;
  if (format === 'ogg') return Math.min(sourceRate, 192000);
  if (format === 'mp3') {
    return nearestSupportedSampleRate(sourceRate, [
      48000, 44100, 32000, 24000, 22050, 16000, 12000, 11025, 8000
    ]);
  }
  if (format === 'm4a') {
    return nearestSupportedSampleRate(sourceRate, [
      96000, 88200, 64000, 48000, 44100, 32000, 24000,
      22050, 16000, 12000, 11025, 8000, 7350
    ]);
  }
  if (format === 'opus') {
    return nearestSupportedSampleRate(sourceRate, [48000, 24000, 16000, 12000, 8000]);
  }
  if (['wav', 'flac'].includes(format)) return sourceRate;

  throw new Error('The selected export format has no sample-rate policy.');
}

function reportProgress(stage, percent, detail = '') {
  if (typeof self !== 'undefined') self.postMessage({ type: 'progress', stage, percent, detail });
}
const yieldControl = () => new Promise((resolve) => setTimeout(resolve, 0));

export async function processAudio(input, sourceRate, settings) {
  const ext = settings.format;
  const targetLufs = Number(settings.targetLufs);
  const sourceTracks = (Array.isArray(input) ? input : [input]).map((track) =>
    track instanceof Float32Array ? track : new Float32Array(track)
  );
  if (!sourceTracks.length || sourceTracks.some((track) => !track.length)) throw new Error('The decoded audio track is empty.');
  if (!Number.isFinite(sourceRate) || sourceRate < 8000 || sourceRate > 384000) throw new Error('The source sample rate could not be identified.');
  if (!Number.isFinite(targetLufs) || targetLufs < -30 || targetLufs > 20) throw new Error('Target LUFS must be between -30 and +20.');
  if (!['ogg', 'wav', 'flac', 'roblox-flac', 'mp3', 'm4a', 'opus'].includes(ext)) throw new Error('The selected export format is not supported.');
  const requestedCeiling = settings.targetDbfs === '' || settings.targetDbfs == null ? null : Number(settings.targetDbfs);
  if (requestedCeiling != null && (!Number.isFinite(requestedCeiling) || requestedCeiling < -30 || requestedCeiling > 0)) throw new Error('Peak ceiling must be between -30 and 0 dBFS.');
  let inputPeak = 0;
  for (const track of sourceTracks) for (let i = 0; i < track.length; i++) {
    const sample = track[i];
    if (!Number.isFinite(sample)) throw new Error('The decoded audio contains invalid sample values.');
    inputPeak = Math.max(inputPeak, Math.abs(sample));
  }
  if (inputPeak < 1e-12) throw new Error('The audio is digital silence, so there is no measurable loudness to master.');
  reportProgress('Analyzing audio', 4, 'Measuring each track before combining');
  await yieldControl();

  const effectiveRate = chooseOutputSampleRate(sourceRate, ext);
  const rateDetail = effectiveRate === sourceRate
    ? `Keeping source sample rate at ${sourceRate.toLocaleString()} Hz`
    : `${ext.toUpperCase()} uses ${effectiveRate.toLocaleString()} Hz for this source; converting from ${sourceRate.toLocaleString()} Hz`;
  reportProgress('Preparing sample rate', 10, rateDetail);
  await yieldControl();

  const analysisSeconds = settings.mobileMemoryMode ? 8 : 30;
  let bandwidth = 0;
  let totalSamples = 0;
  const preparedTracks = [];
  const trackTonalCorrections = [];
  for (let trackIndex = 0; trackIndex < sourceTracks.length; trackIndex++) {
    let track = sourceTracks[trackIndex];
    let mean = 0;
    for (let i = 0; i < track.length; i++) mean += track[i];
    mean /= track.length;
    for (let i = 0; i < track.length; i++) track[i] -= mean;
    bandwidth = Math.max(bandwidth, detectBandwidth(track, sourceRate, analysisSeconds));
    if (effectiveRate !== sourceRate) track = resampleSinc(track, sourceRate, effectiveRate);
    const trackInfo = analyzeProfile(track, effectiveRate, analysisSeconds);
    const correction = estimateTonalCorrections(trackInfo, effectiveRate);
    track = applyTonalCorrections(track, effectiveRate, correction);
    preparedTracks.push(track);
    trackTonalCorrections.push({ bassDb: correction.bassDb, trebleDb: correction.trebleDb, sampleCount: track.length });
    totalSamples += track.length;
    reportProgress('Balancing each track', 12 + Math.round((trackIndex + 1) / sourceTracks.length * 8),
      `Track ${trackIndex + 1} of ${sourceTracks.length}: bass ${correction.bassDb.toFixed(1)} dB · treble ${correction.trebleDb.toFixed(1)} dB`);
    await yieldControl();
  }

  let mono = new Float32Array(totalSamples);
  let writeOffset = 0;
  let weightedBass = 0;
  let weightedTreble = 0;
  for (let index = 0; index < preparedTracks.length; index++) {
    const track = preparedTracks[index];
    mono.set(track, writeOffset);
    writeOffset += track.length;
    weightedBass += trackTonalCorrections[index].bassDb * track.length;
    weightedTreble += trackTonalCorrections[index].trebleDb * track.length;
  }
  const tonalCorrection = { bassDb: weightedBass / totalSamples, trebleDb: weightedTreble / totalSamples };
  preparedTracks.length = 0;
  const fs = effectiveRate;
  const duration = mono.length / fs;
  const peak = maxAbs(mono);
  if (peak > 0) {
    const scale = dbToAmp(-11.5) / peak;
    for (let i = 0; i < mono.length; i++) mono[i] *= scale;
  }
  reportProgress('Analyzing combined mix', 21, 'Measuring the combined programme for final loudness control');
  await yieldControl();
  const info = analyzeProfile(mono, fs, analysisSeconds);
  const profile = adaptiveProfile(targetLufs, info);
  reportProgress('Cleaning low frequencies', 26, 'Separating and balancing the sub-bass band');
  await yieldControl();
  let subRaw = lowpassZero(highpassZero(mono, 38, fs), 130, fs);
  let t0 = shelf(subRaw, 95, profile.sub_shelf_db, fs, 'low');
  subRaw = null;
  let upperRaw = highpassZero(mono, 130, fs);

  reportProgress('Shaping the mix', 36, 'Balancing midrange and high-frequency detail');
  await yieldControl();
  let t1 = bassTreble(lowpassOne(lowpassOne(upperRaw, 1000, fs), 1000, fs), profile.mid_bass_cut_db, -2, 0, fs);
  let t2 = bassTreble(highpassOne(highpassOne(upperRaw, 1000, fs), 1000, fs), profile.high_bass_cut_db, profile.treble_db, 1, fs);
  upperRaw = null;
  let upperCombined = new Float32Array(mono.length);
  for (let i = 0; i < mono.length; i++) upperCombined[i] = t1[i] + t2[i];
  t1 = null;
  t2 = null;
  let upperPre = dynamicDeharsh(upperCombined, fs, profile.harsh_guard);
  upperCombined = null;
  const upperGain = 6 * dbToAmp(profile.upper_pre_boost_db);
  for (let i = 0; i < upperPre.length; i++) upperPre[i] *= upperGain;

  reportProgress('Controlling saturation', 48, 'Applying gentle oversampled harmonic shaping');
  await yieldControl();
  let upUpper = upsample2(upperPre);
  upperPre = null;
  const drive = profile.sat_drive;
  const invTanh = 1 / Math.tanh(drive);
  for (let i = 0; i < upUpper.length; i++) upUpper[i] = Math.tanh(upUpper[i] * drive) * invTanh;
  let loudUpper = downsample2(upUpper, mono.length);
  upUpper = null;
  let bassStacked = new Float32Array(t0.length);
  for (let i = 0; i < t0.length; i++) bassStacked[i] = t0[i] * 6;
  let cleanBass = cleanSubBass(bassStacked, loudUpper, fs, profile);
  bassStacked = null;
  t0 = null;

  reportProgress('Balancing bass and upper mix', 61, 'Reducing masking on loud bass transients');
  await yieldControl();
  let upperAbs = new Float32Array(loudUpper.length);
  for (let i = 0; i < loudUpper.length; i++) upperAbs[i] = Math.abs(loudUpper[i]);
  let upperEnv = movingAverage(maximumFilter(upperAbs, Math.max(1, Math.floor(0.008 * fs))), Math.max(1, Math.floor(0.035 * fs)));
  upperAbs = null;
  let combinedEst = new Float32Array(cleanBass.length);
  for (let i = 0; i < cleanBass.length; i++) combinedEst[i] = Math.abs(cleanBass[i]) + upperEnv[i];
  upperEnv = null;
  const estPeak = percentile(combinedEst, 0.995);
  if (estPeak > 0) {
    let trim = new Float32Array(cleanBass.length);
    for (let i = 0; i < cleanBass.length; i++) {
      const excess = Math.max(0, combinedEst[i] - estPeak * 0.88);
      trim[i] = clamp(1 - (excess / (Math.abs(cleanBass[i]) + 1e-9)) * profile.carve_strength, profile.carve_floor, 1);
    }
    let smoothTrim = movingAverage(trim, Math.max(1, Math.floor(0.055 * fs)));
    trim = null;
    for (let i = 0; i < cleanBass.length; i++) cleanBass[i] *= smoothTrim[i];
    smoothTrim = null;
  }
  combinedEst = null;

  let combined = new Float32Array(mono.length);
  for (let i = 0; i < mono.length; i++) combined[i] = cleanBass[i] + loudUpper[i];
  cleanBass = null;
  loudUpper = null;
  reportProgress('Mastering loudness', 72, 'Applying adaptive peak control and loudness matching');
  await yieldControl();
  let stage1 = limiterStage(combined, fs, profile.stage1_push_db, profile.stage1_release_ms);
  combined = null;
  const cleanLufs = measureLufs(stage1, fs);
  const extraPush = clamp(profile.stage2_target_lufs - cleanLufs, 0, profile.stage2_max_push_db);
  let cleanMaster = limiterStage(stage1, fs, extraPush, profile.stage2_release_ms);
  stage1 = null;
  const masterPeak = maxAbs(cleanMaster);
  if (masterPeak > 0) {
    const g = dbToAmp(-0.2) / masterPeak;
    for (let i = 0; i < cleanMaster.length; i++) cleanMaster[i] *= g;
  }
  let targetCeiling = settings.targetDbfs === '' || settings.targetDbfs == null ? null : Number(settings.targetDbfs);
  if (targetCeiling != null && (!Number.isFinite(targetCeiling) || targetCeiling < -30 || targetCeiling > 0)) throw new Error('Peak ceiling must be between -30 and 0 dBFS.');
  if (targetCeiling == null && !['ogg', 'wav', 'opus'].includes(ext)) targetCeiling = -0.1;
  if (targetCeiling != null && targetCeiling > 0 && !['ogg', 'wav', 'opus'].includes(ext)) targetCeiling = -0.1;
  
  
  
  const codecSafetyDb = ['ogg', 'opus', 'mp3', 'm4a'].includes(ext) && targetCeiling != null ? 0.4 : 0;
  const processingCeiling = targetCeiling == null ? null : targetCeiling - codecSafetyDb;
  const finalMix = finalLufsAndCeiling(cleanMaster, fs, targetLufs, processingCeiling);
  cleanMaster = null;
  mono = null;
  const measuredLufs = measureLufs(finalMix, fs);
  const measuredPeak = ampToDb(maxAbs(finalMix));
  reportProgress('Ready to export', 92, 'Encoding the finished audio file');
  await yieldControl();
  return {
    samples: finalMix,
    sampleRate: fs,
    duration,
    bandwidth,
    profile: info.character,
    tonalCorrection,
    trackTonalCorrections,
    measuredLufs,
    measuredPeak,
    ceiling: targetCeiling,
    format: ext,
  };
}

if (typeof self !== 'undefined' && typeof self.postMessage === 'function') {
  self.onmessage = (event) => {
    const type = event.data?.type;
    if (type === 'measure') {
      try {
        const samples = new Float32Array(event.data.samples);
        const sampleRate = Number(event.data.sampleRate);
        if (!samples.length || !Number.isFinite(sampleRate) || sampleRate < 8000) {
          throw new Error('The encoded audio could not be measured.');
        }
        self.postMessage({
          type: 'measured',
          result: {
            measuredLufs: measureLufs(samples, sampleRate),
            ...measureSampleStats(samples),
          },
        });
      } catch (error) {
        self.postMessage({ type: 'error', message: error?.message || String(error) });
      }
      return;
    }
    if (type !== 'process') return;
    const tracks = Array.isArray(event.data.tracks)
      ? event.data.tracks.map((buffer) => new Float32Array(buffer))
      : [new Float32Array(event.data.samples)];
    processAudio(tracks, event.data.sourceRate, event.data.settings).then((result) => {
      const buffer = result.samples.buffer;
      delete result.samples;
      self.postMessage({ type: 'complete', result: { ...result, samples: buffer } }, [buffer]);
    }).catch((error) => {
      self.postMessage({ type: 'error', message: error?.message || String(error) });
    });
  };
}
