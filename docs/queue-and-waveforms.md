# File queue and waveforms

The selected-file queue represents the order in which source audio is combined. The displayed waveform is a visual summary of decoded sample peaks, not a spectrogram or a loudness meter.

## Expected behavior

- Adding a supported file places it in the queue.
- Each queue entry represents one source file.
- Reordering changes the processing order.
- Removing an entry excludes it from the combined output.
- The combined export uses the queue order captured when processing begins.

## Waveform interpretation

Each bar represents a time segment. The upper and lower edges represent the maximum and minimum sample values in that segment. This preserves positive and negative peaks and is more informative than drawing only average amplitude.

## Limitations

Waveform previews require decoding and memory. They do not identify vocals, instruments, musical notes, or frequency content. A waveform that looks visually large does not necessarily sound louder.
