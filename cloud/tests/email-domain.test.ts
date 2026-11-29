// The email-domain check before a sign-in code is sent (src/email-domain.ts, src/auth.ts), with a
// stubbed DNS resolver: no MX and no A/AAAA → BAD_EMAIL_DOMAIN; DNS trouble or a slow answer → the
// code is sent anyway; answers are cached 1 hour; the rate limits still count refused attempts.
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { createMailDomainCheck, type DomainResolver } from '../src/email-domain';
import { loadConfig } from '../src/config';
import { MINUTE, startTestCloud, type TestCloud } from './helpers';

const SERVICE = 'svc-test-token-0123456789abcdef0123456789';
const fail = (code: string) => Promise.reject(Object.assign(new Error(code), { code }));

/** A pretend DNS: gmail.com has MX, a-only.com has only an A record, gmai.com doesn't exist,
 *  nomail.com has a null MX, empty.com has nothing, broken.com fails, slow.com never answers. */
function fakeDns() {
  const asked: string[] = [];
  const resolver: DomainResolver = {
    mx: (domain) => {
      asked.push(`mx ${domain}`);
      if (domain === 'gmail.com' || domain === 'example.com') return Promise.resolve([{ exchange: 'mx.example.net', priority: 10 }]);
      if (domain === 'nomail.com') return Promise.resolve([{ exchange: '.', priority: 0 }]);
      if (domain === 'gmai.com') return fail('ENOTFOUND');
      if (domain === 'broken.com') return fail('ESERVFAIL');
      if (domain === 'slow.com') return new Promise(() => {});
      return fail('ENODATA');
    },
    a: (domain) => (domain === 'a-only.com' ? Promise.resolve(['203.0.113.5']) : fail('ENODATA')),
    aaaa: () => fail('ENODATA'),
  };
  return { resolver, asked };
}

describe('the domain check', () => {
  it('ok with MX or an A record; none without both, for a missing domain, or a null MX; unknown on DNS trouble', async () => {
    const { resolver } = fakeDns();
    const check = createMailDomainCheck({ resolver, timeoutMs: 50 });
    expect(await check('gmail.com')).toBe('ok');
    expect(await check('GMAIL.COM.')).toBe('ok');
    expect(await check('a-only.com')).toBe('ok');
    expect(await check('gmai.com')).toBe('none');
    expect(await check('nomail.com')).toBe('none');
    expect(await check('empty.com')).toBe('none');
    expect(await check('broken.com')).toBe('unknown');
    expect(await check('slow.com')).toBe('unknown');
  });

  it('caches answers for an hour, never "unknown"', async () => {
    const { resolver, asked } = fakeDns();
    let clock = 0;
    const check = createMailDomainCheck({ resolver, timeoutMs: 50, now: () => clock });
    await check('gmai.com'); await check('gmai.com');
    expect(asked.filter((line) => line === 'mx gmai.com')).toHaveLength(1);
    clock += 61 * MINUTE;
    await check('gmai.com');
    expect(asked.filter((line) => line === 'mx gmai.com')).toHaveLength(2);
    await check('broken.com'); await check('broken.com');
    expect(asked.filter((line) => line === 'mx broken.com')).toHaveLength(2);
  });

  it('is on by default in production only; CLOUD_EMAIL_DOMAIN_CHECK switches it', () => {
    const dir = mkdtempSync(path.join(tmpdir(), 'tb-cloud-domain-'));
    expect(loadConfig({ NODE_ENV: 'test', CLOUD_DATA_DIR: dir }).emailDomainCheck).toBe(false);
    expect(loadConfig({ NODE_ENV: 'test', CLOUD_DATA_DIR: dir, CLOUD_EMAIL_DOMAIN_CHECK: '1' }).emailDomainCheck).toBe(true);
    expect(loadConfig({ NODE_ENV: 'test', CLOUD_DATA_DIR: dir, CLOUD_EMAIL_DOMAIN_CHECK: '0' }).emailDomainCheck).toBe(false);
  });
});

describe('sign-in code start (web and desktop)', () => {
  let t: TestCloud;
  afterEach(async () => { await t?.close(); });
  const start = () => createMailDomainCheck({ resolver: fakeDns().resolver, timeoutMs: 50 });
  const web = (email: string) => t.call('POST', '/v1/web/auth/start', { email }, { Authorization: `Bearer ${SERVICE}`, 'X-Manasites-Client-IP': '203.0.113.9' });

  it('a domain that cannot take mail is refused with a plain message; no code is sent', async () => {
    t = await startTestCloud({ HOSTED_SERVICE_TOKEN: SERVICE }, { mailDomain: start() });
    const answer = await web('team.manahouse@gmai.com');
    expect(answer.status).toBe(400);
    expect(answer.body).toMatchObject({ code: 'BAD_EMAIL_DOMAIN', message: "We can't send email to @gmai.com. Check the address for a typo.", domain: 'gmai.com' });
    expect(t.sent).toHaveLength(0);
    expect((await web('team.manahouse@gmail.com')).status).toBe(200);
    expect(t.sent).toHaveLength(1);
    const desktop = await t.call('POST', '/v1/auth/start', { email: 'someone@empty.com' });
    expect(desktop.body.code).toBe('BAD_EMAIL_DOMAIN');
  });

  it('DNS trouble never blocks: the code is sent', async () => {
    t = await startTestCloud({ HOSTED_SERVICE_TOKEN: SERVICE }, { mailDomain: start() });
    expect((await web('new@broken.com')).status).toBe(200);
    expect((await web('new@slow.com')).status).toBe(200);
    expect(t.sent.map((mail) => mail.to)).toEqual(['new@broken.com', 'new@slow.com']);
  });

  it('refused attempts still count toward the per-email limit', async () => {
    t = await startTestCloud({ HOSTED_SERVICE_TOKEN: SERVICE }, { mailDomain: start() });
    for (let i = 0; i < 5; i += 1) expect((await web('x@gmai.com')).body.code).toBe('BAD_EMAIL_DOMAIN');
    expect((await web('x@gmai.com')).status).toBe(429);
  });
});

describe('Activity: a code sent to an address without an account', () => {
  let t: TestCloud;
  afterEach(async () => { await t?.close(); });
  it('names the address it went to (so the super admin sees typos)', async () => {
    t = await startTestCloud({ HOSTED_SERVICE_TOKEN: SERVICE });
    await t.call('POST', '/v1/web/auth/start', { email: 'new.person@gmial.com' }, { Authorization: `Bearer ${SERVICE}`, 'X-Manasites-Client-IP': '203.0.113.9' });
    const activity = await t.admin('GET', '/activity?action=auth.code_sent');
    const row = activity.body.items.find((item: { action: string }) => item.action === 'auth.code_sent');
    expect(row).toMatchObject({ accountId: null, email: 'new.person@gmial.com' });
  });
});
