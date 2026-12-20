import { access, readdir } from 'node:fs/promises';

const root = new URL('../', import.meta.url);
const required = [
  'index.html',
  'styles.css',
  'app.js',
  'processor.js',
  'media-input.js',
  'ffmpeg-worker.js',
  'waveform.js',
  'silence.js',
  'vercel.json',
  'docs/vercel-deployment.md',
  'assets/manifest.webmanifest',
  'config/export-formats.json',
  'config/level-targets.json',
  'docs/audio-levels.md',
  'docs/architecture.md',
  'docs/index.md',
  'docs/testing.md',
  'docs/manual-test-plan.md',
  'docs/troubleshooting.md',
  'docs/file-support.md',
  'docs/queue-and-waveforms.md',
  'docs/audio-processing/index.md',
  'docs/audio-processing/waveform-rendering.md',
  'docs/audio-processing/boundary-silence.md',
  'docs/audio-processing/queue-assembly.md',
  'docs/known-limitations.md',
  'docs/ffmpeg-runtime.md',
  'docs/deployment-operations.md',
  'docs/quality-gates.md',
  'CONTRIBUTING.md',
  'SECURITY.md',
  'CHANGELOG.md',
  '.github/dependabot.yml',
  'docs/ios-compatibility.md',
  'tests/audio-math.test.mjs',
  'tests/silence.test.mjs',
  'tests/media-input.test.mjs',
  'tests/project.test.mjs'
];

let failed = false;
for (const relativePath of required) {
  try {
    await access(new URL(relativePath, root));
    process.stdout.write(`OK  ${relativePath}\n`);
  } catch {
    failed = true;
    process.stderr.write(`MISSING  ${relativePath}\n`);
  }
}

const html = await (await import('node:fs/promises')).readFile(new URL('index.html', root), 'utf8');
for (const asset of ['styles.css', 'app.js', 'assets/brand/redacted-bot-mark.svg', 'assets/manifest.webmanifest']) {
  if (!html.includes(asset)) {
    failed = true;
    process.stderr.write(`UNLINKED  ${asset}\n`);
  } else {
    process.stdout.write(`LINKED  ${asset}\n`);
  }
}

const documentationIndex = await (await import('node:fs/promises')).readFile(new URL('docs/index.md', root), 'utf8');
const documentationLinks = [...documentationIndex.matchAll(/\]\(([^)]+\.md)\)/g)].map((match) => match[1]);
for (const link of documentationLinks) {
  try {
    await access(new URL(link, new URL('docs/index.md', root)));
  } catch {
    failed = true;
    process.stderr.write(`BROKEN DOC LINK  docs/index.md -> ${link}\\n`);
  }
}

const deployment = JSON.parse(await (await import('node:fs/promises')).readFile(new URL('vercel.json', root), 'utf8'));
if (deployment.framework !== 'other' || deployment.outputDirectory !== '.' || deployment.buildCommand !== 'npm run build') {
  failed = true;
  process.stderr.write('INVALID  vercel.json deployment settings\n');
} else {
  process.stdout.write('VALID  vercel.json deployment settings\n');
}

for (const dir of ['assets', 'config', 'docs', 'docs/audio-processing', 'locales', 'scripts', 'tests']) {
  const entries = await readdir(new URL(dir, root));
  process.stdout.write(`DIR  ${dir}/ (${entries.length} entries)\n`);
}

if (failed) process.exitCode = 1;
else process.stdout.write('Project audit passed.\n');
