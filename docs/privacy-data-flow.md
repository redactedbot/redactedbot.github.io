# Privacy and data flow

## Current application flow

1. The user selects media through the browser file picker.
2. The browser reads the selected file.
3. FFmpeg WebAssembly and processing workers handle media locally.
4. The browser creates the exported file for the user.

The project documentation describes no application audio-upload endpoint. The FFmpeg engine is downloaded from a third-party CDN, so the browser makes a network request to obtain that dependency.

## Changes requiring review

Before adding telemetry, analytics, cloud processing, remote storage, account features, or error-reporting uploads, document:

- Which data is transmitted.
- The destination and service provider.
- The purpose and retention period.
- Whether the feature is optional.
- How users can avoid or disable the transfer.

Do not state that an application is completely offline or makes no network requests while it downloads runtime dependencies.
