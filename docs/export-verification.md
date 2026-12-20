# Export verification

The application verifies the encoded result by decoding the exported media and measuring the resulting samples. This avoids reporting only the settings requested from the encoder.

## Measurements

- Integrated loudness uses the project's documented K-weighted mono measurement.
- Sample peak is measured from decoded samples.
- RMS and crest factor describe sample-level amplitude statistics.
- The configured peak limit takes priority over the requested loudness target.

## Important distinction

Sample peak is not true peak. Inter-sample reconstruction can exceed the highest stored sample value. The interface and documentation must not describe a sample-peak reading as a true-peak measurement.

## Verification result

A requested target may not be achievable when the peak ceiling is restrictive or the source is unsuitable. A failed target match should be reported honestly rather than silently changing the requested settings.
