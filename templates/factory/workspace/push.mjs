// Push theme files to a Shopify theme via REST Assets API.
// Mints a fresh token, auto-discovers layout/sections/snippets/templates/assets/config,
// PUTs each with 429 backoff. Env: THEME_ID (default = dev from qa/state/theme.json),
// ONLY=a,b (substring filter — push only edited files; never bulk-push blindly).
import { readFileSync, readdirSync, existsSync, statSync } from 'node:fs';
import { mint, client, ROOT, pushRank, takeStoreLock } from './qa/lib.mjs';

const state = JSON.parse(readFileSync(`${ROOT}/qa/state/theme.json`, 'utf8'));
const THEME_ID = process.env.THEME_ID || state.dev_theme_id;
const ONLY = (process.env.ONLY || '').split(',').map((s) => s.trim()).filter(Boolean);

const { token, host } = await mint();
const c = client(token, host);

// ---- guard (2026-12-13, store safety audit): never write to the store's LIVE theme ----
// After the owner publishes the build's theme, its id is the live theme's id. Every push asks Shopify
// for the theme's role first and stops on the live one, whatever THEME_ID says.
if (!THEME_ID) { console.error('REFUSED: no theme id (qa/state/theme.json has no dev_theme_id). Nothing was pushed.'); process.exit(3); }
{
  const r = await c.rest(`themes/${THEME_ID}.json`);
  if (!r.ok) { console.error(`REFUSED: could not read theme ${THEME_ID} (HTTP ${r.status}). Nothing was pushed.`); process.exit(3); }
  const theme = (await r.json()).theme;
  if (theme?.role === 'main') {
    console.error(`REFUSED: theme ${THEME_ID} ("${theme.name}") is the store's LIVE theme. Manasites never writes to the live theme. Nothing was pushed. Stop here and write qa/reports/BLOCKED.md: "This build's theme is live now; press Rebuild for a new draft theme."`);
    process.exit(3);
  }
}

function walk(dir, prefix) {
  if (!existsSync(dir)) return [];
  const out = [];
  for (const f of readdirSync(dir)) {
    const full = `${dir}/${f}`;
    if (statSync(full).isDirectory()) continue;
    out.push({ key: `${prefix}/${f}`, path: full });
  }
  return out;
}

let assets = [
  ...walk(`${ROOT}/layout`, 'layout'),
  ...walk(`${ROOT}/sections`, 'sections'),
  ...walk(`${ROOT}/snippets`, 'snippets'),
  ...walk(`${ROOT}/templates`, 'templates'),
  ...walk(`${ROOT}/assets`, 'assets'),
  ...walk(`${ROOT}/config`, 'config'),
];
if (existsSync(`${ROOT}/templates/customers`)) assets.push(...walk(`${ROOT}/templates/customers`, 'templates/customers'));

if (ONLY.length) assets = assets.filter((a) => ONLY.some((o) => a.key.includes(o)));

// Upload order: what a file names must exist first (see pushRank in qa/lib.mjs).
assets.sort((a, b) => pushRank(a.key) - pushRank(b.key) || a.key.localeCompare(b.key));

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// One upload at a time per store (G6, takeStoreLock in qa/lib.mjs): pages built side by side take turns.
const releaseLock = await takeStoreLock(ROOT);
if (!releaseLock) {
  console.error('REFUSED: another upload to this store has not finished for 20 minutes. Nothing was pushed. Run this push again in a few minutes.');
  process.exit(4);
}
for (const signal of ['SIGINT', 'SIGTERM']) process.on(signal, () => { releaseLock(); process.exit(130); });

console.log(`pushing ${assets.length} asset(s) to theme ${THEME_ID} on ${host}`);
let ok = 0, fail = 0;
const failures = [];

// Font and image files go up as base64 `attachment`: read as text they arrive broken (2026-12-02,
// the theme's own font files from qa/fonts.mjs).
const BINARY = /\.(woff2?|ttf|otf|eot|png|jpe?g|gif|webp|avif|ico)$/i;

async function putAsset(a) {
  const asset = BINARY.test(a.key)
    ? { key: a.key, attachment: readFileSync(a.path).toString('base64') }
    : { key: a.key, value: readFileSync(a.path, 'utf8') };
  for (let attempt = 0; attempt < 6; attempt++) {
    const r = await c.rest(`themes/${THEME_ID}/assets.json`, {
      method: 'PUT', body: JSON.stringify({ asset }),
    });
    if (r.ok) return { ok: true };
    if (r.status === 429) { await sleep(600 * (attempt + 1)); continue; }
    return { ok: false, msg: `${a.key} -> HTTP ${r.status} ${(await r.text()).slice(0, 200)}` };
  }
  return { ok: false, msg: `${a.key} -> 429 after retries` };
}

// concurrency 2 to respect the 2 req/s Assets API limit, with pacing. A batch never mixes two
// ranks, so a section group never goes up at the same moment as the section it names.
const CONC = 2;
for (let i = 0; i < assets.length;) {
  const rank = pushRank(assets[i].key);
  let end = i + 1;
  while (end < assets.length && end - i < CONC && pushRank(assets[end].key) === rank) end++;
  const batch = assets.slice(i, end);
  i = end;
  const res = await Promise.all(batch.map(putAsset));
  for (const rr of res) { if (rr.ok) ok++; else { fail++; failures.push(rr.msg); } }
  await sleep(350);
}
releaseLock();
console.log(`done: ${ok} ok, ${fail} failed`);
if (failures.length) { console.log('\nFAILURES:'); failures.forEach((f) => console.log('  ' + f)); process.exit(1); }
