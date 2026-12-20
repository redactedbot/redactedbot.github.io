import test from 'node:test';
import assert from 'node:assert/strict';
import { createWaveformPeaks } from '../waveform.js';

test('waveform preserves signed minimum and maximum values in each time segment', () => {
  const samples = new Float32Array([-0.2, 0.7, -0.9, 0.1, 0.4, -0.5, 0.8, -0.1]);
  assert.deepEqual(
    Array.from(createWaveformPeaks(samples, 2)),
    [-0.9, 0.7, -0.5, 0.8]
  );
});

test('waveform keeps individual samples when the requested resolution permits it', () => {
  const samples = new Float32Array([-1, -0.25, 0, 0.5, 1]);
  assert.deepEqual(
    Array.from(createWaveformPeaks(samples)),
    [-1, -1, -0.25, -0.25, 0, 0, 0.5, 0.5, 1, 1]
  );
});

test('waveform handles empty input and non-finite samples safely', () => {
  assert.equal(createWaveformPeaks(new Float32Array()).length, 0);
  assert.equal(createWaveformPeaks(null).length, 0);
  assert.deepEqual(
    Array.from(createWaveformPeaks(new Float32Array([NaN, Infinity, -0.4, 0.6]), 2)),
    [0, 0, -0.4, 0.6]
  );
});

test('waveform rejects an invalid resolution', () => {
  assert.throws(() => createWaveformPeaks(new Float32Array([1]), 0), RangeError);
});
