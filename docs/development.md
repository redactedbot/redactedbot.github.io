# Development

## Requirements

- Node.js 22 or later is recommended for local checks.
- A current browser is needed to run the audio workflow.
- A network connection is needed to fetch the FFmpeg WebAssembly core.

## Local preview

Serve the repository root with a static HTTP server. Avoid opening `index.html` through a `file://` URL because browser module and worker security rules may block local file loading.

## Checks

Run:

```sh
npm run check
npm test
npm run audit
```

These checks validate JavaScript syntax, site references, DOM bindings, and the post-encode measurement path. They are static checks, not a substitute for exporting test audio in a browser.
