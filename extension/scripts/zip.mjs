// Packages the extension for the Chrome Web Store: extension/dist/manasites-connect-<version>.zip.
// Only runtime files go in (no tests, scripts or README), and the dev "key" is stripped from the
// manifest because the Web Store assigns its own. This does NOT upload anything.
// Run: npm run extension:zip
import { readFileSync, mkdirSync, createWriteStream, existsSync, statSync, readdirSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import archiver from 'archiver';
import { checkManifest } from './manifest-rules.mjs';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const manifest = JSON.parse(readFileSync(path.join(root, 'manifest.json'), 'utf8'));

const problems = checkManifest(manifest);
if (problems.length) {
  console.error(`manifest.json is not ready to package:\n- ${problems.join('\n- ')}`);
  process.exit(1);
}

const RUNTIME = ['background.js', 'lib', 'content', 'popup', 'icons'];
const files = [];
const walk = (rel) => {
  const abs = path.join(root, rel);
  if (!existsSync(abs)) throw new Error(`missing ${rel}`);
  if (statSync(abs).isDirectory()) { for (const name of readdirSync(abs)) walk(path.join(rel, name)); return; }
  files.push(rel.split(path.sep).join('/'));
};
RUNTIME.forEach(walk);

const { key: _devKey, ...storeManifest } = manifest;
const outDir = path.join(root, 'dist');
mkdirSync(outDir, { recursive: true });
const outFile = path.join(outDir, `manasites-connect-${manifest.version}.zip`);

const output = createWriteStream(outFile);
const archive = archiver('zip', { zlib: { level: 9 } });
archive.on('error', (error) => { throw error; });
const done = new Promise((resolve) => output.on('close', resolve));
archive.pipe(output);
archive.append(`${JSON.stringify(storeManifest, null, 2)}\n`, { name: 'manifest.json' });
for (const rel of files) archive.file(path.join(root, rel), { name: rel });
await archive.finalize();
await done;
console.log(`Wrote ${path.relative(process.cwd(), outFile)} (${files.length + 1} files, ${archive.pointer()} bytes). Not uploaded.`);
