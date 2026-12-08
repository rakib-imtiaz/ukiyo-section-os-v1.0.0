// The desktop app's data folder (Electron "userData"): settings, the local database, sign-in,
// the encryption keys for saved store keys, logs and the window's own storage.
//
// Since 2026-12-06 (app id com.manasites.desktop) the folder is "Manasites" ("Manasites-Dev" for dev
// runs). Before, it was "ThemeBot" ("ThemeBot-Dev"). On the first start of the new app, when the new
// folder doesn't exist and the old one does, the old folder is copied over. The old folder stays as it
// is: the copy is the way back, and an old app that is still installed keeps working on its own data.
//
// The copy goes into a temp folder next to the target, then gets its final name in one rename, so a
// crash or a second start never leaves a half-copied "Manasites" folder behind. If the copy fails, the
// app uses the old folder for this run and tries again at the next start: no data is ever lost.
//
// No Electron import here (main.ts passes the paths), so the tests can run it on temp folders.
import { copyFileSync, existsSync, lstatSync, mkdirSync, readdirSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';

export const DATA_FOLDER = 'Manasites';
export const DEV_DATA_FOLDER = 'Manasites-Dev';
/** The folders of builds from before 2026-12-06 (app id com.themebot.desktop). */
export const OLD_DATA_FOLDER = 'ThemeBot';
export const OLD_DEV_DATA_FOLDER = 'ThemeBot-Dev';
/** A note the copy leaves in the new folder: where it came from and when. */
export const COPY_NOTE = 'copied-from-old-folder.json';

/** Not copied: Chromium's caches (rebuilt on demand) and lock files of a running app. A name matches
 *  at any depth (the operator browser's profile has its own caches). */
export const NOT_COPIED: ReadonlySet<string> = new Set([
  'Cache', 'Code Cache', 'GPUCache', 'DawnCache', 'DawnGraphiteCache', 'DawnWebGPUCache', 'GrShaderCache', 'ShaderCache',
  'Crashpad', 'blob_storage', 'SingletonLock', 'SingletonCookie', 'SingletonSocket', 'lockfile',
]);

export interface DataFolderChoice {
  /** The folder to use as userData for this run. */
  folder: string;
  /** Set when this start copied the old folder into the new one. */
  copiedFrom: string | null;
  /** Set when the copy failed; then `folder` is the old folder, and the next start tries again. */
  error: string | null;
}

/** Copies `from` into `to` (which must not exist): files and folders, without NOT_COPIED and links. */
export function copyTree(from: string, to: string) {
  mkdirSync(to, { recursive: true });
  for (const entry of readdirSync(from, { withFileTypes: true })) {
    if (NOT_COPIED.has(entry.name)) continue;
    const source = path.join(from, entry.name);
    const target = path.join(to, entry.name);
    const stat = lstatSync(source);
    if (stat.isSymbolicLink()) continue; // only Chromium's Singleton* links (macOS/Linux), skipped above too
    if (stat.isDirectory()) copyTree(source, target);
    else if (stat.isFile()) copyFileSync(source, target);
  }
}

export interface PrepareOptions {
  dev: boolean;
  /** For tests: the process id in the temp folder's name, the clock, and the copy step. */
  pid?: number;
  now?: () => Date;
  copy?: (from: string, to: string) => void;
}

/**
 * Picks the data folder under `appData` (Electron's app.getPath('appData')) and, once, copies the
 * old folder into the new one. Call it before anything opens the folder (before
 * app.requestSingleInstanceLock() and before 'ready').
 */
export function prepareDataFolder(appData: string, options: PrepareOptions = { dev: false }): DataFolderChoice {
  const folder = path.join(appData, options.dev ? DEV_DATA_FOLDER : DATA_FOLDER);
  const old = path.join(appData, options.dev ? OLD_DEV_DATA_FOLDER : OLD_DATA_FOLDER);
  if (existsSync(folder) || !existsSync(old)) return { folder, copiedFrom: null, error: null };

  const temp = `${folder}.copying-${options.pid ?? process.pid}`;
  try {
    rmSync(temp, { recursive: true, force: true }); // left over from a copy that crashed
    (options.copy ?? copyTree)(old, temp);
    writeFileSync(path.join(temp, COPY_NOTE), JSON.stringify({ from: old, at: (options.now?.() ?? new Date()).toISOString() }, null, 2));
  } catch (error) {
    try { rmSync(temp, { recursive: true, force: true }); } catch { /* the next start clears it */ }
    return { folder: old, copiedFrom: null, error: `could not copy ${old}: ${(error as Error).message}` };
  }
  try {
    renameSync(temp, folder);
  } catch (error) {
    try { rmSync(temp, { recursive: true, force: true }); } catch { /* the next start clears it */ }
    // Another start won the race and made the folder: use it.
    if (existsSync(folder)) return { folder, copiedFrom: null, error: null };
    return { folder: old, copiedFrom: null, error: `could not rename the copy to ${folder}: ${(error as Error).message}` };
  }
  return { folder, copiedFrom: old, error: null };
}
