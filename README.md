# Redacted Bot

A browser-based audio processor. The full website, assets, processing workers, format configuration, documentation, and tests are included in this project.

## Run locally

**Windows:** double-click `START-LOCAL.bat`.

**Any operating system with Node.js 22 or later:**

```sh
npm start
```

Then open **http://127.0.0.1:4173**.

Keep the terminal running while you use the website. Press `Ctrl+C` to stop the local server.

No npm packages need to be installed. The audio processor fetches its FFmpeg WebAssembly engine from a CDN when processing starts, so an internet connection is required for audio processing.

Do not open `index.html` directly as a file; use the local server.

## Verify the project

```sh
npm run verify
```

See [docs/local-run.md](docs/local-run.md) for detailed instructions and [docs/](docs/) for project documentation.
