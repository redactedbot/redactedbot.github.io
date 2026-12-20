# Performance and memory

Audio processing can require several full-size representations of the source: decoded samples, DSP buffers, encoded bytes, and decoded verification samples. Peak memory use can therefore be much larger than the original file size.

## Current safeguards

The application uses workers to keep expensive processing away from the main UI thread. The iPadOS path transfers buffers where possible, reduces analysis windows, and releases intermediate data after use.

## Practical limits

There is no universal maximum file duration that works on every device. Available memory, sample rate, channel count, browser implementation, and other open tabs all affect capacity.

## Performance changes

Benchmark with deterministic generated audio at multiple sample rates and durations. Record device and browser details. Avoid claiming that a change improves all devices based on a single desktop measurement.
