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
    waveform[bar * 2] = minimum;
    waveform[bar * 2 + 1] = maximum;
  }
  return waveform;
}
