// Draft-theme sync: are the theme files on disk the same as the ones on the store's UNPUBLISHED
// draft theme? A check compares your website with the draft theme's preview, so files that were
// written but never uploaded would make the score meaningless. Compares by MD5 (Shopify's asset
// checksum) and uploads only the files that differ.
//
// SAFETY:
// - Only ever the build's draft theme. If Shopify reports it as the live one (role "main"), nothing
//   is read or written.
// - SEC-07 (2026-12-06): the draft theme id comes from the database. The first time the server
//   confirms the theme on the store, it stores the id with the job (db.bindFactoryJobDraftTheme).
//   After that, a different id in the workspace file qa/state/theme.json (which the AI can write)
//   stops the push. Only when the confirmed theme is gone from the store does a new one take its place.
// - SEC-06 (2026-12-06): every file is read with the symlink-safe helpers (safe-files.ts). A link in a
//   theme folder stops the whole push: nothing is sent, and the result names the file.
import { createHash } from 'node:crypto';
import { appendFile, lstat, mkdir, readdir } from 'node:fs/promises';
import path from 'node:path';
import { config } from '../config';
import { db, type FactoryJobRecord } from '../db';
import { decrypt, normalizeShop } from '../security';
import { readWorkspaceFile, readWorkspaceJson, UnsafeWorkspacePath } from './safe-files';
import { rememberJobToken } from './redact';

export const THEME_DIRS = ['layout', 'sections', 'blocks', 'snippets', 'templates', 'config', 'locales', 'assets'];
const TEXT_EXT = /\.(liquid|json|css|js|mjs|svg|txt|md)$/i;

export interface SyncStatus {
  ok: boolean;
  error?: string;
  themeId: number | null;
  themeName?: string;
  missing: string[];   // on disk, not on the draft theme
  changed: string[];   // on both, different content
  total: number;       // theme files on disk
  /** SEC-06: theme files the server refused to read (links and the like). A push stops while any is here. */
  refused?: Array<{ key: string; reason: string }>;
  checkedAt: number;
}

export async function token(job: FactoryJobRecord) {
  const shop = normalizeShop(job.store_url);
  if (!shop) throw new Error('This build has no valid store address.');
  // SEC-05: a download build's keys are a build store's keys; they work only while the build holds
  // that store (the routes check this too: build-stores.ts leaseProblem).
  if (job.delivery === 'download' && (await db.buildStoreForJob(job.id))?.shop_domain !== shop) throw new Error('This build does not hold its build slot right now.');
  const response = await fetch(`https://${shop}/admin/oauth/access_token`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ client_id: decrypt(job.client_id_cipher), client_secret: decrypt(job.client_secret_cipher), grant_type: 'client_credentials' }),
  });
  if (!response.ok) throw new Error(`Could not connect to the store (HTTP ${response.status}).`);
  const accessToken = ((await response.json()) as { access_token: string }).access_token;
  // SEC-11: the build's outputs hide this token by its value.
  rememberJobToken(job.id, accessToken);
  return { shop, accessToken };
}

/** Why the build's draft theme cannot be used: none yet, a different one in the workspace, gone, or live. */
export class DraftThemeError extends Error {
  constructor(message: string, readonly code: 'none' | 'changed' | 'not_found' | 'live' | 'http') {
    super(message);
    this.name = 'DraftThemeError';
  }
}

const positiveId = (value: unknown): number | null => {
  const id = Number(value);
  return Number.isSafeInteger(id) && id > 0 ? id : null;
};

/** The draft theme id the workspace file names (qa/state/theme.json, read safely), or null. */
export async function workspaceThemeId(job: Pick<FactoryJobRecord, 'workspace_path'>): Promise<number | null> {
  const state = await readWorkspaceJson<{ dev_theme_id?: unknown }>(job.workspace_path, 'qa/state/theme.json');
  return positiveId(state?.dev_theme_id);
}

/** The draft theme id the server confirmed for this build on `shop` (SEC-07), or null. */
export function boundThemeId(job: Pick<FactoryJobRecord, 'draft_theme_id' | 'draft_theme_shop'>, shop: string): number | null {
  if (!job.draft_theme_shop || job.draft_theme_shop !== shop) return null;
  return positiveId(job.draft_theme_id);
}

/**
 * The build's draft theme on the store. The id comes from the database once the server has confirmed
 * it (SEC-07); the first confirmation stores it. Throws DraftThemeError when there is none, when the
 * workspace names a different theme, or when the theme is live (unless `allowLive`).
 */
export async function draftTheme(job: FactoryJobRecord, shop: string, accessToken: string, options: { allowLive?: boolean } = {}) {
  type Theme = { id: number; name: string; role: string };
  const fetchTheme = (id: number) => fetch(`https://${shop}/admin/api/${config.shopify.apiVersion}/themes/${id}.json`, { headers: { 'X-Shopify-Access-Token': accessToken } });
  const read = async (response: Response) => ((await response.json()) as { theme: Theme }).theme;
  // The caller's record can be older than a binding made since.
  const current = (await db.getFactoryJob(job.id).catch(() => null)) ?? job;
  const bound = boundThemeId(current, shop);
  const named = await workspaceThemeId(job);

  let theme: Theme;
  let bind = false;
  if (bound) {
    const response = await fetchTheme(bound);
    if (response.status === 404 && named && named !== bound) {
      // The confirmed theme is gone from the store (deleted by hand, or a build store reset). The
      // build made a new one: confirm it as the first one.
      const next = await fetchTheme(named);
      if (!next.ok) throw new DraftThemeError(`The draft theme could not be found (HTTP ${next.status}).`, next.status === 404 ? 'not_found' : 'http');
      theme = await read(next);
      bind = true;
    } else {
      if (response.status === 404) throw new DraftThemeError('The draft theme could not be found (HTTP 404).', 'not_found');
      if (!response.ok) throw new DraftThemeError(`The draft theme could not be found (HTTP ${response.status}).`, 'http');
      if (named && named !== bound) throw new DraftThemeError(`Stopped: the build's files name another draft theme (${named}) than the one Manasites confirmed (${bound}). Nothing was sent.`, 'changed');
      theme = await read(response);
    }
  } else {
    if (!named) throw new DraftThemeError('This build has no draft theme yet.', 'none');
    const response = await fetchTheme(named);
    if (!response.ok) throw new DraftThemeError(`The draft theme could not be found (HTTP ${response.status}).`, response.status === 404 ? 'not_found' : 'http');
    theme = await read(response);
    bind = true;
  }
  if (theme.role === 'main' && !options.allowLive) throw new DraftThemeError('Refusing to sync: that theme is the live theme.', 'live');
  if (bind) await db.bindFactoryJobDraftTheme(job.id, shop, theme.id);
  return theme;
}

/**
 * 2026-12-13 (store safety audit): is this build's theme the store's LIVE theme now (the owner
 * published it)? true / false, or null when it can't be told (no theme yet, no store, no answer).
 * Fix and Rebuild ask first, so nothing from a build reaches the live theme.
 */
export async function buildThemeIsLive(job: FactoryJobRecord): Promise<boolean | null> {
  if (job.delivery === 'download' || !job.store_url) return false;
  try {
    const { shop, accessToken } = await token(job);
    const id = boundThemeId(job, shop) ?? await workspaceThemeId(job);
    if (!id) return null;
    const response = await fetch(`https://${shop}/admin/api/${config.shopify.apiVersion}/themes/${id}.json`, { headers: { 'X-Shopify-Access-Token': accessToken }, signal: AbortSignal.timeout(15_000) });
    if (response.status === 404) return false;
    if (!response.ok) return null;
    return ((await response.json()) as { theme?: { role?: string } }).theme?.role === 'main';
  } catch {
    return null;
  }
}

/** The theme files on disk with their MD5, and the ones the server refused to read (SEC-06). */
async function localFiles(root: string) {
  const files: Array<{ key: string; md5: string }> = [];
  const refused: Array<{ key: string; reason: string }> = [];
  for (const dir of THEME_DIRS) {
    try {
      const info = await lstat(path.join(root, dir));
      if (info.isSymbolicLink()) { refused.push({ key: dir, reason: 'is a link' }); continue; }
      if (!info.isDirectory()) continue;
    } catch { continue; }
    let entries: import('node:fs').Dirent[] = [];
    try { entries = await readdir(path.join(root, dir), { withFileTypes: true }); } catch { continue; }
    for (const entry of entries) {
      const key = `${dir}/${entry.name}`;
      if (entry.isSymbolicLink()) { refused.push({ key, reason: 'is a link' }); continue; }
      if (!entry.isFile()) continue;
      try {
        files.push({ key, md5: createHash('md5').update(await readWorkspaceFile(root, key)).digest('hex') });
      } catch (error) {
        if (error instanceof UnsafeWorkspacePath) refused.push({ key, reason: error.reason });
        // Anything else (the file vanished mid-read): not listed.
      }
    }
  }
  return { files, refused };
}

const cache = new Map<string, SyncStatus>();
/** Files Shopify rewrites when it saves them (it reformats config/settings_data.json), so their
 *  checksum never matches the file on disk: only a missing one counts. Before this, every build showed
 *  "Add 1 newer file to the theme" for ever, and each upload made it "newer" again (2026-11-29). */
export const SHOPIFY_REWRITES = new Set(['config/settings_data.json']);

export async function syncStatus(job: FactoryJobRecord, force = false): Promise<SyncStatus> {
  const cached = cache.get(job.id);
  if (cached && !force && Date.now() - cached.checkedAt < 60_000) return cached;
  const base: SyncStatus = { ok: false, themeId: null, missing: [], changed: [], total: 0, checkedAt: Date.now() };
  try {
    const { shop, accessToken } = await token(job);
    const theme = await draftTheme(job, shop, accessToken);
    const response = await fetch(`https://${shop}/admin/api/${config.shopify.apiVersion}/themes/${theme.id}/assets.json?fields=key,checksum`, { headers: { 'X-Shopify-Access-Token': accessToken } });
    if (!response.ok) throw new Error(`Could not list the draft theme's files (HTTP ${response.status}).`);
    const remote = new Map(((await response.json()) as { assets: Array<{ key: string; checksum: string | null }> }).assets.map((asset) => [asset.key, asset.checksum]));
    const { files: local, refused } = await localFiles(job.workspace_path);
    const status: SyncStatus = {
      ok: true, themeId: theme.id, themeName: theme.name, total: local.length, checkedAt: Date.now(),
      missing: local.filter((file) => !remote.has(file.key)).map((file) => file.key),
      changed: local.filter((file) => remote.has(file.key) && remote.get(file.key) && remote.get(file.key) !== file.md5 && !SHOPIFY_REWRITES.has(file.key)).map((file) => file.key),
      ...(refused.length ? { refused } : {}),
    };
    cache.set(job.id, status);
    return status;
  } catch (error) {
    return { ...base, error: error instanceof Error ? error.message : 'Could not check the draft theme.' };
  }
}

export interface UploadResult {
  uploaded: string[];
  failed: Array<{ key: string; error: string }>;
  /** Set when the push stopped early (a refused file): why. Nothing after that point was sent. */
  stopped?: string;
}

const STOPPED_FOR_LINK = 'The push stopped: a theme file is a link or could not be read safely. Nothing more was sent.';

/** One Admin API call; a 429 ("too many requests") waits as Shopify asks (at most 10 s) and tries once more. */
async function assetCall(url: string, init: RequestInit): Promise<Response> {
  const once = () => fetch(url, init).catch((error: unknown) => ({ ok: false, status: 0, headers: new Headers(), text: async () => String(error) }) as unknown as Response);
  const first = await once();
  if (first.status !== 429) return first;
  const wait = Math.min(10, Math.max(1, Number(first.headers.get('Retry-After')) || 2));
  await new Promise((resolve) => setTimeout(resolve, wait * 1000));
  return once();
}

/** Upload the files that are missing or different — to the draft theme only. `only`: just these
 *  files (the build chat uploads the files of one change, never other unsent work). */
export async function uploadToDraft(job: FactoryJobRecord, options: { only?: string[] } = {}): Promise<UploadResult> {
  const status = await syncStatus(job, true);
  if (!status.ok || !status.themeId) throw new Error(status.error ?? 'Could not check the draft theme.');
  const { shop, accessToken } = await token(job);
  // Re-check: still not the live theme, and still the theme the server confirmed (SEC-07).
  const theme = await draftTheme(job, shop, accessToken);
  if (theme.id !== status.themeId) throw new DraftThemeError('Stopped: the draft theme changed during the check. Nothing was sent.', 'changed');
  const uploaded: string[] = []; const failed: UploadResult['failed'] = [];
  // SEC-06: a link in a theme folder stops the whole push before anything is sent.
  if (status.refused?.length) {
    cache.delete(job.id);
    return { uploaded, failed: status.refused.map((entry) => ({ key: entry.key, error: `Refused: ${entry.key} ${entry.reason}.` })), stopped: STOPPED_FOR_LINK };
  }
  const only = options.only ? new Set(options.only) : null;
  const keys = [...status.missing, ...status.changed].filter((key) => !only || only.has(key));
  const logFile = path.join(job.workspace_path, 'factory', 'logs', 'sync.log');
  await mkdir(path.dirname(logFile), { recursive: true }).catch(() => {});
  let stopped: string | undefined;
  // Layout and config first (sections and templates depend on them), templates last.
  const order = (key: string) => ['layout', 'config', 'locales', 'snippets', 'blocks', 'assets', 'sections', 'templates'].indexOf(key.split('/')[0]);
  for (const key of keys.sort((a, b) => order(a) - order(b))) {
    let bytes: Buffer;
    try { bytes = await readWorkspaceFile(job.workspace_path, key); }
    catch (error) {
      // A file that became a link after the check stops the push (SEC-06); a file that vanished is skipped.
      if (error instanceof UnsafeWorkspacePath) { failed.push({ key, error: error.message }); stopped = STOPPED_FOR_LINK; break; }
      failed.push({ key, error: 'The file is gone from the build folder.' });
      continue;
    }
    const asset = TEXT_EXT.test(key) ? { key, value: bytes.toString('utf8') } : { key, attachment: bytes.toString('base64') };
    const response = await assetCall(`https://${shop}/admin/api/${config.shopify.apiVersion}/themes/${status.themeId}/assets.json`, {
      method: 'PUT', headers: { 'X-Shopify-Access-Token': accessToken, 'Content-Type': 'application/json' }, body: JSON.stringify({ asset }),
    });
    if (response.ok) uploaded.push(key);
    else failed.push({ key, error: (await response.text().catch(() => '')).slice(0, 200) || `HTTP ${response.status}` });
    await appendFile(logFile, `${new Date().toISOString()} | ${key} | ${response.ok ? 'uploaded' : `FAILED ${response.status}`} | draft theme ${status.themeId}\n`).catch(() => {});
    await new Promise((resolve) => setTimeout(resolve, 550));   // stay under the Admin API rate limit
  }
  cache.delete(job.id);
  return stopped ? { uploaded, failed, stopped } : { uploaded, failed };
}

/** Remove files from the draft theme (the build chat's Undo of a file it created). Never the live
 *  theme, and only the theme the server confirmed (SEC-07). A file that is already gone counts as removed. */
export async function deleteFromDraft(job: FactoryJobRecord, keys: string[]): Promise<UploadResult> {
  const uploaded: string[] = []; const failed: UploadResult['failed'] = [];
  if (!keys.length) return { uploaded, failed };
  const { shop, accessToken } = await token(job);
  const theme = await draftTheme(job, shop, accessToken);
  const logFile = path.join(job.workspace_path, 'factory', 'logs', 'sync.log');
  for (const key of keys) {
    const response = await assetCall(`https://${shop}/admin/api/${config.shopify.apiVersion}/themes/${theme.id}/assets.json?asset%5Bkey%5D=${encodeURIComponent(key)}`, {
      method: 'DELETE', headers: { 'X-Shopify-Access-Token': accessToken },
    });
    if (response.ok || response.status === 404) uploaded.push(key);
    else failed.push({ key, error: (await response.text().catch(() => '')).slice(0, 200) || `HTTP ${response.status}` });
    await appendFile(logFile, `${new Date().toISOString()} | ${key} | ${response.ok || response.status === 404 ? 'removed' : `REMOVE FAILED ${response.status}`} | draft theme ${theme.id}
`).catch(() => {});
    await new Promise((resolve) => setTimeout(resolve, 550));
  }
  cache.delete(job.id);
  return { uploaded, failed };
}

/**
 * 2026-12-13: does the store ask visitors for a password? true: its home page sends them to /password;
 * false: it opens; null: no clear answer (offline, an error page). A build on a locked store with no
 * password saved stopped at its first page check (a raw BLOCKED.md); now it is asked before it runs.
 * Tests get null unless they set a checker (no real store calls in tests).
 */
let passwordCheckForTests: ((shop: string, password: string) => Promise<boolean | null>) | null = null;
export function setStorePasswordCheckForTests(check: ((shop: string, password: string) => Promise<boolean | null>) | null) { passwordCheckForTests = check; }

/** Does the store accept this password on its password page? true: Shopify lets the visitor in (a
 *  redirect into the store, or its storefront_digest cookie). false: the page answers again with its
 *  error box ("Password incorrect, please try again." — seen live on the test store 2026-12-15).
 *  null: no clear answer (no network, a captcha, a theme without the usual error box): the caller saves
 *  the password anyway and the build's own checks tell. */
export async function storePasswordWorks(shop: string, password: string): Promise<boolean | null> {
  if (process.env.VITEST) return passwordCheckForTests ? passwordCheckForTests(shop, password) : null;
  try {
    const body = new URLSearchParams({ form_type: 'storefront_password', utf8: '✓', password });
    const response = await fetch(`https://${shop}/password`, { method: 'POST', body, redirect: 'manual', signal: AbortSignal.timeout(10_000), headers: { 'User-Agent': 'Manasites store check', 'Content-Type': 'application/x-www-form-urlencoded' } });
    const cookies = typeof response.headers.getSetCookie === 'function' ? response.headers.getSetCookie().join('\n') : response.headers.get('set-cookie') ?? '';
    if (/\bstorefront_digest=/.test(cookies)) return true;
    if (response.status >= 300 && response.status < 400) {
      const target = new URL(response.headers.get('location') ?? '/', `https://${shop}/`);
      return /^\/password\/?$/.test(target.pathname) ? null : true;
    }
    if (response.status !== 200) return null;
    // The password form again, now with its error box: the password is wrong.
    const html = await response.text();
    return /value="storefront_password"/.test(html) && /<div class="errors">/.test(html) ? false : null;
  } catch { return null; }
}

let lockCheckForTests: ((shop: string) => Promise<boolean | null>) | null = null;
export function setStorefrontLockCheckForTests(check: ((shop: string) => Promise<boolean | null>) | null) { lockCheckForTests = check; }
export async function storefrontLocked(shop: string): Promise<boolean | null> {
  if (process.env.VITEST) return lockCheckForTests ? lockCheckForTests(shop) : null;
  try {
    const response = await fetch(`https://${shop}/`, { redirect: 'manual', signal: AbortSignal.timeout(10_000), headers: { 'User-Agent': 'Manasites store check' } });
    if (response.status >= 300 && response.status < 400) {
      const target = new URL(response.headers.get('location') ?? '/', `https://${shop}/`);
      return /^\/password\/?$/.test(target.pathname) ? true : null;
    }
    return response.ok ? false : null;
  } catch { return null; }
}
