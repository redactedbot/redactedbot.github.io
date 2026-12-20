# Architecture decisions

## Static hosting

The application is served from the repository root so it can be hosted without a frontend build framework. Vercel and GitHub Pages deployment workflows are kept separate from the browser processing runtime.

## Browser-side processing

Audio is processed in browser workers to avoid requiring users to upload private media to an application server. This choice trades server infrastructure for device memory and browser compatibility constraints.

## Decoded-export measurement

Measurements are performed on decoded output so the displayed results reflect the produced file rather than only pre-encode samples or requested encoder parameters.

## Explicit limitations

The current site does not provide durable background jobs after the browser tab closes. Such a feature would require a separately designed and secured backend.
