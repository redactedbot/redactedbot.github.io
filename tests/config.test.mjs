import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const root = new URL('../', import.meta.url);
const readJson = async (path) => JSON.parse(await readFile(new URL(path, root), 'utf8'));

test('application metadata identifies Redacted Bot', async () => {
  const app = await readJson('config/app.json');
  assert.equal(app.name, 'Redacted Bot');
  assert.equal(app.privacy.processingLocation, 'browser');
  assert.equal(app.privacy.uploadsRequired, false);
});

test('loudness configuration documents supported ranges', async () => {
  const levels = await readJson('config/level-targets.json');
  assert.equal(levels.lufs.min, -30);
  assert.equal(levels.lufs.max, 20);
  assert.equal(levels.peak.max, 0);
  assert.equal(levels.verification.maximumCorrectionPasses, 8);
  assert.equal(levels.verification.method, 'ITU-R BS.1770-5 Annex 1 K-weighted integrated loudness for the mono export');
  assert.equal(levels.verification.blockDurationMs, 400);
  assert.equal(levels.verification.blockOverlapPercent, 75);
  assert.equal(levels.verification.absoluteGateLufs, -70);
  assert.equal(levels.verification.relativeGateLu, -10);
  assert.equal(levels.verification.peakLimitHasPriority, true);
});


test('export format configuration documents source sample-rate policy and codec exceptions', async () => {
  const formats = await readJson('config/export-formats.json');
  assert.equal(formats.sampleRatePolicy.default, 'preserve-source-rate-with-codec-limits');
  assert.equal(formats.sampleRatePolicy.encoderExceptions.ogg, 'maximum-192000-Hz');
  assert.equal(formats.sampleRatePolicy.encoderExceptions['roblox-flac'], 'fixed-48000-Hz');
  assert.equal(formats.sampleRatePolicy.encoderExceptions.mp3, 'nearest-supported-rate');
  assert.equal(formats.sampleRatePolicy.encoderExceptions.m4a, 'nearest-supported-aac-rate');
  assert.equal(formats.sampleRatePolicy.encoderExceptions.opus, 'nearest-supported-opus-rate');
  assert.equal(formats.sampleRatePolicy.reportedValue, 'decoded-export-sample-rate');
  assert.equal(formats['roblox-flac'].lossless, true);
  assert.equal(formats['roblox-flac'].sampleRateHz, 48000);
  assert.equal(formats['roblox-flac'].channels, 1);
  assert.equal(formats['roblox-flac'].quality.min, 0);
  assert.equal(formats['roblox-flac'].quality.max, 12);
  assert.equal(formats['roblox-flac'].quality.default, 12);
  assert.equal(formats['roblox-flac'].quality.affectsAudioQuality, false);
});

test('English locale includes the primary UI labels', async () => {
  const locale = await readJson('locales/en-US.json');
  assert.equal(locale.appName, 'Redacted Bot');
  assert.ok(locale.chooseFile.length > 0);
  assert.ok(locale.errors.measurementFailed.length > 0);
});


test('Vorbis quality exposes exactly Q0 through Q10', async () => {
  const formats = await readJson('config/export-formats.json');
  const ogg = formats.ogg.quality;
  assert.equal(ogg.min, 0);
  assert.equal(ogg.max, 10);
  assert.equal(ogg.default, 6);
  assert.deepEqual(ogg.values, Array.from({ length: 11 }, (_, quality) => quality));
});
