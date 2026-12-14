// Security Group B, part 1 (2026-12-06), the server side: SEC-06 (symlink-safe reads), SEC-04 (the
// runner writes the bill), SEC-07 (the draft theme id from the database), SEC-11 (secret values
// hidden), SEC-10 (the server's permission policy), SEC-16 (limits for previews and uploads) and
// SEC-17 (the origin check). Local only: memory database, temp folders, Shopify answered by a stubbed
// fetch. No AI call. Windows without developer mode cannot make file links, so most link fixtures are
// folder links (junctions) and hard links; the file-link cases skip there and say so.
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type { AddressInfo } from 'node:net';
import type { Server } from 'node:http';
import { Readable } from 'node:stream';
import { readFileSync, rmSync, writeFileSync } from 'node:fs';
import { link, mkdir, mkdtemp, readdir, readFile, rm, symlink, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import express from 'express';
import type { NextFunction, Request, Response } from 'express';

const tmp = await mkdtemp(path.join(os.tmpdir(), 'sec-b-'));
const ENV_KEYS = ['FACTORY_WORKSPACE_ROOT', 'MANASITES_LEDGER_DIR', 'MANASITES_PREVIEWS_PER_DAY', 'MANASITES_UPLOADS_PER_DAY'];
const savedEnv = Object.fromEntries(ENV_KEYS.map((key) => [key, process.env[key]]));
for (const key of ENV_KEYS) delete process.env[key];
process.env.FACTORY_WORKSPACE_ROOT = path.join(tmp, 'builds');

const { db } = await import('../server/db');
const { encrypt } = await import('../server/security');
const safe = await import('../server/factory/safe-files');
const sync = await import('../server/factory/theme-sync');
const { createFactoryRouter } = await import('../server/factory/routes');
const redact = await import('../server/factory/redact');
const { startMintRun, clearMintKeys } = await import('../server/factory/mint-keys');
const ledger = await import('../server/factory/build-ledger');
const { ledgerTotal } = await import('../engine/src/cost');
const { serverPermissionPolicy } = await import('../server/factory/scaffolder');
const limits = await import('../server/hosted/limits');
const intake = await import('../server/factory/intake');
const { requireSameOrigin } = await import('../server/hosted/session');
const { hostedConfig } = await import('../server/hosted/config');

const MARKER = 'SERVER-SECRET-MARKER-7f3a';

/** Can this machine make a link to a file? (Windows needs developer mode for that.) */
async function canLinkFiles(): Promise<boolean> {
  const dir = await mkdtemp(path.join(tmp, 'probe-'));
  try { await writeFile(path.join(dir, 'a'), 'a'); await symlink(path.join(dir, 'a'), path.join(dir, 'b'), 'file'); return true; } catch { return false; }
}
const fileLinks = await canLinkFiles();
if (!fileLinks) console.warn('sec-group-b: this machine cannot make file links (Windows without developer mode); the file-link cases are skipped. Folder links and hard links still run.');

afterAll(async () => {
  for (const key of ENV_KEYS) { if (savedEnv[key] === undefined) delete process.env[key]; else process.env[key] = savedEnv[key]; }
  await rm(tmp, { recursive: true, force: true }).catch(() => {});
});
afterEach(() => { vi.restoreAllMocks(); });

/** A new workspace and an outside folder that holds the marker. */
async function fixture(name: string) {
  const root = path.join(tmp, name);
  const workspace = path.join(root, 'ws');
  const outside = path.join(root, 'outside');
  await mkdir(workspace, { recursive: true });
  await mkdir(outside, { recursive: true });
  await writeFile(path.join(outside, 'secret.txt'), MARKER);
  await writeFile(path.join(outside, 'secret.md'), `# ${MARKER}`);
  await writeFile(path.join(outside, 'shot.png'), MARKER);
  await writeFile(path.join(outside, 'leak.liquid'), MARKER);
  return { workspace, outside };
}

const newJob = (workspace: string, over: { store?: string; password?: string | null } = {}) => db.createFactoryJob({
  name: 'Group B test', slug: `secb-${Math.random().toString(36).slice(2, 8)}`, workspace_path: workspace, react_url: 'https://site.example.com',
  store_url: `https://${over.store ?? `secb-${Math.random().toString(36).slice(2, 8)}.myshopify.com`}`, client_id_cipher: encrypt('c'.repeat(32)), client_secret_cipher: encrypt('shpss_groupbsecret123456'),
  storefront_password_cipher: over.password ? encrypt(over.password) : null, prefix: 'sb', dev_theme_name: 'Group B (dev)', autoswap: false, auto_qa: true, qa_mode: 'both', qa_engine: 'playwright', max_iterations: 3, score_threshold: 0.9,
});

// ---- a stubbed Shopify ----------------------------------------------------------------------------
interface Theme { id: number; name: string; role: string }
const shopify = { themes: new Map<number, Theme>(), puts: [] as Array<{ url: string; body: string }> };
const realFetch = globalThis.fetch;
function stubShopify() {
  vi.stubGlobal('fetch', async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    if (!url.includes('myshopify.com')) return realFetch(input, init);
    if (url.endsWith('/admin/oauth/access_token')) return new Response(JSON.stringify({ access_token: 'shpat_groupbtoken0001' }), { status: 200 });
    const theme = /\/themes\/(\d+)\.json$/.exec(url);
    if (theme) { const found = shopify.themes.get(Number(theme[1])); return found ? new Response(JSON.stringify({ theme: found }), { status: 200 }) : new Response('{}', { status: 404 }); }
    if (/\/themes\/\d+\/assets\.json\?/.test(url)) return new Response(JSON.stringify({ assets: [] }), { status: 200 });
    if (/\/themes\/\d+\/assets\.json$/.test(url) && init?.method === 'PUT') { shopify.puts.push({ url, body: String(init.body) }); return new Response('{}', { status: 200 }); }
    return new Response('{}', { status: 404 });
  });
}
const writeThemeState = (workspace: string, id: number) => mkdir(path.join(workspace, 'qa', 'state'), { recursive: true }).then(() => writeFile(path.join(workspace, 'qa', 'state', 'theme.json'), JSON.stringify({ dev_theme_id: id })));

// =================================================================================================
describe('SEC-06: the safe read helper', () => {
  it('reads a plain file; refuses a path outside, a hard link and a file behind a folder link', async () => {
    const { workspace, outside } = await fixture('helper');
    await mkdir(path.join(workspace, 'qa', 'reports'), { recursive: true });
    await writeFile(path.join(workspace, 'qa', 'reports', 'ok.md'), 'fine');
    expect(await safe.readWorkspaceText(workspace, 'qa/reports/ok.md')).toBe('fine');

    await expect(safe.readWorkspaceText(workspace, '../outside/secret.txt')).rejects.toBeInstanceOf(safe.UnsafeWorkspacePath);
    await link(path.join(outside, 'secret.txt'), path.join(workspace, 'qa', 'reports', 'hard.md'));
    await expect(safe.readWorkspaceText(workspace, 'qa/reports/hard.md')).rejects.toThrow(/hard link/);
    await symlink(outside, path.join(workspace, 'qa', 'reports', 'sub'), 'junction');
    await expect(safe.readWorkspaceText(workspace, 'qa/reports/sub/secret.md')).rejects.toThrow(/link/);
    expect((await safe.listWorkspaceDir(workspace, 'qa/reports')).map((entry) => entry.name).sort()).toEqual(['hard.md', 'ok.md']);
    expect(await safe.listWorkspaceDir(workspace, 'qa/reports/sub')).toEqual([]);
    expect(await safe.readWorkspaceJson(workspace, 'qa/reports/sub/secret.md')).toBeNull();
  });

  it.skipIf(!fileLinks)('refuses a file link, and a file link with no target', async () => {
    const { workspace, outside } = await fixture('file-links');
    await mkdir(path.join(workspace, 'assets'), { recursive: true });
    await symlink(path.join(outside, 'secret.txt'), path.join(workspace, 'assets', 'leak.txt'), 'file');
    await symlink(path.join(outside, 'gone.txt'), path.join(workspace, 'assets', 'dangling.txt'), 'file');
    await expect(safe.readWorkspaceText(workspace, 'assets/leak.txt')).rejects.toThrow(/link/);
    await expect(safe.readWorkspaceText(workspace, 'assets/dangling.txt')).rejects.toThrow(/link/);
  });

  it('writes without following links: a folder link on the way is refused', async () => {
    const { workspace, outside } = await fixture('writes');
    await symlink(outside, path.join(workspace, 'export'), 'junction');
    await expect(safe.writeWorkspaceFile(workspace, 'export/theme.zip', 'zip')).rejects.toThrow(/link/);
    expect((await readdir(outside)).sort()).toEqual(['leak.liquid', 'secret.md', 'secret.txt', 'shot.png']);
    await safe.writeWorkspaceFile(workspace, 'qa/state/theme.json', '{"dev_theme_id":1}');
    expect(await readFile(path.join(workspace, 'qa', 'state', 'theme.json'), 'utf8')).toBe('{"dev_theme_id":1}');
  });

  it.skipIf(!fileLinks)('a file link at the target is replaced, not written through', async () => {
    const { workspace, outside } = await fixture('write-over-link');
    await mkdir(path.join(workspace, 'export'), { recursive: true });
    await symlink(path.join(outside, 'secret.txt'), path.join(workspace, 'export', 'theme.zip'), 'file');
    await safe.writeWorkspaceFile(workspace, 'export/theme.zip', 'new zip');
    expect(await readFile(path.join(outside, 'secret.txt'), 'utf8')).toBe(MARKER);
    expect(await safe.readWorkspaceText(workspace, 'export/theme.zip')).toBe('new zip');
  });
});

// =================================================================================================
describe('SEC-06 + SEC-07 + SEC-11: the build panel routes and the push', () => {
  let server: Server;
  let base = '';
  beforeAll(async () => {
    stubShopify();
    const app = express();
    app.use(express.json());
    app.use('/api/factory', createFactoryRouter());
    await new Promise<void>((resolve) => { server = app.listen(0, '127.0.0.1', () => resolve()); });
    base = `http://127.0.0.1:${(server.address() as AddressInfo).port}/api/factory`;
  });
  afterAll(async () => {
    vi.unstubAllGlobals();
    clearMintKeys();
    redact.clearJobTokens();
    await new Promise((resolve) => server.close(resolve));
  });
  afterEach(() => { shopify.puts.length = 0; shopify.themes.clear(); });

  it('reports, screenshots and code: a link answers 404 or is not listed, and the marker never leaves', async () => {
    const { workspace, outside } = await fixture('routes');
    const job = await newJob(workspace);
    await mkdir(path.join(workspace, 'qa', 'reports'), { recursive: true });
    await mkdir(path.join(workspace, 'qa', 'screenshots'), { recursive: true });
    await mkdir(path.join(workspace, 'sections'), { recursive: true });
    await writeFile(path.join(workspace, 'qa', 'reports', 'final.md'), '# Done');
    await writeFile(path.join(workspace, 'qa', 'screenshots', 'home.png'), 'png-bytes');
    await writeFile(path.join(workspace, 'sections', 'hero.liquid'), '<section>hero</section>');
    await symlink(outside, path.join(workspace, 'qa', 'reports', 'sub'), 'junction');
    await symlink(outside, path.join(workspace, 'qa', 'screenshots', 'sub'), 'junction');
    await symlink(outside, path.join(workspace, 'snippets'), 'junction');
    await link(path.join(outside, 'secret.md'), path.join(workspace, 'qa', 'reports', 'hard.md'));

    const report = await fetch(`${base}/jobs/${job.id}/reports/final.md`);
    expect(report.status).toBe(200);
    expect(report.headers.get('x-content-type-options')).toBe('nosniff');
    for (const name of ['sub/secret.md', 'hard.md']) {
      const refused = await fetch(`${base}/jobs/${job.id}/reports/${name}`);
      expect(refused.status, name).toBe(404);
      expect(await refused.text()).not.toContain(MARKER);
    }
    const shot = await fetch(`${base}/jobs/${job.id}/screenshots/home.png`);
    expect(shot.status).toBe(200);
    expect(shot.headers.get('content-type')).toMatch(/image\/png/);
    expect(shot.headers.get('x-content-type-options')).toBe('nosniff');
    expect(await shot.text()).toBe('png-bytes');
    const linkedShot = await fetch(`${base}/jobs/${job.id}/screenshots/sub/shot.png`);
    expect(linkedShot.status).toBe(404);
    expect(await linkedShot.text()).not.toContain(MARKER);

    const code = await fetch(`${base}/jobs/${job.id}/code?since=0`);
    const codeText = await code.text();
    expect(code.status).toBe(200);
    expect(codeText).toContain('sections/hero.liquid');
    expect(codeText).not.toContain('snippets/leak.liquid');
    expect(codeText).not.toContain(MARKER);
    expect((await fetch(`${base}/jobs/${job.id}/code?file=${encodeURIComponent('snippets/leak.liquid')}`)).status).toBe(404);
  });

  it('a link in a theme folder stops the push before anything is sent', async () => {
    const { workspace, outside } = await fixture('push-link');
    const job = await newJob(workspace);
    shopify.themes.set(111, { id: 111, name: 'Dev', role: 'unpublished' });
    await writeThemeState(workspace, 111);
    await mkdir(path.join(workspace, 'sections'), { recursive: true });
    await writeFile(path.join(workspace, 'sections', 'a.liquid'), 'a');
    await symlink(outside, path.join(workspace, 'assets'), 'junction');
    const result = await sync.uploadToDraft(job);
    expect(result.stopped).toMatch(/stopped/);
    expect(result.failed.map((entry) => entry.key)).toContain('assets');
    expect(result.uploaded).toEqual([]);
    expect(shopify.puts).toEqual([]);
  });

  it('SEC-07: the first confirmed theme is stored; a different id in qa/state/theme.json stops the push', async () => {
    const { workspace } = await fixture('theme-id');
    const job = await newJob(workspace);
    const shop = new URL(job.store_url).host;
    shopify.themes.set(111, { id: 111, name: 'Dev', role: 'unpublished' });
    shopify.themes.set(222, { id: 222, name: 'Someone else', role: 'unpublished' });
    await writeThemeState(workspace, 111);
    await mkdir(path.join(workspace, 'sections'), { recursive: true });
    await writeFile(path.join(workspace, 'sections', 'a.liquid'), 'a');

    const first = await sync.syncStatus(job, true);
    expect(first).toMatchObject({ ok: true, themeId: 111 });
    const bound = (await db.getFactoryJob(job.id))!;
    expect(Number(bound.draft_theme_id)).toBe(111);
    expect(bound.draft_theme_shop).toBe(shop);

    await writeThemeState(workspace, 222);
    await expect(sync.uploadToDraft(job)).rejects.toThrow(/another draft theme \(222\)/);
    expect(shopify.puts).toEqual([]);
    expect(Number((await db.getFactoryJob(job.id))!.draft_theme_id)).toBe(111);
    // Back to the confirmed id: the push works again.
    await writeThemeState(workspace, 111);
    expect((await sync.uploadToDraft(job)).uploaded).toEqual(['sections/a.liquid']);
    expect(shopify.puts.every((put) => put.url.includes('/themes/111/'))).toBe(true);
  });

  it('SEC-07: a confirmed theme that is gone gives way to the new one; another shop binds again; a live theme never binds', async () => {
    const { workspace } = await fixture('theme-rebind');
    const job = await newJob(workspace);
    const shop = new URL(job.store_url).host;
    shopify.themes.set(111, { id: 111, name: 'Dev', role: 'unpublished' });
    await writeThemeState(workspace, 111);
    expect((await sync.draftTheme(job, shop, 'shpat_x')).id).toBe(111);
    // The theme was deleted on the store and the build made a new one.
    shopify.themes.delete(111);
    shopify.themes.set(333, { id: 333, name: 'Dev 2', role: 'unpublished' });
    await writeThemeState(workspace, 333);
    expect((await sync.draftTheme(job, shop, 'shpat_x')).id).toBe(333);
    expect(Number((await db.getFactoryJob(job.id))!.draft_theme_id)).toBe(333);
    // A download build that moves to another build store gets a new binding there.
    shopify.themes.set(444, { id: 444, name: 'Dev 3', role: 'unpublished' });
    await writeThemeState(workspace, 444);
    expect((await sync.draftTheme(job, 'other-store.myshopify.com', 'shpat_x')).id).toBe(444);
    expect((await db.getFactoryJob(job.id))!).toMatchObject({ draft_theme_shop: 'other-store.myshopify.com' });
    // A live theme named by the workspace is refused and not stored.
    const fresh = await newJob(workspace);
    shopify.themes.set(555, { id: 555, name: 'Live', role: 'main' });
    await writeThemeState(workspace, 555);
    await expect(sync.draftTheme(fresh, new URL(fresh.store_url).host, 'shpat_x')).rejects.toThrow(/live theme/);
    expect((await db.getFactoryJob(fresh.id))!.draft_theme_id ?? null).toBeNull();
  });

  it('SEC-11: a report with the storefront password, the run key and a minted token comes back redacted', async () => {
    const { workspace } = await fixture('redact-route');
    const job = await newJob(workspace, { password: 'Sunny-Garden-42' });
    const runKey = startMintRun(job.id);
    redact.rememberJobToken(job.id, 'shpat_mintedforthisjob0099');
    await mkdir(path.join(workspace, 'qa', 'reports'), { recursive: true });
    await writeFile(path.join(workspace, 'qa', 'reports', 'leak.md'), `pw Sunny-Garden-42 key ${runKey} token shpat_mintedforthisjob0099 secret shpss_groupbsecret123456`);
    const text = await (await fetch(`${base}/jobs/${job.id}/reports/leak.md`)).text();
    for (const value of ['Sunny-Garden-42', runKey, 'shpat_mintedforthisjob0099', 'groupbsecret123456']) expect(text).not.toContain(value);
    expect(text).toContain('[hidden]');
  });

  it('SEC-11: a storefront password with a line break is refused; "$&" stays as typed', async () => {
    const { workspace } = await fixture('password');
    const job = await newJob(workspace);
    await writeFile(path.join(workspace, 'TARGET_SITE_INFO.txt'), 'target site:\n\nhttps://site.example.com\n');
    const post = (password: string) => fetch(`${base}/jobs/${job.id}/storefront-password`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ password }) });
    for (const bad of ['abc\nhttps://evil.example', 'abc\rdef', 'tab\there', `line${String.fromCharCode(0x2028)}sep`]) expect((await post(bad)).status, JSON.stringify(bad)).toBe(422);
    expect(await readFile(path.join(workspace, 'TARGET_SITE_INFO.txt'), 'utf8')).not.toContain('evil');
    expect((await post('pa$&ss')).status).toBe(200);
    expect(await readFile(path.join(workspace, 'TARGET_SITE_INFO.txt'), 'utf8')).toContain('store pass:\n\npa$&ss');
  });
});

// =================================================================================================
// 2026-12-15 (owner's Axiom test): "Save and resume" said the password was missing. The job update
// dropped storefront_password_cipher, so Resume refused it again. Now: the password reaches the build,
// a wrong one is refused at Save, a password saved on the store is used, and "Remove keys" clears the build.
describe('the store password reaches the build', () => {
  const decryptCipher = async (cipher: string | null) => (cipher ? (await import('../server/security')).decrypt(cipher) : null);
  let server: Server;
  let base = '';
  beforeAll(async () => {
    stubShopify();
    const app = express();
    app.use(express.json());
    app.use('/api/factory', createFactoryRouter());
    await new Promise<void>((resolve) => { server = app.listen(0, '127.0.0.1', () => resolve()); });
    base = `http://127.0.0.1:${(server.address() as AddressInfo).port}/api/factory`;
  });
  afterAll(async () => { vi.unstubAllGlobals(); await new Promise((resolve) => server.close(resolve)); });
  // Resume must not really queue a build here: only the password rule is under test.
  beforeEach(async () => { const { factoryScheduler } = await import('../server/factory/scheduler'); vi.spyOn(factoryScheduler, 'retry').mockResolvedValue(undefined as never); });
  afterEach(() => { sync.setStorePasswordCheckForTests(null); sync.setStorefrontLockCheckForTests(null); });

  it('Save stores it on the build; Resume is no longer refused for it', async () => {
    const { workspace } = await fixture('pw-reach');
    const job = await newJob(workspace);
    await db.updateFactoryJob(job.id, { status: 'blocked', status_detail: 'Waiting for the store password: …' });
    sync.setStorefrontLockCheckForTests(async () => true);
    const saved = await fetch(`${base}/jobs/${job.id}/storefront-password`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ password: 'Sunny-Garden-42' }) });
    expect(saved.status).toBe(200);
    expect(await decryptCipher((await db.getFactoryJob(job.id))!.storefront_password_cipher)).toBe('Sunny-Garden-42');
    const resumed = await fetch(`${base}/jobs/${job.id}/retry`, { method: 'POST' });
    expect((await resumed.json().catch(() => ({}))).code).not.toBe('STORE_PASSWORD_MISSING');
  });

  it('a password the store refuses is not saved, and the answer says which password to use', async () => {
    const { workspace } = await fixture('pw-wrong');
    const job = await newJob(workspace);
    sync.setStorePasswordCheckForTests(async (_shop, password) => password === 'right-one');
    const post = (password: string) => fetch(`${base}/jobs/${job.id}/storefront-password`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ password }) });
    const wrong = await post('my-shopify-login');
    expect(wrong.status).toBe(422);
    const body = await wrong.json();
    expect(body.code).toBe('STORE_PASSWORD_WRONG');
    expect(body.error).toMatch(/not your Shopify login password/);
    expect((await db.getFactoryJob(job.id))!.storefront_password_cipher).toBeNull();
    expect((await post('right-one')).status).toBe(200);
    expect(await decryptCipher((await db.getFactoryJob(job.id))!.storefront_password_cipher)).toBe('right-one');
  });

  it('a build with no password takes the one saved on its store; with none anywhere, the refusal names the build and the box', async () => {
    const shopA = `pwsaved-${Math.random().toString(36).slice(2, 8)}.myshopify.com`;
    const { workspace } = await fixture('pw-saved');
    const job = await newJob(workspace, { store: shopA });
    sync.setStorefrontLockCheckForTests(async () => true);
    await db.updateFactoryJob(job.id, { status: 'blocked', status_detail: 'x' });
    const refused = await fetch(`${base}/jobs/${job.id}/retry`, { method: 'POST' });
    expect(refused.status).toBe(409);
    const body = await refused.json();
    expect(body.code).toBe('STORE_PASSWORD_MISSING');
    expect(body.error).toContain('Open the build “Group B test” from All builds');
    expect(body.error).toContain('Store password box at the top of its page');
    await db.upsertFactoryStore({ label: 'Saved', shop_domain: shopA, client_id: 'c'.repeat(32), client_secret_cipher: encrypt('shpss_x'), storefront_password_cipher: encrypt('from-the-store') });
    await db.updateFactoryJob(job.id, { status: 'blocked', status_detail: 'x' });
    const again = await fetch(`${base}/jobs/${job.id}/retry`, { method: 'POST' });
    expect((await again.json().catch(() => ({}))).code).not.toBe('STORE_PASSWORD_MISSING');
    expect(await decryptCipher((await db.getFactoryJob(job.id))!.storefront_password_cipher)).toBe('from-the-store');
  });

  // 2026-12-15: Rebuild skipped this check, so on a locked store it stopped again at its first page check.
  it('Rebuild on a locked store with no password asks for it first, and the box then says Save and rebuild', async () => {
    const { factoryScheduler } = await import('../server/factory/scheduler');
    const rebuild = vi.spyOn(factoryScheduler, 'rebuild').mockResolvedValue(undefined as never);
    const shopC = `pwrebuild-${Math.random().toString(36).slice(2, 8)}.myshopify.com`;
    const { workspace } = await fixture('pw-rebuild');
    const job = await newJob(workspace, { store: shopC });
    await db.updateFactoryJob(job.id, { status: 'converged', status_detail: 'Done' });
    sync.setStorefrontLockCheckForTests(async () => true);
    const refused = await fetch(`${base}/jobs/${job.id}/rebuild`, { method: 'POST' });
    expect(refused.status).toBe(409);
    const body = await refused.json();
    expect(body.code).toBe('STORE_PASSWORD_MISSING');
    expect(body.error).toContain('then press Save and rebuild');
    expect(rebuild).not.toHaveBeenCalled();
    const shown = (await (await fetch(`${base}/jobs/${job.id}`)).json()).job;
    expect(shown).toMatchObject({ status: 'blocked', needs_store_password: true, store_password_resume: true, store_password_rebuild: true });
    expect(shown.status_detail).toMatch(/^Waiting for the store password to rebuild/);
    // With the password saved, Rebuild runs.
    expect((await fetch(`${base}/jobs/${job.id}/storefront-password`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ password: 'Blue-Door-7' }) })).status).toBe(200);
    const again = await fetch(`${base}/jobs/${job.id}/rebuild`, { method: 'POST' });
    expect((await again.json().catch(() => ({}))).code).not.toBe('STORE_PASSWORD_MISSING');
    expect(rebuild).toHaveBeenCalledTimes(1);
    rebuild.mockRestore();
  });

  it('"Remove keys" really clears the build\'s keys and password', async () => {
    const shopB = `pwpurge-${Math.random().toString(36).slice(2, 8)}.myshopify.com`;
    const { workspace } = await fixture('pw-purge');
    const job = await newJob(workspace, { store: shopB, password: 'to-be-removed' });
    const purged = await fetch(`${base}/keys/purge`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ storeUrl: shopB }) });
    expect(purged.status).toBe(200);
    const after = (await db.getFactoryJob(job.id))!;
    expect(after.client_id_cipher).toBe('');
    expect(after.client_secret_cipher).toBe('');
    expect(after.storefront_password_cipher ?? null).toBeNull();
  });
});

// =================================================================================================
describe('SEC-11: redaction by value and by pattern', () => {
  afterEach(() => { clearMintKeys(); redact.clearJobTokens(); });

  it('replaces the values of one build, also URL-encoded and JSON-escaped; short values only as whole words', async () => {
    const job = await newJob(path.join(tmp, 'redact-values'), { password: 'p@ss "word"/42' });
    const key = startMintRun(job.id);
    redact.rememberJobToken(job.id, 'shpat_tokenvalue12345');
    const text = [`a p@ss "word"/42 b`, encodeURIComponent('p@ss "word"/42'), JSON.stringify({ pw: 'p@ss "word"/42' }), `X ${key} Y`, 'shpat_tokenvalue12345', 'shpss_groupbsecret123456'].join(' | ');
    const out = redact.redactForJob(job, text);
    expect(out).not.toContain('p@ss');
    expect(out).not.toContain(key);
    expect(out).not.toContain('tokenvalue12345');
    expect(out).not.toContain('groupbsecret123456');
    // A 4–7 character value: only as a whole word.
    expect(redact.redactValues('pin 1234 and 12345 and a1234', ['1234'])).toBe('pin [hidden] and 12345 and a1234');
    expect(redact.redactValues('abc', ['abc'])).toBe('abc'); // under 4 characters: never
  });

  it('scrubSecrets knows more prefixes and named values', () => {
    const samples = [
      'sk_live_51HabcdefGHIJ', 'rk_test_abcdefgh1234', 'whsec_abcdef123456', `ghp_${'a'.repeat(36)}`, `github_pat_${'b'.repeat(30)}`,
      'xoxb-1234567890-abcdef', 'AKIAABCDEFGHIJKLMNOP', `AIza${'c'.repeat(35)}`, 'sk-or-v1-abcdef', 'sk-proj-abcdef', 'shppa_abcdef', 'shpua_abcdef',
    ];
    for (const sample of samples) expect(redact.scrubSecrets(`x ${sample} y`), sample).not.toContain(sample);
    expect(redact.scrubSecrets('FACTORY_MINT_KEY=abcdefghijklmnop')).toBe('FACTORY_MINT_KEY=[hidden]');
    expect(redact.scrubSecrets('X-Shopify-Access-Token: abcdefghijkl')).toBe('X-Shopify-Access-Token: [hidden]');
    expect(redact.scrubSecrets('Authorization: Bearer abcdefghijklmnopqrstuv')).toBe('Authorization: Bearer [hidden]');
    expect(redact.scrubSecrets('-----BEGIN PRIVATE KEY-----\nMIIabc\n-----END PRIVATE KEY-----')).toBe('[private key [hidden]]');
    // Ordinary words stay.
    expect(redact.scrubSecrets('respects rate limits; skip the task')).toBe('respects rate limits; skip the task');
  });
});

// =================================================================================================
describe('SEC-04: the runner writes the bill', () => {
  it('cost reports are checked: a negative or broken report adds nothing; prices come from the runner', () => {
    const parts = ledger.costParts({ parts: [
      { kind: 'message', model: 'claude-sonnet-4-5', input: 1000, output: 100, cacheRead: 0, cacheWrite5m: 0, cacheWrite1h: 0 },
      { kind: 'message', model: 'claude-sonnet-4-5', input: -1e9, output: Number.NaN, cacheRead: -5, cacheWrite5m: 0, cacheWrite1h: 0 },
      { kind: 'refund', model: 'x', input: 10 },
      'not a part',
    ] });
    expect(parts).toHaveLength(2);
    expect(parts[1]).toMatchObject({ kind: 'message', model: 'x', input: 10 }); // an unknown kind counts as a message
    const { usd, lines } = ledger.ledgerLines(parts, 'session-1');
    expect(usd).toBeGreaterThan(0);
    expect(lines.every((line) => line.usd >= 0)).toBe(true);
    // The engine's own `usd` number is never used.
    expect(ledger.ledgerLines(ledger.costParts({ usd: -500, parts: [] }), 's').usd).toBe(0);
  });

  it('hosted ledgers live outside the builds folder; an old ledger is carried over once', async () => {
    process.env.MANASITES_LEDGER_DIR = path.join(tmp, 'data', 'ledgers');
    try {
      const jobId = 'carry-job';
      const legacy = path.join(ledger.legacyLedgerDir(), `${jobId}.jsonl`);
      await mkdir(path.dirname(legacy), { recursive: true });
      await writeFile(legacy, JSON.stringify({ usd: 2.5 }) + '\n');
      expect(ledger.readableLedgerPath(jobId)).toBe(legacy);
      const { lines } = ledger.ledgerLines([{ kind: 'message', model: 'claude-sonnet-4-5', input: 1000, output: 100, cacheRead: 0, cacheWrite5m: 0, cacheWrite1h: 0 }], 's');
      await ledger.appendLedgerLines(jobId, lines);
      await ledger.appendLedgerLines(jobId, lines);
      const current = ledger.buildLedgerPath(jobId);
      expect(current.startsWith(path.join(tmp, 'data', 'ledgers'))).toBe(true);
      expect(ledger.readableLedgerPath(jobId)).toBe(current);
      expect(await ledgerTotal(current)).toBeCloseTo(2.5 + 2 * lines[0].usd, 9);
      expect((await readFile(current, 'utf8')).match(/"carried":true/g)).toHaveLength(1);
    } finally {
      delete process.env.MANASITES_LEDGER_DIR;
    }
  });

  it('stops every session of a build once the build total reaches the cap', () => {
    const stops: string[] = [];
    const a = ledger.watchBuildSpend('cap-job', 1, 2, () => stops.push('a'));
    const b = ledger.watchBuildSpend('cap-job', 1, 2, () => stops.push('b'));
    a.add(0.5);
    expect(stops).toEqual([]);
    b.add(-10); // ignored
    b.add(0.6);
    expect(stops.sort()).toEqual(['a', 'b']);
    a.add(1);
    expect(stops).toHaveLength(2); // once each
    a.release(); b.release();
    // A new run starts from the total it is given.
    const c = ledger.watchBuildSpend('cap-job', 0, 5, () => stops.push('c'));
    expect(c.total()).toBe(0);
    c.release();
  });
});

// =================================================================================================
describe('SEC-10: the server builds the permission policy', () => {
  it('from the template and the job record, with no extra rules and no empty host', async () => {
    const policy = await serverPermissionPolicy({ react_url: 'https://site.example.com/path', store_url: 'https://shop-x.myshopify.com' });
    expect(policy.allow).toContain('WebFetch(domain:site.example.com)');
    expect(policy.allow).toContain('WebFetch(domain:shop-x.myshopify.com)');
    expect(policy.deny).toContain('Bash(git push:*)');
    const template = JSON.parse(readFileSync('templates/factory/workspace/.claude/settings.json.tpl', 'utf8')) as { permissions: { allow: string[] } };
    expect(policy.allow).toHaveLength(template.permissions.allow.length);
    const none = await serverPermissionPolicy(null);
    expect(none.allow.some((rule) => rule.startsWith('WebFetch(domain:{{') || rule === 'WebFetch(domain:)')).toBe(false);
  });
});

// =================================================================================================
describe('SEC-16: limits for previews and uploads', () => {
  afterEach(() => { limits.resetLimits(); delete process.env.MANASITES_PREVIEWS_PER_DAY; delete process.env.MANASITES_UPLOADS_PER_DAY; });

  it('one preview at a time and a count per day', () => {
    process.env.MANASITES_PREVIEWS_PER_DAY = '2';
    const day = Date.UTC(2026, 11, 6, 12);
    expect(limits.claimPreview('acc', true, day)?.status).toBe(429);
    expect(limits.claimPreview('acc', false, day)).toBeNull();
    expect(limits.claimPreview('acc', false, day)).toBeNull();
    expect(limits.claimPreview('acc', false, day)?.error).toMatch(/limit of 2 previews/);
    expect(limits.claimPreview('other', false, day)).toBeNull(); // per account
    expect(limits.claimPreview('acc', false, day + 24 * 3600_000)).toBeNull(); // a new day
    process.env.MANASITES_PREVIEWS_PER_DAY = '0';
    for (let i = 0; i < 5; i += 1) expect(limits.claimPreview('acc', false, day)).toBeNull();
  });

  it('a hung preview stops blocking the account after its time is up', () => {
    // The run is checked before its first await, so it is still 'queued' (an unfinished phase).
    const run = intake.startPreview({ path: path.join(tmp, 'no-such-project') }, false, 'acc-hung');
    expect(intake.previewRunningFor('acc-hung', run.startedAt + 60_000)).toBe(true);
    expect(intake.previewRunningFor('acc-other', run.startedAt + 60_000)).toBe(false);
    expect(intake.previewRunningFor('acc-hung', run.startedAt + intake.PREVIEW_STALE_MS + 1)).toBe(false);
    expect(run.phase).toBe('stopped');
    expect(run.error).toMatch(/took too long/);
    expect(limits.claimPreview('acc-hung', intake.previewRunningFor('acc-hung'))).toBeNull();
  });

  it('a new preview replaces the account\'s unfinished one (owner 2026-12-09: Next, Back, Next)', () => {
    const old = intake.startPreview({ path: path.join(tmp, 'no-such-project') }, false, 'acc-again');
    const other = intake.startPreview({ path: path.join(tmp, 'no-such-project') }, false, 'acc-keep');
    expect(intake.previewRunningFor('acc-again', old.startedAt + 1000)).toBe(true);
    expect(intake.stopPreviewsFor('acc-again')).toBe(1);
    expect(old.phase).toBe('stopped');
    expect(old.error).toMatch(/newer preview replaced/);
    expect(intake.previewRunningFor('acc-again', old.startedAt + 1000)).toBe(false);
    expect(limits.claimPreview('acc-again', intake.previewRunningFor('acc-again'))).toBeNull();
    expect(other.phase).not.toBe('stopped'); // another account's preview is left alone
    intake.stopPreview(other.id);
  });

  it('the same files or link again get the run still going or the last picture (owner 2026-12-13: Back / Next)', async () => {
    const source = { path: path.join(tmp, 'no-such-project') };
    const going = intake.startPreview(source, false, 'acc-reuse');
    expect(intake.reusablePreview(source, 'acc-reuse', going.startedAt + 1000)).toBe(going);
    expect(intake.reusablePreview(source, 'acc-someone-else', going.startedAt + 1000)).toBeUndefined();
    expect(intake.reusablePreview({ path: path.join(tmp, 'another') }, 'acc-reuse', going.startedAt + 1000)).toBeUndefined();
    expect(intake.reusablePreview({ url: 'https://example.com' }, 'acc-reuse', going.startedAt + 1000)).toBeUndefined();
    // A run that failed (no such folder) is never reused.
    await intake.awaitPreview(going.id, 5000);
    expect(going.phase).toBe('failed');
    expect(intake.reusablePreview(source, 'acc-reuse')).toBeUndefined();
    // A finished picture: reused for 30 minutes while the file is there.
    const shot = path.join(tmp, 'shot.png');
    writeFileSync(shot, 'png');
    Object.assign(going, { phase: 'done', screenshotPath: shot, finishedAt: Date.now() });
    expect(intake.reusablePreview(source, 'acc-reuse')).toBe(going);
    expect(intake.reusablePreview(source, 'acc-reuse', Date.now() + intake.PREVIEW_REUSE_MS + 1)).toBeUndefined();
    rmSync(shot);
    expect(intake.reusablePreview(source, 'acc-reuse')).toBeUndefined();
  });

  it('the preview route reuses first (no new count), unless the wizard asks for a fresh picture', () => {
    const routes = readFileSync(path.join(process.cwd(), 'server/factory/routes.ts'), 'utf8');
    expect(routes).toMatch(/if \(request\.body\?\.fresh !== true\) \{\s*const reused = reusablePreview\(source, account\?\.id \?\? null\);[\s\S]{0,200}\}\s*\/\/ SEC-16[\s\S]{0,400}stopPreviewsFor\(account\.id\)/);
  });

  it('the preview route replaces the old preview before it checks the one-at-a-time rule', () => {
    const routes = readFileSync(path.join(process.cwd(), 'server/factory/routes.ts'), 'utf8');
    expect(routes).toMatch(/stopPreviewsFor\(account\.id\);\s*const refusal = claimPreview\(account\.id, previewRunningFor\(account\.id\)\)/);
  });

  it('one upload at a time and a count per day', () => {
    process.env.MANASITES_UPLOADS_PER_DAY = '2';
    const first = limits.claimUpload('acc');
    expect('release' in first).toBe(true);
    expect('refusal' in limits.claimUpload('acc')).toBe(true);
    if ('release' in first) first.release();
    const second = limits.claimUpload('acc');
    if ('release' in second) second.release();
    const third = limits.claimUpload('acc');
    expect('refusal' in third && third.refusal.error).toMatch(/limit of 2 uploads/);
  });

  it('an upload goes to disk as it arrives and stops at its limit', async () => {
    const root = path.join(tmp, 'intake-stream');
    const ok = await intake.receiveUpload(Readable.from([Buffer.alloc(1000, 1), Buffer.alloc(1000, 2)]), root, 4096);
    expect(ok.bytes).toBe(2000);
    expect((await readFile(ok.file)).length).toBe(2000);
    await expect(intake.receiveUpload(Readable.from([Buffer.alloc(3000), Buffer.alloc(3000)]), root, 4096)).rejects.toBeInstanceOf(intake.UploadTooLarge);
    await expect(intake.receiveUpload(Readable.from([]), root, 4096)).rejects.toThrow(/No file received/);
    // Only the good upload is left in the incoming folder.
    expect(await readdir(path.join(root, '_incoming'))).toEqual([path.basename(ok.file)]);
  });

  it('Caddy: a large body only for the upload route, 4 MB for every other app route', () => {
    const text = readFileSync('deploy/app/manasites.caddy', 'utf8');
    const start = text.indexOf('\napp.manasites.com {');
    const block = text.slice(start, text.indexOf('\n}', start));
    expect(block).toMatch(/@upload path \/api\/factory\/intake\/upload\s*\n\s*request_body @upload \{\s*max_size 210MiB\s*\}/);
    expect(block).toMatch(/@not_upload not path \/api\/factory\/intake\/upload\s*\n\s*request_body @not_upload \{\s*max_size 4MiB\s*\}/);
    expect(block).not.toMatch(/request_body \{/); // no limit without a matcher
  });
});

// =================================================================================================
describe('SEC-17: the origin check on write routes', () => {
  const run = (method: string, headers: Record<string, string>) => {
    let status = 0; let passed = false;
    const request = { method, headers: { host: 'app.example.test', ...headers } } as unknown as Request;
    const response = { status(code: number) { status = code; return this; }, json() { return this; } } as unknown as Response;
    requireSameOrigin(request, response, (() => { passed = true; }) as NextFunction);
    return passed ? 'next' : status;
  };
  const cookie = `${hostedConfig.cookieName}=tbw_abc`;

  it('refuses a write with the session cookie and no Origin; lets a cookie-less script through', () => {
    expect(run('POST', { cookie })).toBe(403);
    expect(run('DELETE', { cookie: `other=1; ${cookie}` })).toBe(403);
    expect(run('POST', {})).toBe('next');
    expect(run('POST', { cookie: 'other=1' })).toBe('next');
    expect(run('GET', { cookie })).toBe('next');
  });

  it('checks Origin and Sec-Fetch-Site', () => {
    expect(run('POST', { cookie, origin: 'http://app.example.test' })).toBe('next');
    expect(run('POST', { cookie, origin: 'http://app.example.test', 'sec-fetch-site': 'same-origin' })).toBe('next');
    expect(run('POST', { cookie, origin: 'https://evil.example' })).toBe(403);
    expect(run('POST', { cookie, origin: 'null' })).toBe(403);
    expect(run('POST', { origin: 'null' })).toBe(403);
    expect(run('POST', { cookie, origin: 'file:///x' })).toBe(403);
    expect(run('POST', { 'sec-fetch-site': 'cross-site' })).toBe(403);
    expect(run('POST', { 'sec-fetch-site': 'same-site' })).toBe(403);
    expect(run('POST', { cookie, origin: 'http://app.example.test', 'sec-fetch-site': 'cross-site' })).toBe(403);
  });
});

