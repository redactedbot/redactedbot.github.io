# Static waveform preview

Redacted Bot renders a static 1920 × 660 canvas preview in the result panel. The visual is inspired by the two-layer peak/average `showwavespic` treatment used by [Scope's analyze command](https://github.com/typicaalusername/scope/blob/main/commands/utility/analyze.js); this implementation calculates its own buckets and draws them with Canvas.

## Source and calculations

The waveform is created from the decoded source audio after the same mono downmix used by the mastering pipeline, before EQ, dynamics, loudness matching, or resampling. It therefore describes the selected source rather than the mastered output.

The image has 1920 horizontal time buckets. For each bucket, the processor calculates:

- **Peak envelope:** the maximum absolute sample value in that bucket.
- **Average amplitude:** the arithmetic mean of the absolute sample values in that bucket.

The dark blue layer represents the peak envelope. The violet layer represents average absolute amplitude. Both are mirrored around the center line to form a waveform-style image. The time labels span the decoded source duration.

When there are at least 1920 samples, every source sample belongs to one time bucket, and no bucket peak is interpolated or invented. When there are fewer samples than image columns, the nearest source sample is repeated across the corresponding columns to keep the image continuous.

## Display and privacy

The preview is rendered into an on-page canvas. The application does not create a separate PNG file or provide a waveform download link or button. The waveform is calculated locally in the browser and is not uploaded.

A finite-width image is a time-bucket visualization, not a one-pixel-per-sample recording. For exact sample-level inspection, the original audio data is required; the preview is designed to show the full-track peak and average shape at a glance.
