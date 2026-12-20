import test from 'node:test';
import assert from 'node:assert/strict';
import { createStaticServer } from '../scripts/serve.mjs';

test('local server serves the website, assets, and workers over localhost', async () => {
  const server = createStaticServer();
  await new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(0, '127.0.0.1', resolve);
  });

  const address = server.address();
  const baseUrl = `http://127.0.0.1:${address.port}`;

  try {
    const page = await fetch(baseUrl);
    assert.equal(page.status, 200);
    assert.match(page.headers.get('content-type') || '', /^text\/html/);
    assert.match(await page.text(), /Redacted Bot/);

    const script = await fetch(`${baseUrl}/app.js`);
    assert.equal(script.status, 200);
    assert.match(script.headers.get('content-type') || '', /^text\/javascript/);

    const worker = await fetch(`${baseUrl}/ffmpeg-worker.js`);
    assert.equal(worker.status, 200);
    assert.match(worker.headers.get('content-type') || '', /^text\/javascript/);

    const asset = await fetch(`${baseUrl}/assets/brand/redacted-bot-mark.svg`);
    assert.equal(asset.status, 200);
    assert.match(asset.headers.get('content-type') || '', /^image\/svg\+xml/);

    const missing = await fetch(`${baseUrl}/not-a-real-file`);
    assert.equal(missing.status, 404);

    const traversal = await fetch(`${baseUrl}/%2e%2e%2fpackage.json`);
    assert.equal(traversal.status, 403);

    const post = await fetch(baseUrl, { method: 'POST' });
    assert.equal(post.status, 405);
    assert.equal(post.headers.get('allow'), 'GET, HEAD');
  } finally {
    await new Promise((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
  }
});
