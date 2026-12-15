import { describe, expect, it } from 'vitest';
import { SHOPIFY_ZIP_LIMIT, buildThemeZip, downloadName, isThemeKey } from '../server/factory/theme-export';
import { hostedRouteAllowed } from '../server/factory/routes';
import type { FactoryJobRecord } from '../server/db';

/** File names in a zip, read from its central directory (no unzip library needed). */
function zipNames(zip: Buffer): string[] {
  const names: string[] = [];
  for (let at = zip.indexOf(Buffer.from([0x50, 0x4b, 0x01, 0x02])); at >= 0; at = zip.indexOf(Buffer.from([0x50, 0x4b, 0x01, 0x02]), at + 4)) {
    const nameLength = zip.readUInt16LE(at + 28);
    names.push(zip.subarray(at + 46, at + 46 + nameLength).toString('utf8'));
  }
  return names;
}

const file = (key: string, text = 'x') => ({ key, data: Buffer.from(text) });

describe('theme zip export', () => {
  it('accepts theme folders only, and refuses traversal, hidden files and workspace files', () => {
    expect(isThemeKey('sections/abc-hero.liquid')).toBe(true);
    expect(isThemeKey('templates/customers/account.json')).toBe(true);
    expect(isThemeKey('assets/logo.webp')).toBe(true);
    for (const bad of ['API.txt', 'job.json', '.claude/settings.json', 'qa/state/theme.json', 'factory/logs/run.log', 'sections/../API.txt', 'assets/.env', 'sections/', 'layout']) expect(isThemeKey(bad)).toBe(false);
  });

  it('zips at the root, leaves out non-theme files and adds the files Shopify needs', async () => {
    const { zip, keys, warnings } = await buildThemeZip([
      file('layout/theme.liquid', '<html>{{ content_for_layout }}</html>'),
      file('sections/abc-hero.liquid'),
      file('templates/index.json', '{}'),
      file('API.txt', 'shpss_secret'),
    ], 'Golden Crumb');
    const names = zipNames(zip);
    expect(names).toEqual(keys);
    expect(names).toContain('layout/theme.liquid');
    expect(names).toContain('config/settings_schema.json');
    expect(names).toContain('config/settings_data.json');
    expect(names).toContain('locales/en.default.json');
    expect(names.some((name) => name.includes('API.txt'))).toBe(false);
    expect(names.every((name) => !name.startsWith('/') && name.split('/')[0] !== 'theme')).toBe(true);
    expect(zip.includes(Buffer.from('shpss_secret'))).toBe(false);
    expect(warnings.some((warning) => warning.includes('API.txt'))).toBe(true);
  });

  it('never takes the chat\'s picture copies (chat-input/<plan>/) into the zip or the upload (2026-12-16)', async () => {
    expect(isThemeKey('chat-input/p0123456789ab/1.png')).toBe(false);
    const { zip } = await buildThemeZip([
      file('layout/theme.liquid', '<html>{{ content_for_layout }}</html>'),
      file('chat-input/p0123456789ab/1.png', 'picture-bytes'),
    ], 'Golden Crumb');
    expect(zipNames(zip).some((name) => name.includes('chat-input'))).toBe(false);
    expect(zip.includes(Buffer.from('picture-bytes'))).toBe(false);
  });

  it('keeps the store copy of config files instead of the defaults', async () => {
    const schema = '[{"name":"theme_info","theme_name":"Mine"}]';
    const { keys, warnings } = await buildThemeZip([file('layout/theme.liquid'), file('config/settings_schema.json', schema)], 'X');
    expect(keys).toContain('config/settings_schema.json');
    expect(warnings.some((warning) => warning.includes('settings_schema'))).toBe(false);
  });

  it('refuses a theme without layout/theme.liquid', async () => {
    await expect(buildThemeZip([file('sections/a.liquid')], 'X')).rejects.toThrow(/layout\/theme\.liquid/);
  });

  it('uses the 50 MB Shopify limit and a clean download name', () => {
    expect(SHOPIFY_ZIP_LIMIT).toBe(50 * 1024 * 1024);
    expect(downloadName({ name: 'Golden Crumb Bakery!' } as FactoryJobRecord)).toBe('golden-crumb-bakery-theme.zip');
    expect(downloadName({ name: '***' } as FactoryJobRecord)).toBe('manasites-theme.zip');
  });

  it('lets a signed-in web account reach the export routes', () => {
    expect(hostedRouteAllowed('GET', '/jobs/abc/export')).toBe(true);
    expect(hostedRouteAllowed('POST', '/jobs/abc/export')).toBe(true);
    expect(hostedRouteAllowed('GET', '/jobs/abc/theme.zip')).toBe(true);
    expect(hostedRouteAllowed('GET', '/jobs/abc/themeXzip')).toBe(false);
  });

  it('lets a signed-in web account roll the build chat back and undo a rollback (2026-12-16)', () => {
    expect(hostedRouteAllowed('POST', '/jobs/abc/chat/versions/c123/rollback')).toBe(true);
    expect(hostedRouteAllowed('POST', '/jobs/abc/chat/versions/base/rollback')).toBe(true);
    expect(hostedRouteAllowed('POST', '/jobs/abc/chat/rollbacks/c456/undo')).toBe(true);
    expect(hostedRouteAllowed('GET', '/jobs/abc/chat/versions/c123/rollback')).toBe(false);
    expect(hostedRouteAllowed('POST', '/jobs/abc/chat/versions/c1/c2/rollback')).toBe(false);
    expect(hostedRouteAllowed('POST', '/jobs/abc/chat/rollbacks/c456/redo')).toBe(false);
  });

  it('opens the chat v2 routes to a signed-in web account, and nothing next to them (2026-12-16)', () => {
    for (const [method, route] of [
      ['GET', '/jobs/abc/chats'], ['POST', '/jobs/abc/chats'], ['POST', '/jobs/abc/chats/k1'], ['DELETE', '/jobs/abc/chats/k1'],
      ['POST', '/jobs/abc/chat/stop'], ['POST', '/jobs/abc/chat/check'],
      ['POST', '/jobs/abc/chat/messages/m1/edit'], ['POST', '/jobs/abc/chat/messages/m1/retry'], ['POST', '/jobs/abc/chat/messages/m1/feedback'],
      ['POST', '/jobs/abc/chat/attachments'], ['GET', '/jobs/abc/chat/attachments/a1'], ['HEAD', '/jobs/abc/chat/attachments/a1'], ['DELETE', '/jobs/abc/chat/attachments/a1'],
    ]) expect(hostedRouteAllowed(method, route)).toBe(true);
    for (const [method, route] of [
      ['POST', '/jobs/abc/chat/unknown'], ['GET', '/jobs/abc/chat/stop'], ['DELETE', '/jobs/abc/chats'], ['PUT', '/jobs/abc/chats/k1'],
      ['POST', '/jobs/abc/chat/messages/m1/delete'], ['POST', '/jobs/abc/chat/attachments/a1'], ['GET', '/jobs/abc/chat/attachments/a1/../../x'],
      ['GET', '/jobs/abc/chats/k1/messages'],
    ]) expect(hostedRouteAllowed(method, route)).toBe(false);
  });
});
