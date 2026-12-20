# Waveform rendering

## Queue previews

Queue previews use decoded PCM rather than file-size estimates or synthetic shapes. The browser decoder is attempted first. If it cannot decode the source container or codec, the application falls back to the FFmpeg WebAssembly engine and extracts the first audio stream as mono floating-point PCM.

The waveform module divides the samples into time buckets. Each bucket stores its minimum and maximum values. For multichannel browser decoding, the envelope spans every channel so quiet or out-of-phase channels are not silently discarded.

## Export preview

The result waveform is calculated from the decoded encoded output. This ensures the displayed shape represents the file the user can actually download, including encoder delay, lossy encoding effects and the final sample count.

## Canvas rendering

The renderer scales the canvas to the displayed CSS dimensions and device pixel ratio. It aggregates source buckets into physical-pixel columns and draws the true signed range around the center line. Playback progress changes the color of the already-played region without changing the underlying waveform data.
