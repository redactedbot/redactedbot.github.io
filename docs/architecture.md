# Architecture

## Runtime layout

The public GitHub Pages entry point remains `index.html`. It loads `styles.css` and the browser application in `app.js`. Root-level runtime files stay in place to preserve static hosting without a build step.

## Main components

- `app.js` owns file selection, UI state, FFmpeg WebAssembly communication, format selection, export, and post-encode verification.
- `processor.js` runs the DSP pipeline in a Web Worker, measures decoded exports, and creates a source-waveform summary.
- `waveform.js` calculates peak and mean-absolute-amplitude buckets and renders the non-downloadable static canvas image.
- `ffmpeg-worker.js` hosts the FFmpeg WebAssembly core in a separate worker.
- `styles.css` contains the crimson Liquid Glass interface.
- `assets/` stores brand graphics, interface icons, and the web app manifest.
- `config/` stores machine-readable project and format reference data.
- `scripts/` and `tests/` provide repository maintenance and static checks.

## Data flow

1. A selected audio file is decoded locally by FFmpeg.
2. The DSP worker prepares the master, returns floating-point samples, and builds a 1920-column waveform summary from the decoded source audio.
3. FFmpeg encodes the selected output format.
4. Redacted Bot decodes the exported file and calculates BS.1770-5-style integrated mono loudness, sample peak, RMS level, and crest factor.
5. Up to eight correction passes start from the uncompressed processed master; the result is reported as verified only when the loudness and peak tolerances are satisfied.

The current processing path downmixes the selected audio stream to mono; stereo imaging is not preserved. The application flow does not include an audio upload endpoint.

## iPad and mobile Safari memory handling

iPadOS devices use a lower-memory path: input PCM is passed by transferable buffer instead of copied, DC removal happens in place, FFmpeg temporary input and decoded files are removed before DSP begins, and intermediate DSP arrays are released after their final use. High-rate processing is capped at 44.1 kHz (48 kHz for Opus) in this mode, and the bandwidth scan uses a shorter analysis window. The page also disables backdrop-filter compositing on iOS WebKit and uses solid crimson surfaces.

These changes reduce peak working memory; they do not guarantee that arbitrarily long or unusually large source files fit every iPad's available memory.
