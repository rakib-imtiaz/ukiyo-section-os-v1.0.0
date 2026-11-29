// Where Manasites finds its bundled resources and keeps its own data.
//
// Run from the repo (dev, tests): resources sit next to server/, data lives in ~/.themebot.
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

// The default data folder keeps its old name: existing installs keep their data there.
const dataSetting = envAny('MANASITES_DATA_DIR')?.trim();
export const dataRoot = dataSetting ? path.resolve(dataSetting) : path.join(homedir(), '.themebot');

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
