// Builds & usage on the web app (server/hosted/admin-insights.ts): one row per account from the
// Cloud's accounts + this server's web builds, stores and AI usage log (counts, tokens, cost,
// queue), search/filter/sort/paging over 1,000 accounts, the CSV, the incremental read of the usage
// log, and the owner gate (non-owners 404 like every admin route, signed out 401). A fake Cloud
// answers /v1/web (sign-in) and /v1/admin/insights/*.
import { appendFile, mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import path from 'node:path';
import express from 'express';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { buildRows, createUsageAggregator, queryRows, rowsCsv, type CloudAccountInsight, type JobUsage, type RowInputs } from '../server/hosted/admin-insights';

const NOW = Date.parse('2026-11-28T12:00:00Z');
const iso = (ms: number) => new Date(ms).toISOString();
const account = (id: string, email: string, patch: Partial<CloudAccountInsight> = {}): CloudAccountInsight => ({
  id, email, name: null, company: null, plan: 'web', usable: true, createdAt: iso(NOW - 90 * 86_400_000), devices: 0, paidCents: 0, desktop: null, web: null, ...patch,
});
const desktop = (patch: Partial<NonNullable<CloudAccountInsight['desktop']>> = {}): NonNullable<CloudAccountInsight['desktop']> => ({
  builds: 0, done: 0, failed: 0, running: 0, stopped: 0, last30: 0, lastBuildAt: null, stores: 0, tokensIn: 0, tokensOut: 0, cacheRead: 0, cacheWrite: 0, aiCostUsd: null, buildsWithUsage: 0, bestScore: null, ...patch,
});
type Job = RowInputs['jobs'][number];
const job = (id: string, accountId: string, status: string, patch: Partial<Job> = {}): Job => ({ id, account_id: accountId, status, created_at: iso(NOW - 86_400_000), started_at: null, store_url: 'https://one.myshopify.com', best_score: null, last_score: null, ...patch });

describe('rows per account', () => {
  const usage = new Map<string, JobUsage>([
    ['j1', { input: 1000, output: 400, cacheRead: 5000, cacheWrite: 100, usd: 0.25, calls: 3, first: NOW, last: NOW }],
    ['j2', { input: 10, output: 20, cacheRead: 0, cacheWrite: 0, usd: 0.0125, calls: 1, first: NOW, last: NOW }],
  ]);
  const inputs = (): RowInputs => ({
    accounts: [
      account('acc_web', 'web@example.com', { web: { runs: 3, last30: 2, chargedUsd: 1.75, aiCostUsd: 0.5, heldUsd: 0, lastRunAt: null }, paidCents: 2000 }),
      account('acc_desk', 'desk@example.com', { plan: 'desktop_studio', devices: 2, desktop: desktop({ builds: 5, done: 3, failed: 1, running: 1, last30: 4, stores: 2, lastBuildAt: iso(NOW - 3600_000), tokensIn: 100, tokensOut: 50, cacheRead: 1000, cacheWrite: 10, aiCostUsd: 1.2, buildsWithUsage: 2, bestScore: 0.91 }) }),
      account('acc_old', 'old-app@example.com', { plan: 'desktop_solo', desktop: desktop({ builds: 2, done: 2, stores: 1 }) }),
      account('acc_both', 'both@example.com', { plan: 'desktop_agency', desktop: desktop({ builds: 1, done: 1, stores: 1 }) }),
      account('acc_new', 'new@example.com'),
    ],
    desktopKnown: true,
    jobs: [
      job('j1', 'acc_web', 'converged', { best_score: 0.95, last_score: 0.9 }),
      job('j2', 'acc_web', 'queued', { created_at: iso(NOW - 40 * 86_400_000) }),
      job('j3', 'acc_web', 'cloning', { started_at: iso(NOW - 600_000) }),
      job('j4', 'acc_web', 'failed'),
      job('j5', 'acc_both', 'converged'),
      job('j6', 'acc_gone', 'blocked'),
      { ...job('j7', 'x', 'converged'), account_id: null }, // a desktop/internal build: never on anyone's row
    ],
    stores: [{ account_id: 'acc_web', shop_domain: 'one.myshopify.com' }, { account_id: 'acc_web', shop_domain: 'TWO.myshopify.com' }, { account_id: 'acc_web', shop_domain: 'two.myshopify.com' }, { account_id: null, shop_domain: 'z.myshopify.com' }],
    usage: (id) => usage.get(id) ?? null,
    now: NOW,
  });

  it('counts builds, stores, tokens, AI cost and credits per account, web and desktop', () => {
    const rows = new Map(buildRows(inputs()).map((row) => [row.id, row]));
    const web = rows.get('acc_web')!;
    expect(web.version).toBe('web');
    expect(web.stores).toEqual({ web: 2, desktop: null });
    expect(web.builds).toEqual({ total: 4, finished: 1, failed: 1, running: 1, queued: 1 });
    expect(web.web).toMatchObject({ tokensIn: 6110, tokensOut: 420, aiCostUsd: 0.2625, creditsSpentUsd: 1.75 });
    expect(web.bestScore).toBe(0.95);
    expect(web.active30).toBe(3); // j2 was made 40 days ago and never started
    expect(web.paidCents).toBe(2000);

    const desk = rows.get('acc_desk')!;
    expect(desk.version).toBe('desktop');
    expect(desk.stores).toEqual({ web: 0, desktop: 2 });
    expect(desk.builds).toEqual({ total: 5, finished: 3, failed: 1, running: 1, queued: 0 });
    expect(desk.desktop).toMatchObject({ tokensIn: 1110, tokensOut: 50, aiCostUsd: 1.2 });
    expect(desk.tokensIn).toBe(1110);
    expect(desk.bestScore).toBe(0.91);
    expect(desk.active30).toBe(4);
    // An older desktop app sent no AI numbers: unknown, not zero.
    expect(rows.get('acc_old')!.desktop).toMatchObject({ builds: 2, tokensIn: null, tokensOut: null, aiCostUsd: null });
    expect(rows.get('acc_both')!.version).toBe('both');
    expect(rows.get('acc_both')!.builds.total).toBe(2);
    expect(rows.get('acc_new')!.builds.total).toBe(0);
    // Web builds of an account the Cloud doesn't list still count (shown by id).
    expect(rows.get('acc_gone')).toMatchObject({ email: 'acc_gone', usable: null, paidCents: null, builds: { total: 1, failed: 1 } });
    expect(rows.size).toBe(6);
  });

  it('searches, filters, sorts, totals and pages', () => {
    const rows = buildRows(inputs());
    const all = queryRows(rows, {});
    expect(all.total).toBe(6);
    expect(all.counts).toMatchObject({ all: 6, web: 3, desktop: 2, both: 1, building: 2, none: 1, active30: 4 });
    expect(all.totals).toMatchObject({ accounts: 6, builds: 14, finished: 8, failed: 3, running: 2, queued: 1, webStores: 2, desktopStores: 4, creditsSpentUsd: 1.75, paidCents: 2000 });
    expect(all.totals.aiCostUsd).toBeCloseTo(0.2625, 6);
    expect(all.totals.ownAiCostUsd).toBeCloseTo(1.2, 6);
    expect(queryRows(rows, { sort: '-builds' }).items.map((row) => row.id).slice(0, 2)).toEqual(['acc_desk', 'acc_web']);
    expect(queryRows(rows, { sort: '-paid' }).items[0].id).toBe('acc_web');
    expect(queryRows(rows, { sort: '-active30' }).items[0].id).toBe('acc_desk');
    expect(queryRows(rows, { sort: 'email' }).items[0].email).toBe('acc_gone');
    expect(queryRows(rows, { q: 'DESK@' }).items.map((row) => row.id)).toEqual(['acc_desk']);
    expect(queryRows(rows, { filter: 'building' }).items.map((row) => row.id).sort()).toEqual(['acc_desk', 'acc_web']);
    expect(queryRows(rows, { filter: 'nonsense', sort: 'nonsense' })).toMatchObject({ filter: 'all', sort: '-last', total: 6 });
  });

  it('pages 1,000 accounts quickly and exports them as CSV without formulas', () => {
    const accounts = Array.from({ length: 1000 }, (_, index) => account(`acc_${index}`, `user${String(index).padStart(4, '0')}@example.com`, index % 3 ? {} : { plan: 'desktop_solo', desktop: desktop({ builds: index % 7, done: index % 7 }) }));
    accounts[0] = { ...accounts[0], name: '=HYPERLINK("http://evil")' };
    const jobs = Array.from({ length: 3000 }, (_, index) => job(`job${index}`, `acc_${index % 1000}`, index % 5 ? 'converged' : 'queued'));
    const started = performance.now();
    const rows = buildRows({ accounts, desktopKnown: true, jobs, stores: [], usage: () => null, now: NOW });
    const pages = [0, 50, 950].map((offset) => queryRows(rows, { sort: '-builds', limit: 50, offset }));
    expect(performance.now() - started).toBeLessThan(1500);
    expect(pages[0].total).toBe(1000);
    expect(pages[2].items).toHaveLength(50);
    expect(new Set(pages.flatMap((page) => page.items.map((row) => row.id))).size).toBe(150);
    expect(pages[0].items[0].builds.total).toBeGreaterThanOrEqual(pages[0].items[49].builds.total);
    expect(queryRows(rows, { limit: 5000 }).limit).toBe(200);
    const csv = rowsCsv(pages[0].all);
    expect(csv.split('\n')).toHaveLength(1001);
    expect(csv).toContain(`"'=HYPERLINK(""http://evil"")"`);
    expect(csv.split('\n')[0]).toContain('Desktop AI cost (USD, their own account, estimated)');
  });
});

describe('the AI usage log, read incrementally', () => {
  let dir: string;
  beforeAll(async () => { dir = await mkdtemp(path.join(tmpdir(), 'tb-insights-usage-')); });
  afterAll(async () => { await rm(dir, { recursive: true, force: true }); });

  it('adds only new lines, waits for a torn last line, and starts over when the file shrinks', async () => {
    const file = path.join(dir, 'ai-usage.jsonl');
    const line = (job: string | null, usd: number, input = 100, output = 10) => `${JSON.stringify({ at: NOW, session: 's', model: 'm', kind: 'message', usd, input, output, cacheRead: 1, cacheWrite: 2, ...(job ? { job, jobName: job } : { purpose: 'internal' }) })}\n`;
    await writeFile(file, line('a', 0.5) + line('a', 0.25) + line(null, 9) + 'not json\n');
    const log = createUsageAggregator(() => file, 0);
    await log.refresh();
    expect(log.get('a')).toMatchObject({ input: 200, output: 20, cacheRead: 2, cacheWrite: 4, usd: 0.75, calls: 2 });
    expect(log.jobs().size).toBe(1); // internal calls are not a build
    const after = log.offset();
    const next = line('b', 1);
    await appendFile(file, line('a', 0.25) + next.slice(0, 20)); // the writer is mid-line
    await log.refresh();
    expect(log.offset()).toBeGreaterThan(after);
    expect(log.get('a')!.calls).toBe(3);
    expect(log.get('b')).toBeNull();
    await appendFile(file, next.slice(20));
    await log.refresh();
    expect(log.get('b')).toMatchObject({ usd: 1, calls: 1 });
    await writeFile(file, line('c', 2)); // rotated / replaced: smaller than what was read
    await log.refresh();
    expect(log.get('a')).toBeNull();
    expect(log.get('c')!.usd).toBe(2);
    await rm(file);
    await log.refresh();
    expect(log.jobs().size).toBe(0);
  });
});

// ---- over HTTP, with a fake Cloud ------------------------------------------------------------------

const ADMIN_TOKEN = 'tba_admin-token-for-tests-0123456789abcdef';
const SERVICE = 'svc-insights-test-0123456789abcdef0123456789';
const ENV_KEYS = ['MANASITES_HOSTED', 'MANASITES_HOSTED_DEMO', 'MANASITES_HOSTED_SERVICE_TOKEN', 'MANASITES_CLOUD_URL', 'MANASITES_CLOUD_PUBKEY', 'MANASITES_CLOUD_ADMIN_TOKEN', 'MANASITES_DATA_DIR', 'FACTORY_WORKSPACE_ROOT', 'APP_URL', 'MANASITES_ADMIN_EMAILS', 'MANASITES_ENGINE_USAGE_LOG'];

describe('the routes', () => {
  const saved: Record<string, string | undefined> = {};
  let tmp: string; let cloudServer: Server; let appServer: Server; let base: string;
  let owner: string; let customer: string;
  const insightCalls: string[] = [];
  let insightsMissing = false;

  const listen = (app: express.Express) => new Promise<Server>((resolve) => { const server = app.listen(0, '127.0.0.1', () => resolve(server)); });
  function fakeCloud() {
    const app = express();
    app.use(express.json());
    const sessions = new Map<string, { id: string; email: string }>();
    const credits = { balanceUsd: 10, heldUsd: 0, availableUsd: 10, markup: 2 };
    app.post('/v1/web/auth/start', (_request, response) => { response.json({ ok: true, expiresInSec: 600 }); });
    app.post('/v1/web/auth/verify', (request, response) => {
      const email = String(request.body.email).toLowerCase();
      const token = `tbw_${Buffer.from(email).toString('base64url').padEnd(24, 'x')}`;
      sessions.set(token, { id: email.startsWith('owner') ? 'acc_owner' : 'acc_cust', email });
      response.json({ sessionToken: token, expiresAt: iso(Date.now() + 86_400_000), account: { ...sessions.get(token), plan: 'web', usable: true }, credits });
    });
    app.get('/v1/web/session', (request, response) => {
      const found = sessions.get(String(request.header('x-manasites-session')));
      if (!found) { response.status(401).json({ code: 'SIGNED_OUT', message: 'Signed out.' }); return; }
      response.json({ account: { ...found, plan: 'web', usable: true }, credits, expiresAt: iso(Date.now() + 86_400_000) });
    });
    app.use('/v1/admin', (request, response, next) => {
      if (request.headers.authorization !== `Bearer ${ADMIN_TOKEN}`) { response.status(401).json({ code: 'UNAUTHORIZED', message: 'no' }); return; }
      insightCalls.push(request.path);
      if (insightsMissing && request.path.startsWith('/insights')) { response.status(404).json({ code: 'NOT_FOUND', message: 'Not found.' }); return; }
      next();
    });
    app.get('/v1/admin/insights/accounts', (_request, response) => {
      response.json({ accounts: [
        account('acc_cust', 'customer@example.com', { web: { runs: 2, last30: 2, chargedUsd: 3.5, aiCostUsd: 1.75, heldUsd: 0, lastRunAt: null } }),
        account('acc_desk', 'agency@example.com', { plan: 'desktop_studio', desktop: desktop({ builds: 3, done: 2, running: 1, stores: 1, tokensIn: 500, tokensOut: 100, aiCostUsd: 0.4, buildsWithUsage: 1 }) }),
      ] });
    });
    app.get('/v1/admin/insights/queue', (_request, response) => {
      response.json({ items: [{ id: 'bld_1', accountId: 'acc_desk', email: 'agency@example.com', name: 'Agency shop', store: 'agency.myshopify.com', createdAt: iso(Date.now() - 120_000), lastSeenAt: iso(Date.now()), stepsDone: 4, openSteps: ['page:home', 'page:about'], aiCostUsd: 0.2, tokensIn: 300, tokensOut: 40 }] });
    });
    app.get('/v1/admin/insights/accounts/:id', (request, response) => {
      response.json({ desktop: { total: 0, stores: [], builds: [] }, webRuns: [{ jobId: webJobId, runs: 2, chargedUsd: 3.5, aiCostUsd: 1.75, heldUsd: 0, lastRunAt: null }], accountId: request.params.id });
    });
    app.get('/v1/admin/customers', (_request, response) => { response.json({ items: [{ id: 'acc_cust', email: 'customer@example.com', plan: 'web', status: 'active', createdAt: null, totalPaidCents: 900 }], total: 1 }); });
    app.get('/v1/web/usage', (_request, response) => { response.json({ byAccount: [{ accountId: 'acc_cust', email: 'customer@example.com', runs: 2, aiCostUsd: 1.75, chargedUsd: 3.5, marginUsd: 1.75, openHoldsUsd: 0, untrackedRuns: 0 }] }); });
    return app;
  }

  let webJobId = '';
  async function call(cookie: string | null, route: string) {
    const response = await fetch(`${base}${route}`, { headers: cookie ? { Cookie: cookie } : {} });
    const text = await response.text();
    let body: any = text; try { body = JSON.parse(text); } catch { /* CSV */ }
    return { status: response.status, body, text, headers: response.headers };
  }
  async function signIn(email: string) {
    const response = await fetch(`${base}/api/hosted/auth/verify`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email, code: '123456' }) });
    expect(response.status).toBe(200);
    return response.headers.getSetCookie().find((entry) => entry.startsWith('tb_session='))!.split(';')[0];
  }

  beforeAll(async () => {
    for (const key of ENV_KEYS) saved[key] = process.env[key];
    tmp = await mkdtemp(path.join(tmpdir(), 'tb-insights-http-'));
    cloudServer = await listen(fakeCloud());
    const usageLog = path.join(tmp, 'ai-usage.jsonl');
    Object.assign(process.env, {
      MANASITES_HOSTED: '1', MANASITES_HOSTED_DEMO: '1', MANASITES_HOSTED_SERVICE_TOKEN: SERVICE, MANASITES_CLOUD_ADMIN_TOKEN: ADMIN_TOKEN,
      MANASITES_CLOUD_URL: `http://127.0.0.1:${(cloudServer.address() as AddressInfo).port}`, MANASITES_DATA_DIR: path.join(tmp, 'data'),
      FACTORY_WORKSPACE_ROOT: path.join(tmp, 'builds'), APP_URL: 'http://localhost:5180', MANASITES_ADMIN_EMAILS: 'owner@example.com', MANASITES_ENGINE_USAGE_LOG: usageLog,
    });
    delete process.env.MANASITES_CLOUD_PUBKEY;
    vi.resetModules();
    const { db } = await import('../server/db');
    const make = (name: string, status: string) => db.createFactoryJob({ name, slug: name.toLowerCase().replace(/\W+/g, '-'), workspace_path: path.join(tmp, 'builds', name), react_url: 'https://site.example.com', store_url: 'https://cust-shop.myshopify.com', client_id_cipher: 'cipher-id', client_secret_cipher: 'cipher-secret', storefront_password_cipher: null, prefix: 'cs', dev_theme_name: name, autoswap: false, auto_qa: false, qa_mode: 'both', qa_engine: 'playwright', max_iterations: 3, score_threshold: 0.9, account_id: 'acc_cust' }, status);
    const running = await make('Running shop', 'queued');
    await db.updateFactoryJob(running.id, { status: 'cloning', started_at: iso(Date.now() - 300_000), status_detail: 'Building pages (2 of 5 steps done)' });
    webJobId = running.id;
    await make('Waiting shop', 'queued');
    await db.upsertFactoryStore({ label: 'Customer shop', shop_domain: 'cust-shop.myshopify.com', client_id: 'public-client-id-123', client_secret_cipher: 'cipher-secret', storefront_password_cipher: null, account_id: 'acc_cust' });
    await mkdir(path.dirname(usageLog), { recursive: true });
    await writeFile(usageLog, `${JSON.stringify({ at: Date.now(), session: 's', model: 'claude-sonnet', kind: 'message', usd: 0.5, input: 1000, output: 200, cacheRead: 0, cacheWrite: 0, job: running.id, jobName: 'Running shop', purpose: 'build' })}\n`);
    const { mountHostedApi } = await import('../server/hosted/mount');
    const app = express();
    app.use(express.json());
    mountHostedApi(app);
    appServer = await listen(app);
    base = `http://127.0.0.1:${(appServer.address() as AddressInfo).port}`;
    owner = await signIn('owner@example.com');
    customer = await signIn('customer@example.com');
  }, 60_000);

  afterAll(async () => {
    appServer?.closeAllConnections();
    await new Promise((resolve) => (appServer ? appServer.close(resolve) : resolve(null)));
    cloudServer?.closeAllConnections();
    await new Promise((resolve) => (cloudServer ? cloudServer.close(resolve) : resolve(null)));
    for (const key of ENV_KEYS) { if (saved[key] === undefined) delete process.env[key]; else process.env[key] = saved[key]; }
    await rm(tmp, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
  });

  it('only the owner gets in: signed out 401, a customer 404', async () => {
    for (const route of ['/api/hosted/admin/insights/accounts', '/api/hosted/admin/insights/queue', '/api/hosted/admin/insights/accounts/acc_cust', '/api/hosted/admin/insights/accounts?format=csv']) {
      expect((await call(null, route)).status, route).toBe(401);
      expect((await call(customer, route)).status, route).toBe(404);
    }
    expect(insightCalls).toEqual([]); // nothing reached the Cloud for them
  });

  it('gives the owner one row per account, the queue and one account, without secrets', async () => {
    const accounts = await call(owner, '/api/hosted/admin/insights/accounts?sort=-builds');
    expect(accounts.status).toBe(200);
    expect(accounts.headers.get('cache-control')).toBe('no-store');
    expect(accounts.body).toMatchObject({ total: 2, desktopKnown: true, cloudNote: null, sort: '-builds' });
    const [first, second] = accounts.body.items;
    expect(first).toMatchObject({ id: 'acc_desk', version: 'desktop', builds: { total: 3, running: 1 }, desktop: { tokensIn: 500, aiCostUsd: 0.4 } });
    expect(second).toMatchObject({ id: 'acc_cust', version: 'web', stores: { web: 1 }, builds: { total: 2, running: 1, queued: 1 }, web: { tokensIn: 1000, tokensOut: 200, aiCostUsd: 0.5, creditsSpentUsd: 3.5 } });

    const queue = await call(owner, '/api/hosted/admin/insights/queue');
    expect(queue.body.items.map((item: any) => [item.kind, item.state])).toEqual([['web', 'running'], ['desktop', 'running'], ['web', 'queued']]);
    expect(queue.body.items[0]).toMatchObject({ email: 'customer@example.com', store: 'cust-shop.myshopify.com', stage: 'Building pages', aiCostUsd: 0.5, ownAccount: false });
    expect(queue.body.items[0].elapsedSec).toBeGreaterThanOrEqual(299);
    expect(queue.body.items[1]).toMatchObject({ build: 'Agency shop', stage: 'Page /, Page /about', detail: '4 steps done', ownAccount: true, aiCostUsd: 0.2 });
    expect(queue.body.items[2]).toMatchObject({ build: 'Waiting shop', position: 1 });

    const one = await call(owner, '/api/hosted/admin/insights/accounts/acc_cust');
    expect(one.body.web.stores).toEqual([expect.objectContaining({ domain: 'cust-shop.myshopify.com', label: 'Customer shop' })]);
    expect(one.body.web.builds.find((build: any) => build.id === webJobId)).toMatchObject({ store: 'cust-shop.myshopify.com', tokensIn: 1000, aiCostUsd: 0.5, runs: 2, creditsUsd: 3.5 });
    const all = JSON.stringify([accounts.body, queue.body, one.body]);
    for (const secret of ['cipher-secret', 'cipher-id', 'public-client-id-123', ADMIN_TOKEN, SERVICE, path.join(tmp, 'builds')]) expect(all).not.toContain(secret);

    const csv = await call(owner, '/api/hosted/admin/insights/accounts?format=csv&filter=web');
    expect(csv.headers.get('content-type')).toContain('text/csv');
    expect(csv.text.split('\n')).toHaveLength(2);
    expect(csv.text).toContain('customer@example.com');
  });

  it('with an older Cloud: the customer list and web credits, desktop unknown', async () => {
    insightsMissing = true;
    try {
      const accounts = await call(owner, '/api/hosted/admin/insights/accounts?fresh=1');
      expect(accounts.body).toMatchObject({ desktopKnown: false, total: 1 });
      expect(accounts.body.cloudNote).toMatch(/newest account service/);
      expect(accounts.body.items[0]).toMatchObject({ id: 'acc_cust', paidCents: 900, desktop: null, web: { creditsSpentUsd: 3.5 } });
      const queue = await call(owner, '/api/hosted/admin/insights/queue');
      expect(queue.body.items.every((item: any) => item.kind === 'web')).toBe(true);
      expect(queue.body.cloudNote).toMatch(/update/);
    } finally { insightsMissing = false; }
  });
});
