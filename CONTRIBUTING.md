# Contributing

## Before making changes

Read [the architecture guide](docs/architecture.md), [development guide](docs/development.md), and [privacy and security notes](docs/privacy-and-security.md).

## Change process

1. Keep the application deployable as a static site from the repository root.
2. Keep audio decoding, processing, encoding, and verification behavior explicit.
3. Avoid adding analytics, remote upload endpoints, or new runtime dependencies without documenting the privacy and deployment impact.
4. Add or update automated tests for behavior changes.
5. Run `npm run verify` before opening a pull request.
6. Test browser-only behavior manually when a change affects file selection, audio playback, waveform rendering, workers, or exporting.

## Pull requests

Describe the user-visible change, implementation details, tests performed, and any browser/device limitations. Do not claim a browser test was run unless it was actually performed.
