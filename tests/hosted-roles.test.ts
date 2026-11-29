// Console roles (server/hosted/roles.ts) and "Keep me signed in" on the web app (session.ts), against
// a fake Cloud. Proves:
//   - role resolution: super admin = MANASITES_ADMIN_EMAILS, admin = Team list + MANASITES_STAFF_EMAILS;
//   - the allow list: an admin gets the unknown-route answer (same status and body as a route that
//     does not exist) on every super-admin route, and gets through on Purchases, Invite codes and
//     Build stores; the super admin gets through everywhere;
//   - an admin never sees who in the team did what (actor fields, CSV "by" column);
//   - Team add/remove validation; admins are not owners (no owner billing, no owner build slots);
//   - the session cookie: lasting with remember, browser-session without, refreshed on renewal.
import { mkdtemp, rm } from 'node:fs/promises';
import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import path from 'node:path';
import express from 'express';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

const ADMIN_TOKEN = 'tba_admin-token-for-tests-0123456789abcdef';
const SERVICE = 'svc-roles-test-0123456789abcdef0123456789';
const ENV_KEYS = ['MANASITES_HOSTED', 'MANASITES_HOSTED_DEMO', 'MANASITES_HOSTED_SERVICE_TOKEN', 'MANASITES_CLOUD_URL', 'MANASITES_CLOUD_PUBKEY', 'MANASITES_CLOUD_ADMIN_TOKEN', 'MANASITES_DATA_DIR', 'FACTORY_WORKSPACE_ROOT', 'APP_URL', 'MANASITES_ADMIN_EMAILS', 'MANASITES_STAFF_EMAILS'];
const saved: Record<string, string | undefined> = {};
const DAY = 86_400_000;

const adminCalls: Array<{ method: string; path: string }> = [];
const verifyBodies: Array<Record<string, unknown>> = [];
/** What the fake Cloud's GET /v1/web/session says next (sliding renewal). */
let nextSession: { renewed?: boolean; expiresInMs?: number } = {};
/** An older Cloud ignores remember and always gives 30 days. */
let oldCloud = false;

let tmp: string;
let cloudServer: Server;
let appServer: Server;
let base: string;

function fakeCloud() {
  const app = express();
  app.use(express.json());
  const tokenFor = (email: string) => `tbw_${Buffer.from(email).toString('base64url').padEnd(24, 'x')}`;
  const accounts = new Map<string, { id: string; email: string }>();
  const credits = { balanceUsd: 10, heldUsd: 0, availableUsd: 10, markup: 2 };
  app.post('/v1/web/auth/start', (_request, response) => { response.json({ ok: true, expiresInSec: 600 }); });
  app.post('/v1/web/auth/verify', (request, response) => {
    verifyBodies.push(request.body);
    const email = String(request.body.email).toLowerCase();
    const token = tokenFor(email);
    if (!accounts.has(token)) accounts.set(token, { id: `acc_${email.split('@')[0]}`, email });
    const remember = oldCloud ? undefined : request.body.remember;
    const life = remember === true ? 180 * DAY : remember === false ? DAY : 30 * DAY;
    response.json({ sessionToken: token, expiresAt: new Date(Date.now() + life).toISOString(), ...(oldCloud ? {} : { remember: remember === true }), account: { ...accounts.get(token), plan: 'web', usable: true }, credits });
  });
  app.get('/v1/web/session', (request, response) => {
    const account = accounts.get(String(request.header('x-manasites-session')));
    if (!account) { response.status(401).json({ code: 'SIGNED_OUT', message: 'Signed out.' }); return; }
    const answer = { account: { ...account, plan: 'web', usable: true }, credits, expiresAt: new Date(Date.now() + (nextSession.expiresInMs ?? 100 * DAY)).toISOString(), remember: true, renewed: Boolean(nextSession.renewed) };
    nextSession = {};
    response.json(answer);
  });
  app.get('/v1/web/usage', (_request, response) => { response.json({ runs: [], totals: {} }); });
  app.use('/v1/admin', (request, response) => {
    adminCalls.push({ method: request.method, path: request.path });
    if (request.headers.authorization !== `Bearer ${ADMIN_TOKEN}`) { response.status(401).json({ code: 'UNAUTHORIZED', message: 'no' }); return; }
    if (request.query.format === 'csv') { response.type('text/csv').send('when,email,note,by\r\n2026-11-28,a@example.com,"paid, by hand",owner@example.com\r\n'); return; }
    if (request.path === '/invites' && request.method === 'GET') {
      response.json({ items: [{ id: 'inv_1', code: 'MS-AAAA-BBBB', label: 'Vivien', createdBy: 'owner@example.com', revokedBy: null, redemptions: [{ accountId: 'acc_v', email: 'v@example.com', at: null }] }], total: 1, offset: 0, limit: 25 });
      return;
    }
    if (request.path === '/purchases' && request.method === 'GET') { response.json({ items: [{ id: 'p1', accountId: 'acc_v', email: 'v@example.com', by: 'owner@example.com', kind: 'manual' }], total: 1, offset: 0, limit: 25 }); return; }
    response.json({ ok: true, path: request.path, items: [], total: 0, offset: 0, limit: 25 });
  });
  return app;
}

const listen = (app: express.Express) => new Promise<Server>((resolve) => { const server = app.listen(0, '127.0.0.1', () => resolve(server)); });
const OWN_ORIGIN = { Origin: 'http://localhost:5180' };

async function call(cookie: string | null, method: string, route: string, body?: unknown, headers: Record<string, string> = OWN_ORIGIN) {
  const response = await fetch(`${base}${route}`, {
    method,
    headers: { ...(body === undefined ? {} : { 'Content-Type': 'application/json' }), ...(cookie ? { Cookie: cookie } : {}), ...headers },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const text = await response.text();
  let parsed: any = text;
  try { parsed = text ? JSON.parse(text) : {}; } catch { /* CSV */ }
  return { status: response.status, body: parsed, text, headers: response.headers, cookies: response.headers.getSetCookie() };
}

async function signIn(email: string, remember?: boolean) {
  await call(null, 'POST', '/api/hosted/auth/start', { email });
  const answer = await call(null, 'POST', '/api/hosted/auth/verify', { email, code: '123456', ...(remember === undefined ? {} : { remember }) });
  expect(answer.status).toBe(200);
  const cookie = answer.cookies.find((entry) => entry.startsWith('tb_session='))!;
  return { cookie: cookie.split(';')[0], setCookie: cookie };
}

let owner: string;
let patrick: string;
let envAdmin: string;
let customer: string;
let roles: typeof import('../server/hosted/roles');
let owners: typeof import('../server/hosted/owners');
let slots: typeof import('../server/hosted/build-slots');

beforeAll(async () => {
  for (const key of ENV_KEYS) saved[key] = process.env[key];
  tmp = await mkdtemp(path.join(tmpdir(), 'tb-hosted-roles-'));
  cloudServer = await listen(fakeCloud());
  Object.assign(process.env, {
    MANASITES_HOSTED: '1', MANASITES_HOSTED_DEMO: '1', MANASITES_HOSTED_SERVICE_TOKEN: SERVICE, MANASITES_CLOUD_ADMIN_TOKEN: ADMIN_TOKEN,
    MANASITES_CLOUD_URL: `http://127.0.0.1:${(cloudServer.address() as AddressInfo).port}`,
    MANASITES_DATA_DIR: path.join(tmp, 'data'), FACTORY_WORKSPACE_ROOT: path.join(tmp, 'builds'), APP_URL: 'http://localhost:5180',
    MANASITES_ADMIN_EMAILS: 'Owner@Example.com', MANASITES_STAFF_EMAILS: 'staff@example.com, not-an-email',
  });
  delete process.env.MANASITES_CLOUD_PUBKEY;
  vi.resetModules();
  const { mountHostedApi } = await import('../server/hosted/mount');
  roles = await import('../server/hosted/roles');
  owners = await import('../server/hosted/owners');
  slots = await import('../server/hosted/build-slots');
  const app = express();
  app.use(express.json());
  mountHostedApi(app);
  appServer = await listen(app);
  base = `http://127.0.0.1:${(appServer.address() as AddressInfo).port}`;
  owner = (await signIn('owner@example.com')).cookie;
  patrick = (await signIn('patrick@example.com')).cookie;
  envAdmin = (await signIn('staff@example.com')).cookie;
  customer = (await signIn('customer@example.com')).cookie;
  // The owner makes Patrick an admin through Settings → Team.
  expect((await call(owner, 'POST', '/api/hosted/admin/team', { email: 'Patrick@Example.com' })).status).toBe(201);
}, 60_000);

afterAll(async () => {
  appServer?.closeAllConnections();
  await new Promise((resolve) => (appServer ? appServer.close(resolve) : resolve(null)));
  cloudServer?.closeAllConnections();
  await new Promise((resolve) => (cloudServer ? cloudServer.close(resolve) : resolve(null)));
  for (const key of ENV_KEYS) { if (saved[key] === undefined) delete process.env[key]; else process.env[key] = saved[key]; }
  if (tmp) await rm(tmp, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }).catch(() => {});
});

beforeEach(() => { adminCalls.length = 0; nextSession = {}; oldCloud = false; });

describe('role resolution', () => {
  it('super admin from MANASITES_ADMIN_EMAILS, admin from the Team list or MANASITES_STAFF_EMAILS, else none', async () => {
    expect(await roles.roleOf('OWNER@example.com')).toBe('super_admin');
    expect(await roles.roleOf('patrick@example.com')).toBe('admin');
    expect(await roles.roleOf('staff@example.com')).toBe('admin');
    expect(await roles.roleOf('customer@example.com')).toBeNull();
    expect(await roles.roleOf('not-an-email')).toBeNull();
    expect(await roles.roleOf('')).toBeNull();
  });

  it('/me says the role; isOwner stays the super admin only; only the super admin gets the open credit requests count', async () => {
    const me = async (cookie: string) => (await call(cookie, 'GET', '/api/hosted/me')).body;
    expect(await me(owner)).toMatchObject({ role: 'super_admin', isOwner: true });
    expect((await me(owner)).openCreditRequests).toBeDefined();
    const admin = await me(patrick);
    expect(admin).toMatchObject({ role: 'admin', isOwner: false });
    expect(admin).not.toHaveProperty('openCreditRequests');
    expect(JSON.stringify(admin)).not.toMatch(/super/i);
    const plain = await me(customer);
    expect(plain.isOwner).toBe(false);
    expect(plain).not.toHaveProperty('role');
  });
});

/** Every admin route that is super admin only (method, path under /api/hosted/admin). */
const SUPER_ONLY: Array<[string, string]> = [
  ['GET', '/overview'], ['GET', '/customers'], ['POST', '/customers'], ['GET', '/customers/acc_1'], ['PATCH', '/customers/acc_1'],
  ['POST', '/customers/acc_1/extend'], ['POST', '/customers/acc_1/notes'], ['DELETE', '/notes/n1'],
  ['POST', '/accounts/acc_1/revoke'], ['POST', '/accounts/acc_1/restore'], ['GET', '/accounts/acc_1/credits'], ['POST', '/accounts/acc_1/credits'],
  ['POST', '/devices/d1/release'], ['POST', '/purchases'], ['GET', '/downloads'], ['PUT', '/downloads'], ['GET', '/activity'],
  ['GET', '/settings'], ['POST', '/settings'], ['GET', '/security/flags'],
  ['GET', '/usage'], ['GET', '/usage.csv'], ['PUT', '/limits'], ['GET', '/app-settings'], ['PUT', '/app-settings'],
  ['GET', '/insights/accounts'], ['GET', '/insights/queue'], ['GET', '/insights/accounts/acc_1'],
  ['GET', '/ai'], ['PUT', '/ai/keys/anthropic'], ['POST', '/ai/keys/anthropic/test'], ['DELETE', '/ai/keys/anthropic'], ['PUT', '/ai/roles'], ['PUT', '/ai/slots'],
  ['GET', '/credit-requests'], ['POST', '/credit-requests/r1/approve'], ['POST', '/credit-requests/r1/decline'],
  ['GET', '/team'], ['POST', '/team'], ['DELETE', '/team/x%40example.com'],
];
const bodyFor = (method: string) => (method === 'GET' || method === 'DELETE' ? undefined : {});

describe('the admin allow list (deny by default)', () => {
  it('an admin gets exactly the unknown-route answer on every super-admin route, and the Cloud is never called', async () => {
    const unknown = await call(patrick, 'GET', '/api/hosted/admin/no-such-page');
    const unknownElsewhere = await call(patrick, 'GET', '/api/no-such-thing');
    expect(unknown.status).toBe(404);
    expect(unknown.body).toEqual({ error: 'Not available.' });
    expect(unknownElsewhere.text).toBe(unknown.text);
    for (const [method, route] of SUPER_ONLY) {
      for (const cookie of [patrick, envAdmin]) {
        const answer = await call(cookie, method, `/api/hosted/admin${route}`, bodyFor(method));
        expect(answer.status, `${method} ${route}`).toBe(404);
        expect(answer.text, `${method} ${route}`).toBe(unknown.text);
        expect(answer.headers.get('content-type'), `${method} ${route}`).toBe(unknown.headers.get('content-type'));
        expect(answer.headers.get('cache-control'), `${method} ${route}`).toBe(unknown.headers.get('cache-control'));
      }
    }
    expect(adminCalls).toHaveLength(0);
  });

  it('a customer gets the same unknown-route answer on admin routes', async () => {
    const unknown = await call(customer, 'GET', '/api/hosted/admin/no-such-page');
    for (const [method, route] of [['GET', '/overview'], ['GET', '/purchases'], ['GET', '/build-stores'], ['GET', '/ai'], ['GET', '/team'], ['GET', '/usage']] as const) {
      const answer = await call(customer, method, `/api/hosted/admin${route}`);
      expect(answer.status, route).toBe(404);
      expect(answer.text, route).toBe(unknown.text);
    }
  });

  it('an admin gets through on Purchases, Invite codes and Build stores', async () => {
    for (const [method, route] of [['GET', '/purchases'], ['GET', '/invites'], ['POST', '/invites'], ['POST', '/invites/inv_1/revoke'], ['PATCH', '/invites/inv_1'], ['DELETE', '/invites/inv_1'], ['GET', '/build-stores']] as const) {
      const answer = await call(patrick, method, `/api/hosted/admin${route}`, bodyFor(method));
      expect(answer.status, `${method} ${route}`).toBe(200);
    }
    expect(adminCalls.map((entry) => `${entry.method} ${entry.path}`)).toEqual(['GET /purchases', 'GET /invites', 'POST /invites', 'POST /invites/inv_1/revoke', 'PATCH /invites/inv_1', 'DELETE /invites/inv_1']);
    // Build-store routes run their own checks (here: no such store), not the unknown-route answer.
    const missing = await call(patrick, 'PATCH', '/api/hosted/admin/build-stores/bs_none', { enabled: false });
    expect(missing.body).toEqual({ error: 'Build store not found.' });
    // Writes still need this app's origin.
    expect((await call(patrick, 'POST', '/api/hosted/admin/invites', {}, { Origin: 'https://evil.example' })).status).toBe(403);
  });

  it('the super admin gets through everywhere (no unknown-route answer)', async () => {
    const unknown = await call(owner, 'GET', '/api/hosted/admin/no-such-page');
    for (const [method, route] of SUPER_ONLY.filter(([method]) => method === 'GET')) {
      const answer = await call(owner, method, `/api/hosted/admin${route}`);
      expect(answer.text, `${method} ${route}`).not.toBe(unknown.text);
      expect(answer.status, `${method} ${route}`).toBe(200);
    }
    expect((await call(owner, 'GET', '/api/hosted/admin/purchases')).status).toBe(200);
    expect((await call(owner, 'GET', '/api/hosted/admin/build-stores')).status).toBe(200);
  });

  it('a route nobody listed is super admin only (deny by default)', () => {
    expect(roles.adminMayCall('GET', '/purchases')).toBe(true);
    expect(roles.adminMayCall('GET', '/purchases/')).toBe(true);
    expect(roles.adminMayCall('POST', '/purchases')).toBe(false);
    expect(roles.adminMayCall('GET', '/some-new-page')).toBe(false);
    expect(roles.adminMayCall('GET', '/invites/inv_1/redemptions')).toBe(false);
    expect(roles.adminMayCall('DELETE', '/build-stores/a/b')).toBe(false);
  });
});

describe('admins never see who in the team did what', () => {
  it('actor fields are taken out of an admin’s answers, kept for the super admin', async () => {
    const forAdmin = (await call(patrick, 'GET', '/api/hosted/admin/invites')).body;
    expect(forAdmin.items[0]).not.toHaveProperty('createdBy');
    expect(forAdmin.items[0]).not.toHaveProperty('revokedBy');
    expect(forAdmin.items[0].redemptions[0].email).toBe('v@example.com');
    expect(JSON.stringify(forAdmin)).not.toContain('owner@example.com');
    expect((await call(patrick, 'GET', '/api/hosted/admin/purchases')).body.items[0]).not.toHaveProperty('by');
    expect((await call(owner, 'GET', '/api/hosted/admin/invites')).body.items[0].createdBy).toBe('owner@example.com');
  });

  it('the purchases CSV has no "by" column for an admin (quoted cells stay whole)', async () => {
    const adminCsv = await call(patrick, 'GET', '/api/hosted/admin/purchases?format=csv');
    expect(adminCsv.status).toBe(200);
    expect(adminCsv.text).toBe('when,email,note\r\n2026-11-28,a@example.com,"paid, by hand"');
    expect((await call(owner, 'GET', '/api/hosted/admin/purchases?format=csv')).text).toContain('owner@example.com');
  });
});

describe('Settings → Team', () => {
  it('lists super admins and admins; validates adds and removes', async () => {
    const team = (await call(owner, 'GET', '/api/hosted/admin/team')).body;
    expect(team.superAdmins).toEqual([{ email: 'owner@example.com' }]);
    expect(team.admins.map((entry: { email: string; source: string }) => `${entry.email}:${entry.source}`)).toEqual(['patrick@example.com:team', 'staff@example.com:env']);
    expect(team.history[0]).toMatchObject({ action: 'added', email: 'patrick@example.com', by: 'owner@example.com' });

    const add = (email: unknown) => call(owner, 'POST', '/api/hosted/admin/team', { email });
    expect((await add('not an email')).body.code).toBe('BAD_EMAIL');
    expect((await add('not an email')).status).toBe(422);
    expect((await add('')).status).toBe(422);
    expect((await add(42)).status).toBe(422);
    expect(await add('owner@EXAMPLE.com')).toMatchObject({ status: 422, body: { code: 'SUPER_ADMIN' } });
    expect(await add(' PATRICK@example.com ')).toMatchObject({ status: 409, body: { code: 'DUPLICATE' } });
    expect(await add('staff@example.com')).toMatchObject({ status: 409, body: { code: 'DUPLICATE' } });

    const remove = (email: string) => call(owner, 'DELETE', `/api/hosted/admin/team/${encodeURIComponent(email)}`);
    expect(await remove('nobody@example.com')).toMatchObject({ status: 404, body: { code: 'NOT_ON_TEAM' } });
    expect(await remove('staff@example.com')).toMatchObject({ status: 422, body: { code: 'FROM_SERVER' } });

    // Add and remove one: the role follows at once, with a history line each.
    expect((await add('temp@example.com')).status).toBe(201);
    expect(await roles.roleOf('temp@example.com')).toBe('admin');
    const after = await remove('Temp@Example.com');
    expect(after.status).toBe(200);
    expect(await roles.roleOf('temp@example.com')).toBeNull();
    expect(after.body.history.slice(0, 2).map((line: { action: string; email: string }) => `${line.action} ${line.email}`)).toEqual(['removed temp@example.com', 'added temp@example.com']);
  });

  it('survives a restart (stored in the app settings)', async () => {
    roles.forgetTeamCache();
    expect(await roles.roleOf('patrick@example.com')).toBe('admin');
  });
});

describe('admins are not owners', () => {
  it('no owner billing and plan build slots, for the Team list and the env list alike', async () => {
    owners.noteAccount({ id: 'acc_patrick', email: 'patrick@example.com', plan: 'web' });
    owners.noteAccount({ id: 'acc_staff', email: 'staff@example.com', plan: 'desktop_studio' });
    owners.noteAccount({ id: 'acc_owner', email: 'owner@example.com', plan: 'web' });
    expect(await owners.isOwnerAccount('acc_patrick')).toBe(false);
    expect(await owners.isOwnerAccount('acc_staff')).toBe(false);
    expect(await owners.isOwnerAccount('acc_owner')).toBe(true);
    expect(await slots.accountSlots('acc_patrick')).toEqual({ limit: 1, owner: false });
    expect(await slots.accountSlots('acc_staff')).toEqual({ limit: 2, owner: false });
    expect((await slots.accountSlots('acc_owner')).owner).toBe(true);
  });

  it('an admin opening the Usage page gets the unknown-route answer', async () => {
    const unknown = await call(patrick, 'GET', '/api/hosted/admin/no-such-page');
    expect((await call(patrick, 'GET', '/api/hosted/admin/usage')).text).toBe(unknown.text);
  });
});

describe('Keep me signed in (web app side)', () => {
  const maxAge = (setCookie: string) => Number(/Max-Age=(\d+)/i.exec(setCookie)?.[1] ?? NaN);

  it('remember on: the Cloud is asked for a long session and the cookie lasts until it ends', async () => {
    const { setCookie } = await signIn('keep@example.com', true);
    expect(verifyBodies.at(-1)).toMatchObject({ remember: true });
    expect(maxAge(setCookie) / 86_400).toBeCloseTo(180, 0);
  });

  it('remember off: a 1-day session and a browser-session cookie (no Max-Age, no Expires)', async () => {
    const { setCookie } = await signIn('short@example.com', false);
    expect(verifyBodies.at(-1)).toMatchObject({ remember: false });
    expect(setCookie).not.toMatch(/Max-Age|Expires/i);
    expect(setCookie).toMatch(/HttpOnly/i);
  });

  it('an older page that sends no remember: nothing is sent to the Cloud, the cookie follows its expiry', async () => {
    const { setCookie } = await signIn('oldpage@example.com');
    expect(verifyBodies.at(-1)).not.toHaveProperty('remember');
    expect(maxAge(setCookie) / 86_400).toBeCloseTo(30, 0);
  });

  it('an older Cloud that ignores remember: the cookie follows the expiry it gave', async () => {
    oldCloud = true;
    const { setCookie } = await signIn('oldcloud@example.com', true);
    expect(maxAge(setCookie) / 86_400).toBeCloseTo(30, 0);
  });

  it('sliding renewal: a renewed session refreshes the cookie; an unchanged one sets no cookie', async () => {
    const { cookie } = await signIn('slide@example.com', true);
    nextSession = { renewed: false };
    expect((await call(cookie, 'GET', '/api/hosted/me?fresh=1')).cookies).toHaveLength(0);
    nextSession = { renewed: true, expiresInMs: 180 * DAY };
    const renewed = await call(cookie, 'GET', '/api/hosted/me?fresh=1');
    const setCookie = renewed.cookies.find((entry) => entry.startsWith('tb_session='));
    expect(setCookie).toBeDefined();
    expect(setCookie!.split(';')[0]).toBe(cookie);
    expect(maxAge(setCookie!) / 86_400).toBeCloseTo(180, 0);
  });
});
