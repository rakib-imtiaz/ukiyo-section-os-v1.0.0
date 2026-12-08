// Copies the React site's web fonts into the theme (decision I4, 2026-12-02). Both test themes of
// 2026-12-01/02 fell back to a system serif because the build never carried the site's font link over.
//
// What it does (plain file and network reads, no AI):
//   1. finds hosted web-font stylesheets (fonts.googleapis.com) in react_files: index.html <link>s and
//      CSS @import rules;
//   2. reads each stylesheet and downloads the latin and latin-ext woff2 files into assets/;
//   3. writes assets/<prefix>-fonts.css.liquid: @font-face rules that load the files from the theme
//      itself (asset_url), so the shop makes no request to a third-party font host;
//   4. writes qa/state/fonts.json: { families, css, files }, for the theme setup step.
// It never links the hosted stylesheet in the theme (privacy). Fonts from a licensed service (for
// example Adobe Fonts) are only listed under "notCopied": they need the customer's own licence.
//
// Usage: node qa/fonts.mjs        (prints a one-line summary; safe to run again)
import { readFileSync, writeFileSync, mkdirSync, existsSync, readdirSync, statSync } from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { ROOT, project } from './lib.mjs';

const MAX_TOTAL_BYTES = 2_000_000;
const SUBSETS = new Set(['latin', 'latin-ext']);
// A current desktop Chrome: the stylesheet service sends woff2 only to browsers that read it.
const BROWSER_UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Safari/537.36';

/** Files of the React source to read for font links (never node_modules or build output). */
function sourceFiles(dir, out = [], depth = 0) {
  if (!existsSync(dir) || depth > 8) return out;
  for (const name of readdirSync(dir)) {
    if (['node_modules', 'dist', 'build', '.git', '.next'].includes(name)) continue;
    const full = path.join(dir, name);
    const info = statSync(full);
    if (info.isDirectory()) sourceFiles(full, out, depth + 1);
    else if (/\.(html|css|scss|tsx?|jsx?)$/i.test(name) && info.size < 2_000_000) out.push(full);
  }
  return out;
}

/** Hosted font stylesheet URLs found in the given texts (deduplicated, &amp; decoded). */
export function findFontStylesheets(texts) {
  const urls = new Set();
  for (const text of texts) {
    for (const match of text.matchAll(/https:\/\/fonts\.googleapis\.com\/css2?\?[^"'\s)<>]+/g)) urls.add(match[0].replace(/&amp;/g, '&'));
  }
  return [...urls];
}

/** Licensed font services that must not be copied into a theme. */
export function findLicensedFontLinks(texts) {
  const urls = new Set();
  for (const text of texts) for (const match of text.matchAll(/https:\/\/(?:use\.typekit\.net|p\.typekit\.net|fonts\.adobe\.com|cloud\.typography\.com|fast\.fonts\.net)\/[^"'\s)<>]+/g)) urls.add(match[0]);
  return [...urls];
}

/** The @font-face rules of a stylesheet, with the subset from the comment before each rule. */
export function parseFontFaces(css) {
  const faces = [];
  const pattern = /(?:\/\*\s*([a-z-]+)\s*\*\/\s*)?@font-face\s*\{([^}]*)\}/g;
  for (const match of css.matchAll(pattern)) {
    const body = match[2];
    const get = (prop) => (body.match(new RegExp(`${prop}\\s*:\\s*([^;]+);`, 'i')) || [])[1]?.trim() ?? null;
    const src = (body.match(/url\(([^)]+)\)\s*format\(['"]?woff2['"]?\)/i) || [])[1]?.replace(/['"]/g, '') ?? null;
    if (!src) continue;
    faces.push({
      subset: match[1] || 'latin',
      family: (get('font-family') || '').replace(/['"]/g, ''),
      style: get('font-style') || 'normal',
      weight: get('font-weight') || '400',
      unicodeRange: get('unicode-range'),
      src,
    });
  }
  return faces;
}

const slug = (text) => text.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

async function main() {
  let prefix = 'mns';
  try { prefix = project().prefix || prefix; } catch { /* no job.json / site info: default prefix */ }
  const texts = sourceFiles(path.join(ROOT, 'react_files')).map((file) => readFileSync(file, 'utf8'));
  const stylesheets = findFontStylesheets(texts);
  const notCopied = findLicensedFontLinks(texts);
  const statePath = path.join(ROOT, 'qa', 'state', 'fonts.json');
  mkdirSync(path.dirname(statePath), { recursive: true });
  if (!stylesheets.length) {
    writeFileSync(statePath, JSON.stringify({ families: [], css: null, files: [], notCopied }, null, 2));
    console.log(`fonts: no hosted web fonts found in react_files${notCopied.length ? ` (${notCopied.length} licensed font link(s) not copied)` : ''}`);
    return;
  }
  const faces = [];
  for (const url of stylesheets) {
    const response = await fetch(url, { headers: { 'User-Agent': BROWSER_UA } });
    if (!response.ok) { console.log(`fonts: could not read ${url} (HTTP ${response.status})`); continue; }
    faces.push(...parseFontFaces(await response.text()).filter((face) => SUBSETS.has(face.subset)));
  }
  mkdirSync(path.join(ROOT, 'assets'), { recursive: true });
  const fileFor = new Map();   // remote url -> asset name (a variable font serves all weights from one file)
  let total = 0;
  for (const face of faces) {
    if (fileFor.has(face.src)) continue;
    const name = `${prefix}-font-${slug(face.family)}-${face.style === 'italic' ? 'italic-' : ''}${face.subset}-${createHash('sha1').update(face.src).digest('hex').slice(0, 6)}.woff2`;
    const response = await fetch(face.src, { headers: { 'User-Agent': BROWSER_UA } });
    if (!response.ok) { console.log(`fonts: could not download ${face.family} (${face.subset}): HTTP ${response.status}`); continue; }
    const data = Buffer.from(await response.arrayBuffer());
    if (total + data.length > MAX_TOTAL_BYTES) { console.log(`fonts: stopped at ${Math.round(total / 1024)} KB (limit ${MAX_TOTAL_BYTES / 1000} KB)`); break; }
    total += data.length;
    writeFileSync(path.join(ROOT, 'assets', name), data);
    fileFor.set(face.src, name);
  }
  const rules = faces.filter((face) => fileFor.has(face.src)).map((face) => [
    '@font-face {',
    `  font-family: '${face.family}';`,
    `  font-style: ${face.style};`,
    `  font-weight: ${face.weight};`,
    '  font-display: swap;',
    `  src: url({{ '${fileFor.get(face.src)}' | asset_url }}) format('woff2');`,
    ...(face.unicodeRange ? [`  unicode-range: ${face.unicodeRange};`] : []),
    '}',
  ].join('\n'));
  const cssName = `${prefix}-fonts.css.liquid`;
  writeFileSync(path.join(ROOT, 'assets', cssName), `/* The website's own fonts, served from the theme (qa/fonts.mjs). */\n${rules.join('\n')}\n`);
  const families = [...new Set(faces.filter((face) => fileFor.has(face.src)).map((face) => face.family))];
  const files = [...new Set(fileFor.values())].map((name) => `assets/${name}`);
  const uploaded = await uploadToDraft([`assets/${cssName}`, ...files]);
  writeFileSync(statePath, JSON.stringify({ families, css: `assets/${cssName}`, stylesheetTag: `{{ '${prefix}-fonts.css' | asset_url | stylesheet_tag }}`, files, uploaded, notCopied }, null, 2));
  console.log(`fonts: ${families.join(', ') || 'none'} — ${files.length} file(s), ${Math.round(total / 1024)} KB; ${uploaded ? 'uploaded to the draft theme' : `not uploaded yet: ONLY=assets/${cssName},${files.join(',')} node push.mjs`}`);
}

/**
 * Uploads the font files and their stylesheet to the draft theme itself, as binary where needed, so
 * it never depends on which push.mjs a workspace has (an older one sends every file as text, which
 * breaks a font file). Skipped when there is no draft theme yet or FONTS_NO_UPLOAD=1 (tests).
 */
async function uploadToDraft(keys) {
  if (process.env.FONTS_NO_UPLOAD === '1') return false;
  const statePath = path.join(ROOT, 'qa', 'state', 'theme.json');
  if (!existsSync(statePath)) return false;
  const themeId = JSON.parse(readFileSync(statePath, 'utf8')).dev_theme_id;
  if (!themeId) return false;
  const { mint, client } = await import('./lib.mjs');
  const { token, host } = await mint();
  const c = client(token, host);
  for (const key of keys) {
    const data = readFileSync(path.join(ROOT, key));
    const asset = key.endsWith('.woff2') ? { key, attachment: data.toString('base64') } : { key, value: data.toString('utf8') };
    let ok = false;
    for (let attempt = 0; attempt < 6 && !ok; attempt++) {
      const response = await c.rest(`themes/${themeId}/assets.json`, { method: 'PUT', body: JSON.stringify({ asset }) });
      if (response.ok) { ok = true; break; }
      if (response.status !== 429) { console.log(`fonts: upload of ${key} refused (HTTP ${response.status})`); return false; }
      await new Promise((resolve) => setTimeout(resolve, 600 * (attempt + 1)));
    }
    if (!ok) return false;
    await new Promise((resolve) => setTimeout(resolve, 350));
  }
  return true;
}

if (process.argv[1] && path.resolve(process.argv[1]) === path.resolve(import.meta.filename)) {
  main().catch((error) => { console.log(`fonts: failed (${error.message}); the theme keeps its fallback fonts`); process.exit(0); });
}
