import test from 'node:test';
import assert from 'node:assert/strict';
import { createWaveformSummary } from '../waveform.js';

test('waveform bins preserve the exact peak and mean absolute amplitude', () => {
  const samples = new Float32Array([0.1, -0.3, 0.5, -1]);
  const waveform = createWaveformSummary(samples, 2);

  assert.equal(waveform.width, 2);
  assert.equal(waveform.sampleCount, 4);
  assert.equal(waveform.maximumPeak, 1);
  assert.ok(Math.abs(waveform.peak[0] - 0.3) < 1e-7);
  assert.ok(Math.abs(waveform.average[0] - 0.2) < 1e-7);
  assert.equal(waveform.peak[1], 1);
  assert.equal(waveform.average[1], 0.75);
});

test('odd sample counts are fully included across time buckets', () => {
  const waveform = createWaveformSummary(new Float32Array([0.1, 0.2, 0.3, 0.4, -0.9]), 2);
  assert.equal(waveform.sampleCount, 5);
  assert.ok(Math.abs(waveform.peak[0] - 0.2) < 1e-7);
  assert.ok(Math.abs(waveform.peak[1] - 0.9) < 1e-7);
  assert.ok(Math.abs(waveform.average[1] - (0.3 + 0.4 + 0.9) / 3) < 1e-6);
});

test('narrow sources still produce a full-width waveform summary', () => {
  const waveform = createWaveformSummary(new Float32Array([-0.5, 0.25]), 8);
  assert.equal(waveform.peak.length, 8);
  assert.equal(waveform.average.length, 8);
  for (let i = 0; i < 4; i++) {
    assert.equal(waveform.peak[i], 0.5);
    assert.equal(waveform.average[i], 0.5);
  }
  for (let i = 4; i < 8; i++) {
    assert.equal(waveform.peak[i], 0.25);
    assert.equal(waveform.average[i], 0.25);
  }
});

test('each bucket average never exceeds its peak', () => {
  let seed = 0x51a7;
  const random = () => {
    seed = (1103515245 * seed + 12345) >>> 0;
    return seed / 0x100000000;
  };
  const samples = Float32Array.from({ length: 10003 }, () => (random() * 2 - 1) * 1.5);
  const waveform = createWaveformSummary(samples, 1920);
  for (let i = 0; i < waveform.width; i++) {
    assert.ok(waveform.average[i] <= waveform.peak[i] + 1e-7);
    assert.ok(waveform.peak[i] <= waveform.maximumPeak + 1e-7);
  }
});

test('empty samples, invalid widths, and non-finite samples are rejected', () => {
  assert.throws(() => createWaveformSummary(new Float32Array()), /at least one/);
  assert.throws(() => createWaveformSummary(new Float32Array([1]), 0), /width/);
  assert.throws(() => createWaveformSummary(new Float32Array([1]), 4097), /width/);
  assert.throws(() => createWaveformSummary(new Float32Array([1, Number.NaN]), 1), /non-finite/);
});
