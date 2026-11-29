// The rename to Manasites (2026-11-29): settings are MANASITES_*, and the old THEMEBOT_* / VIBEPORT_*
// names still work, so installed apps, servers and scripts keep running before they are updated.
import { describe, expect, it } from 'vitest';
import { deleteEnvAll, envAny, envNames, isSettingName, settingSuffix } from '../src/env-names';
import { resolveModel, MODELS } from '../src/models';
import { providersFromEnv } from '../src/openrouter';
import { checkCommand, DEFAULT_ALLOW, DEFAULT_DENY, permissionsFrom } from '../src/permissions';
import { commandEnv, findBash } from '../src/tools/bash';

describe('envAny: new name first, old names as a fallback', () => {
  it('reads MANASITES_, else THEMEBOT_, else VIBEPORT_', () => {
    expect(envAny('MANASITES_X', { MANASITES_X: 'new', THEMEBOT_X: 'old', VIBEPORT_X: 'older' })).toBe('new');
    expect(envAny('MANASITES_X', { THEMEBOT_X: 'old', VIBEPORT_X: 'older' })).toBe('old');
    expect(envAny('MANASITES_X', { VIBEPORT_X: 'older' })).toBe('older');
    expect(envAny('MANASITES_X', {})).toBeUndefined();
  });

  it('a new name set to "" still wins (a launcher blanks a setting for its child)', () => {
    expect(envAny('MANASITES_CLOUD_PUBKEY', { MANASITES_CLOUD_PUBKEY: '', THEMEBOT_CLOUD_PUBKEY: 'abc' })).toBe('');
  });

  it('only takes MANASITES_ names, so a call site can be found by its new name', () => {
    expect(() => envAny('THEMEBOT_X', {})).toThrow(/MANASITES_/);
    expect(envNames('MANASITES_CLOUD_URL')).toEqual(['MANASITES_CLOUD_URL', 'THEMEBOT_CLOUD_URL', 'VIBEPORT_CLOUD_URL']);
  });

  it('deleteEnvAll removes every spelling; isSettingName/settingSuffix know all three prefixes', () => {
    const env: Record<string, string | undefined> = { MANASITES_CLOUD_URL: 'a', THEMEBOT_CLOUD_URL: 'b', VIBEPORT_CLOUD_URL: 'c', PATH: '/bin' };
    deleteEnvAll(env, 'MANASITES_CLOUD_URL');
    expect(env).toEqual({ PATH: '/bin' });
    expect(isSettingName('THEMEBOT_ENGINE_ROUTE_HAIKU', 'ENGINE_ROUTE_')).toBe(true);
    expect(isSettingName('MANASITES_ENGINE_ROUTE_HAIKU', 'ENGINE_ROUTE_')).toBe(true);
    expect(isSettingName('OTHER_ENGINE_ROUTE_HAIKU', 'ENGINE_ROUTE_')).toBe(false);
    expect(settingSuffix('VIBEPORT_ENGINE_BETAS')).toBe('ENGINE_BETAS');
    expect(settingSuffix('PATH')).toBeNull();
  });
});

describe('the engine reads old and new setting names', () => {
  it('per-tier effort, betas and OpenRouter hosts', () => {
    expect(resolveModel('opus', { THEMEBOT_ENGINE_EFFORT_OPUS: 'xhigh' }).effort).toBe('xhigh');
    expect(resolveModel('opus', { MANASITES_ENGINE_EFFORT_OPUS: 'low', THEMEBOT_ENGINE_EFFORT_OPUS: 'xhigh' }).effort).toBe('low');
    expect(resolveModel('opus', {}).effort).toBe(MODELS.opus.effort);
    expect(resolveModel('sonnet', { THEMEBOT_ENGINE_BETAS: 'off' })).toEqual(resolveModel('sonnet', { MANASITES_ENGINE_BETAS: 'off' }));
    expect(providersFromEnv({ THEMEBOT_ENGINE_OPENROUTER_PROVIDERS: 'together' })).toEqual(['together']);
    expect(providersFromEnv({ MANASITES_ENGINE_OPENROUTER_PROVIDERS: 'google-vertex', THEMEBOT_ENGINE_OPENROUTER_PROVIDERS: 'together' })).toEqual(['google-vertex']);
  });

  it('the bash path setting, either spelling', () => {
    const bash = findBash();
    if (!bash) return; // no bash on this machine: nothing to point at
    expect(findBash({ ...process.env, THEMEBOT_ENGINE_BASH: bash })).toBe(bash);
    expect(findBash({ ...process.env, MANASITES_ENGINE_BASH: bash })).toBe(bash);
  });
});

describe('commands never see or set our settings, under any name', () => {
  it('commandEnv drops MANASITES_*, THEMEBOT_*, VIBEPORT_* and the AI keys', () => {
    const env = commandEnv({
      PATH: '/bin', ANTHROPIC_API_KEY: 'a', OPENROUTER_API_KEY: 'o', MANASITES_OPENROUTER_API_KEY: 'm',
      MANASITES_ENGINE_API_KEY: 'n', THEMEBOT_ENGINE_API_KEY: 't', VIBEPORT_ENGINE_API_KEY: 'v',
      MANASITES_HOSTED_SERVICE_TOKEN: 's', THEMEBOT_CLOUD_ADMIN_TOKEN: 'c',
    });
    expect(env).toEqual({ PATH: '/bin' });
  });

  it('a command may not set one of them either', () => {
    const permissions = permissionsFrom(['Bash(node:*)', ...DEFAULT_ALLOW], DEFAULT_DENY);
    for (const name of ['MANASITES_ENGINE_API_KEY', 'THEMEBOT_ENGINE_API_KEY', 'VIBEPORT_CLOUD_URL', 'OPENROUTER_API_KEY']) {
      const check = checkCommand(permissions, `${name}=x node x.mjs`, process.cwd());
      expect(check.ok, name).toBe(false);
      expect(check.reason).toMatch(new RegExp(`Setting ${name}`));
    }
  });
});
