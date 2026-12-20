# Deployment

GitHub Pages serves the repository root from the `main` branch. Keep `index.html`, `styles.css`, `app.js`, `processor.js`, and `ffmpeg-worker.js` at the repository root unless the entry-point references are updated with them.

The `.nojekyll` marker is retained so GitHub Pages does not apply Jekyll processing to the site files.

The deployment workflow runs the full verification suite before publishing the site. A separate quality-check workflow also runs the same checks on pushes and pull requests targeting `main`.
