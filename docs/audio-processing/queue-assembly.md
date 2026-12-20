# Queue assembly

The selected-file list is the authoritative source order. Processing snapshots the list before decoding so the output cannot change order midway through an export.

Each source is decoded to mono 32-bit floating-point PCM at a common sample rate. The first successfully decoded source establishes the processing rate; subsequent sources are resampled to that rate during decoding. Eligible boundary silence is trimmed after decoding. The resulting sample buffers are copied consecutively into one output buffer.

The queue offers pointer dragging and explicit earlier/later controls. The explicit controls provide a reliable alternative for touchscreens, keyboard users and assistive technologies.
