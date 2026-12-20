# Audio level matching

## Target loudness

The target field is expressed in LUFS. Redacted Bot measures the finished encoded file after decoding it back to floating-point PCM. The displayed value is based on the exported file, not only the pre-encode master.

## Peak ceiling

The dBFS field is an upper peak limit. It is not a target the signal must reach. A peak ceiling can prevent the requested loudness from being reached; when the constraints conflict, the peak ceiling takes priority.

## Lossy codecs

Vorbis, MP3, AAC, and Opus can produce decoded samples whose peaks differ from the pre-encode signal. The export pipeline uses a small pre-encode margin and checks the decoded result.

## Meter differences

Different meters can use different gating, channel weighting, and true-peak conventions. Compare readings from the same meter implementation when exact numerical agreement matters.
