// Where Manasites finds its bundled resources and keeps its own data.
//
// Run from the repo (dev, tests): resources sit next to server/, data lives in ~/.manasites (or in
// ~/.themebot on a computer that already has that folder from before 2026-12-06).
// Run from the desktop app: the Electron host sets MANASITES_RESOURCES to the app's resources
// folder (templates/, migrations/, dist/, node_modules/ for Playwright) and MANASITES_DATA_DIR
// to the per-user app-data folder. Nothing here may depend on process.cwd() — a packaged app
// can be launched from anywhere (Finder starts it in "/").
import { existsSync, readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { envAny } from '../engine/src/env-names';

const serverDir = path.dirname(fileURLToPath(import.meta.url));

export const desktop = envAny('MANASITES_DESKTOP') === '1';

/** Hosted mode (MANASITES_HOSTED=1): the web app run as a multi-customer service — see server/hosted/
 *  and docs/HOSTED.md. Off by default: the desktop app and the internal edition never set it. */
export const hosted = envAny('MANASITES_HOSTED') === '1';

const resourcesSetting = envAny('MANASITES_RESOURCES')?.trim();
export const resourceRoot = resourcesSetting ? path.resolve(resourcesSetting) : path.resolve(serverDir, '..');

// Repo runs only (the desktop app and the server set MANASITES_DATA_DIR): ~/.manasites since 2026-12-06.
// A computer that already has ~/.themebot keeps using it, with its local database and keys. To move it,
// stop the dev server and move the contents of ~/.themebot into ~/.manasites. (~/.manasites may also
// hold the owner's secrets.env: that alone does not switch the folder.)
const dataSetting = envAny('MANASITES_DATA_DIR')?.trim();
export function defaultDataRoot(home = homedir()): string {
  const old = path.join(home, '.themebot');
  return existsSync(old) ? old : path.join(home, '.manasites');
}
export const dataRoot = dataSetting ? path.resolve(dataSetting) : defaultDataRoot();

export function resourcePath(...parts: string[]) {
  return path.join(resourceRoot, ...parts);
}

/** Settings the desktop app keeps outside the builds folder (the builds folder itself lives here). */
export const desktopSettingsFile = path.join(dataRoot, 'desktop-settings.json');

export interface DesktopSettings { workspaceRoot?: string }

export function readDesktopSettings(): DesktopSettings {
  try {
    if (!existsSync(desktopSettingsFile)) return {};
    const parsed = JSON.parse(readFileSync(desktopSettingsFile, 'utf8')) as DesktopSettings;
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch { return {}; }
}
