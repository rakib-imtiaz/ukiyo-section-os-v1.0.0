// The sign-up path on the Cloud: welcome credits once per person (email key: case, Gmail dots and
// googlemail, "+tags"), also after the account is deleted; the public sign-up info route; and
// sign-in with an address Google verified (POST /v1/web/auth/verified-email) under each sign-up mode.
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { CloudContext } from '../src/context';
import { addCredits } from '../src/credits';
import { CloudDb } from '../src/db';
import { emailKey } from '../src/email-key';
import { startTestCloud, type TestCloud } from './helpers';

const SERVICE = 'svc-test-token-0123456789abcdef0123456789';

let t: TestCloud;
beforeEach(async () => { t = await startTestCloud({ HOSTED_SERVICE_TOKEN: SERVICE, CLOUD_SIGNUP_CREDITS_USD: '5' }); });
afterEach(async () => { await t.close(); });

const web = (method: string, route: string, body?: unknown, ip = '203.0.113.9') =>
  t.call(method, `/v1/web${route}`, body, { Authorization: `Bearer ${SERVICE}`, 'X-Manasites-Client-IP': ip });

async function signUp(email: string, extra: Record<string, unknown> = {}) {
  expect((await web('POST', '/auth/start', { email, ...extra })).status).toBe(200);
  return web('POST', '/auth/verify', { email, code: t.lastCode(email.trim().toLowerCase()), ...extra });
}

async function newInvite(label: string): Promise<string> {
  const invite = await t.admin('POST', '/invites', { label, plan: 'web', seats: 1, days: 30, creditsUsd: 0, maxUses: 1, validDays: 7 });
  expect(invite.status, JSON.stringify(invite.body)).toBeLessThan(300);
  return (invite.body.invite?.code ?? invite.body.code) as string;
}

describe('email key', () => {
  it('folds case, +tags, Gmail dots and googlemail.com; other domains keep their dots', () => {
    expect(emailKey(' John.Doe+test@Gmail.com ')).toBe('johndoe@gmail.com');
    expect(emailKey('j.o.h.n.doe@googlemail.com')).toBe('johndoe@gmail.com');
    expect(emailKey('ann.lee+shop@example.com')).toBe('ann.lee@example.com');
    expect(emailKey('ann.lee@example.com')).not.toBe(emailKey('annlee@example.com'));
    expect(emailKey('+x@example.com')).toBe('+x@example.com');
  });
});

describe('welcome credits, once per person', () => {
  it('a Gmail dot or plus variant gets an account but no second welcome grant', async () => {
    const first = await signUp('jane.doe@gmail.com');
    expect(first.body.credits).toMatchObject({ balanceUsd: 5 });
    for (const variant of ['janedoe@gmail.com', 'Jane.Doe+builds@gmail.com', 'jane.doe@googlemail.com']) {
      const again = await signUp(variant);
      expect(again.status, variant).toBe(200);
      expect(again.body.account.id).not.toBe(first.body.account.id);
      expect(again.body.credits.balanceUsd, variant).toBe(0);
    }
    // A different person still gets them.
    expect((await signUp('someone.else@gmail.com')).body.credits.balanceUsd).toBe(5);
  });

  it('the invite path follows the same rule', async () => {
    expect((await signUp('pat@example.com')).body.credits.balanceUsd).toBe(5);
    await t.admin('POST', '/settings', { webSignup: 'invite' });
    const code = await newInvite('Pat again');
    const variant = await signUp('pat+second@example.com', { inviteCode: code });
    expect(variant.status, JSON.stringify(variant.body)).toBe(200);
    expect(variant.body.credits.balanceUsd).toBe(0);
  });

  it('also after the account is deleted and the address signs up again', () => {
    const dir = mkdtempSync(path.join(tmpdir(), 'tb-signup-once-'));
    const db = new CloudDb(path.join(dir, 'cloud.db'));
    try {
      const ctx = { db, now: () => 1_000 } as unknown as CloudContext;
      const balance = (id: string) => Number((db.sql.prepare('SELECT COALESCE(SUM(amount_micros), 0) AS n FROM credit_ledger WHERE account_id = ?').get(id) as { n: number }).n);
      const first = db.createAccount('rae@example.com', { plan: 'web', seats: 1, status: 'active', source: 'web' }, 1_000);
      expect(addCredits(ctx, first.id, 5, { kind: 'signup', ref: `signup:${first.id}` })).toBe(true);
      expect(balance(first.id)).toBe(5_000_000);
      db.sql.prepare('DELETE FROM accounts WHERE id = ?').run(first.id);
      const second = db.createAccount('Rae@Example.com', { plan: 'web', seats: 1, status: 'active', source: 'web' }, 2_000);
      expect(addCredits(ctx, second.id, 5, { kind: 'signup', ref: `signup:${second.id}` })).toBe(false);
      expect(balance(second.id)).toBe(0);
      // Other kinds are not limited.
      expect(addCredits(ctx, second.id, 5, { kind: 'grant', ref: 'owner-gift' })).toBe(true);
    } finally {
      db.sql.close();
      rmSync(dir, { recursive: true, force: true });
    }
  });
});

describe('sign-up info and Google sign-in', () => {
  it('GET /signup says the mode and the welcome credits (service token only)', async () => {
    expect((await web('GET', '/signup')).body).toEqual({ mode: 'open', creditsUsd: 5 });
    await t.admin('POST', '/settings', { webSignup: 'closed', signupCreditsUsd: 2.5 });
    expect((await web('GET', '/signup')).body).toEqual({ mode: 'closed', creditsUsd: 2.5 });
    expect((await t.call('GET', '/v1/web/signup')).status).toBe(401);
  });

  it('verified-email: open creates the account once with welcome credits; invite needs a code; closed lets only existing accounts in', async () => {
    const google = (email: string, extra: Record<string, unknown> = {}) => web('POST', '/auth/verified-email', { email, provider: 'google', userAgent: 'vitest', ...extra });
    expect((await web('POST', '/auth/verified-email', { email: 'x@example.com', provider: 'github' })).status).toBe(400);
    const first = await google('Gina@Example.com');
    expect(first.status, JSON.stringify(first.body)).toBe(200);
    expect(first.body).toMatchObject({ created: true, account: { email: 'gina@example.com', plan: 'web' }, credits: { balanceUsd: 5 } });
    expect(first.body.sessionToken).toMatch(/^tbw_/);
    const again = await google('gina@example.com');
    expect(again.body).toMatchObject({ created: false, account: { id: first.body.account.id }, credits: { balanceUsd: 5 } });

    await t.admin('POST', '/settings', { webSignup: 'invite' });
    expect((await google('newcomer@example.com')).body).toMatchObject({ code: 'INVITE_REQUIRED' });
    expect((await google('gina@example.com')).status).toBe(200);
    const invited = await google('newcomer@example.com', { inviteCode: await newInvite('Newcomer') });
    expect(invited.status, JSON.stringify(invited.body)).toBe(200);
    expect(invited.body).toMatchObject({ created: true, credits: { balanceUsd: 5 }, invite: { applied: true } });

    await t.admin('POST', '/settings', { webSignup: 'closed' });
    expect(await google('late@example.com')).toMatchObject({ status: 403, body: { code: 'SIGNUP_CLOSED' } });
    expect((await google('gina@example.com')).status).toBe(200);
  });
});
