// Shared helpers for every workspace script: project identity, credentials,
// token mint (OAuth client_credentials), REST + GraphQL clients.
// Path-agnostic: ROOT is derived from this file's location (qa/lib.mjs -> project root).
import { readFileSync, existsSync, mkdirSync, rmSync, statSync, utimesSync, writeFileSync } from 'node:fs';
import path from 'node:path';

export const ROOT = path.resolve(import.meta.dirname, '..');
export const API_VER = '2025-01';

/** Project identity: URLs from TARGET_SITE_INFO.txt merged with job.json (prefix, names, flags). */
export function project() {
  const info = readFileSync(path.join(ROOT, 'TARGET_SITE_INFO.txt'), 'utf8');
  const urls = info.match(/https?:\/\/[^\s"']+/gi) || [];
  const reactUrl = urls.find((u) => !/myshopify\.com/i.test(u)) || null;
  const storeUrl = urls.find((u) => /myshopify\.com/i.test(u)) || null;
  let job = {};
  const jobPath = path.join(ROOT, 'job.json');
  if (existsSync(jobPath)) job = JSON.parse(readFileSync(jobPath, 'utf8'));
  return { root: ROOT, reactUrl, storeUrl, ...job };
}

/** Resolve the *.myshopify.com login host from TARGET_SITE_INFO.txt. */
export function loginHost() {
  const { storeUrl } = project();
  const match = (storeUrl || '').match(/([a-z0-9-]+\.myshopify\.com)/i);
  if (!match) throw new Error('TARGET_SITE_INFO.txt: no *.myshopify.com URL found');
  return match[1];
}

/**
 * Fallback ONLY: Client ID + Secret straight from API.txt, for fully-manual/standalone use with
 * no factory app running. In factory mode the Secret is NOT on disk — `mint()` uses the app's
 * localhost-only mint endpoint instead, so this is never reached.
 */
export function creds() {
  const lines = readFileSync(path.join(ROOT, 'API.txt'), 'utf8').split(/\r?\n/).map((s) => s.trim()).filter(Boolean);
  const id = lines.map((l) => l.replace(/^client\s*id\s*:?\s*/i, '')).find((l) => /^[0-9a-f]{32}$/i.test(l));
  const secret = lines.map((l) => l.replace(/^client\s*secret\s*:?\s*/i, '')).find((l) => /^shpss_/.test(l));
  if (!id) throw new Error('API.txt: no 32-char hex Client ID found');
  if (!secret) throw new Error('API.txt: no shpss_* Client Secret found (factory mode mints via the app endpoint instead)');
  return { id, secret, loginHost: loginHost() };
}

/**
 * Mint a fresh 24h shpat_ token and resolve the canonical shop host.
 * Preferred path (factory mode): POST the app's localhost-only mint endpoint, which decrypts the
 * job credentials in memory — no Shopify Client Secret ever touches the workspace disk. The key
 * belongs to the current run only: the app gives it in the FACTORY_MINT_KEY environment variable
 * and it ends with the run. It is never written to a file.
 * Fallback (no job.json mint wiring): OAuth client_credentials straight from API.txt.
 */
export async function mint() {
  const proj = project();
  if (proj.mint_url) {
    const key = process.env.FACTORY_MINT_KEY;
    if (!key) throw new Error('No FACTORY_MINT_KEY: the Manasites app gives store tokens only to the processes of a running build.');
    const r = await fetch(proj.mint_url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-factory-mint-key': key },
    });
    if (!r.ok) throw new Error(`mint endpoint HTTP ${r.status}: ${(await r.text()).slice(0, 200)}`);
    const tok = JSON.parse(await r.text());
    // Store calls go through the Manasites app when it sends a proxy_url: the app holds the token,
    // checks each call (only ADD; never the live theme) and sends it on. client() uses it.
    storeProxy = typeof tok.proxy_url === 'string' && /^http:\/\/(127\.0\.0\.1|\[::1\]):\d+\//.test(tok.proxy_url) ? tok.proxy_url : null;
    return { token: tok.access_token, scope: tok.scope || '', host: tok.host || loginHost() };
  }
  const { id, secret, loginHost: host0 } = creds();
  const r = await fetch(`https://${host0}/admin/oauth/access_token`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ client_id: id, client_secret: secret, grant_type: 'client_credentials' }),
  });
  if (!r.ok) throw new Error(`token mint HTTP ${r.status}: ${(await r.text()).slice(0, 200)}`);
  const tok = JSON.parse(await r.text());
  const sr = await fetch(`https://${host0}/admin/api/${API_VER}/shop.json`, {
    headers: { 'X-Shopify-Access-Token': tok.access_token },
  });
  const host = sr.ok ? (await sr.json()).shop.myshopify_domain : host0;
  return { token: tok.access_token, scope: tok.scope, host };
}

/** Set by mint(): the Manasites app's store proxy, when it sends store calls through itself. */
let storeProxy = null;

/** REST + GraphQL clients bound to a minted token. With the store proxy, the calls go to the
 *  Manasites app instead (same paths, same answers; a refused call answers 403 with the reason). */
export function client(token, host) {
  if (storeProxy) {
    const P = { 'x-factory-mint-key': process.env.FACTORY_MINT_KEY || '', 'Content-Type': 'application/x-manasites-store' };
    return {
      rest: (p, init = {}) => fetch(`${storeProxy}/admin/api/${API_VER}/${p}`, { ...init, headers: P }),
      gql: (query, variables = {}) => fetch(`${storeProxy}/admin/api/${API_VER}/graphql.json`, {
        method: 'POST', headers: P, body: JSON.stringify({ query, variables }),
      }),
      host,
    };
  }
  const H = { 'X-Shopify-Access-Token': token, 'Content-Type': 'application/json' };
  return {
    rest: (p, init = {}) => fetch(`https://${host}/admin/api/${API_VER}/${p}`, { ...init, headers: H }),
    gql: (query, variables = {}) => fetch(`https://${host}/admin/api/${API_VER}/graphql.json`, {
      method: 'POST', headers: H, body: JSON.stringify({ query, variables }),
    }),
    host,
  };
}

/**
 * Upload order for theme files: what a file names must exist first, or Shopify answers 422
 * "section type does not exist" (2026-11-29: footer-group.json went up before the footer section).
 * Assets and snippets, then section files, then section groups (sections/*.json), then layout,
 * templates and config.
 */
export function pushRank(key) {
  if (key.startsWith('assets/')) return 0;
  if (key.startsWith('snippets/')) return 1;
  if (key.startsWith('sections/')) return key.endsWith('.json') ? 3 : 2;
  if (key.startsWith('layout/')) return 4;
  if (key.startsWith('templates/')) return 5;
  return 6; // config/
}

/**
 * One upload at a time per store (2026-12-15, build speed G6). Pages are built side by side (speed
 * 2 to 4) and each one pushes. Shopify takes about 2 theme uploads a second per store, so two
 * pushes at the same time run into 429s and can fail. A lock folder (qa/state/push.lock) makes
 * pushes take turns. The holder refreshes it while it uploads; a lock that is not refreshed for
 * `staleMs` (a push that crashed or was killed) is taken over. Returns the release function, or
 * null after `waitMs` (the caller says so and pushes nothing).
 */
export async function takeStoreLock(root = ROOT, { staleMs = 2 * 60_000, waitMs = 20 * 60_000, refreshMs = 30_000, log = console.log } = {}) {
  const lock = path.join(root, 'qa', 'state', 'push.lock');
  const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
  const started = Date.now();
  let told = false;
  for (;;) {
    try {
      mkdirSync(lock);
      break;
    } catch (error) {
      if (error?.code === 'ENOENT') { mkdirSync(path.dirname(lock), { recursive: true }); continue; }
      if (error?.code !== 'EEXIST') throw error;
    }
    let age = 0;
    try { age = Date.now() - statSync(lock).mtimeMs; } catch { continue; }
    if (age > staleMs) { rmSync(lock, { recursive: true, force: true }); continue; }
    if (Date.now() - started > waitMs) return null;
    if (!told) { log('waiting: another page is uploading to this store (uploads take turns)…'); told = true; }
    await sleep(Math.min(1000, Math.max(50, staleMs / 4)) + Math.floor(Math.random() * 200));
  }
  try { writeFileSync(path.join(lock, 'owner.json'), JSON.stringify({ pid: process.pid, at: new Date().toISOString() })); } catch { /* the folder is the lock */ }
  const keep = setInterval(() => { try { const now = new Date(); utimesSync(lock, now, now); } catch { /* gone */ } }, refreshMs);
  keep.unref?.();
  let held = true;
  const release = () => {
    if (!held) return;
    held = false;
    clearInterval(keep);
    try { rmSync(lock, { recursive: true, force: true }); } catch { /* gone */ }
  };
  process.once('exit', release);
  return release;
}
