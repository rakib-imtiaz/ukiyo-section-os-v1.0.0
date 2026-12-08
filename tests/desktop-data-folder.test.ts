// The desktop data folder moves from "ThemeBot" to "Manasites" (app id com.manasites.desktop,
// 2026-12-06): the first start copies the old folder over and leaves it in place (desktop/data-folder.ts).
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { COPY_NOTE, copyTree, prepareDataFolder } from '../desktop/data-folder';

let appData: string;
beforeEach(() => { appData = mkdtempSync(path.join(tmpdir(), 'mst-appdata-')); });
afterEach(() => { rmSync(appData, { recursive: true, force: true }); });

function write(file: string, text: string) {
  mkdirSync(path.dirname(file), { recursive: true });
  writeFileSync(file, text);
}
/** An old data folder as a ThemeBot-era app left it: settings, database, sign-in, keys, window storage, caches, a lock. */
function oldFolder(name = 'ThemeBot') {
  const old = path.join(appData, name);
  write(path.join(old, 'desktop-host.json'), '{"port":8797}');
  write(path.join(old, 'desktop-settings.json'), '{"workspaceRoot":"D:/Builds"}');
  write(path.join(old, 'state.json'), '{"jobs":[1,2,3]}');
  write(path.join(old, 'account.json'), '{"email":"a@example.com","refreshToken":"sealed","encrypted":true}');
  write(path.join(old, 'device.json'), '{"salt":"s","fallbackId":"f"}');
  write(path.join(old, 'secrets', 'app-encryption-key'), 'key');
  write(path.join(old, 'Local Storage', 'leveldb', '000003.log'), 'storage');
  write(path.join(old, 'logs', 'server.log'), 'log');
  write(path.join(old, 'Cache', 'Cache_Data', 'data_0'), 'cache');
  write(path.join(old, 'GPUCache', 'index'), 'cache');
  write(path.join(old, 'browser-profile', 'Default', 'Code Cache', 'js', 'x'), 'cache');
  write(path.join(old, 'browser-profile', 'Default', 'Preferences'), '{}');
  write(path.join(old, 'lockfile'), '');
  return old;
}
const files = (root: string): string[] => readdirSync(root, { recursive: true, withFileTypes: true })
  .filter((entry) => entry.isFile())
  .map((entry) => path.relative(root, path.join(entry.parentPath, entry.name)).split(path.sep).join('/'))
  .sort();

describe('the first start of the renamed app', () => {
  it('copies settings, builds list, sign-in and keys into "Manasites", without caches or locks, and keeps the old folder', () => {
    const old = oldFolder();
    const before = files(old);
    const choice = prepareDataFolder(appData, { dev: false, pid: 4242, now: () => new Date('2026-12-06T10:00:00Z') });
    const folder = path.join(appData, 'Manasites');
    expect(choice).toEqual({ folder, copiedFrom: old, error: null });
    expect(files(folder)).toEqual([
      'Local Storage/leveldb/000003.log', 'account.json', 'browser-profile/Default/Preferences', COPY_NOTE,
      'desktop-host.json', 'desktop-settings.json', 'device.json', 'logs/server.log', 'secrets/app-encryption-key', 'state.json',
    ].sort());
    expect(readFileSync(path.join(folder, 'state.json'), 'utf8')).toBe('{"jobs":[1,2,3]}');
    expect(readFileSync(path.join(folder, 'account.json'), 'utf8')).toContain('"refreshToken":"sealed"');
    expect(JSON.parse(readFileSync(path.join(folder, COPY_NOTE), 'utf8'))).toEqual({ from: old, at: '2026-12-06T10:00:00.000Z' });
    expect(files(old)).toEqual(before); // the old folder is untouched
    expect(readdirSync(appData).sort()).toEqual(['Manasites', 'ThemeBot']); // no temp folder left
  });

  it('copies only once: later starts use "Manasites" as it is, even when the old folder changed', () => {
    oldFolder();
    prepareDataFolder(appData, { dev: false });
    write(path.join(appData, 'Manasites', 'state.json'), '{"jobs":[1,2,3,4]}');
    write(path.join(appData, 'ThemeBot', 'state.json'), '{"jobs":["old app still running"]}');
    expect(prepareDataFolder(appData, { dev: false })).toEqual({ folder: path.join(appData, 'Manasites'), copiedFrom: null, error: null });
    expect(readFileSync(path.join(appData, 'Manasites', 'state.json'), 'utf8')).toBe('{"jobs":[1,2,3,4]}');
  });

  it('a new install (no old folder) just uses "Manasites"; nothing is created here', () => {
    expect(prepareDataFolder(appData, { dev: false })).toEqual({ folder: path.join(appData, 'Manasites'), copiedFrom: null, error: null });
    expect(readdirSync(appData)).toEqual([]);
  });

  it('dev runs copy "ThemeBot-Dev" to "Manasites-Dev" and never touch the installed app\'s folders', () => {
    oldFolder('ThemeBot-Dev');
    oldFolder('ThemeBot');
    const choice = prepareDataFolder(appData, { dev: true });
    expect(choice).toMatchObject({ folder: path.join(appData, 'Manasites-Dev'), copiedFrom: path.join(appData, 'ThemeBot-Dev') });
    expect(existsSync(path.join(appData, 'Manasites'))).toBe(false);
  });

  it('clears a half copy left by a crash, and the next start copies again', () => {
    oldFolder();
    write(path.join(appData, 'Manasites.copying-77', 'state.json'), 'half');
    const choice = prepareDataFolder(appData, { dev: false, pid: 77 });
    expect(choice.copiedFrom).toBe(path.join(appData, 'ThemeBot'));
    expect(readFileSync(path.join(appData, 'Manasites', 'state.json'), 'utf8')).toBe('{"jobs":[1,2,3]}');
    expect(existsSync(path.join(appData, 'Manasites.copying-77'))).toBe(false);
  });

  it('when the copy fails, this run uses the old folder (no data lost), says why, and the next start tries again', () => {
    const old = oldFolder();
    const failed = prepareDataFolder(appData, { dev: false, pid: 5, copy: (from, to) => { copyTree(from, to); throw new Error('ENOSPC: no space left on device'); } });
    expect(failed).toEqual({ folder: old, copiedFrom: null, error: `could not copy ${old}: ENOSPC: no space left on device` });
    expect(readdirSync(appData)).toEqual(['ThemeBot']); // no half copy, no "Manasites"
    expect(prepareDataFolder(appData, { dev: false }).copiedFrom).toBe(old);
  });

  it('two starts at once: the one that loses the race uses the folder the other one made', () => {
    oldFolder();
    const folder = path.join(appData, 'Manasites');
    const choice = prepareDataFolder(appData, { dev: false, pid: 6, copy: (from, to) => {
      copyTree(from, to);
      copyTree(from, folder); // the other start finishes first
      write(path.join(folder, 'state.json'), '{"winner":true}');
    } });
    expect(choice).toEqual({ folder, copiedFrom: null, error: null });
    expect(readFileSync(path.join(folder, 'state.json'), 'utf8')).toBe('{"winner":true}');
    expect(readdirSync(appData).sort()).toEqual(['Manasites', 'ThemeBot']);
  });
});
