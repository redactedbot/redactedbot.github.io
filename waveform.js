export function createWaveformPeaks(samples, maximumBars = 32768) {
  if (!(samples instanceof Float32Array) || samples.length === 0) return new Float32Array(0);
  if (!Number.isInteger(maximumBars) || maximumBars < 1) {
    throw new RangeError('maximumBars must be a positive integer.');
  }

  const barCount = Math.min(maximumBars, samples.length);
  const waveform = new Float32Array(barCount * 2);
  for (let bar = 0; bar < barCount; bar++) {
    const start = Math.floor(bar * samples.length / barCount);
    const end = Math.max(start + 1, Math.floor((bar + 1) * samples.length / barCount));
    let minimum = Infinity;
    let maximum = -Infinity;
    for (let index = start; index < end; index++) {
      const sample = samples[index];
      if (!Number.isFinite(sample)) continue;
      minimum = Math.min(minimum, sample);
      maximum = Math.max(maximum, sample);
    }
    if (!Number.isFinite(minimum) || !Number.isFinite(maximum)) {
      minimum = 0;
      maximum = 0;
    }
    waveform[bar * 2] = Math.max(-1, Math.min(1, minimum));
    waveform[bar * 2 + 1] = Math.max(-1, Math.min(1, maximum));
  }
  return waveform;
}

export function createWaveformPeaksFromChannels(channels, maximumBars = 1200) {
  if (!Array.isArray(channels) || channels.length === 0) return new Float32Array(0);
  const validChannels = channels.filter((channel) => channel instanceof Float32Array && channel.length > 0);
  if (!validChannels.length) return new Float32Array(0);
  const sampleCount = Math.min(...validChannels.map((channel) => channel.length));
  if (!Number.isInteger(maximumBars) || maximumBars < 1) {
    throw new RangeError('maximumBars must be a positive integer.');
  }
  const barCount = Math.min(maximumBars, sampleCount);
  const waveform = new Float32Array(barCount * 2);
  for (let bar = 0; bar < barCount; bar++) {
    const start = Math.floor(bar * sampleCount / barCount);
    const end = Math.max(start + 1, Math.floor((bar + 1) * sampleCount / barCount));
    let minimum = Infinity;
    let maximum = -Infinity;
    for (const channel of validChannels) {
      for (let index = start; index < Math.min(end, channel.length); index++) {
        const sample = channel[index];
        if (!Number.isFinite(sample)) continue;
        minimum = Math.min(minimum, sample);
        maximum = Math.max(maximum, sample);
      }
    }
    if (!Number.isFinite(minimum) || !Number.isFinite(maximum)) {
      minimum = 0;
      maximum = 0;
    }
    waveform[bar * 2] = Math.max(-1, Math.min(1, minimum));
    waveform[bar * 2 + 1] = Math.max(-1, Math.min(1, maximum));
  }
  return waveform;
}

export function trimBoundarySilence(samples, sampleRate, options = {}) {
  if (!(samples instanceof Float32Array)) throw new TypeError('samples must be a Float32Array.');
  if (!Number.isFinite(sampleRate) || sampleRate <= 0) throw new RangeError('sampleRate must be positive.');
  const thresholdDb = Number.isFinite(options.thresholdDb) ? options.thresholdDb : -60;
  const minimumSilenceMs = Number.isFinite(options.minimumSilenceMs) ? options.minimumSilenceMs : 80;
  const frameMs = Number.isFinite(options.frameMs) ? options.frameMs : 10;
  if (thresholdDb > 0 || thresholdDb < -120 || minimumSilenceMs < 0 || frameMs <= 0) {
    throw new RangeError('Silence detection options are outside their supported ranges.');
  }
  if (!samples.length) {
    return { samples: samples.slice(), trimmedStartSamples: 0, trimmedEndSamples: 0 };
  }

  const frameSize = Math.max(1, Math.round(sampleRate * frameMs / 1000));
  const frameCount = Math.ceil(samples.length / frameSize);
  const threshold = 10 ** (thresholdDb / 20);
  const minimumSilenceFrames = Math.ceil(minimumSilenceMs / frameMs);
  let firstActiveFrame = -1;
  let lastActiveFrame = -1;

  for (let frame = 0; frame < frameCount; frame++) {
    const start = frame * frameSize;
    const end = Math.min(samples.length, start + frameSize);
    let sumSquares = 0;
    let count = 0;
    for (let index = start; index < end; index++) {
      const sample = Number.isFinite(samples[index]) ? samples[index] : 0;
      sumSquares += sample * sample;
      count++;
    }
    const rms = count ? Math.sqrt(sumSquares / count) : 0;
    if (rms >= threshold) {
      if (firstActiveFrame < 0) firstActiveFrame = frame;
      lastActiveFrame = frame;
    }
  }

  if (firstActiveFrame < 0) {
    return { samples: samples.slice(), trimmedStartSamples: 0, trimmedEndSamples: 0 };
  }

  const leadingFrames = firstActiveFrame;
  const trailingFrames = frameCount - lastActiveFrame - 1;
  const startSample = options.trimStart !== false && leadingFrames >= minimumSilenceFrames
    ? firstActiveFrame * frameSize : 0;
  const endSample = options.trimEnd !== false && trailingFrames >= minimumSilenceFrames
    ? Math.min(samples.length, (lastActiveFrame + 1) * frameSize) : samples.length;
  const safeEnd = Math.max(startSample, endSample);
  return {
    samples: samples.slice(startSample, safeEnd),
    trimmedStartSamples: startSample,
    trimmedEndSamples: samples.length - safeEnd
  };
}
