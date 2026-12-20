# Redacted Bot

A browser-based audio processor. Audio files are processed locally in your browser and are not uploaded to a server.

## Use

1. Open the site in a current browser.
2. Select an audio file or drag it into the file area.
3. Choose an export format and adjust the settings.
4. Select **Process audio**, then preview or download the result.

## Formats

Inputs: MP3, WAV, FLAC, OGG, M4A, AAC, WMA and Opus, depending on decoder support.

Outputs: OGG Vorbis, 32-bit float WAV, 24-bit FLAC, MP3, AAC/M4A and Opus.

## Run locally

Serve this folder over HTTP:

```bash
python -m http.server 8000
```

Then open http://localhost:8000.

## Notes

- Audio processing runs in the browser.
- The first use downloads the single-threaded FFmpeg WebAssembly core from jsDelivr.
- The original Python tool processes audio as mono; this version follows that behavior.
- The JavaScript DSP implementation follows the original processing flow but is not bit-identical to SciPy.
- Large files may exceed available memory on phones and tablets.
- The interface uses a crimson color scheme and a translucent glass-style treatment, with solid fallback behavior where blur effects are unavailable.

## Third-party software

This site uses `@ffmpeg/core` 0.12.10 from [ffmpeg.wasm](https://github.com/ffmpegwasm/ffmpeg.wasm). See the [FFmpeg licensing information](https://ffmpeg.org/legal.html).
