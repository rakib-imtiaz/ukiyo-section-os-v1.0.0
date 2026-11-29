// The rename to Manasites (2026-11-29), app side: old setting names, old browser storage keys, old
// build-time package keys and old bookmarklet payloads keep working.
import { mkdirSync, mkdtempSync, realpathSync, rmSync, symlinkSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { cloudConfigFrom } from '../desktop/account';
import { bwrapArgs } from '../server/factory/local-reference';
import { envBuildEngine, envEngineBudget, envModels } from '../server/factory/settings';
import { realInside } from '../server/hosted/accounts';
import { hostedConfig } from '../server/hosted/config';
import { parsePastedKeys } from '../src/factory/bookmarklet';
import { moveOldStorageKeys } from '../src/storage-keys';

vi.mock('electron', () => ({ safeStorage: { isEncryptionAvailable: () => false } }));

/** A Storage-shaped map (no DOM in these tests). */
function memoryStore(initial: Record<string, string>) {
  const map = new Map(Object.entries(initial));
  return {
    map,
    get length() { return map.size; },
    key: (index: number) => [...map.keys()][index] ?? null,
    getItem: (key: string) => map.get(key) ?? null,
    setItem: (key: string, value: string) => { map.set(key, value); },
    removeItem: (key: string) => { map.delete(key); },
  };
}

describe('old setting names still work in the server readers', () => {
  it('build engine, budget and models: THEMEBOT_* alone, and MANASITES_* wins over it', () => {
    expect(envBuildEngine({ THEMEBOT_BUILD_ENGINE: 'themebot' })).toBe('themebot');
    expect(envBuildEngine({ MANASITES_BUILD_ENGINE: 'manasites' })).toBe('themebot'); // the stored id stays "themebot"
    expect(envBuildEngine({ MANASITES_BUILD_ENGINE: 'claude-code', THEMEBOT_BUILD_ENGINE: 'themebot' })).toBe('claude-code');
    expect(envEngineBudget({ VIBEPORT_ENGINE_BUDGET_USD: '12' })).toBe(12);
    expect(envEngineBudget({ MANASITES_ENGINE_BUDGET_USD: '30', THEMEBOT_ENGINE_BUDGET_USD: '12' })).toBe(30);
    expect(envModels({ THEMEBOT_BUILD_MODEL: 'opus', THEMEBOT_FIX_MODEL: 'haiku' })).toEqual({ build: 'opus', fix: 'haiku' });
    expect(envModels({ MANASITES_BUILD_MODEL: 'sonnet', THEMEBOT_BUILD_MODEL: 'opus' }).build).toBe('sonnet');
  });

  describe('hosted settings that are read when used', () => {
    const names = ['MANASITES_CLOUD_ADMIN_TOKEN', 'THEMEBOT_CLOUD_ADMIN_TOKEN', 'MANASITES_SUPPORT_EMAIL', 'THEMEBOT_SUPPORT_EMAIL'];
    const saved = Object.fromEntries(names.map((name) => [name, process.env[name]]));
    afterEach(() => {
      for (const name of names) {
        if (saved[name] === undefined) delete process.env[name]; else process.env[name] = saved[name];
      }
    });

    it('the admin token and the support address, old and new names', () => {
      delete process.env.MANASITES_CLOUD_ADMIN_TOKEN;
      process.env.THEMEBOT_CLOUD_ADMIN_TOKEN = 'old-token';
      expect(hostedConfig.adminToken).toBe('old-token');
      process.env.MANASITES_CLOUD_ADMIN_TOKEN = 'new-token';
      expect(hostedConfig.adminToken).toBe('new-token');
      delete process.env.MANASITES_SUPPORT_EMAIL;
      process.env.THEMEBOT_SUPPORT_EMAIL = 'help@example.com';
      expect(hostedConfig.supportEmail).toBe('help@example.com');
    });
  });
});

describe('browser storage keys move from themebot-/vibeport- to manasites- once', () => {
  it('copies the value to the new key and deletes the old key', () => {
    const store = memoryStore({ 'themebot-developer-mode': '1', 'vibeport-projects-sort': 'name', 'factory-theme': 'dark' });
    expect(moveOldStorageKeys(store)).toBe(2);
    expect(Object.fromEntries(store.map)).toEqual({ 'manasites-developer-mode': '1', 'manasites-projects-sort': 'name', 'factory-theme': 'dark' });
    expect(moveOldStorageKeys(store)).toBe(0); // the next load finds nothing to move
  });

  it('a new key that is already set wins; the old key is still removed', () => {
    const store = memoryStore({ 'themebot-settings-tab': 'engine', 'manasites-settings-tab': 'accounts' });
    expect(moveOldStorageKeys(store)).toBe(0);
    expect(Object.fromEntries(store.map)).toEqual({ 'manasites-settings-tab': 'accounts' });
  });
});

describe('desktop build-time settings', () => {
  it('reads the "manasites" package key, and the "themebot" key of builds made before the rename', () => {
    const cloud = { url: 'https://api.manasites.com/', publicKey: 'key' };
    expect(cloudConfigFrom({ manasites: { cloud } })).toEqual({ url: 'https://api.manasites.com', publicKey: 'key' });
    expect(cloudConfigFrom({ themebot: { cloud } })).toEqual({ url: 'https://api.manasites.com', publicKey: 'key' });
    expect(cloudConfigFrom({ manasites: { cloud: { url: 'https://new.example', publicKey: 'n' } }, themebot: { cloud } })?.url).toBe('https://new.example');
    expect(cloudConfigFrom({})).toBeNull();
  });
});

describe('build paths stored before the server move (old folder = a link to the new one)', () => {
  // On the server /var/lib/vibeport-app becomes a link to /var/lib/manasites-app. Here: `old` links to `root`.
  let base: string;
  beforeAll(() => {
    base = realpathSync(mkdtempSync(path.join(tmpdir(), 'mst-rename-')));
    mkdirSync(path.join(base, 'root', 'builds', 'job'), { recursive: true });
    mkdirSync(path.join(base, 'elsewhere'), { recursive: true });
    symlinkSync(path.join(base, 'root'), path.join(base, 'old'), 'junction');
    symlinkSync(path.join(base, 'elsewhere'), path.join(base, 'root', 'builds', 'escape'), 'junction');
  });
  afterAll(() => { rmSync(base, { recursive: true, force: true }); });

  it('realInside matches an old path to the new root, and still refuses a link out of it', async () => {
    const root = path.join(base, 'root', 'builds');
    expect(await realInside(root, path.join(base, 'old', 'builds', 'job'))).toBe(true);
    expect(await realInside(root, path.join(root, 'job'))).toBe(true);
    expect(await realInside(root, path.join(root, 'escape'))).toBe(false); // the link points outside
    expect(await realInside(root, root)).toBe(false); // never the root itself
    expect(await realInside(root, path.join(base, 'old', 'builds', 'gone'))).toBe(false);
  });

  it('bubblewrap gets the real build folder, so it is not hidden behind the empty builds root', () => {
    const job = path.join(base, 'old', 'builds', 'job');
    const args = bwrapArgs(job, job);
    const realJob = path.join(base, 'root', 'builds', 'job');
    expect(args.slice(args.indexOf('--bind'), args.indexOf('--bind') + 3)).toEqual(['--bind', realJob, realJob]);
    expect(args[args.indexOf('--chdir') + 1]).toBe(realJob);
    const hidden = args.flatMap((arg, index) => (arg === '--tmpfs' ? [args[index + 1]] : []));
    expect(new Set(hidden).size).toBe(hidden.length); // no folder is hidden twice
  });
});

describe('bookmarklet payloads', () => {
  it('parses the new manasites|… payload and the old themebot|… one', () => {
    const id = 'a'.repeat(32);
    const secret = 'shpss_abc123';
    expect(parsePastedKeys(`manasites|${id}|${secret}`)).toEqual({ clientId: id, clientSecret: secret });
    expect(parsePastedKeys(`themebot|${id}|${secret}`)).toEqual({ clientId: id, clientSecret: secret });
  });
});

// 2026-11-29: after the rename deploy, a fix run failed with "needs an Anthropic API key": the server
// still has THEMEBOT_ENGINE_API_KEY, and the hosted key lookup read only MANASITES_ENGINE_API_KEY.
describe('the hosted AI key falls back to the old setting names', () => {
  const saved = { ...process.env };
  afterEach(() => { process.env = { ...saved }; });
  it('finds THEMEBOT_ENGINE_API_KEY / THEMEBOT_OPENROUTER_API_KEY when no new name and no admin key is set', async () => {
    const { hostedEngineKey } = await import('../server/hosted/ai-engine');
    delete process.env.MANASITES_ENGINE_API_KEY; delete process.env.MANASITES_OPENROUTER_API_KEY;
    process.env.THEMEBOT_ENGINE_API_KEY = 'sk-ant-old-name-key-for-test-000000';
    process.env.THEMEBOT_OPENROUTER_API_KEY = 'sk-or-old-name-key-for-test-000000';
    expect(await hostedEngineKey('anthropic')).toBe('sk-ant-old-name-key-for-test-000000');
    expect(await hostedEngineKey('openrouter')).toBe('sk-or-old-name-key-for-test-000000');
  });
});
