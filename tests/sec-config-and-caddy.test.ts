// Security Group A (2026-12-06): SEC-14 (hosted mode needs NODE_ENV=production or the development
// flag) and the repo side of SEC-01 / SEC-03 (Caddy rules). The Caddy rules need the owner's deploy;
// these tests only keep them from going missing in the repo.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';

const ENV_KEYS = ['MANASITES_HOSTED', 'MANASITES_HOSTED_DEV', 'MANASITES_CLOUD_URL', 'MANASITES_HOSTED_SERVICE_TOKEN', 'MANASITES_HOSTED_DEMO'];
const saved = Object.fromEntries(ENV_KEYS.map((key) => [key, process.env[key]]));

async function hostedConfigWith(env: Record<string, string | undefined>) {
  for (const key of ENV_KEYS) delete process.env[key];
  Object.assign(process.env, { MANASITES_HOSTED: '1', MANASITES_CLOUD_URL: 'http://127.0.0.1:9', MANASITES_HOSTED_SERVICE_TOKEN: 'test-service-token' }, env);
  for (const [key, value] of Object.entries(env)) if (value === undefined) delete process.env[key];
  vi.resetModules();
  return import('../server/hosted/config');
}

describe('SEC-14: hosted mode outside production needs the development flag', () => {
  afterEach(() => {
    for (const key of ENV_KEYS) { if (saved[key] === undefined) delete process.env[key]; else process.env[key] = saved[key]; }
    vi.resetModules();
  });

  it('refuses to start without MANASITES_HOSTED_DEV=1 when NODE_ENV is not production', async () => {
    expect(process.env.NODE_ENV).not.toBe('production');
    const { validateHostedConfig } = await hostedConfigWith({});
    expect(() => validateHostedConfig()).toThrow(/MANASITES_HOSTED_DEV=1/);
  });

  it('starts with the flag (npm run hosted:dev and the tests set it)', async () => {
    const { validateHostedConfig } = await hostedConfigWith({ MANASITES_HOSTED_DEV: '1' });
    expect(() => validateHostedConfig()).not.toThrow();
  });

  it('the local demo sets the flag, and the server unit runs in production', () => {
    expect(readFileSync('scripts/hosted/dev.mjs', 'utf8')).toMatch(/MANASITES_HOSTED_DEV: '1'/);
    expect(readFileSync('deploy/app/manasites-app.service', 'utf8')).toMatch(/^Environment=NODE_ENV=production$/m);
  });
});

/** The body of one site block of a Caddyfile (from its address line to the matching closing brace). */
function siteBlock(text: string, address: string): string {
  const start = text.indexOf(`\n${address} {`);
  expect(start, address).toBeGreaterThan(-1);
  let depth = 0;
  // Start after the address: "{$CLOUD_DOMAIN}" has braces of its own.
  for (let index = text.indexOf('{', start + address.length + 1); index < text.length; index += 1) {
    if (text[index] === '{') depth += 1;
    if (text[index] === '}') { depth -= 1; if (depth === 0) return text.slice(start, index + 1); }
  }
  throw new Error(`No end for ${address}`);
}

describe('Caddy rules in the repo (deploy needed)', () => {
  const app = readFileSync('deploy/app/manasites.caddy', 'utf8');
  const main = readFileSync('deploy/Caddyfile', 'utf8');

  it('SEC-01: the web app answers 404 for any mint-token path before it reaches the app', () => {
    const block = siteBlock(app, 'app.manasites.com');
    expect(block).toMatch(/@mint_token path_regexp mint \(\?i\)mint-token/);
    expect(block.indexOf('respond @mint_token 404')).toBeGreaterThan(-1);
    expect(block.indexOf('respond @mint_token 404')).toBeLessThan(block.indexOf('reverse_proxy'));
  });

  it('SEC-03: the Cloud answers 404 for admin and service routes unless the request comes from this server', () => {
    for (const block of [siteBlock(app, 'api.manasites.com'), siteBlock(main, '{$CLOUD_DOMAIN}')]) {
      expect(block).toMatch(/@private_routes \{\s*path \/v1\/admin \/v1\/admin\/\* \/v1\/web \/v1\/web\/\*\s*not remote_ip 127\.0\.0\.1\/8 ::1 \{\$SERVER_PUBLIC_IP:179\.197\.243\.215\}\s*\}/);
      expect(block).toContain('respond @private_routes 404');
      expect(block.indexOf('respond @private_routes 404')).toBeLessThan(block.indexOf('reverse_proxy'));
      expect(block).not.toMatch(/^\s*#\s*respond @admin_outside/m);
    }
  });
});
