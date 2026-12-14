// 2026-12-13 (store safety audit, owner: "anything mis-set that can lead to devastating consequences"):
// a build never writes to the store's LIVE theme. The real workspace scripts (push.mjs,
// qa/bootstrap-theme.mjs) run here against an in-memory fake Shopify (a fetch swapped in at start), so
// every call they make is recorded.
import { execFile } from 'node:child_process';
import { copyFile, mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { promisify } from 'node:util';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { encrypt } from '../server/security';
import { buildThemeIsLive } from '../server/factory/theme-sync';
import { refreshSafetyScripts } from '../server/factory/scaffolder';
import type { FactoryJobRecord } from '../server/db';

const run = promisify(execFile);
const TEMPLATES = path.join(__dirname, '..', 'templates', 'factory', 'workspace');
const dirs: string[] = [];
afterEach(async () => { vi.unstubAllGlobals(); while (dirs.length) await rm(dirs.pop()!, { recursive: true, force: true }); });

type Theme = { id: number; name: string; role: string };

/** The fake store: answers the calls the scripts make and writes each one to calls.log. */
const FAKE_FETCH = `
import { appendFileSync } from 'node:fs';
const themes = JSON.parse(process.env.FAKE_THEMES);
const log = (line) => appendFileSync(process.env.FAKE_LOG, line + '\\n');
const json = (body, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
globalThis.fetch = async (url, init = {}) => {
  const method = (init.method || 'GET').toUpperCase();
  const u = new URL(String(url));
  log(method + ' ' + u.pathname);
  if (u.hostname === 'mint.test') return json({ access_token: 'shpat_fake', scope: 'write_themes', host: 'fake-store.myshopify.com' });
  const one = u.pathname.match(/\\/themes\\/(\\d+)\\.json$/);
  if (one && method === 'GET') { const theme = themes.find((t) => String(t.id) === one[1]); return theme ? json({ theme }) : json({ errors: 'Not Found' }, 404); }
  if (u.pathname.endsWith('/themes.json') && method === 'GET') return json({ themes });
  if (u.pathname.endsWith('/themes.json') && method === 'POST') { const body = JSON.parse(init.body); return json({ theme: { id: 999, name: body.theme.name, role: 'unpublished' } }, 201); }
  if (/\\/themes\\/\\d+\\/assets\\.json$/.test(u.pathname) && method === 'PUT') return json({ asset: {} });
  return json({ errors: 'unexpected call' }, 500);
};
`;

async function workspace(themes: Theme[], ownThemeId: number | null) {
  const dir = await mkdtemp(path.join(tmpdir(), 'live-guard-'));
  dirs.push(dir);
  await mkdir(path.join(dir, 'qa', 'state'), { recursive: true });
  await mkdir(path.join(dir, 'sections'), { recursive: true });
  await copyFile(path.join(TEMPLATES, 'push.mjs'), path.join(dir, 'push.mjs'));
  await copyFile(path.join(TEMPLATES, 'qa', 'lib.mjs'), path.join(dir, 'qa', 'lib.mjs'));
  await copyFile(path.join(TEMPLATES, 'qa', 'bootstrap-theme.mjs'), path.join(dir, 'qa', 'bootstrap-theme.mjs'));
  await writeFile(path.join(dir, 'fake-fetch.mjs'), FAKE_FETCH);
  await writeFile(path.join(dir, 'TARGET_SITE_INFO.txt'), 'Target site:\n\nhttps://shop.example.com\n\nStore:\nhttps://fake-store.myshopify.com\n');
  await writeFile(path.join(dir, 'job.json'), JSON.stringify({ mint_url: 'https://mint.test/mint', dev_theme_name: 'Axiom (Manasites draft)' }));
  if (ownThemeId) await writeFile(path.join(dir, 'qa', 'state', 'theme.json'), JSON.stringify({ host: 'fake-store.myshopify.com', dev_theme_id: ownThemeId }));
  await writeFile(path.join(dir, 'sections', 'hero.liquid'), '<section>hero</section>');
  return dir;
}

async function script(dir: string, file: string, themes: Theme[], env: Record<string, string> = {}) {
  const logFile = path.join(dir, 'calls.log');
  await writeFile(logFile, '');
  const result = await run(process.execPath, ['--import', './fake-fetch.mjs', file], {
    cwd: dir, env: { ...process.env, FAKE_THEMES: JSON.stringify(themes), FAKE_LOG: logFile, FACTORY_MINT_KEY: 'run-key', ...env },
  }).then((ok) => ({ code: 0, out: ok.stdout + ok.stderr }), (error: { code?: number; stdout?: string; stderr?: string }) => ({ code: error.code ?? 1, out: `${error.stdout ?? ''}${error.stderr ?? ''}` }));
  return { ...result, calls: (await readFile(logFile, 'utf8')).trim().split('\n').filter(Boolean) };
}

const LIVE: Theme = { id: 101, name: 'Axiom (Manasites draft)', role: 'main' };
const DRAFT: Theme = { id: 202, name: 'Axiom (Manasites draft)', role: 'unpublished' };
const puts = (calls: string[]) => calls.filter((call) => call.startsWith('PUT '));

describe('push.mjs never writes to the live theme', () => {
  it("refuses when the build's own theme is live now (the owner published it), and sends nothing", async () => {
    const dir = await workspace([LIVE], LIVE.id);
    const result = await script(dir, 'push.mjs', [LIVE]);
    expect(result.code).toBe(3);
    expect(result.out).toContain("is the store's LIVE theme");
    expect(puts(result.calls)).toEqual([]);
  }, 30_000);

  it('refuses a THEME_ID that names the live theme', async () => {
    const dir = await workspace([LIVE, DRAFT], DRAFT.id);
    const result = await script(dir, 'push.mjs', [LIVE, DRAFT], { THEME_ID: String(LIVE.id) });
    expect(result.code).toBe(3);
    expect(puts(result.calls)).toEqual([]);
  }, 30_000);

  it('pushes to a draft theme as before', async () => {
    const dir = await workspace([LIVE, DRAFT], DRAFT.id);
    const result = await script(dir, 'push.mjs', [LIVE, DRAFT]);
    expect(result.code, result.out).toBe(0);
    expect(puts(result.calls)).toEqual([`PUT /admin/api/2025-01/themes/${DRAFT.id}/assets.json`]);
  }, 30_000);
});

describe('bootstrap-theme.mjs never takes over another theme', () => {
  const themeFile = async (dir: string) => JSON.parse(await readFile(path.join(dir, 'qa', 'state', 'theme.json'), 'utf8')) as { dev_theme_id: number };

  it("makes a new draft when the build's own theme is live now (Rebuild after publish)", async () => {
    const dir = await workspace([LIVE], LIVE.id);
    const result = await script(dir, 'qa/bootstrap-theme.mjs', [LIVE]);
    expect(result.code, result.out).toBe(0);
    expect(result.calls).toContain('POST /admin/api/2025-01/themes.json');
    expect((await themeFile(dir)).dev_theme_id).toBe(999);
  }, 30_000);

  it('never reuses a theme only because it has the same name (the live one, or another build\'s draft)', async () => {
    const dir = await workspace([LIVE, DRAFT], null);
    const result = await script(dir, 'qa/bootstrap-theme.mjs', [LIVE, DRAFT]);
    expect(result.code, result.out).toBe(0);
    expect(result.calls).toContain('POST /admin/api/2025-01/themes.json');
    expect((await themeFile(dir)).dev_theme_id).toBe(999);
  }, 30_000);

  it("reuses the build's own draft theme on a retry", async () => {
    const dir = await workspace([LIVE, DRAFT], DRAFT.id);
    const result = await script(dir, 'qa/bootstrap-theme.mjs', [LIVE, DRAFT]);
    expect(result.code, result.out).toBe(0);
    expect(result.calls).not.toContain('POST /admin/api/2025-01/themes.json');
    expect((await themeFile(dir)).dev_theme_id).toBe(DRAFT.id);
  }, 30_000);
});

describe('the server asks before a run that writes to the theme', () => {
  const job = (workspacePath: string, extra: Partial<FactoryJobRecord> = {}) => ({
    id: 'job-1', delivery: 'store', store_url: 'https://fake-store.myshopify.com', workspace_path: workspacePath,
    client_id_cipher: encrypt('0123456789abcdef0123456789abcdef'), client_secret_cipher: encrypt('shpss_fake'),
    draft_theme_id: null, draft_theme_shop: null, ...extra,
  }) as unknown as FactoryJobRecord;
  const fakeShopify = (role: string | null) => vi.stubGlobal('fetch', vi.fn(async (url: string) => {
    if (String(url).endsWith('/admin/oauth/access_token')) return new Response(JSON.stringify({ access_token: 'shpat_fake' }), { status: 200 });
    if (role === null) return new Response('{}', { status: 404 });
    return new Response(JSON.stringify({ theme: { id: 101, role } }), { status: 200 });
  }));

  it('live: true; draft: false; unknown theme: false; no theme yet: null', async () => {
    const dir = await mkdtemp(path.join(tmpdir(), 'live-guard-')); dirs.push(dir);
    const bound = job(dir, { draft_theme_id: 101, draft_theme_shop: 'fake-store.myshopify.com' });
    fakeShopify('main'); expect(await buildThemeIsLive(bound)).toBe(true);
    fakeShopify('unpublished'); expect(await buildThemeIsLive(bound)).toBe(false);
    fakeShopify(null); expect(await buildThemeIsLive(bound)).toBe(false);
    fakeShopify('main'); expect(await buildThemeIsLive(job(dir))).toBeNull();
  });

  it('a download build (theme zip) never counts as live', async () => {
    expect(await buildThemeIsLive(job('/nowhere', { delivery: 'download' } as Partial<FactoryJobRecord>))).toBe(false);
  });

  it('Fix, Retry and Resume refuse on a live theme; Rebuild makes a new draft; Check stays allowed', async () => {
    const routes = await readFile(path.join(__dirname, '..', 'server', 'factory', 'routes.ts'), 'utf8');
    const route = (name: string) => routes.slice(routes.indexOf(`router.post('/jobs/:id/${name}'`), routes.indexOf('}));', routes.indexOf(`router.post('/jobs/:id/${name}'`)));
    for (const name of ['fix', 'retry', 'start']) expect(route(name)).toContain('if (await liveThemeRefused(job, response)) return;');
    expect(route('rebuild')).toContain('if (await buildThemeIsLive(target) === true) await startNewDraftTheme(target);');
    expect(route('check')).not.toContain('liveThemeRefused');
  });

  it('auto-publish runs only in the first build run, only once, and never picks a theme by name', async () => {
    const convergence = await readFile(path.join(__dirname, '..', 'server', 'factory', 'convergence.ts'), 'utf8');
    expect(convergence).toContain('if (mode) return');
    expect(convergence).toContain('if (await autoswapAlreadyDone(job)) return');
    expect(convergence).not.toContain('theme.name === job.dev_theme_name');
    expect(convergence).toContain("if (error instanceof DraftThemeError && error.code === 'live') { stop ??= { status: 'blocked', detail: LIVE_THEME_STOP }; return; }");
  });
});

describe('builds made before the guard get it on their next run', () => {
  it('an old push.mjs / bootstrap-theme.mjs is replaced; a current one and a missing one are left alone', async () => {
    const dir = await mkdtemp(path.join(tmpdir(), 'live-guard-')); dirs.push(dir);
    await mkdir(path.join(dir, 'qa'), { recursive: true });
    await writeFile(path.join(dir, 'push.mjs'), '// old push without the guard\n');
    expect(await refreshSafetyScripts(dir)).toEqual(['push.mjs']);
    expect(await readFile(path.join(dir, 'push.mjs'), 'utf8')).toContain("never write to the store's LIVE theme");
    expect(await refreshSafetyScripts(dir)).toEqual([]);
    const convergence = await readFile(path.join(__dirname, '..', 'server', 'factory', 'convergence.ts'), 'utf8');
    expect(convergence).toContain('await refreshSafetyScripts(job.workspace_path);');
  });
});
