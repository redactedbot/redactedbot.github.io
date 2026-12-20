# Privacy and security

## Local processing

The application reads the selected file in the browser and processes it locally using Web Workers and FFmpeg WebAssembly. The application does not include an audio upload API.

## External dependency

The FFmpeg WebAssembly core is loaded from jsDelivr at runtime. An internet connection is needed to fetch the engine when it is not already cached by the browser.

## User guidance

Select only files you have permission to process. Avoid including private file names or personal information in public bug reports. Browser extensions and the device itself are outside the application's control.
