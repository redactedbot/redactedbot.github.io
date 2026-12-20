# FFmpeg runtime

The browser loads the FFmpeg WebAssembly core when media processing is needed. The worker wrapper is implemented in `ffmpeg-worker.js`.

## Runtime requirements

- A browser with Web Worker and WebAssembly support.
- A secure context or localhost environment for APIs that require it.
- Network access to the configured FFmpeg runtime CDN when the core is not cached.
- Enough memory for decoding, processing, encoding, and output verification.

## Operational notes

The static site and FFmpeg runtime are separate. Deploying a new website version does not create a server-side processing job or keep an existing browser job alive after the page is closed.

When changing the FFmpeg version or CDN location, verify core loading, worker loading, decoding, encoding, and cleanup in real browsers.
