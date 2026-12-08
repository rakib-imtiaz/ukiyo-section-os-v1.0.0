// The new-user path of the hosted web app on one machine (a real test Cloud, the hosted API on its own
// Express app, a fake Google): the public sign-up info, the welcome card's data, the owner's credit
// change on a web account, the budget limited to the free credits (and the 402 below $1), and
// "Continue with Google" (off without its env vars; state, PKCE, nonce and ID-token checks; the
// sign-up mode).
import { createHash } from 'node:crypto';
import { mkdtemp, rm } from 'node:fs/promises';
import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import path from 'node:path';
import express from 'express';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { ADMIN, startTestCloud, type TestCloud } from '../cloud/tests/helpers';

const SERVICE = 'svc-signup-test-0123456789abcdef0123456789';
const CLIENT_ID = 'test-client.apps.googleusercontent.com';
const CLIENT_SECRET = 'test-google-secret';
const ENV_KEYS = ['MANASITES_HOSTED', 'MANASITES_HOSTED_DEMO', 'MANASITES_HOSTED_ALLOW_PRIVATE_URLS', 'MANASITES_HOSTED_SERVICE_TOKEN', 'MANASITES_CLOUD_URL', 'MANASITES_CLOUD_PUBKEY',
  'FACTORY_WORKSPACE_ROOT', 'MANASITES_DATA_DIR', 'FACTORY_LAUNCH_STAGGER_SEC', 'MANASITES_HOSTED_BUDGET_USD', 'APP_URL', 'MANASITES_ADMIN_EMAILS', 'MANASITES_CLOUD_ADMIN_TOKEN',
  'MANASITES_SUPPORT_EMAIL', 'GOOGLE_CLIENT_ID', 'GOOGLE_CLIENT_SECRET', 'GOOGLE_OAUTH_AUTH_URL', 'GOOGLE_OAUTH_TOKEN_URL', 'MANASITES_AI_DAILY_CAP_USD', 'MANASITES_AI_MONTHLY_CAP_USD'];
const saved: Record<string, string | undefined> = {};

let tmp: string;
let cloud: TestCloud;
let server: Server;
let google: Server;
let base: string;
let googleBase: string;
let scheduler: typeof import('../server/factory/scheduler')['factoryScheduler'];
let forgetSignupInfo: () => void;

// ---- the fake Google: an authorize URL nobody opens, and a token endpoint that checks PKCE ----
interface Grant { claims: Record<string, unknown>; challenge: string }
const grants = new Map<string, Grant>();
const b64url = (value: Buffer | string) => Buffer.from(value).toString('base64url');
const idToken = (claims: Record<string, unknown>) => `${b64url(JSON.stringify({ alg: 'RS256', typ: 'JWT' }))}.${b64url(JSON.stringify(claims))}.${b64url('not-checked')}`;

interface Answer { status: number; body: any; headers: Headers }
async function call(cookie: string | null, method: string, route: string, body?: unknown): Promise<Answer> {
  const response = await fetch(`${base}${route}`, {
    method, redirect: 'manual',
    // SEC-17: a browser sends Origin with every write; the app requires it when the session cookie is there.
    headers: { ...(body === undefined ? {} : { 'Content-Type': 'application/json' }), ...(cookie ? { Cookie: cookie, Origin: base } : {}) },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const text = await response.text();
  let parsed: unknown = text;
  try { parsed = text ? JSON.parse(text) : {}; } catch { /* not JSON */ }
  return { status: response.status, body: parsed, headers: response.headers };
}

async function signIn(email: string): Promise<{ cookie: string; account: { id: string; email: string } }> {
  expect((await call(null, 'POST', '/api/hosted/auth/start', { email })).status).toBe(200);
  const response = await fetch(`${base}/api/hosted/auth/verify`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email, code: cloud.lastCode(email) }) });
  expect(response.status).toBe(200);
  const cookie = response.headers.getSetCookie().find((entry) => entry.startsWith('tb_session='))!.split(';')[0];
  return { cookie, account: (await response.json() as { account: { id: string; email: string } }).account };
}

const cookieOf = (headers: Headers, name: string) => headers.getSetCookie().find((entry) => entry.startsWith(`${name}=`))?.split(';')[0] ?? null;

/** Runs "Continue with Google" up to Google's redirect back: the claims are what Google's ID token says. */
async function googleFlow(claims: (sent: { nonce: string }) => Record<string, unknown>, options: { invite?: string; tamperState?: boolean; verifierOk?: boolean } = {}) {
  const start = await call(null, 'GET', `/api/hosted/auth/google/start${options.invite ? `?invite=${options.invite}` : ''}`);
  expect(start.status).toBe(302);
  const location = new URL(start.headers.get('location')!);
  expect(location.origin + location.pathname).toBe(`${googleBase}/authorize`);
  const params = location.searchParams;
  expect(params.get('client_id')).toBe(CLIENT_ID);
  expect(params.get('redirect_uri')).toBe('http://localhost:5180/api/hosted/auth/google/callback');
  expect(params.get('code_challenge_method')).toBe('S256');
  expect(params.get('scope')).toBe('openid email');
  const stateCookie = cookieOf(start.headers, 'tb_google')!;
  expect(stateCookie).toBeTruthy();
  const code = `code-${Math.random().toString(36).slice(2)}`;
  grants.set(code, { claims: claims({ nonce: params.get('nonce')! }), challenge: options.verifierOk === false ? 'wrong' : params.get('code_challenge')! });
  const state = options.tamperState ? `${params.get('state')}x` : params.get('state')!;
  const back = await call(stateCookie, 'GET', `/api/hosted/auth/google/callback?code=${code}&state=${encodeURIComponent(state)}`);
  expect(back.status).toBe(302);
  return { location: back.headers.get('location'), session: cookieOf(back.headers, 'tb_session') };
}

const goodClaims = (email: string, extra: Record<string, unknown> = {}) => ({ nonce }: { nonce: string }) => ({
  iss: 'https://accounts.google.com', aud: CLIENT_ID, sub: `g-${email}`, email, email_verified: true, nonce, exp: Math.floor(Date.now() / 1000) + 600, iat: Math.floor(Date.now() / 1000), ...extra,
});

beforeAll(async () => {
  for (const key of ENV_KEYS) saved[key] = process.env[key];
  tmp = await mkdtemp(path.join(tmpdir(), 'tb-signup-'));
  cloud = await startTestCloud({ HOSTED_SERVICE_TOKEN: SERVICE, CLOUD_SIGNUP_CREDITS_USD: '5', CLOUD_CREDIT_MARKUP: '2' });
  cloud.advance(Date.now() - cloud.now());

  const fake = express();
  fake.use(express.urlencoded({ extended: false }));
  fake.post('/token', (request, response) => {
    const grant = grants.get(String(request.body.code));
    grants.delete(String(request.body.code));
    const pkce = createHash('sha256').update(String(request.body.code_verifier ?? '')).digest('base64url');
    if (!grant || request.body.client_id !== CLIENT_ID || request.body.client_secret !== CLIENT_SECRET || request.body.grant_type !== 'authorization_code' || pkce !== grant.challenge) {
      response.status(400).json({ error: 'invalid_grant' });
      return;
    }
    response.json({ access_token: 'ya29.fake', token_type: 'Bearer', expires_in: 3599, id_token: idToken(grant.claims) });
  });
  google = await new Promise<Server>((resolve) => { const listening = fake.listen(0, '127.0.0.1', () => resolve(listening)); });
  googleBase = `http://127.0.0.1:${(google.address() as AddressInfo).port}`;

  Object.assign(process.env, {
    MANASITES_HOSTED: '1', MANASITES_HOSTED_DEMO: '1', MANASITES_HOSTED_ALLOW_PRIVATE_URLS: '1', MANASITES_HOSTED_SERVICE_TOKEN: SERVICE,
    MANASITES_CLOUD_URL: cloud.base, FACTORY_WORKSPACE_ROOT: path.join(tmp, 'builds'), MANASITES_DATA_DIR: path.join(tmp, 'data'),
    FACTORY_LAUNCH_STAGGER_SEC: '0', APP_URL: 'http://localhost:5180', MANASITES_ADMIN_EMAILS: 'boss@example.com', MANASITES_CLOUD_ADMIN_TOKEN: ADMIN,
    MANASITES_SUPPORT_EMAIL: 'help@example.com',
    GOOGLE_CLIENT_ID: CLIENT_ID, GOOGLE_CLIENT_SECRET: CLIENT_SECRET, GOOGLE_OAUTH_AUTH_URL: `${googleBase}/authorize`, GOOGLE_OAUTH_TOKEN_URL: `${googleBase}/token`,
  });
  for (const key of ['MANASITES_CLOUD_PUBKEY', 'MANASITES_HOSTED_BUDGET_USD', 'MANASITES_AI_DAILY_CAP_USD', 'MANASITES_AI_MONTHLY_CAP_USD']) delete process.env[key];
  vi.resetModules();
  scheduler = (await import('../server/factory/scheduler')).factoryScheduler;
  forgetSignupInfo = (await import('../server/hosted/cloud')).forgetSignupInfo;
  const { mountHostedApi } = await import('../server/hosted/mount');
  scheduler.setQueuePaused(true, 'tests start builds by hand');
  const app = express();
  app.use(express.json());
  mountHostedApi(app);
  server = await new Promise<Server>((resolve) => { const listening = app.listen(0, '127.0.0.1', () => resolve(listening)); });
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
}, 60_000);

afterAll(async () => {
  await scheduler?.shutdown(1000).catch(() => {});
  server?.closeAllConnections();
  await new Promise((resolve) => server ? server.close(resolve) : resolve(null));
  google?.closeAllConnections();
  await new Promise((resolve) => google ? google.close(resolve) : resolve(null));
  await cloud?.close();
  for (const key of ENV_KEYS) { if (saved[key] === undefined) delete process.env[key]; else process.env[key] = saved[key]; }
  if (tmp) await rm(tmp, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }).catch(() => {});
});

const setMode = async (webSignup: 'open' | 'invite' | 'closed' | null) => {
  expect((await cloud.admin('POST', '/settings', { webSignup })).status).toBe(200);
  forgetSignupInfo();
};

describe('sign-up info (public)', () => {
  it('says the mode and the starting credit from the account service, and whether Google is on', async () => {
    expect((await call(null, 'GET', '/api/hosted/signup-info')).body).toEqual({ mode: 'open', creditsUsd: 5, google: true, supportEmail: 'help@example.com' });
    await cloud.admin('POST', '/settings', { webSignup: 'invite', signupCreditsUsd: 3 });
    forgetSignupInfo();
    expect((await call(null, 'GET', '/api/hosted/signup-info')).body).toMatchObject({ mode: 'invite', creditsUsd: 3 });
    await cloud.admin('POST', '/settings', { webSignup: null, signupCreditsUsd: null });
    forgetSignupInfo();
    expect((await call(null, 'GET', '/api/hosted/signup-info')).body).toMatchObject({ mode: 'open', creditsUsd: 5 });
  });
});

describe('a new account', () => {
  it('sees the welcome card with its welcome credits; the budget is limited to the free credits', async () => {
    const newbie = await signIn('newbie@example.com');
    expect((await call(newbie.cookie, 'GET', '/api/hosted/welcome')).body).toEqual({ show: true, welcomeCreditsUsd: 5, availableUsd: 5, supportEmail: 'help@example.com', canBuy: false });
    expect((await call(null, 'GET', '/api/hosted/welcome')).status).toBe(401);
    // Default budget $10, $5 free: one build may use $5. It holds the $5 when it starts, not while queued.
    expect((await call(newbie.cookie, 'GET', '/api/hosted/settings')).body).toMatchObject({ budgetUsd: 10, availableUsd: 5, buildBudgetUsd: 4.99, budgetLimitedByCredits: true, minRunUsd: 1 }); // one cent under the shown free credits (effectiveBudget)
    const created = await call(newbie.cookie, 'POST', '/api/factory/jobs', { name: 'First Try', reactUrl: 'http://127.0.0.1:9/site', storeUrl: 'newbie-demo.myshopify.com', clientId: 'b'.repeat(32), clientSecret: 'shpss_nnnnnnnnnnnnnnnn', rightsConfirmed: true });
    expect(created.status, JSON.stringify(created.body)).toBe(201);
    // Queued (the queue is paused in these tests): nothing is held yet.
    expect((await call(newbie.cookie, 'GET', '/api/hosted/credits')).body.credits).toMatchObject({ balanceUsd: 5, heldUsd: 0, availableUsd: 5 });
    // A second build may queue too; it holds nothing while it waits (the web plan runs one build at a
    // time, and each one holds its credits only when it starts: tests/build-slots.test.ts).
    const second = await call(newbie.cookie, 'POST', '/api/factory/jobs', { name: 'Second Try', reactUrl: 'http://127.0.0.1:9/site', storeUrl: 'newbie-two.myshopify.com', clientId: 'c'.repeat(32), clientSecret: 'shpss_mmmmmmmmmmmmmmmm', rightsConfirmed: true });
    expect(second.status, JSON.stringify(second.body)).toBe(201);
    expect((await call(newbie.cookie, 'GET', '/api/hosted/credits')).body.credits).toMatchObject({ heldUsd: 0, availableUsd: 5 });
    await call(newbie.cookie, 'POST', `/api/factory/jobs/${created.body.job.id}/cancel`, {});
    await call(newbie.cookie, 'POST', `/api/factory/jobs/${second.body.job.id}/cancel`, {});
  }, 60_000);

  it("the owner raises and lowers a web account's credits from the admin console; under $1 free no build starts", async () => {
    const owner = await signIn('boss@example.com');
    const low = await signIn('low@example.com');
    const up = await call(owner.cookie, 'POST', `/api/hosted/admin/accounts/${low.account.id}/credits`, { amountUsd: 2.5, note: 'Extra test credit' });
    expect(up.status, JSON.stringify(up.body)).toBe(200);
    expect(up.body.credits).toMatchObject({ balanceUsd: 7.5 });
    const down = await call(owner.cookie, 'POST', `/api/hosted/admin/accounts/${low.account.id}/credits`, { amountUsd: -7, note: 'Correction' });
    expect(down.body.credits).toMatchObject({ balanceUsd: 0.5 });
    const ledger = (await call(low.cookie, 'GET', '/api/hosted/credits')).body.ledger;
    expect(ledger.slice(0, 2)).toMatchObject([{ kind: 'adjust', amountUsd: -7, note: 'Correction' }, { kind: 'grant', amountUsd: 2.5, note: 'Extra test credit' }]);
    // A customer can't do the same.
    expect((await call(low.cookie, 'POST', `/api/hosted/admin/accounts/${low.account.id}/credits`, { amountUsd: 100 })).status).toBe(404);

    const settings = await call(low.cookie, 'GET', '/api/hosted/settings?fresh=1');
    expect(settings.body.minRunUsd).toBe(1);
    const refused = await call(low.cookie, 'POST', '/api/factory/jobs', { name: 'Too Little', reactUrl: 'http://127.0.0.1:9/site', storeUrl: 'low-demo.myshopify.com', clientId: 'd'.repeat(32), clientSecret: 'shpss_llllllllllllllll', rightsConfirmed: true });
    expect(refused).toMatchObject({ status: 402, body: { code: 'INSUFFICIENT_CREDITS', availableUsd: 0.5 } });
    expect((await call(low.cookie, 'GET', '/api/factory/jobs')).body.jobs).toEqual([]);
  });
});

describe('Continue with Google', () => {
  it('open sign-up: creates the account by the verified address (welcome credits once), signs in again later', async () => {
    const first = await googleFlow(goodClaims('Gwen@Example.com'));
    expect(first.location).toBe('/#builds');
    expect(first.session).toMatch(/^tb_session=tbw_/);
    const me = (await call(first.session, 'GET', '/api/hosted/me')).body;
    expect(me).toMatchObject({ signedIn: true, account: { email: 'gwen@example.com', plan: 'web' }, credits: { balanceUsd: 5 } });
    const again = await googleFlow(goodClaims('gwen@example.com'));
    expect(again.location).toBe('/#builds');
    expect((await call(again.session, 'GET', '/api/hosted/me')).body).toMatchObject({ account: { id: me.account.id }, credits: { balanceUsd: 5 } });
    // The same person by email code reaches the same account.
    expect((await signIn('gwen@example.com')).account.id).toBe(me.account.id);
  });

  it('refuses a bad state, a failed PKCE check and every bad ID-token claim', async () => {
    const cases: Array<[string, Awaited<ReturnType<typeof googleFlow>>]> = [
      ['state', await googleFlow(goodClaims('a1@example.com'), { tamperState: true })],
      ['pkce', await googleFlow(goodClaims('a2@example.com'), { verifierOk: false })],
      ['aud', await googleFlow(goodClaims('a3@example.com', { aud: 'someone-else' }))],
      ['iss', await googleFlow(goodClaims('a4@example.com', { iss: 'https://evil.example.com' }))],
      ['exp', await googleFlow(goodClaims('a5@example.com', { exp: Math.floor(Date.now() / 1000) - 3600 }))],
      ['email_verified', await googleFlow(goodClaims('a6@example.com', { email_verified: false }))],
      ['nonce', await googleFlow(({ nonce }) => goodClaims('a7@example.com')({ nonce: `${nonce}x` }))],
    ];
    for (const [what, result] of cases) {
      expect(result.session, what).toBeNull();
      expect(result.location, what).toBe(what === 'state' ? '/#signin?google=expired' : '/#signin?google=failed');
    }
    // A state is used once: the same callback again is "expired".
    const start = await call(null, 'GET', '/api/hosted/auth/google/start');
    const state = new URL(start.headers.get('location')!).searchParams.get('state')!;
    const cookie = cookieOf(start.headers, 'tb_google');
    expect((await call(cookie, 'GET', `/api/hosted/auth/google/callback?code=nope&state=${state}`)).headers.get('location')).toBe('/#signin?google=failed');
    expect((await call(cookie, 'GET', `/api/hosted/auth/google/callback?code=nope&state=${state}`)).headers.get('location')).toBe('/#signin?google=expired');
    // The person pressed Cancel at Google.
    expect((await call(null, 'GET', '/api/hosted/auth/google/callback?error=access_denied&state=x')).headers.get('location')).toBe('/#signin?google=cancelled');
  });

  it('follows the sign-up mode: invite needs a code, closed lets only existing accounts in', async () => {
    await setMode('invite');
    try {
      expect((await googleFlow(goodClaims('invitee@example.com'))).location).toBe('/#signin?google=invite');
      const invite = await cloud.admin('POST', '/invites', { label: 'Invitee', plan: 'web', seats: 1, days: 30, creditsUsd: 0, maxUses: 1, validDays: 7 });
      const code = (invite.body.invite?.code ?? invite.body.code) as string;
      const invited = await googleFlow(goodClaims('invitee@example.com'), { invite: code });
      expect(invited.location).toBe('/#builds');
      expect((await call(invited.session, 'GET', '/api/hosted/me')).body).toMatchObject({ account: { email: 'invitee@example.com' }, credits: { balanceUsd: 5 } });
      await setMode('closed');
      expect((await googleFlow(goodClaims('stranger@example.com'))).location).toBe('/#signin?google=closed');
      expect((await googleFlow(goodClaims('invitee@example.com'))).location).toBe('/#builds');
    } finally { await setMode(null); }
  });

  it('without GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET there is no button and the routes are 404', async () => {
    const id = process.env.GOOGLE_CLIENT_ID;
    delete process.env.GOOGLE_CLIENT_ID;
    try {
      expect((await call(null, 'GET', '/api/hosted/signup-info')).body.google).toBe(false);
      expect((await call(null, 'GET', '/api/hosted/auth/google/start')).status).toBe(404);
      expect((await call(null, 'GET', '/api/hosted/auth/google/callback?code=x&state=y')).status).toBe(404);
    } finally { process.env.GOOGLE_CLIENT_ID = id; }
  });
});
