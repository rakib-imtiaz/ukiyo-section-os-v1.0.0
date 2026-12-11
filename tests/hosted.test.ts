// Hosted mode (MANASITES_HOSTED=1) end to end on one machine: a real Manasites Cloud (test harness),
// the hosted API mounted on its own Express app, two customers. Proves that every build, store,
// preview and setting belongs to one account (another account gets 404 and sees nothing), that the
// operator surfaces don't exist, and that credits are held before a build and charged after it
// (engine cost × markup). The engine plays a scripted fake model — no API call, no Shopify store
// (MANASITES_HOSTED_DEMO=1 keeps every store-contacting route from going out).
import { mkdtemp, readdir, rm, writeFile } from 'node:fs/promises';
import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import path from 'node:path';
import express from 'express';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import type { ScriptedTurn } from '../engine/src/client';
import { startTestCloud, type TestCloud } from '../cloud/tests/helpers';

const SERVICE = 'svc-hosted-test-0123456789abcdef0123456789';
const ENV_KEYS = ['MANASITES_HOSTED', 'MANASITES_HOSTED_DEMO', 'MANASITES_HOSTED_ALLOW_PRIVATE_URLS', 'MANASITES_HOSTED_SERVICE_TOKEN', 'MANASITES_CLOUD_URL', 'MANASITES_CLOUD_PUBKEY', 'FACTORY_WORKSPACE_ROOT', 'MANASITES_DATA_DIR', 'MANASITES_ENGINE_FAKE_SCRIPT', 'MANASITES_BUILD_ENGINE', 'FACTORY_LAUNCH_STAGGER_SEC', 'MANASITES_HOSTED_BUDGET_USD', 'APP_URL', 'MANASITES_ADMIN_EMAILS', 'MANASITES_ENGINE_USAGE_LOG', 'MANASITES_AI_DAILY_CAP_USD', 'MANASITES_AI_MONTHLY_CAP_USD', 'MANASITES_BUILD_MODEL', 'MANASITES_HOSTED_STEP_BUILDS'];
const saved: Record<string, string | undefined> = {};

let tmp: string;
let cloud: TestCloud;
let server: Server;
let base: string;
let stopBilling: () => void;
type Scheduler = typeof import('../server/factory/scheduler');
type Db = typeof import('../server/db');
let scheduler: Scheduler['factoryScheduler'];
let dbm: Db;

interface Answer { status: number; body: any; headers: Headers }
async function call(cookie: string | null, method: string, route: string, body?: unknown, headers: Record<string, string> = {}): Promise<Answer> {
  const response = await fetch(`${base}${route}`, {
    method,
    // SEC-17: a browser sends Origin with every write; the app requires it when the session cookie is there.
    headers: { ...(body === undefined ? {} : { 'Content-Type': 'application/json' }), ...(cookie ? { Cookie: cookie, Origin: base } : {}), ...headers },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const text = await response.text();
  let parsed: unknown = text;
  try { parsed = text ? JSON.parse(text) : {}; } catch { /* not JSON */ }
  return { status: response.status, body: parsed, headers: response.headers };
}

async function signIn(email: string): Promise<{ cookie: string; account: { id: string; email: string }; setCookie: string }> {
  expect((await call(null, 'POST', '/api/hosted/auth/start', { email })).status).toBe(200);
  const response = await fetch(`${base}/api/hosted/auth/verify`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email, code: cloud.lastCode(email) }) });
  expect(response.status).toBe(200);
  const setCookie = response.headers.getSetCookie().find((entry) => entry.startsWith('tb_session='))!;
  const body = await response.json() as { account: { id: string; email: string } };
  return { cookie: setCookie.split(';')[0], account: body.account, setCookie };
}

const STORE = { storeUrl: 'demo-a.myshopify.com', clientId: 'a'.repeat(32), clientSecret: 'shpss_aaaaaaaaaaaaaaaa', label: 'Store A' };
const jobBody = (name: string, extra: Record<string, unknown> = {}) => ({ name, reactUrl: 'http://127.0.0.1:9/site', storeUrl: STORE.storeUrl, clientId: STORE.clientId, clientSecret: STORE.clientSecret, rightsConfirmed: true, ...extra });

async function waitFor(check: () => Promise<boolean>, ms = 60_000) {
  const until = Date.now() + ms;
  while (Date.now() < until) { if (await check()) return; await new Promise((resolve) => setTimeout(resolve, 250)); }
  throw new Error('timed out waiting');
}

beforeAll(async () => {
  for (const key of ENV_KEYS) saved[key] = process.env[key];
  tmp = await mkdtemp(path.join(tmpdir(), 'tb-hosted-'));
  cloud = await startTestCloud({ HOSTED_SERVICE_TOKEN: SERVICE, CLOUD_SIGNUP_CREDITS_USD: '20', CLOUD_CREDIT_MARKUP: '2' });
  // The app server runs on the real clock; the test Cloud starts on a fixed date. Bring the Cloud's
  // clock to now, so "this month" on the Usage page finds the runs it charged (failed once the
  // fixed date's month was over).
  cloud.advance(Date.now() - cloud.now());
  Object.assign(process.env, {
    MANASITES_HOSTED: '1', MANASITES_HOSTED_DEMO: '1', MANASITES_HOSTED_ALLOW_PRIVATE_URLS: '1', MANASITES_HOSTED_SERVICE_TOKEN: SERVICE,
    MANASITES_CLOUD_URL: cloud.base, FACTORY_WORKSPACE_ROOT: path.join(tmp, 'builds'), MANASITES_DATA_DIR: path.join(tmp, 'data'),
    FACTORY_LAUNCH_STAGGER_SEC: '0', APP_URL: 'http://localhost:5180', MANASITES_ADMIN_EMAILS: 'Owner@Example.com',
    // The credit sums below are worked out at Opus prices (hosted builds default to Sonnet otherwise).
    MANASITES_BUILD_MODEL: 'opus',
    // The billing sums below are for one /clone-theme session. Step builds (the default online) are
    // covered by tests/hosted-steps.test.ts.
    MANASITES_HOSTED_STEP_BUILDS: 'off',
  });
  for (const key of ['MANASITES_ENGINE_USAGE_LOG', 'MANASITES_AI_DAILY_CAP_USD', 'MANASITES_AI_MONTHLY_CAP_USD']) delete process.env[key];
  for (const key of ['MANASITES_CLOUD_PUBKEY', 'MANASITES_ENGINE_FAKE_SCRIPT', 'MANASITES_BUILD_ENGINE', 'MANASITES_HOSTED_BUDGET_USD']) delete process.env[key];
  vi.resetModules();
  dbm = await import('../server/db');
  scheduler = (await import('../server/factory/scheduler')).factoryScheduler;
  const { mountHostedApi } = await import('../server/hosted/mount');
  const billing = await import('../server/hosted/billing');
  stopBilling = billing.startBilling();
  scheduler.setQueuePaused(true, 'tests start builds by hand');
  const app = express();
  app.use(express.json());
  mountHostedApi(app);
  server = await new Promise<Server>((resolve) => { const listening = app.listen(0, '127.0.0.1', () => resolve(listening)); });
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
}, 60_000);

afterAll(async () => {
  stopBilling?.();
  await scheduler?.shutdown(1000).catch(() => {});
  server?.closeAllConnections();
  await new Promise((resolve) => server ? server.close(resolve) : resolve(null));
  await cloud?.close();
  for (const key of ENV_KEYS) { if (saved[key] === undefined) delete process.env[key]; else process.env[key] = saved[key]; }
  if (tmp) await rm(tmp, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }).catch(() => {});
});

describe('hosted sign-in', () => {
  it('nothing works without a session, and the operator routes do not exist at all', async () => {
    expect((await call(null, 'GET', '/api/factory/jobs')).body.code).toBe('SIGNIN_REQUIRED');
    expect((await call(null, 'GET', '/api/factory/stores')).status).toBe(401);
    expect((await call(null, 'GET', '/api/hosted/me')).body).toMatchObject({ signedIn: false, demo: true });
    expect((await call(null, 'GET', '/api/session')).body).toMatchObject({ hosted: true, authenticated: false });
    const { cookie } = await signIn('operator-probe@example.com');
    for (const [method, route] of [
      ['GET', '/api/factory/engines'], ['POST', '/api/factory/engines/keys/anthropic'], ['POST', '/api/factory/collect-keys/start'], ['POST', '/api/factory/easy/start'],
      ['POST', '/api/factory/queue/pause'], ['POST', '/api/factory/browser/install'], ['POST', '/api/factory/intake/inspect'], ['PUT', '/api/factory/settings'],
      ['POST', '/api/factory/open-in-chrome'], ['POST', '/api/factory/qa-selftest'], ['POST', '/api/factory/keys/purge'], ['GET', '/api/factory/jobs/x/log'],
      ['GET', '/api/workspace/state'], ['GET', '/api/claude/status'], ['GET', '/api/projects'], ['POST', '/api/factory/validate'],
    ] as const) {
      expect((await call(cookie, method, route, method === 'GET' ? undefined : {})).status, `${method} ${route}`).toBe(404);
    }
  });

  it('a session is an httpOnly SameSite cookie; signing out ends it', async () => {
    const { cookie, setCookie, account } = await signIn('Cookie.Person@example.com'.toLowerCase());
    expect(setCookie).toMatch(/HttpOnly/i);
    expect(setCookie).toMatch(/SameSite=Lax/i);
    expect(setCookie).toMatch(/Path=\//);
    expect(setCookie).not.toMatch(/Secure/i); // plain http in tests; production sets Secure
    const me = await call(cookie, 'GET', '/api/hosted/me');
    expect(me.body).toMatchObject({ signedIn: true, account: { id: account.id, email: 'cookie.person@example.com' }, credits: { balanceUsd: 20, markup: 2 }, settings: { budgetUsd: 10, engine: 'manasites' } });
    const out = await call(cookie, 'POST', '/api/hosted/auth/signout');
    expect(out.status).toBe(204);
    expect(out.headers.getSetCookie().join(';')).toMatch(/tb_session=;/);
    expect((await call(cookie, 'GET', '/api/hosted/me')).body.signedIn).toBe(false);
    expect((await call(cookie, 'GET', '/api/factory/jobs')).status).toBe(401);
  });

  it('refuses writes from another site', async () => {
    const answer = await call(null, 'POST', '/api/hosted/auth/start', { email: 'x@example.com' }, { Origin: 'https://evil.example' });
    expect(answer).toMatchObject({ status: 403, body: { code: 'BAD_ORIGIN' } });
    expect((await call(null, 'POST', '/api/hosted/auth/start', { email: 'x@example.com' }, { Origin: 'http://localhost:5180' })).status).toBe(200);
  });
});

describe('account separation', () => {
  let a: { cookie: string; account: { id: string } };
  let b: { cookie: string; account: { id: string } };
  let jobA: { id: string };
  let storeA: { id: string; client_id: string };

  beforeAll(async () => {
    a = await signIn('owner-a@example.com');
    b = await signIn('owner-b@example.com');
  });

  it('stores: saved per account, secrets never sent back, invisible to other accounts', async () => {
    const created = await call(a.cookie, 'POST', '/api/factory/stores', STORE);
    expect(created.status).toBe(201);
    storeA = created.body.store;
    expect(storeA.client_id).toBe('••••aaaa');
    expect(JSON.stringify(created.body)).not.toContain('shpss_');
    expect((await call(a.cookie, 'GET', '/api/factory/stores')).body.stores).toHaveLength(1);
    expect((await call(b.cookie, 'GET', '/api/factory/stores')).body.stores).toEqual([]);
    expect((await call(b.cookie, 'DELETE', `/api/factory/stores/${storeA.id}`)).status).toBe(404);
    expect((await call(b.cookie, 'POST', `/api/factory/stores/${storeA.id}/test`, {})).status).toBe(404);
    // B connecting the same store domain gets its own row; A's keys are untouched.
    const own = await call(b.cookie, 'POST', '/api/factory/stores', { ...STORE, clientId: 'b'.repeat(32), clientSecret: 'shpss_bbbbbbbbbbbbbbbb', label: 'Store B' });
    expect(own.body.store.id).not.toBe(storeA.id);
    expect((await call(a.cookie, 'GET', '/api/factory/stores')).body.stores[0]).toMatchObject({ id: storeA.id, label: 'Store A', client_id: '••••aaaa' });
    // The demo never contacts Shopify.
    expect((await call(a.cookie, 'POST', `/api/factory/stores/${storeA.id}/test`, {})).body).toMatchObject({ ok: false, detail: expect.stringMatching(/Local demo/) });
  });

  it('builds: A creates one with its saved store; B cannot list, read, start, change or delete it', async () => {
    const created = await call(a.cookie, 'POST', '/api/factory/jobs', jobBody('Shop One', { clientId: '', clientSecret: '', savedStoreId: storeA.id }));
    expect(created.status, JSON.stringify(created.body)).toBe(201);
    jobA = created.body.job;
    expect(created.body.job).toMatchObject({ status: 'queued', workspace_path: '', auto_qa: false });
    expect(created.body.job.account_id).toBeUndefined();
    // On disk inside A's own folder.
    const folders = await readdir(path.join(tmp, 'builds', 'accounts'));
    expect(folders).toHaveLength(1);
    expect(await readdir(path.join(tmp, 'builds', 'accounts', folders[0]))).toContain('shop_one');

    expect((await call(a.cookie, 'GET', '/api/factory/jobs')).body.jobs.map((job: { id: string }) => job.id)).toEqual([jobA.id]);
    expect((await call(b.cookie, 'GET', '/api/factory/jobs')).body.jobs).toEqual([]);
    for (const route of ['', '/progress', '/code', '/activity', '/screenshots', '/sync', '/reports/final.md', '/screenshots/a.png']) {
      expect((await call(b.cookie, 'GET', `/api/factory/jobs/${jobA.id}${route}`)).status, route).toBe(404);
    }
    for (const action of ['start', 'retry', 'pause', 'cancel', 'rebuild', 'fix', 'check', 'storefront-password', 'sync']) {
      expect((await call(b.cookie, 'POST', `/api/factory/jobs/${jobA.id}/${action}`, { password: 'x' })).status, action).toBe(404);
    }
    expect((await call(b.cookie, 'DELETE', `/api/factory/jobs/${jobA.id}`)).status).toBe(404);
    expect((await call(a.cookie, 'GET', `/api/factory/jobs/${jobA.id}`)).status).toBe(200);
    expect((await dbm.db.getFactoryJob(jobA.id))!.status).toBe('queued');
  });

  it("B can't borrow A's saved store, A's upload folder or A's build folder, and never learns A's build name", async () => {
    expect((await call(b.cookie, 'POST', '/api/factory/jobs', jobBody('Borrow Store', { clientId: '', clientSecret: '', savedStoreId: storeA.id }))).body.error).toMatch(/no longer exists/);
    const aJob = (await dbm.db.getFactoryJob(jobA.id))!;
    const intakeA = path.join(path.dirname(aJob.workspace_path), '_intake', 'x', 'react_files');
    for (const reactFilesPath of [aJob.workspace_path, intakeA, tmp]) {
      const answer = await call(b.cookie, 'POST', '/api/factory/jobs', jobBody('Borrow Files', { storeUrl: 'other-b.myshopify.com', reactFilesPath }));
      expect(answer.status).toBe(422);
      expect(answer.body.error).toMatch(/upload your project again/);
    }
    const clash = await call(b.cookie, 'POST', '/api/factory/jobs', jobBody('Same Store'));
    expect(clash.status).toBe(409);
    expect(clash.body.error).not.toContain('Shop One');
    expect((await call(b.cookie, 'GET', '/api/factory/jobs')).body.jobs).toEqual([]);
  });

  it('previews belong to the account that asked', async () => {
    const started = await call(a.cookie, 'POST', '/api/factory/intake/preview', { url: 'http://127.0.0.1:9/' });
    expect(started.status).toBe(202);
    const id = started.body.preview.id as string;
    expect(started.body.preview.owner).toBeUndefined();
    expect((await call(b.cookie, 'GET', `/api/factory/intake/preview/${id}`)).status).toBe(404);
    expect((await call(b.cookie, 'GET', `/api/factory/intake/preview/${id}/screenshot`)).status).toBe(404);
    expect((await call(b.cookie, 'POST', `/api/factory/intake/preview/${id}/stop`, {})).body).toEqual({ stopped: false });
    expect((await call(a.cookie, 'GET', `/api/factory/intake/preview/${id}`)).status).toBe(200);
    expect((await call(a.cookie, 'POST', `/api/factory/intake/preview/${id}/stop`, {})).body).toEqual({ stopped: true });
    // A folder that is not one of the account's own uploads is never previewed (or built) on the server.
    expect((await call(a.cookie, 'POST', '/api/factory/intake/preview', { path: tmp })).status).toBe(422);
  });

  it('settings are per account and the factory settings never show server paths', async () => {
    expect((await call(b.cookie, 'PUT', '/api/hosted/settings', { budgetUsd: 7 })).body.budgetUsd).toBe(7);
    expect((await call(a.cookie, 'GET', '/api/hosted/settings')).body.budgetUsd).toBe(10);
    const factory = await call(a.cookie, 'GET', '/api/factory/settings');
    expect(factory.body.settings.buildEngine).toBe('manasites');
    expect(factory.body.paths).toBeUndefined();
    expect(factory.body.hosted).toEqual({ budgetUsd: 10 });
    expect((await call(a.cookie, 'PUT', '/api/hosted/settings', { budgetUsd: 0 })).status).toBe(422);
  });

  it('A cancels and deletes its own build; B still sees nothing', async () => {
    expect((await call(a.cookie, 'POST', `/api/factory/jobs/${jobA.id}/cancel`, {})).body.job.status).toBe('canceled');
    expect((await call(a.cookie, 'DELETE', `/api/factory/jobs/${jobA.id}?purgeWorkspace=1`)).status).toBe(204);
    expect((await call(a.cookie, 'GET', '/api/factory/jobs')).body.jobs).toEqual([]);
    // Cancelled before it ran: the hold went back, nothing was charged.
    await waitFor(async () => (await call(a.cookie, 'GET', '/api/hosted/credits')).body.credits.heldUsd === 0);
    expect((await call(a.cookie, 'GET', '/api/hosted/credits')).body.credits).toMatchObject({ balanceUsd: 20, availableUsd: 20 });
  });
});

describe('credits around a build', () => {
  it('a build holds its budget while it runs and is charged engine cost × markup', async () => {
    const c = await signIn('builder-c@example.com'); // $20 welcome credits, markup 2
    // A budget above the free credits is limited to them (tests/hosted-signup.test.ts).
    await call(c.cookie, 'PUT', '/api/hosted/settings', { budgetUsd: 50 });
    expect((await call(c.cookie, 'GET', '/api/hosted/settings')).body).toMatchObject({ budgetUsd: 50, availableUsd: 20, buildBudgetUsd: 19.99, budgetLimitedByCredits: true }); // one cent under the shown free credits

    // One Opus turn of 100k in / 10k out = $0.40 + $0.20 = $0.60 of engine → $1.20 of credits.
    const script = path.join(tmp, 'build-script.json');
    const turns: ScriptedTurn[] = [
      { content: [{ type: 'text', text: 'Building the theme.' }, { type: 'tool_use', id: 'w1', name: 'Write', input: { file_path: 'qa/reports/final.md', content: '# Final report\n\nStatus: done\n' } }], usage: { input_tokens: 100_000, output_tokens: 10_000 } },
      { content: [{ type: 'text', text: 'Done.' }] },
    ];
    await writeFile(script, JSON.stringify(turns));
    process.env.MANASITES_ENGINE_FAKE_SCRIPT = script;
    await call(c.cookie, 'PUT', '/api/hosted/settings', { budgetUsd: 5 });
    const created = await call(c.cookie, 'POST', '/api/factory/jobs', jobBody('Paid Build', { storeUrl: 'demo-c.myshopify.com' }));
    expect(created.status, JSON.stringify(created.body)).toBe(201);
    const id = created.body.job.id as string;
    // Queued (the queue is paused here): it holds nothing yet. The hold is placed when it starts.
    expect((await call(c.cookie, 'GET', '/api/hosted/credits')).body.credits).toMatchObject({ balanceUsd: 20, heldUsd: 0, availableUsd: 20 });

    scheduler.setQueuePaused(false);
    try {
      await waitFor(async () => (await dbm.db.getFactoryJob(id))!.status === 'converged', 90_000);
      await waitFor(async () => (await call(c.cookie, 'GET', '/api/hosted/credits')).body.credits.heldUsd === 0);
    } finally { scheduler.setQueuePaused(true); }
    const after = await call(c.cookie, 'GET', '/api/hosted/credits');
    expect(after.body.credits).toMatchObject({ balanceUsd: 18.8, heldUsd: 0, availableUsd: 18.8 });
    expect(after.body.ledger[0]).toMatchObject({ kind: 'charge', amountUsd: -1.2, note: 'Paid Build' });
    const listed = (await call(c.cookie, 'GET', '/api/factory/jobs')).body.jobs[0];
    expect(listed).toMatchObject({ id, status: 'converged', cost: { creditsUsd: 1.2, budgetUsd: 5, live: false } });
    const progress = await call(c.cookie, 'GET', `/api/factory/jobs/${id}/progress`);
    expect(progress.body.cost).toMatchObject({ kind: 'credits', usd: 1.2, budgetUsd: 5 });

    // Another run of the same build is checked against what is left of its budget ($5 − $1.20) and,
    // while it waits in the queue, holds nothing.
    expect((await call(c.cookie, 'POST', `/api/factory/jobs/${id}/rebuild`, {})).status).toBe(200);
    expect((await call(c.cookie, 'GET', '/api/hosted/credits')).body.credits).toMatchObject({ heldUsd: 0 });
    await call(c.cookie, 'POST', `/api/factory/jobs/${id}/cancel`, {});
    await waitFor(async () => (await call(c.cookie, 'GET', '/api/hosted/credits')).body.credits.heldUsd === 0);
    expect((await call(c.cookie, 'GET', '/api/hosted/credits')).body.credits.balanceUsd).toBe(18.8);
  }, 120_000);
});

describe('no charge for builds that fail on our side', () => {
  it('a run that ends "failed" is settled with nothing charged (waive: platform_failure); other stops are charged', async () => {
    const d = await signIn('builder-d@example.com'); // $20 welcome credits, markup 2
    const billing = await import('../server/hosted/billing');
    const { engineLedgerPath } = await import('../server/factory/runner');
    const { mkdir } = await import('node:fs/promises');
    expect(billing.waiveFor({ status: 'failed' })).toBe('platform_failure');
    for (const status of ['blocked', 'aborted', 'paused', 'converged'] as const) expect(billing.waiveFor({ status } as never)).toBeNull();

    const created = await call(d.cookie, 'POST', '/api/factory/jobs', jobBody('Failing Build', { storeUrl: 'demo-d.myshopify.com' }));
    expect(created.status, JSON.stringify(created.body)).toBe(201);
    const id = created.body.job.id as string;
    await billing.placeRunHold((await dbm.db.getFactoryJob(id))!);
    expect((await call(d.cookie, 'GET', '/api/hosted/credits')).body.credits.heldUsd).toBeGreaterThan(0);
    // The engine spent $1 of AI work, then the build failed on our side.
    const ledger = engineLedgerPath(id);
    await mkdir(path.dirname(ledger), { recursive: true });
    await writeFile(ledger, `${JSON.stringify({ usd: 1 })}
`);
    await dbm.db.updateFactoryJob(id, { status: 'failed', status_detail: 'Unexpected error while building', error: 'boom' });
    await billing.settleRun(id);
    const after = (await call(d.cookie, 'GET', '/api/hosted/credits')).body;
    expect(after.credits).toMatchObject({ balanceUsd: 20, heldUsd: 0, availableUsd: 20 });
    expect(after.ledger.some((entry: { kind: string }) => entry.kind === 'charge')).toBe(false);
    const waived = ((await cloud.admin('GET', '/audit?limit=200')).body.entries as Array<{ action: string; detail: Record<string, unknown> }>).filter((entry) => entry.action === 'credits.waived');
    expect(waived).toEqual([expect.objectContaining({ detail: expect.objectContaining({ engineUsd: 1, chargedUsd: 0, reason: 'platform_failure' }) })]);
    await call(d.cookie, 'DELETE', `/api/factory/jobs/${id}`);
  });
});

describe('credit estimate before a build', () => {
  it('GET /api/hosted/quote: credits only ("about" and "at most" from estimate.ts), against the run budget and the free credits', async () => {
    const e = await signIn('builder-e@example.com'); // $20 free, markup 2
    await call(e.cookie, 'PUT', '/api/hosted/settings', { budgetUsd: 10 });
    const quote = await call(e.cookie, 'GET', '/api/hosted/quote?pages=7');
    // A page count only: $0.90 + 7 × $0.30 = $3.00 of AI. About = × 1.15 × 2 = $6.90 → $7; at most = × 1.8 × 2 = $10.80 → $11.
    // One fix round: $0.60 of AI (one step) → $1.20 → $1.50; at most double → $2.50.
    expect(quote.body).toEqual({
      pages: 7, lowUsd: 7, highUsd: 11, runBudgetUsd: 10, availableUsd: 20, aboveBudget: true, shortOfCredits: false,
      estimate: { stage: 'upload', pages: 7, sure: true, aboutUsd: 7, atMostUsd: 11, fixRound: { aboutUsd: 1.5, atMostUsd: 2.5 } },
    });
    expect(JSON.stringify(quote.body)).not.toMatch(/markup|ai"|0\.9|0\.3/);
    expect((await call(e.cookie, 'GET', '/api/hosted/quote?pages=40')).body).toMatchObject({ lowUsd: 30, shortOfCredits: true });
    // No page count yet (a link-only build): a typical site of 5 to 8 pages, with a wide "at most".
    expect((await call(e.cookie, 'GET', '/api/hosted/quote')).body).toMatchObject({ pages: 0, lowUsd: 7, highUsd: 14, typical: { fromPages: 5, toPages: 8 }, estimate: { stage: 'typical', sure: false } });
    // An upload id that is not this account's (or not an id): the page count / typical site, never another folder.
    expect((await call(e.cookie, 'GET', '/api/hosted/quote?intake=../../etc&pages=7')).body).toMatchObject({ lowUsd: 7, highUsd: 11 });
    expect((await call(e.cookie, 'GET', '/api/hosted/quote?intake=00000000-0000-0000-0000-000000000000')).body).toMatchObject({ estimate: { stage: 'typical' } });
    // The pop-up asks about the budget it shows (?budget=), limited to the free credits.
    expect((await call(e.cookie, 'GET', '/api/hosted/quote?pages=7&budget=30')).body).toMatchObject({ runBudgetUsd: 19.99, aboveBudget: false });
    expect((await call(e.cookie, 'GET', '/api/hosted/quote?pages=0')).status).toBe(400);
    expect((await call(null, 'GET', '/api/hosted/quote?pages=3')).status).toBe(401);
  });
});

describe('each build has its own budget (the "Cost and budget" pop-up)', () => {
  it('POST /jobs takes budgetUsd, the hold uses it, PUT /api/hosted/jobs/:id/budget changes it for the next run', async () => {
    const g = await signIn('builder-g@example.com'); // $20 free, markup 2
    await call(g.cookie, 'PUT', '/api/hosted/settings', { budgetUsd: 10 });
    const before = (await call(g.cookie, 'GET', '/api/hosted/settings')).body;
    expect(before).toMatchObject({ budgetUsd: 10, budgetChosen: true });
    // Out of range: refused, nothing created.
    expect((await call(g.cookie, 'POST', '/api/factory/jobs', jobBody('Bad Budget', { storeUrl: 'demo-g.myshopify.com', budgetUsd: 0.5 }))).status).toBe(422);
    expect((await call(g.cookie, 'POST', '/api/factory/jobs', jobBody('Bad Budget', { storeUrl: 'demo-g.myshopify.com', budgetUsd: 9999 }))).body.code).toBe('BAD_BUDGET');
    expect((await call(g.cookie, 'GET', '/api/factory/jobs')).body.jobs).toHaveLength(0);

    const created = await call(g.cookie, 'POST', '/api/factory/jobs', jobBody('Own Budget', { storeUrl: 'demo-g.myshopify.com', budgetUsd: 4 }));
    expect(created.status, JSON.stringify(created.body)).toBe(201);
    const id = created.body.job.id as string;
    expect((await call(g.cookie, 'GET', '/api/factory/jobs')).body.jobs[0].cost).toMatchObject({ budgetUsd: 4 });
    // Not remembered: the starting budget stays $10.
    expect((await call(g.cookie, 'GET', '/api/hosted/settings')).body.budgetUsd).toBe(10);

    const billing = await import('../server/hosted/billing');
    const held = async () => (await call(g.cookie, 'GET', '/api/hosted/credits')).body.credits.heldUsd as number;
    await billing.placeRunHold((await dbm.db.getFactoryJob(id))!);
    expect(await held()).toBe(4);

    // While it runs: saved, but this run keeps its $4 hold.
    const during = await call(g.cookie, 'PUT', `/api/hosted/jobs/${id}/budget`, { budgetUsd: 12 });
    expect(during.status, JSON.stringify(during.body)).toBe(200);
    expect(during.body).toMatchObject({ budgetUsd: 12, chargedUsd: 0, leftUsd: 12, appliesNextRun: true });
    expect(await held()).toBe(4);
    await dbm.db.updateFactoryJob(id, { status: 'paused', status_detail: 'Paused' });
    await billing.settleRun(id);
    expect(await held()).toBe(0);
    // The next run holds the new budget.
    await billing.placeRunHold((await dbm.db.getFactoryJob(id))!);
    expect(await held()).toBe(12);
    await billing.settleRun(id);

    // Another account can't see or change it; bad amounts are refused.
    const h = await signIn('builder-h@example.com');
    expect((await call(h.cookie, 'PUT', `/api/hosted/jobs/${id}/budget`, { budgetUsd: 20 })).status).toBe(404);
    expect((await call(g.cookie, 'PUT', `/api/hosted/jobs/${id}/budget`, { budgetUsd: 0 })).status).toBe(422);
    expect((await call(g.cookie, 'PUT', `/api/hosted/jobs/${id}/budget`, { budgetUsd: 501 })).status).toBe(422);

    // "Use as my starting budget": the account's starting budget changes too.
    expect((await call(g.cookie, 'PUT', `/api/hosted/jobs/${id}/budget`, { budgetUsd: 15, rememberBudget: true })).body).toMatchObject({ budgetUsd: 15, appliesNextRun: false });
    expect((await call(g.cookie, 'GET', '/api/hosted/settings')).body.budgetUsd).toBe(15);
    // A new build with rememberBudget saves it as the starting budget as well.
    const second = await call(g.cookie, 'POST', '/api/factory/jobs', jobBody('Second Budget', { storeUrl: 'demo-g2.myshopify.com', budgetUsd: 7, rememberBudget: true }));
    expect(second.status, JSON.stringify(second.body)).toBe(201);
    expect((await call(g.cookie, 'GET', '/api/hosted/settings')).body.budgetUsd).toBe(7);

    // Deleting a build forgets its budget (a queued build is stopped first).
    const { readBudgets } = await import('../server/hosted/holds');
    await call(g.cookie, 'POST', `/api/factory/jobs/${second.body.job.id as string}/cancel`, {});
    for (const job of [id, second.body.job.id as string]) {
      expect((await call(g.cookie, 'DELETE', `/api/factory/jobs/${job}`)).status).toBe(204);
      expect((await readBudgets())[job]).toBeUndefined();
    }
  });
});

describe('owner usage page', () => {
  it('only the owner sees it: every AI call of the build above, its charge and margin, a CSV, and spend limits that stop new builds', async () => {
    const owner = await signIn('owner@example.com');
    const other = await signIn('not-owner@example.com');
    expect((await call(owner.cookie, 'GET', '/api/hosted/me')).body.isOwner).toBe(true);
    expect((await call(other.cookie, 'GET', '/api/hosted/me')).body.isOwner).toBe(false);
    expect((await call(other.cookie, 'GET', '/api/hosted/admin/usage')).status).toBe(404);
    expect((await call(other.cookie, 'PUT', '/api/hosted/admin/limits', { dailyUsd: 1 })).status).toBe(404);
    expect((await call(null, 'GET', '/api/hosted/admin/usage')).status).toBe(401);

    const usage = await call(owner.cookie, 'GET', '/api/hosted/admin/usage');
    expect(usage.status, JSON.stringify(usage.body)).toBe(200);
    const build = usage.body.builds.find((row: { name: string }) => row.name === 'Paid Build');
    // One Opus turn of 100k in / 10k out = $0.60 of AI, charged ×2 = $1.20 → $0.60 margin.
    // runs: 1 — the rebuild above was cancelled while queued, so it never started (and held nothing).
    expect(build).toMatchObject({ aiUsd: 0.6, chargedUsd: 1.2, marginUsd: 0.6, runs: 1, account: 'builder-c@example.com', byModel: { 'claude-opus-5-5': 0.6 } });
    expect(usage.body.totals.today.aiUsd).toBeGreaterThanOrEqual(0.6);
    expect(usage.body.totals.builds.aiUsd).toBeGreaterThanOrEqual(0.6);
    expect(usage.body.byModel[0]).toMatchObject({ model: 'claude-opus-5-5', input: 100_000, output: 10_000 });
    expect(usage.body.byDay.at(-1).buildsUsd).toBeGreaterThanOrEqual(0.6);
    expect(usage.body.charged).toMatchObject({ chargedUsd: 1.2 });

    const csv = await call(owner.cookie, 'GET', '/api/hosted/admin/usage.csv');
    expect(csv.headers.get('content-type')).toContain('text/csv');
    expect(String(csv.body).split('\n')[0]).toBe('when,build,build_id,purpose,model,part,input_tokens,output_tokens,cache_read_tokens,cache_write_tokens,cost_usd,session');
    expect(String(csv.body)).toMatch(/Paid Build,[^,]+,[^,]+,claude-opus-5-5,message,100000,10000,0,0,0\.600000,/);

    // A daily limit below today's spend: new builds are refused before anything is created.
    expect((await call(owner.cookie, 'PUT', '/api/hosted/admin/limits', { dailyUsd: 0.5, monthlyUsd: '' })).body.limits).toEqual({ dailyUsd: 0.5, monthlyUsd: null });
    const blocked = await call(other.cookie, 'POST', '/api/factory/jobs', jobBody('Blocked', { storeUrl: 'demo-x.myshopify.com' }));
    expect(blocked).toMatchObject({ status: 429, body: { code: 'SPEND_LIMIT' } });
    expect((await call(owner.cookie, 'GET', '/api/hosted/admin/usage')).body.limits).toMatchObject({ dailyUsd: 0.5, monthlyUsd: null });
    // Removing the limit lets builds start again.
    expect((await call(owner.cookie, 'PUT', '/api/hosted/admin/limits', { dailyUsd: null, monthlyUsd: null })).body.limits).toEqual({ dailyUsd: null, monthlyUsd: null });
    expect((await call(other.cookie, 'POST', '/api/factory/jobs', jobBody('Allowed', { storeUrl: 'demo-x.myshopify.com' }))).status).toBe(201);
  }, 60_000);
});

describe('link guard', () => {
  it('private and local addresses are refused unless the local demo allows them', async () => {
    const { privateAddress } = await import('../server/hosted/urls');
    for (const address of ['127.0.0.1', '10.1.2.3', '172.20.0.1', '192.168.1.1', '169.254.169.254', '100.64.0.1', '0.0.0.0', '::1', 'fd00::1', 'fe80::1', '::ffff:127.0.0.1']) expect(privateAddress(address), address).toBe(true);
    for (const address of ['8.8.8.8', '151.101.1.1', '2606:4700::1111']) expect(privateAddress(address), address).toBe(false);
    delete process.env.MANASITES_HOSTED_ALLOW_PRIVATE_URLS;
    vi.resetModules();
    const strict = await import('../server/hosted/urls');
    expect(await strict.publicUrlProblem('http://127.0.0.1:8800/v1/admin/accounts')).toMatch(/online/);
    expect(await strict.publicUrlProblem('http://localhost/')).toMatch(/online/);
    expect(await strict.publicUrlProblem('http://[::1]/')).toMatch(/online/);
    expect(await strict.publicUrlProblem('ftp://8.8.8.8/')).toMatch(/http/);
    expect(await strict.publicUrlProblem('https://8.8.8.8/')).toBeNull();
    process.env.MANASITES_HOSTED_ALLOW_PRIVATE_URLS = '1';
  });
});

describe('theme download builds (store connection optional)', () => {
  it('starts a build without any store fields and hides the build store', async () => {
    const c = await signIn('download-owner@example.com');
    const created = await call(c.cookie, 'POST', '/api/factory/jobs', { name: 'Zip Only', reactUrl: 'http://127.0.0.1:9/site', rightsConfirmed: true, delivery: 'download' });
    expect(created.status, JSON.stringify(created.body)).toBe(201);
    expect(created.body.job).toMatchObject({ delivery: 'download', store_url: '', autoswap: false });
    expect(JSON.stringify(created.body)).not.toContain('pending-build-store');
    // No build store exists in this test, so it waits (and says so) instead of failing.
    // It waits in the queue for a build store (the scheduler assigns one just before it starts).
    const job = (await call(c.cookie, 'GET', `/api/factory/jobs/${created.body.job.id}`)).body.job;
    expect(job.status).toBe('queued');
    expect((await call(c.cookie, 'POST', `/api/factory/jobs/${job.id}/cancel`, {})).body.job.status).toBe('canceled');
  });

  it('keeps the build store page owner-only', async () => {
    const c = await signIn('not-owner@example.com');
    expect((await call(c.cookie, 'GET', '/api/hosted/admin/build-stores')).status).toBe(404);
  });
});
