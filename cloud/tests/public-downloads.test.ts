// GET /v1/downloads: the public installer links for the landing page's download page.
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { startTestCloud, type TestCloud } from './helpers';

const SITE = 'http://127.0.0.1:5199'; // a default dev site origin (config.ts loadStripe)
const LINKS = {
  windows: { url: 'https://dl.manasites.com/Manasites-Setup-1.4.0.exe', version: '1.4.0' },
  macArm: { url: 'https://dl.manasites.com/Manasites-1.4.0-arm64.dmg', version: '1.4.0' },
  note: 'Internal: Mac build is a beta, signed by nobody yet.',
};

let t: TestCloud;
beforeEach(async () => { t = await startTestCloud(); });
afterEach(async () => { await t.close(); });

const get = (headers: Record<string, string> = {}) => fetch(`${t.base}/v1/downloads`, { headers });

describe('GET /v1/downloads', () => {
  it('without a setting: every platform is null, still 200 and cacheable', async () => {
    const response = await get();
    expect(response.status).toBe(200);
    expect(response.headers.get('cache-control')).toBe('public, max-age=300');
    expect(await response.json()).toEqual({ windows: { url: null, version: null }, macArm: { url: null, version: null }, macIntel: { url: null, version: null }, updatedAt: null });
  });

  it('returns the links and versions, never the admin note', async () => {
    expect((await t.admin('PUT', '/downloads', LINKS)).status).toBe(200);
    const response = await get();
    const body = await response.json() as Record<string, unknown>;
    expect(body).toEqual({ windows: LINKS.windows, macArm: LINKS.macArm, macIntel: { url: null, version: null }, updatedAt: expect.any(String) });
    expect(Object.keys(body).sort()).toEqual(['macArm', 'macIntel', 'updatedAt', 'windows']);
    expect(JSON.stringify(body)).not.toContain('Internal');
    expect(body).not.toHaveProperty('note');
  });

  it('needs no auth', async () => {
    expect((await t.call('GET', '/v1/downloads')).status).toBe(200);
  });

  it('CORS: the landing page origin is allowed, any other origin is not', async () => {
    const allowed = await get({ Origin: SITE });
    expect(allowed.headers.get('access-control-allow-origin')).toBe(SITE);
    expect(allowed.headers.get('vary')).toMatch(/Origin/);
    const local = await get({ Origin: 'http://localhost:5199' });
    expect(local.headers.get('access-control-allow-origin')).toBe('http://localhost:5199');
    const other = await get({ Origin: 'https://evil.example' });
    expect(other.status).toBe(200);
    expect(other.headers.get('access-control-allow-origin')).toBeNull();
    const preflight = await fetch(`${t.base}/v1/downloads`, { method: 'OPTIONS', headers: { Origin: SITE, 'Access-Control-Request-Method': 'GET' } });
    expect(preflight.status).toBe(204);
    expect(preflight.headers.get('access-control-allow-origin')).toBe(SITE);
    expect(preflight.headers.get('access-control-allow-methods')).toBe('GET');
  });

  it('CORS follows STRIPE_SITE_ORIGINS when set', async () => {
    const custom = await startTestCloud({ STRIPE_SITE_ORIGINS: 'https://manasites.com' });
    try {
      const allowed = await fetch(`${custom.base}/v1/downloads`, { headers: { Origin: 'https://manasites.com' } });
      expect(allowed.headers.get('access-control-allow-origin')).toBe('https://manasites.com');
      const old = await fetch(`${custom.base}/v1/downloads`, { headers: { Origin: SITE } });
      expect(old.headers.get('access-control-allow-origin')).toBeNull();
    } finally { await custom.close(); }
  });

  it('only GET: writes are not routed here', async () => {
    expect((await t.call('POST', '/v1/downloads', { windows: { url: 'https://evil.example/x.exe' } })).status).toBe(404);
    expect((await t.call('PUT', '/v1/downloads', { windows: { url: 'https://evil.example/x.exe' } })).status).toBe(404);
    expect((await get().then((response) => response.json()) as Record<string, any>).windows.url).toBeNull();
  });

  it('is rate limited per address', async () => {
    let last = 0;
    for (let i = 0; i < 301; i += 1) last = (await get()).status;
    expect(last).toBe(429);
  });
});
