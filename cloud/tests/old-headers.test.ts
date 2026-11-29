// The rename to Manasites (2026-11-29): our headers are X-Manasites-*, and the Cloud still accepts the
// old X-ThemeBot-* ones, which web app servers and desktop apps deployed before the rename send.
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { ourHeader } from '../src/our-headers';
import { FP_A, startTestCloud, type TestCloud } from './helpers';

const SERVICE = 'svc-test-token-0123456789abcdef0123456789';
let t: TestCloud;
beforeEach(async () => { t = await startTestCloud({ HOSTED_SERVICE_TOKEN: SERVICE, CLOUD_SIGNUP_CREDITS_USD: '5' }); });
afterEach(async () => { await t.close(); });

const fakeRequest = (headers: Record<string, string>) => ({ header: (name: string) => headers[name.toLowerCase()] }) as Parameters<typeof ourHeader>[0];

describe('ourHeader', () => {
  it('reads X-Manasites-*, else X-ThemeBot-*; the new one wins when it has a value', () => {
    expect(ourHeader(fakeRequest({ 'x-manasites-session': ' new ' }), 'session')).toBe('new');
    expect(ourHeader(fakeRequest({ 'x-themebot-session': 'old' }), 'session')).toBe('old');
    expect(ourHeader(fakeRequest({ 'x-manasites-client-ip': '203.0.113.1', 'x-themebot-client-ip': '198.51.100.1' }), 'client-ip')).toBe('203.0.113.1');
    expect(ourHeader(fakeRequest({ 'x-manasites-pass': ' ', 'x-themebot-pass': 'p' }), 'pass')).toBe('p');
    expect(ourHeader(fakeRequest({}), 'pass')).toBe('');
  });
});

describe('the Cloud answers both header spellings', () => {
  const web = (method: string, route: string, body: unknown, headers: Record<string, string>) =>
    t.call(method, `/v1/web${route}`, body, { Authorization: `Bearer ${SERVICE}`, ...headers });

  async function signIn(email: string, prefix: 'X-Manasites-' | 'X-ThemeBot-') {
    expect((await web('POST', '/auth/start', { email }, { [`${prefix}Client-IP`]: '203.0.113.9' })).status).toBe(200);
    const verified = await web('POST', '/auth/verify', { email, code: t.lastCode(email), userAgent: 'vitest' }, { [`${prefix}Client-IP`]: '203.0.113.9' });
    expect(verified.status, JSON.stringify(verified.body)).toBe(200);
    return verified.body.sessionToken as string;
  }

  it('web sessions: X-ThemeBot-Session (an older web app server) and X-Manasites-Session', async () => {
    const oldToken = await signIn('old.server@example.com', 'X-ThemeBot-');
    const newToken = await signIn('new.server@example.com', 'X-Manasites-');
    const viaOld = await web('GET', '/session', undefined, { 'X-ThemeBot-Session': oldToken });
    expect(viaOld.status).toBe(200);
    expect(viaOld.body.account.email).toBe('old.server@example.com');
    const viaNew = await web('GET', '/session', undefined, { 'X-Manasites-Session': newToken });
    expect(viaNew.body.account.email).toBe('new.server@example.com');
    expect((await web('GET', '/session', undefined, {})).status).toBe(401);
  });

  it('desktop passes: X-ThemeBot-Pass (an installed app) and X-Manasites-Pass', async () => {
    await t.createAccount('desk@example.com', { seats: 1 });
    const signIn = await t.signIn('desk@example.com', { fingerprint: FP_A, name: 'Desk' });
    const beat = await t.heartbeat(signIn.body.refreshToken, FP_A, '1.2.0');
    expect(beat.status).toBe(200);
    for (const header of ['X-ThemeBot-Pass', 'X-Manasites-Pass']) {
      const session = await t.call('GET', '/v1/session', undefined, { [header]: beat.body.pass });
      expect(session.status, header).toBe(200);
      expect(session.body.device.name).toBe('Desk');
    }
  });
});
