# Testing

## Automated checks

Run the complete local verification command:

```sh
npm run verify
```

It performs JavaScript syntax checks, runs the Node.js test suite, and audits required files and deployment configuration.

## What automated tests cover

- Loudness and sample-statistics calculations.
- Sample-rate selection for supported export formats.
- Tonal-correction calculations and guardrails.
- Media file classification.
- Waveform peak generation.
- Configuration values and project structure.
- Static application references and selected UI behavior.

## What automated tests do not prove

Node.js tests do not run a real browser, decode arbitrary media with FFmpeg WebAssembly, validate iOS memory behavior, or confirm that a touchscreen drag gesture works on physical hardware. Those behaviors require manual browser testing.

## Test discipline

Use deterministic generated signals for DSP tests. Include the sample rate, expected tolerance, and measurement method in assertions. Do not use real private recordings as committed fixtures.
