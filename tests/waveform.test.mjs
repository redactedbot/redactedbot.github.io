import test from 'node:test';
import assert from 'node:assert/strict';
import { createWaveformPeaks, createWaveformPeaksFromChannels, trimBoundarySilence } from '../waveform.js';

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
  assert.deepEqual(Array.from(createWaveformPeaksFromChannels(channels, 2)), [-0.8, 0.9, -0.7, 0.4]);
});

test('multi-channel waveform safely ignores invalid and empty channels', () => {
  assert.equal(createWaveformPeaksFromChannels([]).length, 0);
  assert.equal(createWaveformPeaksFromChannels([null, new Float32Array()]).length, 0);
  assert.throws(() => createWaveformPeaksFromChannels([new Float32Array([1])], 0), RangeError);
});

test('silence trimming removes only sustained leading and trailing silence', () => {
  const samples = new Float32Array(300);
  samples.fill(0.5, 100, 200);
  const result = trimBoundarySilence(samples, 1000);
  assert.equal(result.trimmedStartSamples, 100);
  assert.equal(result.trimmedEndSamples, 100);
  assert.equal(result.samples.length, 100);
  assert.ok(result.samples.every((sample) => sample === 0.5));
});

test('silence trimming preserves short gaps and silence inside programme audio', () => {
  const shortBoundary = new Float32Array(150);
  shortBoundary.fill(0.5, 10, 140);
  const shortResult = trimBoundarySilence(shortBoundary, 1000);
  assert.equal(shortResult.trimmedStartSamples, 0);
  assert.equal(shortResult.trimmedEndSamples, 0);

  const internalGap = new Float32Array(300);
  internalGap.fill(0.5, 0, 100);
  internalGap.fill(0.5, 200, 300);
  const internalResult = trimBoundarySilence(internalGap, 1000);
  assert.equal(internalResult.samples.length, 300);
});

test('silence trimming can preserve the outer start and end of the combined programme', () => {
  const samples = new Float32Array(300);
  samples.fill(0.5, 100, 200);
  const firstPart = trimBoundarySilence(samples, 1000, { trimStart: false, trimEnd: true });
  const lastPart = trimBoundarySilence(samples, 1000, { trimStart: true, trimEnd: false });
  assert.equal(firstPart.trimmedStartSamples, 0);
  assert.equal(firstPart.trimmedEndSamples, 100);
  assert.equal(lastPart.trimmedStartSamples, 100);
  assert.equal(lastPart.trimmedEndSamples, 0);
});

test('silence trimming does not destroy quiet or fully silent source material', () => {
  const quiet = new Float32Array(300).fill(0.0001);
  const quietResult = trimBoundarySilence(quiet, 1000);
  assert.equal(quietResult.samples.length, quiet.length);
  const silent = new Float32Array(300);
  const silentResult = trimBoundarySilence(silent, 1000);
  assert.equal(silentResult.samples.length, silent.length);
});

test('silence trimming validates its sample rate and options', () => {
  assert.throws(() => trimBoundarySilence(new Float32Array([0]), 0), RangeError);
  assert.throws(() => trimBoundarySilence(new Float32Array([0]), 1000, { thresholdDb: 1 }), RangeError);
});
