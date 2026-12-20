# Development

## Requirements

- Node.js 22 or later is recommended for local checks.
- A current browser is needed to run the audio workflow.
- A network connection is needed to fetch the FFmpeg WebAssembly core.

## Local preview

The repository includes a small dependency-free local HTTP server.

1. Install Node.js 22 or later.
2. Open a terminal in the extracted repository folder.
3. Run `npm start`.
4. Open `http://127.0.0.1:4173` in a current browser.

On Windows, double-click `START-LOCAL.bat` to start the server in a separate terminal and open the local website. Keep that terminal open while using the site. Press `Ctrl+C` in the terminal to stop the server.

Do not open `index.html` through a `file://` URL. The app uses ES modules and browser workers, which require an HTTP origin. The FFmpeg WebAssembly core is downloaded from its CDN when audio processing starts, so internet access is still needed for that component.

## Checks

Run:

```sh
npm run check
npm test
npm run audit
```

These checks validate JavaScript syntax, site references, DOM bindings, and the post-encode measurement path. They are static checks, not a substitute for exporting test audio in a browser.
