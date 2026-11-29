// "Keep me signed in on this device" on the Cloud (src/web.ts): how long a web session lives with
// and without remember, sliding renewal of a remembered session (once, not on every request), and
// an older web app that never sends remember (today's 30-day sessions, no renewal).
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { MINUTE, startTestCloud, type TestCloud } from './helpers';

const SERVICE = 'svc-test-token-0123456789abcdef0123456789';
const ENV = { HOSTED_SERVICE_TOKEN: SERVICE };
const DAY = 24 * 60 * MINUTE;

let t: TestCloud;
beforeEach(async () => { t = await startTestCloud(ENV); });
afterEach(async () => { await t.close(); });

const web = (cloud: TestCloud, method: string, route: string, body?: unknown, session?: string) =>
  cloud.call(method, `/v1/web${route}`, body, { Authorization: `Bearer ${SERVICE}`, 'X-Manasites-Client-IP': '203.0.113.9', ...(session ? { 'X-Manasites-Session': session } : {}) });

async function signIn(cloud: TestCloud, email: string, extra: Record<string, unknown> = {}) {
  expect((await web(cloud, 'POST', '/auth/start', { email })).status).toBe(200);
  const verified = await web(cloud, 'POST', '/auth/verify', { email, code: cloud.lastCode(email), ...extra });
  expect(verified.status, JSON.stringify(verified.body)).toBe(200);
  return verified.body as { sessionToken: string; expiresAt: string; remember: boolean };
}

const daysLeft = (cloud: TestCloud, expiresAt: string) => (Date.parse(expiresAt) - cloud.now()) / DAY;

describe('session lifetime', () => {
  it('remember: true gives CLOUD_WEB_REMEMBER_DAYS (180 by default)', async () => {
    const session = await signIn(t, 'keep@example.com', { remember: true });
    expect(session.remember).toBe(true);
    expect(daysLeft(t, session.expiresAt)).toBeCloseTo(180, 3);
  });

  it('remember: false gives a 1-day session', async () => {
    const session = await signIn(t, 'short@example.com', { remember: false });
    expect(session.remember).toBe(false);
    expect(daysLeft(t, session.expiresAt)).toBeCloseTo(1, 3);
    t.advance(DAY + MINUTE);
    expect((await web(t, 'GET', '/session', undefined, session.sessionToken)).body.code).toBe('SIGNED_OUT');
  });

  it('an older web app (no remember field) keeps the 30-day session, never renewed', async () => {
    const session = await signIn(t, 'old@example.com');
    expect(session.remember).toBe(false);
    expect(daysLeft(t, session.expiresAt)).toBeCloseTo(30, 3);
    t.advance(25 * DAY);
    const answer = await web(t, 'GET', '/session', undefined, session.sessionToken);
    expect(answer.body).toMatchObject({ renewed: false, remember: false, expiresAt: session.expiresAt });
    t.advance(5 * DAY + MINUTE);
    expect((await web(t, 'GET', '/session', undefined, session.sessionToken)).body.code).toBe('SIGNED_OUT');
  });

  it('CLOUD_WEB_REMEMBER_DAYS is read, capped at 365', async () => {
    const cloud = await startTestCloud({ ...ENV, CLOUD_WEB_REMEMBER_DAYS: '999' });
    try {
      const session = await signIn(cloud, 'cap@example.com', { remember: true });
      expect(daysLeft(cloud, session.expiresAt)).toBeCloseTo(365, 3);
    } finally { await cloud.close(); }
  });
});

describe('sliding renewal', () => {
  it('extends a remembered session once it has less than half its life left, then not again on every request', async () => {
    const session = await signIn(t, 'slide@example.com', { remember: true });
    // More than half left: nothing changes.
    t.advance(80 * DAY);
    let answer = await web(t, 'GET', '/session', undefined, session.sessionToken);
    expect(answer.body).toMatchObject({ renewed: false, remember: true, expiresAt: session.expiresAt });
    // Less than half left: a new full life from now.
    t.advance(20 * DAY);
    answer = await web(t, 'GET', '/session', undefined, session.sessionToken);
    expect(answer.body.renewed).toBe(true);
    expect(daysLeft(t, answer.body.expiresAt)).toBeCloseTo(180, 3);
    const renewedTo = answer.body.expiresAt;
    // The next requests (same minute, next hour, next day) don't renew again.
    for (const step of [0, 60 * MINUTE, DAY]) {
      t.advance(step);
      answer = await web(t, 'GET', '/session', undefined, session.sessionToken);
      expect(answer.body).toMatchObject({ renewed: false, expiresAt: renewedTo });
    }
    // Used for a long time: it keeps living past the first 180 days.
    t.advance(100 * DAY);
    answer = await web(t, 'GET', '/session', undefined, session.sessionToken);
    expect(answer.body.renewed).toBe(true);
    expect(answer.status).toBe(200);
  });

  it('a short remember life renews at most once a day', async () => {
    const cloud = await startTestCloud({ ...ENV, CLOUD_WEB_REMEMBER_DAYS: '1' });
    try {
      const session = await signIn(cloud, 'tiny@example.com', { remember: true });
      cloud.advance(13 * 60 * MINUTE); // less than half of 1 day left, 13 h after sign-in
      let answer = await web(cloud, 'GET', '/session', undefined, session.sessionToken);
      expect(answer.body.renewed).toBe(true);
      cloud.advance(11 * 60 * MINUTE); // 11 h later: under the half-life cooldown
      answer = await web(cloud, 'GET', '/session', undefined, session.sessionToken);
      expect(answer.body.renewed).toBe(false);
    } finally { await cloud.close(); }
  });

  it('a not-remembered session is never renewed', async () => {
    const session = await signIn(t, 'once@example.com', { remember: false });
    t.advance(20 * 60 * MINUTE);
    const answer = await web(t, 'GET', '/session', undefined, session.sessionToken);
    expect(answer.body).toMatchObject({ renewed: false, remember: false, expiresAt: session.expiresAt });
  });
});
