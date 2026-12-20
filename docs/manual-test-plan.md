# Manual browser test plan

Run these checks after changing the user interface, worker communication, media selection, or export pipeline.

## File selection

- Select one supported audio file.
- Select multiple audio files in one action.
- Add another file after the first selection.
- Remove one selected file without removing the others.
- Try a file with an unsupported extension and MIME type.
- Try a video with an audio stream and a video without an audio stream.

## Queue ordering

- Reorder at least three files using the visible drag handle.
- Confirm the displayed order changes before processing.
- Remove a file after reordering.
- Repeat using touch input on iPad or iPhone.
- Confirm the combined output follows the displayed queue order.

## Processing and export

- Process a short audio file.
- Process a longer audio file within the device's available memory.
- Export each supported format.
- Confirm the result can be decoded and played.
- Confirm reported measurements are from the decoded export.
- Interrupt processing by navigating away and confirm the interface does not claim a completed export.

## Responsive and accessibility checks

- Test a narrow mobile viewport and a desktop viewport.
- Navigate file controls using a keyboard.
- Confirm focus remains visible.
- Check labels and status messages with a screen reader.
- Verify that controls remain usable at increased text size.

Record browser version, operating system, file format, and the result of each check. Do not record private media content.
