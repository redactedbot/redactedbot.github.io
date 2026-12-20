# Architecture

## Runtime layout

The public GitHub Pages entry point remains `index.html`. It loads `styles.css` and the browser application in `app.js`. Root-level runtime files stay in place to preserve static hosting without a build step.

## Main components

- `app.js` owns audio/video file selection, UI state, FFmpeg WebAssembly communication, format selection, export, and post-encode verification.
- `media-input.js` classifies supported audio and video files before they enter the FFmpeg pipeline.
- `processor.js` runs the DSP pipeline in a Web Worker and measures decoded exports.
- The result player draws a compact waveform from the decoded exported samples and highlights playback progress.
- `ffmpeg-worker.js` hosts the FFmpeg WebAssembly core in a separate worker.
- `styles.css` contains the responsive dark-crimson interface.
- `assets/` stores brand graphics, interface icons, and the web app manifest.
- `config/` stores machine-readable project and format reference data.
- `scripts/` and `tests/` provide repository maintenance and static checks.

## Data flow

1. A selected audio file is decoded locally by FFmpeg, or a video file is demuxed and its first audio stream is decoded by FFmpeg. Video frames are not rendered or included in the output.
2. The DSP worker measures the aggregate tonal profile and applies conservative, content-aware low- and high-shelf cuts when bass or treble is excessive. The correction is capped at 2.4 dB in the low end and 2.0 dB in the high end, with extra protection for transient-heavy highs; the central vocal-presence range is largely preserved. The worker then prepares the master and returns floating-point samples.
3. FFmpeg encodes the selected output format.
4. Redacted Bot decodes the exported file and calculates BS.1770-5-style integrated mono loudness, sample peak, RMS level, and crest factor.
5. Up to eight correction passes start from the uncompressed processed master; the result is reported as verified only when the loudness and peak tolerances are satisfied.

The current processing path extracts the first audio stream from a selected video, then downmixes the selected audio stream to mono; stereo imaging is not preserved. Automatic tonal EQ analyzes this combined mono mix and cannot identify or independently equalize vocal and instrumental stems. It therefore makes restrained mix-wide corrections and keeps the central presence band largely intact rather than claiming to repair each source separately. The application flow does not include an audio upload endpoint.

## iPad and mobile Safari memory handling

iPadOS devices use a lower-memory path: input PCM is passed by transferable buffer instead of copied, DC removal happens in place, FFmpeg temporary input and decoded files are removed before DSP begins, and intermediate DSP arrays are released after their final use. Bandwidth and mix-profile analysis use shorter eight-second windows on iPadOS. Processing keeps the source rate for WAV and FLAC, while OGG is limited to 192 kHz by the Vorbis specification; MP3, AAC/M4A and Opus use rates supported by their encoders. The page uses solid crimson surfaces without backdrop-filter compositing.

These changes reduce peak working memory; they do not guarantee that arbitrarily long or unusually large source files fit every iPad's available memory.
