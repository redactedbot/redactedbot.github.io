# Audio format reference

The available encoder settings are documented in [config/export-formats.json](../config/export-formats.json).

| Format | Encoder | Notes |
| --- | --- | --- |
| OGG | libvorbis | Quality scale from 0 through 10; sample rate is limited to 192 kHz. |
| WAV | pcm_f32le | Uncompressed 32-bit floating-point PCM. |
| FLAC | flac | Lossless compression; configured for 24-bit output. |
| MP3 | libmp3lame | Configured for 320 kbps output. |
| M4A | AAC | Configurable bitrate. |
| Opus | libopus | Configurable bitrate. |

Encoder support and valid sample rates depend on the selected codec. The application chooses a supported output rate and verifies the decoded export rather than assuming the requested settings were applied exactly.
