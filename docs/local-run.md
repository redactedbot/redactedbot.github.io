# Run Redacted Bot locally

## Included in the ZIP

The ZIP contains the complete repository snapshot, including the website entry page, JavaScript processing code, CSS, images and icons, audio format configuration, locales, FFmpeg worker wrapper, DSP worker, documentation, automated tests, and the local server launcher. The ZIP does not include Git history.

## Windows quick start

1. Extract the ZIP into a normal folder, such as `Documents\Redacted Bot`.
2. Install Node.js 22 or later from [nodejs.org](https://nodejs.org/).
3. Double-click `START-LOCAL.bat`.
4. A terminal opens and starts the local web server. Your browser opens `http://127.0.0.1:4173`.
5. Leave the terminal open while using Redacted Bot. Press `Ctrl+C` in that terminal to stop it.

If Windows says that `npm` or `node` cannot be found after installation, close and reopen the terminal or restart Windows so the updated PATH is loaded.

## macOS, Linux, or manual Windows start

Open a terminal in the extracted project folder and run:

```sh
npm start
```

Open [http://127.0.0.1:4173](http://127.0.0.1:4173). Stop the server with `Ctrl+C`.

The server listens only on the local computer (127.0.0.1), does not upload selected media to a server, and has no third-party npm runtime dependencies.

## Audio-processing network requirement

The website itself is served locally. When audio processing starts, the browser downloads the FFmpeg WebAssembly core from the configured CDN. An internet connection is required for that first engine download (and when the browser has not cached the engine). Your selected audio files are processed in the browser.

## Run the checks

With Node.js 22 or later installed, run:

```sh
npm run verify
```

This checks JavaScript syntax, automated tests, and repository consistency.

## Troubleshooting

- **The page does not open:** check that the terminal says the server is listening at `http://127.0.0.1:4173`. Use the exact address printed there.
- **Port 4173 is already in use:** start with another port, for example `PORT=4174 npm start` in macOS/Linux, or `set PORT=4174 && npm start` in Command Prompt. Then open `http://127.0.0.1:4174`.
- **FFmpeg fails to load:** check your internet connection and whether a browser extension or network filter is blocking the CDN.
- **Do not use file://:** module imports and workers must be served through the local HTTP server.
