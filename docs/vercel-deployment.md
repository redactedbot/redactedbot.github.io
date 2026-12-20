# Vercel deployment

## Current deployment state

The repository is configured for a static Vercel deployment. The existing audio editor remains browser-based: FFmpeg WebAssembly decodes and encodes files in the browser, while `processor.js` runs the mastering and measurement stages in a browser worker.

This deployment configuration does not move audio processing to Vercel and does not make a job survive a closed tab. The separate persistent background-processing service is a later integration step. Do not advertise tab-independent processing as available until that worker, its storage, and the frontend job-status flow have been implemented and tested.

## Deploy the current website

1. Sign in to Vercel and open the dashboard: https://vercel.com/dashboard.
2. Choose **Add New…** and then **Project**.
3. Connect the GitHub account that owns `redactedbot/redactedbot.github.io`, if it is not already connected.
4. Import the `redactedbot.github.io` repository.
5. Configure the project:
   - Project name: `redacted-bot` (or another available name).
   - Framework Preset: **Other**.
   - Root Directory: `./` (the repository root).
   - Build Command: use the value from `vercel.json`, `npm run build`.
   - Output Directory: `.` (the repository root).
   - Install Command: leave the default; the project currently has no runtime npm dependencies.
6. Deploy the project.
7. Open the generated `*.vercel.app` URL and verify:
   - The page loads without missing CSS, JavaScript, icons, or manifest files.
   - Audio and video files can be selected.
   - Export settings remain interactive.
   - A short test file can be processed and exported.
   - The exported file plays and downloads, and the waveform appears.
   - The browser console and Vercel deployment logs contain no new errors.
8. Push a harmless documentation change to the `main` branch and confirm Vercel creates a new production deployment automatically.

## Keep GitHub Pages as a fallback until Vercel is verified

Do not disable GitHub Pages before the Vercel production URL passes the checks above. Once the Vercel deployment is confirmed:

1. Open the GitHub repository.
2. Go to **Settings → Pages**.
3. Check which publishing source is selected.
4. If GitHub Actions is still publishing Pages, disable that Pages deployment workflow or change the Pages publishing source so it no longer competes with Vercel.
5. Keep the Git repository itself. Vercel uses it as the source for automatic deployments.

## Optional custom domain

1. In Vercel, open the project and go to **Settings → Domains**.
2. Add a domain you own.
3. Follow the exact DNS records Vercel displays at your domain registrar.
4. Wait for Vercel to verify the records and issue HTTPS.
5. Test the custom domain on desktop and mobile before sharing it.

Do not copy DNS values from another project; use the values shown for this Vercel project.

## Next phase: persistent background processing

The current frontend must not be switched to a remote-processing mode until all of the following exist and pass tests:

- A background worker that runs the same mastering and export-verification pipeline as the current app.
- An upload path that does not route large audio files through a time-limited Vercel Function.
- Durable storage for input files, output files, and job records.
- Authenticated job creation and per-job access control.
- Progress, completion, cancellation, expiration, and failure states.
- A frontend that can reconnect to a job after reload, tab closure, or switching devices.
- File-size, duration, concurrency, and retention limits to protect the service.
- Integration tests comparing server output metrics with the current browser pipeline.

Until this phase is complete, processing still happens locally in the browser. Vercel hosting alone cannot keep a browser worker running after the page is closed.
