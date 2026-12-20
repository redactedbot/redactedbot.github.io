# Audio level matching and verification

## Integrated loudness

Redacted Bot measures the decoded export, not just the pre-encode master. The mono meter follows the K-weighting and integrated-loudness procedure in **ITU-R BS.1770-5, Annex 1**:

- The official 48 kHz pre-filter coefficients are re-designed for the actual sample rate.
- Complete 400 ms blocks are measured with 75% overlap (a 100 ms hop).
- Blocks below -70 LKFS are excluded by the absolute gate.
- A second gate excludes blocks more than 10 LU below the absolute-gated loudness.
- The final value uses the -0.691 calibration constant and the mean energy of blocks that pass both gates.

Clips shorter than 400 ms use one partial measurement block as a practical fallback. This is deliberately disclosed because the recommendation defines complete 400 ms gating blocks.

## Sample-rate handling

The processor preserves the decoded source sample rate for WAV and FLAC. OGG/Vorbis also preserves the source rate up to 192 kHz; source rates above that limit are converted to 192 kHz, the upper rate stated by the Vorbis I specification. The raw PCM sample rate is passed explicitly to FFmpeg because raw PCM has no container header from which to read it.

Some encoders expose restricted input rates. MP3 uses a supported rate from the libmp3lame encoder list; AAC/M4A and Opus are mapped to a supported encoder rate. The nearest supported rate is selected only for those codec exceptions. The result panel reports the rate read back from the decoded export, so it shows the actual file rate rather than the requested or assumed rate.

## Peak ceiling

The peak field is a **sample-peak ceiling** expressed in dBFS. The accepted range is -30 to 0 dBFS; positive ceiling values are rejected. A ceiling is a maximum, not a target the signal must reach. When the requested loudness and peak ceiling conflict, the peak ceiling takes priority.

The export is decoded again and its sample peak is measured directly. The processor can perform up to eight encode/decode correction passes from the same uncompressed processed master. The final result is marked verified only when the measured loudness is within 0.05 LU of the target and the sample peak is within 0.02 dB of the selected ceiling.

A sample-peak measurement is not a true-peak measurement. Inter-sample peaks can exceed the highest stored sample, especially after lossy encoding. This site does not claim to certify a true-peak ceiling.

## Other level calculations

The decoded export is also checked for unweighted RMS level, crest factor, and DC offset. Crest factor is calculated as sample-peak level minus RMS level. DC offset is the absolute arithmetic mean of the decoded samples, expressed in dBFS. The output sample rate and duration are read from the decoded data rather than inferred from the processing settings. These provide additional signal diagnostics; they are not substitutes for integrated loudness or true-peak metering.

## Channel handling

The current mastering pipeline downmixes the selected audio stream to mono before processing and exports mono audio. Integrated loudness is therefore measured as a single channel with the standard mono channel weight of 1.0. Stereo imaging is not preserved by this version.

## Meter differences and limitations

LUFS is an estimate of programme loudness, not a guarantee of identical perceived loudness across different material, playback systems, or listening conditions. Different meters may use different channel layouts, gating choices, or true-peak methods. Compare readings using the same standard and channel configuration when precise agreement matters.


## Normative reference

Implementation reference: [ITU-R Recommendation BS.1770-5 (11/2023)](https://www.itu.int/dms_pubrec/itu-r/rec/bs/R-REC-BS.1770-5-202311-I%21%21PDF-E.pdf), especially Annex 1 for K-weighted integrated loudness and Annex 2 for true-peak measurement. The recommendation specifies 400 ms gating blocks with 75% overlap, excludes incomplete trailing blocks, and uses the -70 LKFS absolute gate followed by a relative gate 10 LU below the absolute-gated result. This application implements the mono integrated-loudness path; it does not implement the Annex 2 true-peak meter.
