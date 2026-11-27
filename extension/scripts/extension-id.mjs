// Prints the extension id Chrome will give the unpacked extension (derived from manifest "key").
// Run: node extension/scripts/extension-id.mjs
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { extensionIdFromKey } from './manifest-rules.mjs';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const manifest = JSON.parse(readFileSync(path.join(root, 'manifest.json'), 'utf8'));
if (!manifest.key) { console.error('manifest.json has no "key": Chrome will pick a random id per folder.'); process.exit(1); }
console.log(extensionIdFromKey(manifest.key));
