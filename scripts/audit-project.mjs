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
  'vercel.json',
  'docs/vercel-deployment.md',
  'assets/manifest.webmanifest',
  'config/export-formats.json',
  'config/level-targets.json',
  'docs/audio-levels.md',
  'docs/architecture.md',
  'docs/ios-compatibility.md',
  'tests/audio-math.test.mjs',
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

const deployment = JSON.parse(await (await import('node:fs/promises')).readFile(new URL('vercel.json', root), 'utf8'));
if (deployment.framework !== 'other' || deployment.outputDirectory !== '.' || deployment.buildCommand !== 'npm run build') {
  failed = true;
  process.stderr.write('INVALID  vercel.json deployment settings\n');
} else {
  process.stdout.write('VALID  vercel.json deployment settings\n');
}

for (const dir of ['assets', 'config', 'docs', 'locales', 'scripts', 'tests']) {
  const entries = await readdir(new URL(dir, root));
  process.stdout.write(`DIR  ${dir}/ (${entries.length} entries)\n`);
}

if (failed) process.exitCode = 1;
else process.stdout.write('Project audit passed.\n');
