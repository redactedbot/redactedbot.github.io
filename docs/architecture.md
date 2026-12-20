# Architecture

## Runtime layout

The public GitHub Pages entry point remains `index.html`. It loads `styles.css` and the browser application in `app.js`. Root-level runtime files stay in place to preserve static hosting without a build step.

## Main components

- `app.js` owns file selection, UI state, FFmpeg WebAssembly communication, format selection, export, and post-encode verification.
- `processor.js` runs the DSP pipeline in a Web Worker and measures decoded exports.
- `ffmpeg-worker.js` hosts the FFmpeg WebAssembly core in a separate worker.
- `styles.css` contains the crimson Liquid Glass interface.
- `assets/` stores brand graphics, interface icons, and the web app manifest.
- `config/` stores machine-readable project and format reference data.
- `scripts/` and `tests/` provide repository maintenance and static checks.

## Data flow

1. A selected audio file is decoded locally by FFmpeg.
2. The DSP worker prepares the master and returns floating-point samples.
3. FFmpeg encodes the selected output format.
4. Redacted Bot decodes the exported file and measures the decoded signal.
5. If needed, a correction pass starts from the uncompressed processed master and exports again.

The application flow does not include an audio upload endpoint.
