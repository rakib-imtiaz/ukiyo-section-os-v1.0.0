// The owner's Admin console proxy (server/hosted/admin.ts → Cloud /v1/admin/*), against a fake Cloud
// that records every call. Proves: only the owner gets through (others 404, signed out 401), writes
// need this app's origin, the admin token goes to the Cloud and never back to a browser, unknown
// query keys and settings fields are dropped, JSON and CSV pass through, errors become plain words,
// and a missing token is a clear 503. Also the sign-in page's invite-code check and inviteCode
// passing on start/verify (routes.ts).
import { mkdtemp, rm } from 'node:fs/promises';
import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import path from 'node:path';
import express from 'express';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

const ADMIN_TOKEN = 'tba_admin-token-for-tests-0123456789abcdef';
const SERVICE = 'svc-admin-test-0123456789abcdef0123456789';
const ENV_KEYS = ['MANASITES_HOSTED', 'MANASITES_HOSTED_DEMO', 'MANASITES_HOSTED_SERVICE_TOKEN', 'MANASITES_CLOUD_URL', 'MANASITES_CLOUD_PUBKEY', 'MANASITES_CLOUD_ADMIN_TOKEN', 'MANASITES_DATA_DIR', 'FACTORY_WORKSPACE_ROOT', 'APP_URL', 'MANASITES_ADMIN_EMAILS'];
const saved: Record<string, string | undefined> = {};

interface Seen { method: string; path: string; query: Record<string, unknown>; headers: Record<string, string | string[] | undefined>; body: unknown }
const adminCalls: Seen[] = [];
const webBodies: Array<{ path: string; body: unknown }> = [];

let tmp: string;
let cloudServer: Server;
let appServer: Server;
let base: string;

/** A stand-in Cloud: sign-in for any email (code 123456), the public invite check, and /v1/admin/*. */
function fakeCloud() {
  const app = express();
  app.use(express.json());
  const tokenFor = (email: string) => `tbw_${Buffer.from(email).toString('base64url').padEnd(24, 'x')}`;
  const accounts = new Map<string, { id: string; email: string }>();
  const credits = { balanceUsd: 10, heldUsd: 0, availableUsd: 10, markup: 2 };
  app.post('/v1/web/auth/start', (request, response) => { webBodies.push({ path: 'start', body: request.body }); response.json({ ok: true, expiresInSec: 600 }); });
  app.post('/v1/web/auth/verify', (request, response) => {
    webBodies.push({ path: 'verify', body: request.body });
    if (request.body.code !== '123456') { response.status(401).json({ code: 'INVALID_CODE', message: 'Wrong code.' }); return; }
    const email = String(request.body.email).toLowerCase();
    const token = tokenFor(email);
    accounts.set(token, { id: `acc_${accounts.size + 1}`, email });
    response.json({ sessionToken: token, expiresAt: new Date(Date.now() + 86_400_000).toISOString(), account: { ...accounts.get(token), plan: 'web', usable: true }, credits });
  });
  app.get('/v1/web/session', (request, response) => {
    const account = accounts.get(String(request.header('x-manasites-session')));
    if (!account) { response.status(401).json({ code: 'SIGNED_OUT', message: 'Signed out.' }); return; }
    response.json({ account: { ...account, plan: 'web', usable: true }, credits, expiresAt: new Date(Date.now() + 86_400_000).toISOString() });
  });
  app.get('/v1/invites/:code/check', (request, response) => {
    if (request.params.code === 'MS-GOOD-CODE') { response.json({ ok: true, plan: 'desktop_studio', days: 30, label: 'Never shown' }); return; }
    if (request.params.code === 'MS-SLOW-DOWN') { response.status(429).json({ code: 'RATE_LIMITED', message: 'Slow down.' }); return; }
    response.json({ ok: false, reason: 'used' });
  });
  app.use('/v1/admin', (request, response) => {
    adminCalls.push({ method: request.method, path: request.path, query: { ...request.query }, headers: { ...request.headers }, body: request.body });
    // A header the proxy must never pass on (here it would leak the token).
    response.setHeader('X-Debug-Auth', String(request.headers.authorization ?? ''));
    if (request.headers.authorization !== `Bearer ${ADMIN_TOKEN}`) { response.status(401).json({ code: 'UNAUTHORIZED', message: 'Admin token missing or wrong.' }); return; }
    if (request.path === '/customers/missing') { response.status(404).json({ code: 'NOT_FOUND', message: 'No such account.' }); return; }
    if (request.path === '/activity') { response.status(404).json({ code: 'NOT_FOUND', message: 'Not found.' }); return; }
    if (request.query.format === 'csv') { response.type('text/csv').send('When,Customer\n2026-11-28,a@example.com\n'); return; }
    if (request.method === 'POST' && request.path === '/invites') { response.status(201).json({ invite: { id: 'inv_1', code: 'MS-ABCD-EFGH' }, link: 'https://app.manasites.com/#signin?code=MS-ABCD-EFGH' }); return; }
    response.json({ ok: true, path: request.path });
  });
  return app;
}

const listen = (app: express.Express) => new Promise<Server>((resolve) => { const server = app.listen(0, '127.0.0.1', () => resolve(server)); });

async function call(cookie: string | null, method: string, route: string, body?: unknown, headers: Record<string, string> = {}) {
  const response = await fetch(`${base}${route}`, {
    method,
    headers: { ...(body === undefined ? {} : { 'Content-Type': 'application/json' }), ...(cookie ? { Cookie: cookie } : {}), ...headers },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const text = await response.text();
  let parsed: any = text;
  try { parsed = text ? JSON.parse(text) : {}; } catch { /* CSV */ }
  return { status: response.status, body: parsed, text, headers: response.headers };
}

async function signIn(email: string, inviteCode?: string) {
  expect((await call(null, 'POST', '/api/hosted/auth/start', { email, ...(inviteCode ? { inviteCode } : {}) })).status).toBe(200);
  const response = await fetch(`${base}/api/hosted/auth/verify`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email, code: '123456', ...(inviteCode ? { inviteCode } : {}) }) });
  expect(response.status).toBe(200);
  return response.headers.getSetCookie().find((entry) => entry.startsWith('tb_session='))!.split(';')[0];
}

let owner: string;
let customer: string;
const OWN_ORIGIN = { Origin: 'http://localhost:5180' };

beforeAll(async () => {
  for (const key of ENV_KEYS) saved[key] = process.env[key];
  tmp = await mkdtemp(path.join(tmpdir(), 'tb-hosted-admin-'));
  cloudServer = await listen(fakeCloud());
  Object.assign(process.env, {
    MANASITES_HOSTED: '1', MANASITES_HOSTED_DEMO: '1', MANASITES_HOSTED_SERVICE_TOKEN: SERVICE, MANASITES_CLOUD_ADMIN_TOKEN: ADMIN_TOKEN,
    MANASITES_CLOUD_URL: `http://127.0.0.1:${(cloudServer.address() as AddressInfo).port}`,
    MANASITES_DATA_DIR: path.join(tmp, 'data'), FACTORY_WORKSPACE_ROOT: path.join(tmp, 'builds'), APP_URL: 'http://localhost:5180', MANASITES_ADMIN_EMAILS: 'Owner@Example.com',
  });
  delete process.env.MANASITES_CLOUD_PUBKEY;
  vi.resetModules();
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
  if (tmp) await rm(tmp, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }).catch(() => {});
});

beforeEach(() => { adminCalls.length = 0; process.env.MANASITES_CLOUD_ADMIN_TOKEN = ADMIN_TOKEN; });

describe('admin console: who gets in', () => {
  it('signed out is 401; a customer gets 404 on every admin route, and the Cloud is never called', async () => {
    expect((await call(null, 'GET', '/api/hosted/admin/overview')).status).toBe(401);
    for (const [method, route] of [['GET', '/overview'], ['GET', '/customers'], ['GET', '/customers/acc_1'], ['POST', '/invites'], ['PATCH', '/customers/acc_1'], ['DELETE', '/notes/n1'], ['PUT', '/downloads'], ['POST', '/accounts/acc_1/revoke']] as const) {
      const answer = await call(customer, method, `/api/hosted/admin${route}`, method === 'GET' || method === 'DELETE' ? undefined : {}, OWN_ORIGIN);
      expect(answer.status, `${method} ${route}`).toBe(404);
    }
    expect(adminCalls).toHaveLength(0);
  });

  it('paths and methods that are not listed do not exist, even for the owner', async () => {
    for (const [method, route] of [['GET', '/accounts'], ['DELETE', '/customers/acc_1'], ['GET', '/customers/a/b'], ['POST', '/security/leaks'], ['GET', '/customers/..%2Fsettings'], ['POST', '/overview']] as const) {
      expect((await call(owner, method, `/api/hosted/admin${route}`, method === 'GET' || method === 'DELETE' ? undefined : {}, OWN_ORIGIN)).status, `${method} ${route}`).toBe(404);
    }
    expect(adminCalls).toHaveLength(0);
  });

  it("the owner's existing Usage routes still answer (they are not proxied)", async () => {
    const answer = await call(owner, 'GET', '/api/hosted/admin/usage?from=bad&to=bad');
    expect(answer.status).toBe(422);
    expect(adminCalls).toHaveLength(0);
  });
});

describe('admin console: the proxy', () => {
  it('sends the admin token and the owner email to the Cloud, and never back to the browser', async () => {
    const answer = await call(owner, 'GET', '/api/hosted/admin/overview');
    expect(answer).toMatchObject({ status: 200, body: { ok: true, path: '/overview' } });
    expect(adminCalls[0].headers.authorization).toBe(`Bearer ${ADMIN_TOKEN}`);
    expect(adminCalls[0].headers['x-admin-email']).toBe('owner@example.com');
    expect(adminCalls[0].headers.cookie).toBeUndefined();
    expect(answer.text).not.toContain(ADMIN_TOKEN);
    expect(answer.headers.get('x-debug-auth')).toBeNull();
    expect([...answer.headers.values()].join(' ')).not.toContain(ADMIN_TOKEN);
    expect(answer.headers.get('cache-control')).toBe('no-store');
  });

  it('writes need this app\'s origin', async () => {
    const refused = await call(owner, 'POST', '/api/hosted/admin/invites', { label: 'Vivien' }, { Origin: 'https://evil.example' });
    expect(refused).toMatchObject({ status: 403, body: { code: 'BAD_ORIGIN' } });
    expect(adminCalls).toHaveLength(0);
    const made = await call(owner, 'POST', '/api/hosted/admin/invites', { label: 'Vivien', plan: 'desktop_studio', seats: 1, days: 30, maxUses: 1, validDays: 14 }, OWN_ORIGIN);
    expect(made).toMatchObject({ status: 201, body: { invite: { code: 'MS-ABCD-EFGH' }, link: expect.stringContaining('#signin?code=') } });
    expect(adminCalls[0]).toMatchObject({ method: 'POST', path: '/invites', body: { label: 'Vivien', plan: 'desktop_studio', maxUses: 1 } });
  });

  it('passes PATCH, DELETE and the id routes through', async () => {
    expect((await call(owner, 'PATCH', '/api/hosted/admin/customers/acc_9', { seats: 3 }, OWN_ORIGIN)).status).toBe(200);
    expect((await call(owner, 'DELETE', '/api/hosted/admin/notes/note_1', undefined, OWN_ORIGIN)).status).toBe(200);
    expect((await call(owner, 'POST', '/api/hosted/admin/devices/dev_1/release', {}, OWN_ORIGIN)).status).toBe(200);
    expect(adminCalls.map((entry) => `${entry.method} ${entry.path}`)).toEqual(['PATCH /customers/acc_9', 'DELETE /notes/note_1', 'POST /devices/dev_1/release']);
    expect(adminCalls[0].body).toEqual({ seats: 3 });
  });

  it('keeps only the known list filters in the query', async () => {
    await call(owner, 'GET', '/api/hosted/admin/customers?q=ann&status=active&limit=50&offset=0&sort=newest&token=x&debug=1');
    expect(adminCalls[0].query).toEqual({ q: 'ann', status: 'active', limit: '50', offset: '0', sort: 'newest' });
  });

  it('passes CSV through as a download', async () => {
    const answer = await call(owner, 'GET', '/api/hosted/admin/purchases?format=csv&from=2026-11-01');
    expect(answer.status).toBe(200);
    expect(answer.headers.get('content-type')).toMatch(/text\/csv/);
    expect(answer.headers.get('content-disposition')).toMatch(/attachment; filename="manasites-purchases-\d{4}-\d{2}-\d{2}\.csv"/);
    expect(answer.text).toContain('a@example.com');
  });

  it('only lets the console settings through (version, markup, sign-up mode, welcome credits); the catalog and seat maps stay out', async () => {
    await call(owner, 'POST', '/api/hosted/admin/settings', { minAppVersion: '1.4.0', creditMarkup: 2, webSignup: 'invite', signupCreditsUsd: 5, stripeCatalog: { x: 1 }, variantSeats: { 1: 3 } }, OWN_ORIGIN);
    expect(adminCalls[0].body).toEqual({ minAppVersion: '1.4.0', creditMarkup: 2, webSignup: 'invite', signupCreditsUsd: 5 });
  });

  it('passes the security flags through, with the time window; the other security routes stay closed', async () => {
    const answer = await call(owner, 'GET', '/api/hosted/admin/security/flags?hours=168&debug=1');
    expect(answer).toMatchObject({ status: 200, body: { path: '/security/flags' } });
    expect(adminCalls[0].query).toEqual({ hours: '168' });
    for (const [method, route] of [['GET', '/security/events'], ['POST', '/security/leak'], ['POST', '/security/flags']] as const) {
      expect((await call(owner, method, `/api/hosted/admin${route}`, method === 'POST' ? {} : undefined, OWN_ORIGIN)).status, `${method} ${route}`).toBe(404);
    }
    expect(adminCalls).toHaveLength(1);
    expect((await call(customer, 'GET', '/api/hosted/admin/security/flags')).status).toBe(404);
  });

  it('turns Cloud errors into plain answers', async () => {
    expect(await call(owner, 'GET', '/api/hosted/admin/customers/missing')).toMatchObject({ status: 404, body: { error: 'No such account.', code: 'NOT_FOUND' } });
    expect(await call(owner, 'GET', '/api/hosted/admin/activity')).toMatchObject({ status: 404, body: { code: 'ADMIN_NOT_READY' } });
    process.env.MANASITES_CLOUD_ADMIN_TOKEN = 'tba_wrong-token-0123456789';
    const wrong = await call(owner, 'GET', '/api/hosted/admin/overview');
    expect(wrong).toMatchObject({ status: 503, body: { code: 'ADMIN_TOKEN_WRONG' } });
    expect(wrong.text).not.toContain('tba_wrong');
  });

  it('answers a clear 503 when the admin token is not configured', async () => {
    delete process.env.MANASITES_CLOUD_ADMIN_TOKEN;
    const answer = await call(owner, 'GET', '/api/hosted/admin/overview');
    expect(answer).toMatchObject({ status: 503, body: { code: 'ADMIN_NOT_CONFIGURED', error: expect.stringMatching(/admin token not configured/) } });
    expect(adminCalls).toHaveLength(0);
  });
});

describe("the admin Settings page's web-app part (this server, not the Cloud)", () => {
  it('only the owner sees the AI caps, the default budget and builds at the same time', async () => {
    expect((await call(customer, 'GET', '/api/hosted/admin/app-settings')).status).toBe(404);
    expect((await call(customer, 'PUT', '/api/hosted/admin/app-settings', { defaultBudgetUsd: 5 }, OWN_ORIGIN)).status).toBe(404);
    const answer = await call(owner, 'GET', '/api/hosted/admin/app-settings');
    expect(answer).toMatchObject({ status: 200, body: { limits: { dailyUsd: null, monthlyUsd: null, source: 'env' }, defaultBudgetUsd: 10, defaultBudgetSource: 'env', envDefaultBudgetUsd: 10, maxBudgetUsd: 500, concurrency: expect.any(Number), concurrencyFromEnv: false } });
    expect(answer.headers.get('cache-control')).toBe('no-store');
    expect(adminCalls).toHaveLength(0);
  });

  it('the default budget is checked, used by accounts that never set their own, and null goes back to the server default', async () => {
    for (const value of [0, 501, 'abc', '', true]) {
      expect((await call(owner, 'PUT', '/api/hosted/admin/app-settings', { defaultBudgetUsd: value }, OWN_ORIGIN)).status, String(value)).toBe(422);
    }
    expect((await call(owner, 'PUT', '/api/hosted/admin/app-settings', { defaultBudgetUsd: 7 }, { Origin: 'https://evil.example' })).status).toBe(403);
    const saved = await call(owner, 'PUT', '/api/hosted/admin/app-settings', { defaultBudgetUsd: 7 }, OWN_ORIGIN);
    expect(saved.body).toMatchObject({ defaultBudgetUsd: 7, defaultBudgetSource: 'admin', envDefaultBudgetUsd: 10 });
    expect((await call(customer, 'GET', '/api/hosted/settings')).body.budgetUsd).toBe(7);
    // An account that chose its own budget keeps it.
    await call(customer, 'PUT', '/api/hosted/settings', { budgetUsd: 4 }, OWN_ORIGIN);
    await call(owner, 'PUT', '/api/hosted/admin/app-settings', { defaultBudgetUsd: 9 }, OWN_ORIGIN);
    expect((await call(customer, 'GET', '/api/hosted/settings')).body.budgetUsd).toBe(4);
    const reset = await call(owner, 'PUT', '/api/hosted/admin/app-settings', { defaultBudgetUsd: null }, OWN_ORIGIN);
    expect(reset.body).toMatchObject({ defaultBudgetUsd: 10, defaultBudgetSource: 'env' });
  });

  it('the AI caps saved with PUT /admin/limits show as set by the owner', async () => {
    await call(owner, 'PUT', '/api/hosted/admin/limits', { dailyUsd: 25, monthlyUsd: 400 }, OWN_ORIGIN);
    expect((await call(owner, 'GET', '/api/hosted/admin/app-settings')).body.limits).toMatchObject({ dailyUsd: 25, monthlyUsd: 400, source: 'admin', env: { dailyUsd: null, monthlyUsd: null } });
    await call(owner, 'PUT', '/api/hosted/admin/limits', { dailyUsd: null, monthlyUsd: null }, OWN_ORIGIN);
  });
});

describe('invite codes at sign-in', () => {
  it('checks a code through this app, without saying who it is for', async () => {
    expect((await call(null, 'GET', '/api/hosted/invites/MS-GOOD-CODE/check')).body).toEqual({ ok: true, plan: 'desktop_studio', days: 30 });
    expect((await call(null, 'GET', '/api/hosted/invites/MS-USED-CODE/check')).body).toEqual({ ok: false, reason: 'used' });
    expect((await call(null, 'GET', '/api/hosted/invites/MS-SLOW-DOWN/check')).body).toEqual({ ok: false, reason: 'rate_limited' });
    expect((await call(null, 'GET', `/api/hosted/invites/${encodeURIComponent('<script>')}/check`)).body).toEqual({ ok: false, reason: 'unknown' });
  });

  it('sends the code with start and verify, and leaves it out when there is none', async () => {
    webBodies.length = 0;
    await signIn('invited@example.com', 'ms-good code');
    expect(webBodies.map((entry) => (entry.body as { inviteCode?: string }).inviteCode)).toEqual(['ms-good code', 'ms-good code']);
    webBodies.length = 0;
    await signIn('plain@example.com');
    expect(webBodies.every((entry) => !('inviteCode' in (entry.body as object)))).toBe(true);
  });
});
