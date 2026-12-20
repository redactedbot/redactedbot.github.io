# iPad and mobile Safari compatibility

Redacted Bot runs its decoder and mastering stages locally in browser workers. Long audio files can create substantial temporary memory use: compressed source bytes, decoded PCM, DSP intermediates, encoded output, and verification buffers may coexist. Mobile Safari may terminate a WebContent process under memory pressure without first delivering a catchable JavaScript error.

The mobile path reduces peak memory use in several ways:

- The FFmpeg read buffer is transferred to the DSP worker and viewed directly instead of being copied into another full-length PCM buffer.
- The original and decoded source files are removed from FFmpeg's virtual filesystem after decoding.
- DC removal modifies the worker-owned input samples in place.
- DSP stages release intermediate arrays as soon as they are no longer needed.
- The mobile DSP rate is capped at 44.1 kHz (48 kHz for Opus), and bandwidth analysis uses a shorter window.
- FFmpeg's temporary core object URLs are revoked after the WebAssembly core is loaded.
- iOS WebKit uses opaque crimson surfaces instead of multiple backdrop-filter compositing layers.

These adjustments are intended to make processing more reliable on iPads. They cannot make unlimited-length audio safe on every model: available memory also depends on other open apps, browser tabs, source duration, source sample rate, and available system memory. An especially long file may still exceed the device's available working memory.
