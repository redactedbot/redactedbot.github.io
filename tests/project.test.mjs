import test from 'node:test';
import assert from 'node:assert/strict';
import { access, readFile } from 'node:fs/promises';

const root = new URL('../', import.meta.url);
const read = (path) => readFile(new URL(path, root), 'utf8');

test('GitHub Pages entry point and runtime files exist', async () => {
  for (const path of ['index.html', 'styles.css', 'app.js', 'processor.js', 'ffmpeg-worker.js', '.nojekyll', 'tests/audio-math.test.mjs']) {
    await assert.doesNotReject(access(new URL(path, root)), path);
  }
});

test('index links to the correct runtime and brand assets', async () => {
  const html = await read('index.html');
  for (const path of ['styles.css', 'app.js', 'assets/brand/redacted-bot-mark.svg', 'assets/manifest.webmanifest']) {
    assert.ok(html.includes(path), `index.html should reference ${path}`);
    await assert.doesNotReject(access(new URL(path, root)), path);
  }
});

test('application DOM lookups are backed by HTML IDs', async () => {
  const [html, app] = await Promise.all([read('index.html'), read('app.js')]);
  const htmlIds = new Set([...html.matchAll(/\bid="([^"]+)"/g)].map((match) => match[1]));
  const lookups = [...app.matchAll(/\$\('([^']+)'\)/g)].map((match) => match[1]);
  const missing = [...new Set(lookups)].filter((id) => !htmlIds.has(id));
  assert.deepEqual(missing, []);
});

test('encoded exports are measured after decoding', async () => {
  const app = await read('app.js');
  const processor = await read('processor.js');
  assert.match(app, /async function measureEncodedOutput/);
  assert.match(app, /Verifying exported levels/);
  assert.match(app, /const maxLevelPasses = 8/);
  assert.match(app, /Targets verified/);
  assert.match(app, /waitForMeasurement\(/);
  assert.match(app, /const captureSampleRate/);
  const measurementStart = app.indexOf('async function measureEncodedOutput');
  const measurementEnd = app.indexOf('\nfunction outputConfig', measurementStart);
  const measurementFunction = app.slice(measurementStart, measurementEnd);
  assert.ok(measurementFunction.includes(String.raw`Audio:.*?\b(\d{4,6})\s*Hz\b`));
  assert.ok(!measurementFunction.includes("'-ar'"));
  assert.match(app, /return \{ \.\.\.metrics, sampleRate: decodedSampleRate, durationSeconds: samples\.length \/ decodedSampleRate/);
  assert.match(app, /sampleRate: decodedSampleRate/);
  assert.match(app, /durationSeconds: samples.length \/ decodedSampleRate/);
  assert.match(app, /finalMetrics.sampleRate.toLocaleString\(\)/);
  assert.match(processor, /type === 'measure'/);
  assert.match(processor, /measuredLufs: measureLufs\(samples, sampleRate\)/);
  assert.match(processor, /\.{3}measureSampleStats\(samples\)/);
  assert.match(processor, /BS1770_PRE_FILTER/);
  assert.match(processor, /relativeGate = .* - 10/);
});

test('format reference contains all supported export formats', async () => {
  const formats = JSON.parse(await read('config/export-formats.json'));
  assert.deepEqual(Object.keys(formats).sort(), ['flac', 'm4a', 'mp3', 'ogg', 'opus', 'wav']);
  assert.equal(formats.ogg.quality.default, 6);
  assert.equal(formats.wav.bitDepth, 32);
});
