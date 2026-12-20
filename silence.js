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
    return {
      samples: options.removeAllSilence === true ? new Float32Array(0) : samples.slice(),
      trimmedStartSamples: options.removeAllSilence === true ? samples.length : 0,
      trimmedEndSamples: 0,
    };
  }

  const leadingFrames = firstActiveFrame;
  const trailingFrames = frameCount - lastActiveFrame - 1;
  let startSample = 0;
  let endSample = samples.length;
  if (options.trimStart !== false && leadingFrames >= minimumSilenceFrames) {
    startSample = firstActiveFrame * frameSize;
    const frameEnd = Math.min(samples.length, startSample + frameSize);
    while (startSample < frameEnd && Math.abs(samples[startSample]) < threshold) startSample++;
  }
  if (options.trimEnd !== false && trailingFrames >= minimumSilenceFrames) {
    endSample = Math.min(samples.length, (lastActiveFrame + 1) * frameSize);
    const frameStart = lastActiveFrame * frameSize;
    while (endSample > frameStart && Math.abs(samples[endSample - 1]) < threshold) endSample--;
  }
  const safeEnd = Math.max(startSample, endSample);
  return {
    samples: startSample === 0 && safeEnd === samples.length
      ? samples
      : samples.slice(startSample, safeEnd),
    trimmedStartSamples: startSample,
    trimmedEndSamples: samples.length - safeEnd
  };
}
