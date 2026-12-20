import { createReadStream } from 'node:fs';
import { realpath, stat } from 'node:fs/promises';
import { createServer } from 'node:http';
import { extname, relative, resolve, sep, isAbsolute, dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { pipeline } from 'node:stream/promises';

const PROJECT_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');

const MIME_TYPES = new Map([
  ['.html', 'text/html; charset=utf-8'],
  ['.js', 'text/javascript; charset=utf-8'],
  ['.mjs', 'text/javascript; charset=utf-8'],
  ['.css', 'text/css; charset=utf-8'],
  ['.json', 'application/json; charset=utf-8'],
  ['.webmanifest', 'application/manifest+json; charset=utf-8'],
  ['.svg', 'image/svg+xml'],
  ['.png', 'image/png'],
  ['.jpg', 'image/jpeg'],
  ['.jpeg', 'image/jpeg'],
  ['.ico', 'image/x-icon'],
  ['.wasm', 'application/wasm'],
  ['.txt', 'text/plain; charset=utf-8'],
  ['.xml', 'application/xml; charset=utf-8']
]);

function sendText(response, statusCode, message, extraHeaders = {}) {
  response.writeHead(statusCode, {
    'Content-Type': 'text/plain; charset=utf-8',
    'Content-Length': Buffer.byteLength(message),
    'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff',
    ...extraHeaders
  });
  response.end(message);
}

function isInsideDirectory(parent, child) {
  const rel = relative(parent, child);
  return rel === '' || (rel !== '..' && !rel.startsWith('..' + sep) && !isAbsolute(rel));
}

export function createStaticServer(rootDirectory = PROJECT_ROOT) {
  const root = resolve(rootDirectory);
  const rootPromise = realpath(root);

  return createServer(async (request, response) => {
    try {
      if (request.method !== 'GET' && request.method !== 'HEAD') {
        sendText(response, 405, 'Method not allowed', { Allow: 'GET, HEAD' });
        return;
      }

      let pathname;
      try {
        pathname = decodeURIComponent(new URL(request.url || '/', 'http://127.0.0.1').pathname);
      } catch {
        sendText(response, 400, 'Invalid request path');
        return;
      }
      if (pathname.includes('\0')) {
        sendText(response, 400, 'Invalid request path');
        return;
      }

      const candidate = resolve(root, '.' + pathname);
      if (!isInsideDirectory(root, candidate)) {
        sendText(response, 403, 'Forbidden');
        return;
      }

      let fileInfo;
      let filePath = candidate;
      try {
        fileInfo = await stat(filePath);
        if (fileInfo.isDirectory()) {
          filePath = join(filePath, 'index.html');
          fileInfo = await stat(filePath);
        }
        if (!fileInfo.isFile()) {
          sendText(response, 404, 'Not found');
          return;
        }
      } catch (error) {
        if (error?.code === 'ENOENT' || error?.code === 'ENOTDIR') {
          sendText(response, 404, 'Not found');
        } else if (error?.code === 'EACCES' || error?.code === 'EPERM') {
          sendText(response, 403, 'Forbidden');
        } else {
          sendText(response, 500, 'Unable to read file');
        }
        return;
      }

      const rootReal = await rootPromise;
      const fileReal = await realpath(filePath);
      if (!isInsideDirectory(rootReal, fileReal)) {
        sendText(response, 403, 'Forbidden');
        return;
      }

      const contentType = MIME_TYPES.get(extname(fileReal).toLowerCase()) || 'application/octet-stream';
      response.writeHead(200, {
        'Content-Type': contentType,
        'Content-Length': fileInfo.size,
        'Cache-Control': 'no-store',
        'X-Content-Type-Options': 'nosniff',
        'Referrer-Policy': 'strict-origin-when-cross-origin'
      });

      if (request.method === 'HEAD') {
        response.end();
        return;
      }

      await pipeline(createReadStream(fileReal), response);
    } catch (error) {
      if (!response.headersSent) sendText(response, 500, 'Local server error');
      else response.destroy(error);
    }
  });
}

async function main() {
  const nodeMajor = Number(process.versions.node.split('.')[0]);
  if (!Number.isInteger(nodeMajor) || nodeMajor < 22) {
    throw new Error('Redacted Bot local server requires Node.js 22 or later.');
  }

  const port = process.env.PORT ? Number(process.env.PORT) : 4173;
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error('PORT must be a valid TCP port between 1 and 65535.');
  }

  const server = createStaticServer();
  server.on('error', (error) => {
    if (error?.code === 'EADDRINUSE') {
      console.error('Port ' + port + ' is already in use. Try setting PORT to another port.');
    } else {
      console.error(error);
    }
    process.exitCode = 1;
  });
  server.listen(port, '127.0.0.1', () => {
    console.log('');
    console.log('Redacted Bot is running locally.');
    console.log('Open http://127.0.0.1:' + port);
    console.log('Keep this terminal open. Press Ctrl+C to stop the server.');
    console.log('');
  });
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().catch((error) => {
    console.error(error.message || error);
    process.exitCode = 1;
  });
}
