# Deployment operations

## Before deployment

Run `npm run verify` and review the GitHub Actions result for the exact commit being deployed.

## GitHub Pages

The Pages workflow validates the repository before uploading the static root as a Pages artifact. The deploy job depends on successful validation.

## Vercel

Vercel serves the repository root and runs `npm run build`, which invokes the verification suite. Review `vercel.json` before changing output paths or response headers.

## After deployment

Open the public site, confirm the expected commit is live where deployment metadata is available, and smoke-test file selection, queue controls, and a short export. A green build alone does not prove runtime behavior in every browser.
