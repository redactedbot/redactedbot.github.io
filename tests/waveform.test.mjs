import test from 'node:test';
import assert from 'node:assert/strict';
import { createWaveformPeaks, createWaveformPeaksFromChannels, WAVEFORM_MAX_BARS } from '../waveform.js';

test('waveform preserves signed minimum and maximum values in each time segment', () => {
  const samples = new Float32Array([-0.2, 0.7, -0.9, 0.1, 0.4, -0.5, 0.8, -0.1]);
  const actual = createWaveformPeaks(samples, 2);
  const expected = [-0.9, 0.7, -0.5, 0.8];
  actual.forEach((value, index) => assert.ok(Math.abs(value - expected[index]) < 1e-6));
});

test('waveform keeps individual samples when the requested resolution permits it', () => {
  const samples = new Float32Array([-1, -0.25, 0, 0.5, 1]);
  assert.deepEqual(
    Array.from(createWaveformPeaks(samples)),
    [-1, -1, -0.25, -0.25, 0, 0, 0.5, 0.5, 1, 1]
  );
});

test('waveform preserves floating-point headroom above full scale', () => {
  const samples = new Float32Array([-1.8, 0.4, 1.35, -0.2]);
  const actual = Array.from(createWaveformPeaks(samples, 2));
  const expected = [-1.8, 0.4, -0.2, 1.35];
  actual.forEach((value, index) => assert.ok(Math.abs(value - expected[index]) < 1e-6));
});

test('waveform handles empty input and non-finite samples safely', () => {
  assert.equal(createWaveformPeaks(new Float32Array()).length, 0);
  assert.equal(createWaveformPeaks(null).length, 0);
  const actual = createWaveformPeaks(new Float32Array([NaN, Infinity, -0.4, 0.6]), 2);
  const expected = [0, 0, -0.4, 0.6];
  actual.forEach((value, index) => assert.ok(Math.abs(value - expected[index]) < 1e-6));
});

test('waveform rejects an invalid resolution', () => {
  assert.throws(() => createWaveformPeaks(new Float32Array([1]), 0), RangeError);
});

test('multi-channel waveforms preserve the true signed envelope across every channel', () => {
  const channels = [
    new Float32Array([-0.8, -0.2, 0.1, 0.4]),
    new Float32Array([0.3, 0.9, -0.7, -0.1])
  ];
  const actual = Array.from(createWaveformPeaksFromChannels(channels, 2));
  const expected = [-0.8, 0.9, -0.7, 0.4];
  actual.forEach((value, index) => assert.ok(Math.abs(value - expected[index]) < 1e-6));
});

test('multi-channel waveform safely ignores invalid and empty channels', () => {
  assert.equal(createWaveformPeaksFromChannels([]).length, 0);
  assert.equal(createWaveformPeaksFromChannels([null, new Float32Array()]).length, 0);
  assert.throws(() => createWaveformPeaksFromChannels([new Float32Array([1])], 0), RangeError);
});

test('multi-channel waveform preserves floating-point headroom above full scale', () => {
  const channels = [new Float32Array([-1.7, 0.2]), new Float32Array([0.4, 1.4])];
  const actual = Array.from(createWaveformPeaksFromChannels(channels, 2));
  const expected = [-1.7, 0.4, 0.2, 1.4];
  actual.forEach((value, index) => assert.ok(Math.abs(value - expected[index]) < 1e-6));
});


test('long combined exports retain a high-resolution waveform and preserve their end samples', () => {
  assert.equal(WAVEFORM_MAX_BARS, 131072);
  const samples = new Float32Array(WAVEFORM_MAX_BARS + 1);
  samples[0] = -0.75;
  samples[samples.length - 1] = 0.95;
  const peaks = createWaveformPeaks(samples);
  assert.equal(peaks.length, WAVEFORM_MAX_BARS * 2);
  assert.equal(peaks[0], -0.75);
  assert.equal(peaks[1], -0.75);
  assert.equal(peaks[peaks.length - 2], 0);
  assert.ok(Math.abs(peaks[peaks.length - 1] - 0.95) < 1e-6);
});
