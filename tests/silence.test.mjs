import test from 'node:test';
import assert from 'node:assert/strict';
import { trimBoundarySilence } from '../silence.js';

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
  assert.strictEqual(internalResult.samples, internalGap);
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

test('silence trimming removes sample-accurate leading and trailing quiet boundaries', () => {
  const samples = new Float32Array(200);
  samples.fill(0.00001, 0, 40);
  samples.fill(0.5, 40, 160);
  samples.fill(0.00001, 160);
  const result = trimBoundarySilence(samples, 1000, { minimumSilenceMs: 20 });
  assert.equal(result.trimmedStartSamples, 40);
  assert.equal(result.trimmedEndSamples, 40);
  assert.equal(result.samples.length, 120);
});

test('a fully silent queued track can be removed without changing default silence handling', () => {
  const samples = new Float32Array(100);
  assert.equal(trimBoundarySilence(samples, 1000).samples.length, 100);
  assert.equal(trimBoundarySilence(samples, 1000, { removeAllSilence: true }).samples.length, 0);
});

test('silence trimming validates its sample rate and options', () => {
  assert.throws(() => trimBoundarySilence(new Float32Array([0]), 0), RangeError);
  assert.throws(() => trimBoundarySilence(new Float32Array([0]), 1000, { thresholdDb: 1 }), RangeError);
});
