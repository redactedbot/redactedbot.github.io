/**
 * Deterministic waveform summary and static canvas renderer.
 *
 * The preview is generated from the decoded, encoded-export samples. Each
 * horizontal pixel covers its own time bucket and stores both the exact
 * maximum absolute sample (peak envelope) and the mean absolute sample
 * amplitude for that bucket. No audio is uploaded or re-encoded to make it.
 */

export function createWaveformSummary(samples, width = 1920) {
  if (!samples || !Number.isInteger(samples.length) || samples.length < 1) {
    throw new Error('Waveform rendering requires at least one decoded audio sample.');
  }
  if (!Number.isInteger(width) || width < 1 || width > 4096) {
    throw new Error('Waveform width must be an integer between 1 and 4096 pixels.');
  }

  const sampleCount = samples.length;
  const peak = new Float32Array(width);
  const average = new Float32Array(width);
  let maximumPeak = 0;

  for (let x = 0; x < width; x++) {
    const start = Math.min(sampleCount - 1, Math.floor((x * sampleCount) / width));
    const end = Math.min(sampleCount, Math.max(start + 1, Math.floor(((x + 1) * sampleCount) / width)));
    let bucketPeak = 0;
    let absoluteSum = 0;
    let count = 0;

    for (let index = start; index < end; index++) {
      const sample = Number(samples[index]);
      if (!Number.isFinite(sample)) {
        throw new Error('The decoded audio contains a non-finite sample and cannot be drawn.');
      }
      const magnitude = Math.abs(sample);
      bucketPeak = Math.max(bucketPeak, magnitude);
      absoluteSum += magnitude;
      count++;
    }

    peak[x] = bucketPeak;
    average[x] = count ? absoluteSum / count : 0;
    maximumPeak = Math.max(maximumPeak, bucketPeak);
  }

  return {
    peak,
    average,
    width,
    sampleCount,
    maximumPeak,
  };
}

function formatWaveformTime(seconds) {
  const safe = Math.max(0, Number.isFinite(seconds) ? seconds : 0);
  const minutes = Math.floor(safe / 60);
  const remainder = safe - minutes * 60;
  return minutes > 0
    ? `${minutes}:${String(Math.floor(remainder)).padStart(2, '0')}`
    : `${remainder.toFixed(1)}s`;
}

export function drawWaveform(canvas, summary, durationSeconds) {
  if (!canvas || typeof canvas.getContext !== 'function') {
    throw new Error('The waveform canvas is not available.');
  }
  if (!summary || !(summary.peak instanceof Float32Array)
      || !(summary.average instanceof Float32Array)
      || summary.peak.length !== summary.average.length
      || summary.peak.length !== summary.width
      || summary.width < 1) {
    throw new Error('The waveform summary is incomplete or invalid.');
  }

  const width = 1920;
  const height = 660;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('This browser could not create a 2D waveform canvas.');

  canvas.width = width;
  canvas.height = height;
  ctx.clearRect(0, 0, width, height);
  ctx.fillStyle = '#080811';
  ctx.fillRect(0, 0, width, height);

  const top = 76;
  const bottom = 76;
  const center = (top + height - bottom) / 2;
  const halfHeight = (height - top - bottom) / 2;
  const scale = summary.maximumPeak > 0 ? halfHeight * 0.92 / summary.maximumPeak : 0;

  ctx.font = '600 19px ui-sans-serif, system-ui, sans-serif';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#b8b9ff';
  ctx.fillText('PEAK ENVELOPE', 34, 35);
  ctx.fillStyle = '#8585ed';
  ctx.fillText('AVERAGE AMPLITUDE', 260, 35);

  // Time grid and level guide; these are visual references, not extra samples.
  ctx.lineWidth = 1;
  ctx.strokeStyle = 'rgba(135, 137, 220, 0.14)';
  for (let step = 0; step <= 8; step++) {
    const x = 34 + (width - 68) * step / 8;
    ctx.beginPath();
    ctx.moveTo(x, top);
    ctx.lineTo(x, height - bottom);
    ctx.stroke();
  }
  for (const fraction of [-1, -0.5, 0, 0.5, 1]) {
    const y = center + fraction * halfHeight;
    ctx.beginPath();
    ctx.moveTo(34, y);
    ctx.lineTo(width - 34, y);
    ctx.stroke();
  }
  ctx.strokeStyle = 'rgba(190, 191, 255, 0.34)';
  ctx.beginPath();
  ctx.moveTo(34, center);
  ctx.lineTo(width - 34, center);
  ctx.stroke();

  const last = summary.width - 1;
  const pointX = (index) => 34 + (width - 68) * (last ? index / last : 0);

  // Scope-inspired peak layer: every source sample contributes to exactly
  // one time bucket when the image has fewer columns than samples.
  ctx.beginPath();
  for (let index = 0; index < summary.width; index++) {
    const x = pointX(index);
    const y = center - summary.peak[index] * scale;
    if (index === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  for (let index = summary.width - 1; index >= 0; index--) {
    ctx.lineTo(pointX(index), center + summary.peak[index] * scale);
  }
  ctx.closePath();
  ctx.fillStyle = '#3232c8';
  ctx.fill();

  // Average-magnitude layer is overlaid separately, like Scope's second
  // showwavespic pass. It does not replace or smooth the peak measurements.
  ctx.beginPath();
  for (let index = 0; index < summary.width; index++) {
    const x = pointX(index);
    const y = center - summary.average[index] * scale;
    if (index === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  for (let index = summary.width - 1; index >= 0; index--) {
    ctx.lineTo(pointX(index), center + summary.average[index] * scale);
  }
  ctx.closePath();
  ctx.fillStyle = '#6464dc';
  ctx.fill();

  ctx.font = '500 16px ui-sans-serif, system-ui, sans-serif';
  ctx.textBaseline = 'top';
  ctx.fillStyle = 'rgba(211, 212, 255, 0.72)';
  for (let step = 0; step <= 8; step++) {
    const x = 34 + (width - 68) * step / 8;
    const label = formatWaveformTime(Math.max(0, durationSeconds || 0) * step / 8);
    const textWidth = ctx.measureText(label).width;
    ctx.fillText(label, Math.min(width - 34 - textWidth, Math.max(34, x - textWidth / 2)), height - bottom + 23);
  }

  return { width, height };
}
