// Admin → AI engine, credit requests and owner builds (server/hosted/admin-ai.ts, ai-engine.ts,
// credit-requests.ts, owners.ts, billing.ts), against a fake Cloud and fake AI providers.
// Proves: only the owner gets in; a key is checked live, stored encrypted, and never sent back
// unmasked; the runner's key and env follow the admin settings (env as the fallback); a credit request
// goes waiting → approved/declined with the Cloud grant; owner builds hold and charge nothing.
import { mkdtemp, rm } from 'node:fs/promises';
import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import path from 'node:path';
import express from 'express';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

const ADMIN_TOKEN = 'tba_admin-token-for-ai-tests-0123456789abcdef';
const SERVICE = 'svc-ai-test-0123456789abcdef0123456789abcd';
const GOOD_ANTHROPIC = 'sk-ant-api03-GOODKEYgoodkeyGOODKEYgoodkey0123WXYZ';
const BAD_ANTHROPIC = 'sk-ant-api03-BADKEYbadkeyBADKEYbadkeyBADK9999';
const GOOD_OPENROUTER = 'sk-or-v1-goodopenrouterkey0123456789abcdefLMNO';
const ENV_ANTHROPIC = 'sk-ant-api03-ENVKEYenvkeyENVKEYenvkeyENV0000';
const ENV_KEYS = ['MANASITES_HOSTED', 'MANASITES_HOSTED_DEMO', 'MANASITES_HOSTED_SERVICE_TOKEN', 'MANASITES_CLOUD_URL', 'MANASITES_CLOUD_PUBKEY', 'MANASITES_CLOUD_ADMIN_TOKEN', 'MANASITES_DATA_DIR', 'FACTORY_WORKSPACE_ROOT', 'APP_URL', 'MANASITES_ADMIN_EMAILS',
  'MANASITES_AI_CHECK_ANTHROPIC_URL', 'MANASITES_AI_CHECK_OPENROUTER_URL', 'MANASITES_ENGINE_API_KEY', 'MANASITES_OPENROUTER_API_KEY', 'MANASITES_BUILD_MODEL', 'MANASITES_FIX_MODEL', 'MANASITES_ENGINE_ROUTE_HAIKU', 'MANASITES_ENGINE_EFFORT_OPUS', 'MANASITES_ENGINE_OPENROUTER_PROVIDERS', 'DATABASE_URL'];
const saved: Record<string, string | undefined> = {};

const webCalls: Array<{ method: string; path: string; body: unknown }> = [];
const grants: Array<{ account: string; body: { amountUsd: number; note: string }; actor: unknown }> = [];

let tmp: string;
let cloudServer: Server;
let appServer: Server;
let base: string;
let cloudBase: string;

function fakeCloud() {
  const app = express();
  app.use(express.json());
  const tokenFor = (email: string) => `tbw_${Buffer.from(email).toString('base64url').padEnd(24, 'x')}`;
  const accounts = new Map<string, { id: string; email: string }>();
  const credits = { balanceUsd: 0.5, heldUsd: 0, availableUsd: 0.5, markup: 2 };
  app.use('/v1/web', (request, _response, next) => { webCalls.push({ method: request.method, path: request.path, body: request.body }); next(); });
  app.post('/v1/web/auth/start', (_request, response) => { response.json({ ok: true, expiresInSec: 600 }); });
  app.post('/v1/web/auth/verify', (request, response) => {
    const email = String(request.body.email).toLowerCase();
    const token = tokenFor(email);
    accounts.set(token, { id: email.startsWith('owner') ? 'acc_owner' : 'acc_customer', email });
    response.json({ sessionToken: token, expiresAt: new Date(Date.now() + 86_400_000).toISOString(), account: { ...accounts.get(token), plan: 'web', usable: true }, credits });
  });
  app.get('/v1/web/session', (request, response) => {
    const account = accounts.get(String(request.header('x-manasites-session')));
    if (!account) { response.status(401).json({ code: 'SIGNED_OUT', message: 'Signed out.' }); return; }
    response.json({ account: { ...account, plan: 'web', usable: true }, credits, expiresAt: new Date(Date.now() + 86_400_000).toISOString() });
  });
  app.get('/v1/web/accounts/:id/credits', (_request, response) => { response.json({ credits, ledger: [] }); });
  app.post('/v1/web/accounts/:id/credits/:what', (_request, response) => { response.status(500).json({ code: 'UNEXPECTED', message: 'No hold expected in these tests.' }); });
  app.post('/v1/admin/accounts/:id/credits', (request, response) => {
    if (request.headers.authorization !== `Bearer ${ADMIN_TOKEN}`) { response.status(401).json({ code: 'UNAUTHORIZED', message: 'no' }); return; }
    grants.push({ account: request.params.id, body: request.body, actor: request.headers['x-admin-email'] });
    response.json({ credits: { ...credits, balanceUsd: credits.balanceUsd + request.body.amountUsd, availableUsd: credits.availableUsd + request.body.amountUsd }, ledger: [] });
  });
  // Stand-ins for the providers' free key checks.
  app.get('/fake-anthropic/v1/models', (request, response) => {
    if (request.header('x-api-key') === BAD_ANTHROPIC) { response.status(401).json({ error: { type: 'authentication_error' } }); return; }
    response.json({ data: [{ id: 'claude-sonnet-5-5' }] });
  });
  app.get('/fake-openrouter/key', (_request, response) => { response.json({ data: { limit: 50, usage: 12.5, limit_remaining: 37.5, is_free_tier: false } }); });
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
  try { parsed = text ? JSON.parse(text) : {}; } catch { /* not JSON */ }
  return { status: response.status, body: parsed, text };
}

async function signIn(email: string) {
  await call(null, 'POST', '/api/hosted/auth/start', { email });
  const response = await fetch(`${base}/api/hosted/auth/verify`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email, code: '123456' }) });
  expect(response.status).toBe(200);
  return response.headers.getSetCookie().find((entry) => entry.startsWith('tb_session='))!.split(';')[0];
}

let owner: string;
let customer: string;
const ORIGIN = { Origin: 'http://localhost:5180' };

beforeAll(async () => {
  for (const key of ENV_KEYS) saved[key] = process.env[key];
  tmp = await mkdtemp(path.join(tmpdir(), 'tb-hosted-ai-'));
  cloudServer = await listen(fakeCloud());
  cloudBase = `http://127.0.0.1:${(cloudServer.address() as AddressInfo).port}`;
  for (const key of ['MANASITES_ENGINE_ROUTE_HAIKU', 'MANASITES_ENGINE_EFFORT_OPUS', 'MANASITES_ENGINE_OPENROUTER_PROVIDERS', 'MANASITES_BUILD_MODEL', 'MANASITES_FIX_MODEL', 'MANASITES_OPENROUTER_API_KEY', 'MANASITES_CLOUD_PUBKEY', 'DATABASE_URL']) delete process.env[key];
  Object.assign(process.env, {
    MANASITES_HOSTED: '1', MANASITES_HOSTED_DEMO: '1', MANASITES_HOSTED_SERVICE_TOKEN: SERVICE, MANASITES_CLOUD_ADMIN_TOKEN: ADMIN_TOKEN, MANASITES_CLOUD_URL: cloudBase,
    MANASITES_DATA_DIR: path.join(tmp, 'data'), FACTORY_WORKSPACE_ROOT: path.join(tmp, 'builds'), APP_URL: 'http://localhost:5180', MANASITES_ADMIN_EMAILS: 'owner@example.com',
    MANASITES_AI_CHECK_ANTHROPIC_URL: `${cloudBase}/fake-anthropic/v1/models`, MANASITES_AI_CHECK_OPENROUTER_URL: `${cloudBase}/fake-openrouter/key`,
    MANASITES_ENGINE_API_KEY: ENV_ANTHROPIC,
  });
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

beforeEach(() => { webCalls.length = 0; grants.length = 0; });

describe('Admin → AI engine: who gets in', () => {
  it('signed out is 401; a customer gets 404 on every route; writes need this app’s origin', async () => {
    expect((await call(null, 'GET', '/api/hosted/admin/ai')).status).toBe(401);
    for (const [method, route] of [['GET', '/ai'], ['PUT', '/ai/keys/anthropic'], ['POST', '/ai/keys/openrouter/test'], ['DELETE', '/ai/keys/anthropic'], ['PUT', '/ai/roles'], ['GET', '/credit-requests'], ['POST', '/credit-requests/cr_x/approve']] as const) {
      const answer = await call(customer, method, `/api/hosted/admin${route}`, method === 'GET' || method === 'DELETE' ? undefined : { key: GOOD_ANTHROPIC }, ORIGIN);
      expect(answer.status, `${method} ${route}`).toBe(404);
    }
    expect((await call(owner, 'PUT', '/api/hosted/admin/ai/keys/anthropic', { key: GOOD_ANTHROPIC }, { Origin: 'https://evil.example' })).status).toBe(403);
    expect((await call(owner, 'GET', '/api/hosted/admin/ai')).status).toBe(200);
  });
});

describe('Admin → AI engine: keys', () => {
  it('starts on the server key, shown only masked', async () => {
    const page = (await call(owner, 'GET', '/api/hosted/admin/ai')).body;
    const anthropic = page.keys.find((row: any) => row.provider === 'anthropic');
    expect(anthropic).toMatchObject({ inUse: 'env', saved: null, server: { masked: 'sk-ant-api03-…0000' } });
    expect(JSON.stringify(page)).not.toContain(ENV_ANTHROPIC);
    expect(page.warnings.join(' ')).not.toContain('No Anthropic key');
  });

  it('refuses a key that looks wrong or that the provider refuses, without saving it', async () => {
    expect((await call(owner, 'PUT', '/api/hosted/admin/ai/keys/anthropic', { key: 'sk-or-v1-notanthropic00000000000000' }, ORIGIN))).toMatchObject({ status: 422, body: { code: 'BAD_KEY' } });
    const refused = await call(owner, 'PUT', '/api/hosted/admin/ai/keys/anthropic', { key: BAD_ANTHROPIC }, ORIGIN);
    expect(refused).toMatchObject({ status: 422, body: { code: 'KEY_REFUSED' } });
    expect(refused.text).not.toContain(BAD_ANTHROPIC);
    expect((await call(owner, 'GET', '/api/hosted/admin/ai')).body.keys[0].inUse).toBe('env');
    expect((await call(owner, 'PUT', '/api/hosted/admin/ai/keys/gemini', { key: GOOD_ANTHROPIC }, ORIGIN)).status).toBe(404);
  });

  it('saves a checked key encrypted; the engine uses it first and the env key after Remove; the key never comes back', async () => {
    const savedAnswer = await call(owner, 'PUT', '/api/hosted/admin/ai/keys/anthropic', { key: GOOD_ANTHROPIC }, ORIGIN);
    expect(savedAnswer.status).toBe(200);
    expect(savedAnswer.body.check).toMatchObject({ ok: true });
    expect(savedAnswer.text).not.toContain(GOOD_ANTHROPIC);
    const row = savedAnswer.body.page.keys.find((entry: any) => entry.provider === 'anthropic');
    expect(row).toMatchObject({ inUse: 'admin', saved: { masked: 'sk-ant-api03-…WXYZ', savedBy: 'owner@example.com' } });

    const { db } = await import('../server/db');
    const stored = JSON.stringify(await db.getSetting('hosted_ai_engine'));
    expect(stored).not.toContain(GOOD_ANTHROPIC);
    expect(stored).toContain('"enc":"v1.');

    const engine = await import('../server/hosted/ai-engine');
    expect(await engine.hostedEngineKey('anthropic')).toBe(GOOD_ANTHROPIC);

    const tested = await call(owner, 'POST', '/api/hosted/admin/ai/keys/anthropic/test', {}, ORIGIN);
    expect(tested.body.check).toMatchObject({ ok: true, message: 'Anthropic accepted the key.' });
    const page = (await call(owner, 'GET', '/api/hosted/admin/ai')).body;
    expect(JSON.stringify(page)).not.toContain(GOOD_ANTHROPIC);
    expect(page.history.map((line: any) => line.action)).toEqual(expect.arrayContaining(['key.saved', 'key.tested']));
    expect(JSON.stringify(page.history)).not.toContain('WXYZ');

    const removed = await call(owner, 'DELETE', '/api/hosted/admin/ai/keys/anthropic', undefined, ORIGIN);
    expect(removed.body.page.keys[0]).toMatchObject({ inUse: 'env', saved: null });
    expect(await engine.hostedEngineKey('anthropic')).toBe(ENV_ANTHROPIC);
  });

  it('OpenRouter "Test key" shows the limit and what is left', async () => {
    expect((await call(owner, 'PUT', '/api/hosted/admin/ai/keys/openrouter', { key: GOOD_OPENROUTER }, ORIGIN)).status).toBe(200);
    const tested = (await call(owner, 'POST', '/api/hosted/admin/ai/keys/openrouter/test', {}, ORIGIN)).body.check;
    expect(tested).toMatchObject({ ok: true, limitUsd: 50, usageUsd: 12.5, remainingUsd: 37.5 });
    expect(tested.message).toContain('$37.50 of its $50.00 limit is left');
  });
});

describe('Admin → AI engine: who does what', () => {
  it('maps roles and slots onto the engine knobs, for the next session', async () => {
    const engine = await import('../server/hosted/ai-engine');
    const { getFactorySettings } = await import('../server/factory/settings');
    expect((await getFactorySettings()).cloneModel).toBe('sonnet'); // hosted default
    expect((await engine.hostedEngineSpawn()).openRouterKey).toBeNull(); // nothing routed yet

    expect((await call(owner, 'PUT', '/api/hosted/admin/ai/roles', { tiers: { haiku: { model: 'not/a-model' } } }, ORIGIN)).status).toBe(422);
    expect((await call(owner, 'PUT', '/api/hosted/admin/ai/roles', { orchestrator: 'gpt' }, ORIGIN)).status).toBe(422);
    expect((await call(owner, 'PUT', '/api/hosted/admin/ai/roles', { tiers: { haiku: { model: 'deepseek/deepseek-v4.1-flash-1017', effort: 'high' } } }, ORIGIN)).status).toBe(422);

    const answer = await call(owner, 'PUT', '/api/hosted/admin/ai/roles', {
      orchestrator: 'opus', fixes: 'sonnet',
      tiers: { haiku: { model: 'deepseek/deepseek-v4.1-flash-1017' }, opus: { model: 'claude', effort: 'xhigh' } },
      providers: ['fireworks', 'somehost'],
    }, ORIGIN);
    expect(answer.status).toBe(200);
    const page = answer.body.page;
    expect(page.roles.find((role: any) => role.id === 'orchestrator')).toMatchObject({ tier: 'opus', source: 'admin', runsOn: 'Claude Opus 5.5' });
    expect(page.roles.find((role: any) => role.id === 'summaries')).toMatchObject({ settable: false, runsOn: 'DeepSeek V4.1 Flash' });
    expect(page.roles.every((role: any) => role.escalation === null)).toBe(true);
    expect(page.warnings.join(' ')).toContain('somehost');

    const settings = await getFactorySettings();
    expect(settings).toMatchObject({ cloneModel: 'opus', fixModel: 'sonnet' });
    const spawn = await engine.hostedEngineSpawn();
    expect(spawn.env).toMatchObject({ MANASITES_ENGINE_ROUTE_HAIKU: 'deepseek/deepseek-v4.1-flash-1017', MANASITES_ENGINE_ROUTE_OPUS: '', MANASITES_ENGINE_EFFORT_OPUS: 'xhigh', MANASITES_ENGINE_OPENROUTER_PROVIDERS: 'fireworks,somehost' });
    expect(spawn.openRouterKey).toBe(GOOD_OPENROUTER);

    // The engine reads them the way it reads the env.
    const { resolveModel } = await import('../engine/src/models');
    expect(resolveModel('haiku', spawn.env as NodeJS.ProcessEnv).id).toBe('deepseek/deepseek-v4.1-flash-1017');
    expect(resolveModel('opus', spawn.env as NodeJS.ProcessEnv).effort).toBe('xhigh');

    // null = back to the server default.
    const back = await call(owner, 'PUT', '/api/hosted/admin/ai/roles', { orchestrator: null, tiers: { haiku: null }, providers: null }, ORIGIN);
    expect(back.body.page.roles.find((role: any) => role.id === 'orchestrator')).toMatchObject({ tier: 'sonnet', source: 'default' });
    expect(back.body.page.routing).toMatchObject({ source: 'default', providers: ['fireworks', 'google-vertex'] });
    expect((await engine.hostedEngineSpawn()).openRouterKey).toBeNull();
    expect(back.body.page.history[0]).toMatchObject({ action: 'roles.saved', by: 'owner@example.com' });
  });

  it('a per-build test route applies to that build only, and only for models we know', async () => {
    const engine = await import('../server/hosted/ai-engine');
    const { db } = await import('../server/db');
    expect(await engine.testPageRoute('job-test-1')).toBeNull();
    await db.setSetting('hosted_test_route:job-test-1', { pages: 'deepseek/deepseek-v4.1-flash-1017' });
    expect(await engine.testPageRoute('job-test-1')).toBe('deepseek/deepseek-v4.1-flash-1017');
    expect(await engine.testPageRoute('job-test-2')).toBeNull();
    await db.setSetting('hosted_test_route:job-test-1', { pages: 'some/unknown-model' });
    expect(await engine.testPageRoute('job-test-1')).toBeNull();
    await db.setSetting('hosted_test_route:job-test-1', { pages: 'Haiku' });
    expect(await engine.testPageRoute('job-test-1')).toBe('haiku');
    // The server-wide routes stay untouched.
    expect((await engine.hostedEngineSpawn()).openRouterKey).toBeNull();
  });

  it('shows money: default budget, today per provider, prices, builds at the same time', async () => {
    const page = (await call(owner, 'GET', '/api/hosted/admin/ai')).body;
    expect(page.money).toMatchObject({ defaultBudgetUsd: 10, today: { anthropicUsd: 0, openRouterUsd: 0 } });
    expect(page.models.claude.map((entry: any) => entry.tier)).toEqual(['opus', 'sonnet', 'haiku']);
    expect(page.models.openRouter.length).toBeGreaterThan(0);
    expect(page.slots.server.value).toBeGreaterThan(0);
    expect(page.slots.plans.map((plan: any) => [plan.id, plan.value])).toEqual([['desktop_solo', 1], ['desktop_studio', 2], ['desktop_agency', 3], ['web', 1], ['owner', 3]]);
  });
});

describe('credit requests', () => {
  it('waiting → approved: the Cloud adds the credits with a note; the customer sees the answer', async () => {
    expect((await call(customer, 'POST', '/api/hosted/credit-requests', { amountUsd: 0 }, ORIGIN))).toMatchObject({ status: 422, body: { code: 'BAD_AMOUNT' } });
    expect((await call(null, 'POST', '/api/hosted/credit-requests', { amountUsd: 20 }, ORIGIN)).status).toBe(401);
    const created = await call(customer, 'POST', '/api/hosted/credit-requests', { amountUsd: 25, note: 'Two more builds' }, ORIGIN);
    expect(created).toMatchObject({ status: 201, body: { request: { amountUsd: 25, status: 'open', note: 'Two more builds' } } });
    expect((await call(customer, 'POST', '/api/hosted/credit-requests', { amountUsd: 5 }, ORIGIN))).toMatchObject({ status: 409, body: { code: 'REQUEST_OPEN' } });

    expect((await call(owner, 'GET', '/api/hosted/me')).body.openCreditRequests).toBe(1);
    expect((await call(customer, 'GET', '/api/hosted/me')).body).not.toHaveProperty('openCreditRequests');
    const listed = (await call(owner, 'GET', '/api/hosted/admin/credit-requests')).body;
    expect(listed.openCount).toBe(1);
    const id = listed.requests[0].id;
    expect(listed.requests[0]).toMatchObject({ email: 'customer@example.com', amountUsd: 25 });

    expect((await call(owner, 'POST', `/api/hosted/admin/credit-requests/${id}/approve`, { amountUsd: 9999 }, ORIGIN)).status).toBe(422);
    const approved = await call(owner, 'POST', `/api/hosted/admin/credit-requests/${id}/approve`, { amountUsd: 20, note: 'Enjoy' }, ORIGIN);
    expect(approved).toMatchObject({ status: 200, body: { request: { status: 'approved', grantedUsd: 20, reply: 'Enjoy', decidedBy: 'owner@example.com' }, openCount: 0 } });
    expect(grants).toEqual([{ account: 'acc_customer', body: { amountUsd: 20, note: 'Credit request approved: Enjoy', ref: `credit-request:${id}` }, actor: 'owner@example.com' }]);
    expect((await call(owner, 'POST', `/api/hosted/admin/credit-requests/${id}/approve`, {}, ORIGIN))).toMatchObject({ status: 409, body: { code: 'ALREADY_DECIDED' } });
    expect(grants).toHaveLength(1);

    const mine = (await call(customer, 'GET', '/api/hosted/credit-requests')).body;
    expect(mine).toMatchObject({ open: false, requests: [{ status: 'approved', grantedUsd: 20, reply: 'Enjoy' }] });
    expect(JSON.stringify(mine)).not.toContain('owner@example.com');
    expect((await call(customer, 'GET', '/api/hosted/me')).body.creditRequest).toMatchObject({ status: 'approved' });
  });

  it('waiting → declined with a note; nothing is added', async () => {
    const created = await call(customer, 'POST', '/api/hosted/credit-requests', { amountUsd: 100 }, ORIGIN);
    const declined = await call(owner, 'POST', `/api/hosted/admin/credit-requests/${created.body.request.id}/decline`, { note: 'Too much for a trial' }, ORIGIN);
    expect(declined.body.request).toMatchObject({ status: 'declined', reply: 'Too much for a trial', grantedUsd: null });
    expect(grants).toHaveLength(0);
    expect((await call(customer, 'GET', '/api/hosted/credit-requests')).body.requests[0]).toMatchObject({ status: 'declined', reply: 'Too much for a trial' });
    expect((await call(owner, 'GET', '/api/hosted/admin/credit-requests?status=all')).body.requests).toHaveLength(2);
  });

  it('without the admin token, approving fails clearly and the request keeps waiting', async () => {
    const created = await call(customer, 'POST', '/api/hosted/credit-requests', { amountUsd: 10 }, ORIGIN);
    delete process.env.MANASITES_CLOUD_ADMIN_TOKEN;
    try {
      const answer = await call(owner, 'POST', `/api/hosted/admin/credit-requests/${created.body.request.id}/approve`, {}, ORIGIN);
      expect(answer).toMatchObject({ status: 503, body: { code: 'ADMIN_NOT_CONFIGURED' } });
    } finally { process.env.MANASITES_CLOUD_ADMIN_TOKEN = ADMIN_TOKEN; }
    expect((await call(customer, 'GET', '/api/hosted/credit-requests')).body.open).toBe(true);
  });
});

describe('owner builds skip the credit check', () => {
  it('an owner build holds and charges nothing in the Cloud; a customer with $0.50 free is refused', async () => {
    const billing = await import('../server/hosted/billing');
    const holds = await import('../server/hosted/holds');
    await expect(billing.precheckCredits('acc_customer')).rejects.toMatchObject({ status: 402, code: 'INSUFFICIENT_CREDITS' });
    await expect(billing.precheckCredits('acc_owner')).resolves.toBeUndefined();

    const job = { id: 'job_owner_1', account_id: 'acc_owner', name: 'Owner test build' } as never;
    const hold = await billing.placeRunHold(job);
    expect(hold).toMatchObject({ owner: true, amountUsd: 10, markup: 2 });
    expect(await holds.hostedEngineCap('job_owner_1')).toBe(5);
    expect(webCalls.filter((entry) => /credits\/(hold|settle|release)/.test(entry.path))).toHaveLength(0);
    expect((await call(owner, 'GET', '/api/hosted/me')).body.holds).toEqual({ count: 0, usd: 0, spentUsd: 0 });

    await billing.settleRun('job_owner_1', { force: true });
    expect(await holds.holdFor('job_owner_1')).toBeNull();
    expect((await holds.readCharges()).job_owner_1).toMatchObject({ totalUsd: 0, runs: 1 });
    expect(webCalls.filter((entry) => /credits\/(hold|settle|release)/.test(entry.path))).toHaveLength(0);
    const { ownerBuilds } = await import('../server/hosted/owners');
    expect((await ownerBuilds()).has('job_owner_1')).toBe(true);
  });
});
