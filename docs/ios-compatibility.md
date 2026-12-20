# iPad and mobile Safari compatibility

Redacted Bot runs its decoder and mastering stages locally in browser workers. Long audio files can create substantial temporary memory use: compressed source bytes, decoded PCM, DSP intermediates, encoded output, and verification buffers may coexist. Mobile Safari may terminate a WebContent process under memory pressure without first delivering a catchable JavaScript error.

The mobile path reduces peak memory use in several ways while preserving the source sample rate for formats that support it. Video uploads are demuxed to audio only; video frames are not decoded into images or included in the master.

- The FFmpeg read buffer is transferred to the DSP worker and viewed directly instead of being copied into another full-length PCM buffer.
- The original and decoded source files are removed from FFmpeg's virtual filesystem after decoding.
- DC removal modifies the worker-owned input samples in place.
- DSP stages release intermediate arrays as soon as they are no longer needed.
- The mobile path keeps the source sample rate for WAV and FLAC; OGG preserves it up to 192 kHz, and MP3, AAC/M4A and Opus use encoder-supported rates. Both bandwidth and mix-profile analysis use shorter eight-second windows on iPadOS.
- FFmpeg's temporary core object URLs are revoked after the WebAssembly core is loaded.
- iOS WebKit uses opaque crimson surfaces instead of multiple backdrop-filter compositing layers.

These adjustments are intended to make processing more reliable on iPads without imposing a blanket 44.1 kHz processing rate. They cannot make unlimited-length audio safe on every model: available memory also depends on other open apps, browser tabs, source duration, source sample rate, and available system memory. An especially long file may still exceed the device's available working memory.

## Preview volume on Apple devices

The exported file is not altered for Apple playback. When the user starts the in-page preview, the player uses a Web Audio gain node when the browser supports it, so the app's volume and mute controls can work on iOS Safari, where the media element volume property is not reliably settable. The initial gain is unity, so this does not intentionally change the export's loudness. The device's physical volume, connected output, and system audio settings still control the final sound.
