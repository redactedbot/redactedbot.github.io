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
  assert.equal(levels.verification.maximumCorrectionPasses, 4);
  assert.equal(levels.verification.peakLimitHasPriority, true);
});

test('English locale includes the primary UI labels', async () => {
  const locale = await readJson('locales/en-US.json');
  assert.equal(locale.appName, 'Redacted Bot');
  assert.ok(locale.chooseFile.length > 0);
  assert.ok(locale.errors.measurementFailed.length > 0);
});
