# Boundary silence detection

Silence removal is applied only when more than one source file is being assembled. The beginning of the first track and the ending of the final track are preserved. Only the trailing edge of a track that precedes another track and the leading edge of a track that follows another track are eligible for trimming.

## Detection

The detector evaluates 10 ms frames using RMS amplitude. A frame is considered near-silent below −60 dBFS. At least 80 ms of consecutive boundary silence is required before trimming occurs.

This conservative rule avoids deleting short pauses, breaths, quiet internal passages, and entire low-level recordings. Silence between two tracks is removed from both adjoining boundaries, and the remaining PCM buffers are copied directly next to one another.

Internal silence is never scanned for removal. The application does not use aggressive silence compression or time stretching.
