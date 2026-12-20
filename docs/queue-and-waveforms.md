# File queue and waveforms

The selected-file queue represents the order in which source audio is combined. Each queue waveform is generated from decoded audio samples and displays the minimum and maximum sample value in each time segment.

## Queue behavior

- Each supported file becomes one ordered queue item.
- Dragging a queue item changes the processing order.
- The up and down controls provide precise keyboard and touch alternatives.
- Removing an item excludes it from the combined export.
- The processing operation snapshots the current queue before decoding begins.

## Waveform behavior

Queue previews use the browser audio decoder when it supports the file. FFmpeg WebAssembly is used as a fallback for containers and codecs the browser cannot decode directly. Both paths create signed minimum/maximum sample envelopes, including all decoded channels where available.

The exported waveform is generated from the decoded encoded output, not estimated from the source or from the mastering settings. The renderer maps sample ranges to physical canvas pixels and highlights the played portion.

A waveform is an amplitude display. It is not a spectrogram, loudness meter, vocal detector, or frequency analyzer.

## Combined-track boundaries

When multiple files are combined, sustained near-silence is trimmed only at the edges that meet another track. The first file's beginning and final file's ending are preserved. Internal pauses and quiet sections are retained. The detector uses 10 ms RMS frames, a −60 dBFS threshold, and an 80 ms minimum boundary duration. Entirely quiet or very quiet files are not deleted.

The tracks are then placed directly next to each other in queue order. No artificial gap is inserted between them.
