# Troubleshooting

## FFmpeg does not load

The FFmpeg WebAssembly core is fetched from a CDN at runtime. Check the network connection, browser content blockers, and whether the CDN is reachable. Reload the page after connectivity is restored.

## A file is rejected

Confirm the file is a supported audio or video container. Some files use a generic MIME type, so the filename extension is also considered. A supported extension does not guarantee that the media contents are valid.

## A video has no audio

The application extracts an audio stream from the selected video. A video without an audio stream cannot produce an audio export.

## Processing runs out of memory

Large files can exceed the memory available to a browser tab, particularly on mobile devices. Try a shorter source or a device with more available memory. Do not assume that a successful desktop test guarantees the same file will work on iPadOS.

## The waveform does not appear

Allow the browser to finish decoding the selected audio. If the media is unsupported or damaged, waveform generation may fail even when the filename looks valid.

## The output does not meet the target

The app measures the decoded export and prioritizes the peak ceiling over the requested loudness. A signal with a restrictive peak ceiling may not reach the requested integrated loudness. The displayed measurements describe sample peak, not true peak.
