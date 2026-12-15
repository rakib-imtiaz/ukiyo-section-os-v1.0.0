// Manasites desktop — Electron main process.
//
// The window is the same React UI as the web build. It is served by the Manasites server, which
// runs as a child process on a bundled Node.js runtime (see server-host.ts). This process owns
// only what a desktop app must: one instance, the window, native dialogs, the server's lifetime,
// and where everything lives on disk.
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import path from 'node:path';
import { app, BrowserWindow, clipboard, dialog, ipcMain, Menu, powerMonitor, screen, session, shell, type IpcMainInvokeEvent, type MenuItemConstructorOptions } from 'electron';
import { ServerHost } from './server-host';
import { Account, cloudConfigFrom, friendlyMessage, isTransient, type CloudAccount, type CloudFailure, type HeartbeatResult } from './account';
import { checkForUpdatesFromMenu, checkForUpdatesNow, checkNow, finishUpdateOnQuit, installUpdate, startAutoUpdates, updateLater, updateState } from './updater';
import { prepareDataFolder } from './data-folder';
import { createAppLog } from './app-log';
import { deleteEnvAll, envAny } from '../engine/src/env-names';

const PREFERRED_PORT = 8797; // not 8787: that's the repo dev server's port
const isDev = !app.isPackaged;

// The data folder: "Manasites" ("Manasites-Dev" for dev runs, so they never touch an installed
// Manasites). Builds from before 2026-12-06 used "ThemeBot" / "ThemeBot-Dev": on the first start the
// old folder is copied over, and stays in place (see data-folder.ts). Before anything opens the folder.
const dataFolder = prepareDataFolder(app.getPath('appData'), { dev: isDev });
app.setPath('userData', dataFolder.folder);
const userData = app.getPath('userData');
const logDir = path.join(userData, 'logs');
// app.log: errors from the app window and crashes. server.log (the engine) is written by server-host.ts.
const appLog = createAppLog(logDir);
// Log only. A monitor and a warning listener change nothing: the app exits, shows Electron's error
// dialog or prints the warning exactly as before. (An 'unhandledRejection' handler would change that.)
process.on('uncaughtExceptionMonitor', (error, origin) => {
  appLog.write(origin === 'unhandledRejection' ? 'unhandledRejection' : 'uncaughtException', error instanceof Error ? (error.stack ?? error.message) : String(error));
});
process.on('warning', (warning) => {
  if (/unhandled/i.test(`${warning.name} ${warning.message}`)) appLog.write('unhandledRejection', warning.stack ?? warning.message);
});
// Console errors and failed loads only from the app's own pages: websites shown in the app's browser
// panes log their own errors, which are noise here.
const ownPage = (url: string) => /^(file:|devtools:|https?:\/\/(127\.0\.0\.1|localhost|\[::1\])(:\d+)?\/)/i.test(url);
app.on('render-process-gone', (_event, contents, details) => {
  appLog.write('render-process-gone', `${details.reason} (exit code ${details.exitCode}) ${contents.getURL()}`);
});
app.on('child-process-gone', (_event, details) => {
  appLog.write('child-process-gone', `${details.type} ${details.name ?? ''}: ${details.reason} (exit code ${details.exitCode})`);
});
app.on('web-contents-created', (_event, contents) => {
  // Electron 44 passes one event object; older versions pass (event, level, message, line, sourceId).
  contents.on('console-message', ((event: any, ...old: any[]) => {
    const level = old.length ? old[0] : event.level;
    if (level !== 'error' && level !== 3) return;
    if (!ownPage(contents.getURL())) return;
    const message = old.length ? old[1] : event.message;
    const line = old.length ? old[2] : event.lineNumber;
    const source = old.length ? old[3] : event.sourceId;
    appLog.write('console-error', `${message} (${source}:${line})`);
  }) as any);
  contents.on('did-fail-load', (_e, errorCode, errorDescription, validatedURL, isMainFrame) => {
    if (errorCode === -3) return; // aborted: normal
    if (!ownPage(validatedURL) && !ownPage(contents.getURL())) return;
    appLog.write('did-fail-load', `${errorDescription} (${errorCode}) ${validatedURL}${isMainFrame ? '' : ' [sub frame]'}`);
  });
  contents.on('unresponsive', () => appLog.write('unresponsive', contents.getURL()));
  contents.on('responsive', () => appLog.write('responsive', contents.getURL()));
  contents.on('preload-error', (_e, preloadPath, error) => appLog.write('preload-error', `${preloadPath}: ${error?.stack ?? error}`));
});
if (dataFolder.copiedFrom || dataFolder.error) {
  const line = dataFolder.error ?? `copied the data folder from ${dataFolder.copiedFrom}`;
  try { mkdirSync(logDir, { recursive: true }); writeFileSync(path.join(logDir, 'data-folder.log'), `${new Date().toISOString()} ${line}\n`, { flag: 'a' }); } catch { /* not critical */ }
}

// One Manasites per computer: a second launch just focuses the open window (see 'second-instance').
// app.quit() is asynchronous and would let this copy carry on starting, so exit right away.
const isPrimaryInstance = app.requestSingleInstanceLock();
if (!isPrimaryInstance) app.exit(0);

// 2026-12-15 (owner's note: the build page kept "Building · 3:24 so far" for 4 minutes after the build
// had stopped, and changed only after a click): on Windows, Chromium marks a window as hidden when it
// thinks other windows cover it, and that guess can be wrong for a window the person is looking at.
// A hidden page stops its updates. The guess is turned off, so the page updates whenever it is open.
app.commandLine.appendSwitch('disable-features', 'CalculateNativeWinOcclusion');

// ---- small persisted host settings (port, window size) -------------------------------------------
interface HostSettings { port?: number; bounds?: { width: number; height: number; x?: number; y?: number }; maximized?: boolean }
const hostSettingsFile = path.join(userData, 'desktop-host.json');
function readHostSettings(): HostSettings {
  try { return JSON.parse(readFileSync(hostSettingsFile, 'utf8')) as HostSettings; } catch { return {}; }
}
function writeHostSettings(patch: HostSettings) {
  try { mkdirSync(userData, { recursive: true }); writeFileSync(hostSettingsFile, JSON.stringify({ ...readHostSettings(), ...patch }, null, 2)); } catch { /* not critical */ }
}

// ---- build-time settings (written into the app's package.json by scripts/desktop/build.mjs) ------
type BakedSettings = { edition?: string; updateUrl?: string; cloud?: { url?: string; publicKey?: string } };
/** Build-time settings: the "manasites" key; builds made before the rename wrote "themebot". */
interface AppPackage { manasites?: BakedSettings; themebot?: BakedSettings }
const appPkg: AppPackage = (() => {
  try { return JSON.parse(readFileSync(path.join(app.getAppPath(), 'package.json'), 'utf8')) as AppPackage; } catch { return {}; }
})();
const baked: BakedSettings = appPkg.manasites ?? appPkg.themebot ?? {};

// ---- where the server and its runtime live --------------------------------------------------------
function edition(): 'customer' | 'internal' {
  const fromEnv = envAny('MANASITES_EDITION');
  if (fromEnv === 'customer' || fromEnv === 'internal') return fromEnv;
  if (isDev) return 'internal';
  return baked.edition === 'internal' ? 'internal' : 'customer';
}

// Builds made with a Manasites Cloud address require signing in (see account.ts); others don't.
const cloud = cloudConfigFrom(appPkg);
const account = new Account(userData, cloud, app.getVersion());

function serverLaunch() {
  if (isDev) {
    // build/desktop-app → repo root. Runs the TypeScript server straight from the repo.
    const repo = path.resolve(app.getAppPath(), '../..');
    return { command: envAny('MANASITES_DEV_NODE') || 'node', args: ['--import', 'tsx', path.join(repo, 'server/index.ts')], resources: repo, runtimeBin: null as string | null, cwd: repo };
  }
  const resources = process.resourcesPath;
  const runtime = path.join(resources, 'runtime');
  const runtimeBin = process.platform === 'win32' ? runtime : path.join(runtime, 'bin');
  const node = path.join(runtimeBin, process.platform === 'win32' ? 'node.exe' : 'node');
  return { command: node, args: [path.join(resources, 'server', 'server.mjs')], resources, runtimeBin, cwd: userData };
}

/**
 * Apps opened from the Dock/Finder (and some Linux launchers) get a bare PATH without Homebrew,
 * npm or ~/.local/bin — so `claude` and friends wouldn't be found. Ask the user's login shell.
 */
function loginShellPath(): string | null {
  if (process.platform === 'win32') return null;
  const shellBin = process.env.SHELL || (process.platform === 'darwin' ? '/bin/zsh' : '/bin/bash');
  try {
    const output = execFileSync(shellBin, ['-ilc', 'printf "__TB__%s__TB__" "$PATH"'], { encoding: 'utf8', timeout: 5000, stdio: ['ignore', 'pipe', 'ignore'] });
    return /__TB__(.*)__TB__/s.exec(output)?.[1] || null;
  } catch { return null; }
}

function serverEnv(resources: string, runtimeBin: string | null): NodeJS.ProcessEnv {
  const env: NodeJS.ProcessEnv = { ...process.env };
  delete env.ELECTRON_RUN_AS_NODE;
  delete env.NODE_ENV; // desktop mode, not production
  delete env.NODE_OPTIONS; // a user's own Node flags must not change how the bundled server runs
  // Only the build's own Cloud settings count (every spelling: MANASITES_, THEMEBOT_, VIBEPORT_).
  deleteEnvAll(env, 'MANASITES_CLOUD_URL'); deleteEnvAll(env, 'MANASITES_CLOUD_PUBKEY');
  const shellPath = loginShellPath();
  const basePath = shellPath || env.PATH || env.Path || '';
  const homeBin = path.join(app.getPath('home'), '.local', 'bin'); // where Claude Code's installer puts `claude`
  const parts = [runtimeBin, ...basePath.split(path.delimiter), homeBin].filter((part): part is string => Boolean(part));
  const joined = [...new Set(parts)].join(path.delimiter);
  delete env.Path; env.PATH = joined;
  const area = screen.getPrimaryDisplay().workArea;
  return {
    ...env,
    MANASITES_DESKTOP: '1',
    MANASITES_EDITION: edition(),
    MANASITES_RESOURCES: resources,
    MANASITES_DATA_DIR: userData,
    MANASITES_SCREEN_WORKAREA: JSON.stringify(area),
    // The server verifies the passes it's handed with the Cloud's public key (server/cloud-client.ts).
    ...(cloud ? { MANASITES_CLOUD_URL: cloud.url, MANASITES_CLOUD_PUBKEY: cloud.publicKey } : {}),
  };
}

// ---- window ---------------------------------------------------------------------------------------
let mainWindow: BrowserWindow | null = null;
let host: ServerHost | null = null;
let serverOrigin = '';

const loadingPage = (error?: string) => {
  const file = path.join(app.getAppPath(), 'loading.html');
  return error ? { file, query: { error } } : { file };
};

function createWindow() {
  const saved = readHostSettings();
  const win = new BrowserWindow({
    width: saved.bounds?.width ?? 1440, height: saved.bounds?.height ?? 900,
    x: saved.bounds?.x, y: saved.bounds?.y,
    minWidth: 1024, minHeight: 680,
    show: false, title: 'Manasites', autoHideMenuBar: true,
    backgroundColor: '#f4f6fb',
    webPreferences: {
      preload: path.join(app.getAppPath(), 'preload.cjs'),
      contextIsolation: true, sandbox: true, nodeIntegration: false, spellcheck: false,
    },
  });
  if (saved.maximized) win.maximize();
  win.once('ready-to-show', () => win.show());

  // Links to anything but our own server open in the user's browser, never inside the app.
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https?:\/\//i.test(url)) void shell.openExternal(url);
    return { action: 'deny' };
  });
  win.webContents.on('will-navigate', (event, url) => {
    if (serverOrigin && url.startsWith(serverOrigin)) return;
    if (url.startsWith('file:')) return; // the loading page
    event.preventDefault();
    if (/^https?:\/\//i.test(url)) void shell.openExternal(url);
  });

  const remember = () => {
    if (win.isDestroyed()) return;
    writeHostSettings({ maximized: win.isMaximized(), ...(win.isMaximized() || win.isMinimized() ? {} : { bounds: win.getBounds() }) });
  };
  win.on('close', remember);
  // Closing while builds run pauses them (they resume on the next launch) — say so first.
  let closeConfirmed = false;
  win.on('close', (event) => {
    if (closeConfirmed || !serverOrigin || !host?.running) return;
    event.preventDefault();
    void runningBuilds().then(async (count) => {
      if (count > 0) {
        const choice = await dialog.showMessageBox(win, {
          type: 'warning', buttons: ['Keep working', 'Quit and pause'], defaultId: 0, cancelId: 0,
          title: 'Builds are running', message: count === 1 ? 'A build is still running.' : `${count} builds are still running.`,
          detail: 'Quitting pauses them. They pick up where they stopped the next time you open Manasites.',
        });
        if (choice.response !== 1) return;
      }
      closeConfirmed = true;
      win.close();
    });
  });
  win.on('closed', () => { mainWindow = null; });

  const page = loadingPage();
  void win.loadFile(page.file);
  return win;
}

// ---- Manasites account (builds with a Cloud address) ---------------------------------------------
// A heartbeat every 5 minutes brings a pass (valid 15) that the server needs to start builds.
// Offline, the app stays open and retries sooner; the pass simply runs out and builds wait.
// A refusal (signed out, plan inactive, seats full, update required) closes the engine.
const HEARTBEAT_MS = 5 * 60 * 1000;
let heartbeatTimer: NodeJS.Timeout | null = null;
let offlineStreak = 0;
let lastPass: { token: string; account: CloudAccount } | null = null;
// Bumped whenever the session changes hands (sign-in, sign-out, a refusal, quitting): a heartbeat
// that was already on its way when that happened is ignored — it must not bring back a pass, re-arm
// the timer, or sign out the session that replaced it. The rotated refresh token in its answer is
// not ours to judge: account.ts has already saved it if (and only if) it still belongs to the saved
// session and replaces the token that heartbeat presented — so a stale answer never rolls it back,
// and an answer that lands while quitting still keeps this computer in step with the Cloud.
let accountEpoch = 0;
/** Set once the app starts quitting: nothing starts the engine or the heartbeat again. */
let appQuitting = false;

function showSignIn(failure?: CloudFailure, note?: string) {
  if (!mainWindow) return;
  const query: Record<string, string> = {};
  if (failure) { query.reason = friendlyMessage(failure); query.code = failure.code; }
  else if (note) query.reason = note;
  if (failure?.devices?.length) query.devices = JSON.stringify(failure.devices.slice(0, 10));
  if (account.hasSession()) query.retry = '1'; // e.g. seats full or plan lapsed: "Try again" without a new code
  const email = account.email();
  if (email) query.email = email;
  void mainWindow.loadFile(path.join(app.getAppPath(), 'signin.html'), { query });
}

function showUpdateRequired(failure: CloudFailure) {
  if (!mainWindow) return;
  const started = checkForUpdatesNow();
  void mainWindow.loadFile(path.join(app.getAppPath(), 'signin.html'), {
    query: { mode: 'update', reason: friendlyMessage(failure), current: app.getVersion(), ...(failure.minAppVersion ? { min: failure.minAppVersion } : {}), ...(started ? { downloading: '1' } : {}) },
  });
}

function stopHeartbeat() {
  if (heartbeatTimer) clearTimeout(heartbeatTimer);
  heartbeatTimer = null;
}

function scheduleHeartbeat(delayMs: number) {
  stopHeartbeat();
  heartbeatTimer = setTimeout(() => void heartbeatTick(), delayMs);
}

function sendPassToServer() {
  if (lastPass) host?.send({ type: 'pass', token: lastPass.token, account: lastPass.account });
}

/** One heartbeat: hand the fresh pass to the server, or note we're offline and retry sooner.
 *  Null when the answer is stale (see accountEpoch) — nothing was changed. */
async function heartbeat(): Promise<HeartbeatResult | null> {
  const epoch = accountEpoch;
  const result = await account.heartbeat();
  if (epoch !== accountEpoch || appQuitting) return null;
  if (result.ok) {
    offlineStreak = 0;
    lastPass = { token: result.pass, account: result.account };
    sendPassToServer();
    scheduleHeartbeat(HEARTBEAT_MS);
  } else if (isTransient(result)) {
    host?.send({ type: 'cloud-offline', account: account.lastKnownAccount() });
    offlineStreak += 1;
    scheduleHeartbeat(Math.min(HEARTBEAT_MS, 30_000 * 2 ** Math.min(offlineStreak - 1, 4))); // 30s, 1m, 2m, 4m, 5m
  } else {
    stopHeartbeat();
  }
  return result;
}

async function heartbeatTick() {
  const result = await heartbeat();
  if (result && !result.ok && !isTransient(result)) await refuse(result);
}

/** The Cloud refused this computer: pause builds, close the engine, and say why. */
async function refuse(failure: CloudFailure) {
  accountEpoch += 1;
  openSeq += 1; // an "open" still under way must not start the engine again
  stopHeartbeat();
  lastPass = null;
  host?.send({ type: 'signed-out' });
  await host?.stop();
  if (failure.code === 'UPDATE_REQUIRED') { showUpdateRequired(failure); return; }
  showSignIn(failure);
}

/** Sign-in first (when this build requires it), then the server, then the app. A newer call (e.g.
 *  sign-in finishing while "Try again" was still checking) supersedes an older one; quitting stops all. */
let openSeq = 0;
let starting: Promise<void> | null = null;
async function openApp() {
  const seq = ++openSeq;
  const current = () => seq === openSeq && !appQuitting;
  if (!current()) return;
  if (account.required) {
    if (!account.hasSession()) { stopHeartbeat(); lastPass = null; await host?.stop(); if (current()) showSignIn(); return; }
    const result = await heartbeat();
    if (!result || !current()) return;
    // Offline: open anyway — builds wait until Manasites is reachable (the UI says so).
    if (!result.ok && !isTransient(result)) { await refuse(result); return; }
  }
  if (host?.running && !starting) { await mainWindow?.loadURL(`${serverOrigin}/`); return; }
  if (mainWindow) await mainWindow.loadFile(loadingPage().file);
  if (!current()) return;
  // One engine at a time: a second caller waits for the start already under way.
  try { starting ??= startServer().finally(() => { starting = null; }); await starting; }
  catch (error) { if (current()) showError(error instanceof Error ? error.message : String(error)); }
}

function showError(message: string) {
  if (!mainWindow) return;
  const page = loadingPage(message);
  void mainWindow.loadFile(page.file, { query: page.query });
}

// ---- server lifetime ------------------------------------------------------------------------------
/** How many builds the server is running right now (0 if it can't be asked). */
async function runningBuilds(): Promise<number> {
  try {
    const response = await fetch(`${serverOrigin}/api/factory/settings`, { signal: AbortSignal.timeout(3000) });
    const data = await response.json() as { scheduler?: { running?: unknown[] } };
    return Array.isArray(data.scheduler?.running) ? data.scheduler.running.length : 0;
  } catch { return 0; }
}

const crashTimes: number[] = [];

async function startServer() {
  const launch = serverLaunch();
  host = new ServerHost({
    command: launch.command, args: launch.args,
    cwd: launch.cwd, env: serverEnv(launch.resources, launch.runtimeBin),
    logDir, preferredPort: readHostSettings().port ?? PREFERRED_PORT,
    onExit: (code) => void onServerCrash(code),
  });
  const port = await host.start();
  writeHostSettings({ port });
  serverOrigin = `http://127.0.0.1:${port}`;
  if (lastPass) sendPassToServer(); else if (account.required) host.send({ type: 'cloud-offline', account: account.lastKnownAccount() });
  await mainWindow?.loadURL(`${serverOrigin}/`);
}

async function onServerCrash(code: number | null) {
  const now = Date.now();
  crashTimes.push(now);
  while (crashTimes.length && now - crashTimes[0] > 120_000) crashTimes.shift();
  if (crashTimes.length > 3) { showError(`Manasites's engine stopped repeatedly (exit code ${code}).\nOpen Help → Logs folder and send server.log and app.log to support.`); return; }
  showError('Manasites\'s engine stopped unexpectedly. Restarting…');
  try { await startServer(); } catch (error) { showError(error instanceof Error ? error.message : String(error)); }
}

// ---- native bridges -------------------------------------------------------------------------------
ipcMain.handle('manasites:version', () => app.getVersion());
ipcMain.handle('manasites:pick-folder', async (_event, defaultPath?: unknown) => {
  const options = { properties: ['openDirectory', 'createDirectory'] as Array<'openDirectory' | 'createDirectory'>, defaultPath: typeof defaultPath === 'string' ? defaultPath : undefined };
  const result = mainWindow ? await dialog.showOpenDialog(mainWindow, options) : await dialog.showOpenDialog(options);
  return result.canceled || !result.filePaths[0] ? null : result.filePaths[0];
});
// Sign-in screen bridges. Only our own window may call them.
const fromOurWindow = (event: IpcMainInvokeEvent) => Boolean(mainWindow && event.sender === mainWindow.webContents);
const notOurs = { ok: false as const, code: 'BAD_REQUEST', message: 'Not available here.' };
ipcMain.handle('manasites:signin-start', async (event, email: unknown) => {
  if (!fromOurWindow(event) || !account.required) return notOurs;
  return account.start(typeof email === 'string' ? email : '');
});
ipcMain.handle('manasites:signin-verify', async (event, email: unknown, code: unknown) => {
  if (!fromOurWindow(event) || !account.required) return notOurs;
  const result = await account.verify(typeof email === 'string' ? email : '', typeof code === 'string' ? code : '');
  if (!result.ok) { if (result.code === 'UPDATE_REQUIRED') showUpdateRequired(result); return result; }
  accountEpoch += 1; // a new session: answers meant for the old one no longer count
  void openApp();
  return { ok: true };
});
ipcMain.handle('manasites:signin-retry', (event) => { if (fromOurWindow(event)) void openApp(); });
ipcMain.handle('manasites:check-updates', (event) => fromOurWindow(event) && checkForUpdatesNow());
// Connections → "Manasites app" and the side rail (owner 2026-12-11: "a button for check updates"). The state
// itself is pushed on 'manasites:update-state' whenever it changes.
ipcMain.handle('manasites:update-get', (event) => (fromOurWindow(event) ? updateState() : null));
ipcMain.handle('manasites:update-check', (event) => (fromOurWindow(event) ? checkNow() : null));
ipcMain.handle('manasites:update-install', (event) => { if (fromOurWindow(event)) installUpdate(); });
ipcMain.handle('manasites:update-later', (event) => { if (fromOurWindow(event)) updateLater(); });
// The side rail's "Sign out of this computer" (owner 2026-12-10): the same step as Help → Sign out of this PC, with its question.
ipcMain.handle('manasites:sign-out', (event) => { if (fromOurWindow(event) && account.required) void signOutHere(); });
// Copy buttons (2026-12-13): the page's own clipboard call is refused with every other browser permission
// (setPermissionRequestHandler below), so copying goes through here. Write only, our window only, 1 MB at most.
ipcMain.handle('manasites:copy-text', (event, text: unknown) => {
  if (!fromOurWindow(event) || typeof text !== 'string' || text.length > 1_000_000) return false;
  clipboard.writeText(text);
  return true;
});
ipcMain.handle('manasites:open-path', async (_event, target: unknown) => {
  if (typeof target !== 'string' || !path.isAbsolute(target) || !existsSync(target)) return 'That folder does not exist.';
  return shell.openPath(target);
});

async function signOutHere() {
  const options = { type: 'question' as const, buttons: ['Cancel', 'Sign out'], defaultId: 0, cancelId: 0, title: 'Sign out', message: 'Sign out of Manasites on this computer?', detail: 'This frees the seat right away, so you can use Manasites on another computer. Running builds pause first and carry on the next time you sign in here.' };
  const choice = mainWindow ? await dialog.showMessageBox(mainWindow, options) : await dialog.showMessageBox(options);
  if (choice.response !== 1) return;
  accountEpoch += 1;
  openSeq += 1; // an "open" still under way must not start the engine again
  stopHeartbeat();
  lastPass = null;
  host?.send({ type: 'signed-out' });
  await host?.stop();
  await account.signOut();
  showSignIn(undefined, 'Signed out. Sign in to use Manasites on this computer again.');
}

function buildMenu() {
  const internal = edition() === 'internal';
  const template: MenuItemConstructorOptions[] = [
    ...(process.platform === 'darwin' ? [{ role: 'appMenu' as const }] : []),
    { role: 'editMenu' },
    { label: 'View', submenu: [
      { role: 'reload' }, { role: 'resetZoom' }, { role: 'zoomIn' }, { role: 'zoomOut' }, { type: 'separator' }, { role: 'togglefullscreen' },
      ...(internal || isDev ? [{ type: 'separator' as const }, { role: 'toggleDevTools' as const }] : []),
    ] },
    { role: 'windowMenu' },
    { label: 'Help', submenu: [
      { label: 'Check for updates…', click: () => void checkForUpdatesFromMenu(mainWindow) },
      { label: `Version ${app.getVersion()}`, enabled: false },
      { type: 'separator' },
      { label: 'Logs folder', click: () => { mkdirSync(logDir, { recursive: true }); void shell.openPath(logDir); } },
      { label: 'Data folder', click: () => void shell.openPath(userData) },
      ...(account.required ? [{ type: 'separator' as const }, { label: 'Sign out of this PC…', click: () => void signOutHere() }] : []),
    ] },
  ];
  return Menu.buildFromTemplate(template);
}

// ---- app lifecycle --------------------------------------------------------------------------------
app.on('second-instance', () => {
  if (!mainWindow) return;
  if (mainWindow.isMinimized()) mainWindow.restore();
  mainWindow.focus();
});

if (isPrimaryInstance) app.whenReady().then(async () => {
  // The UI needs no device permissions.
  session.defaultSession.setPermissionRequestHandler((_webContents, _permission, callback) => callback(false));
  Menu.setApplicationMenu(buildMenu());
  mainWindow = createWindow();
  // Updates first: an "Update required" answer at startup can then start the download at once.
  // The Mac has no update address (unsigned): it reads the Cloud's download list instead.
  startAutoUpdates(baked.updateUrl, () => mainWindow, (line) => {
    try { mkdirSync(logDir, { recursive: true }); writeFileSync(path.join(logDir, 'updates.log'), `${new Date().toISOString()} ${line}\n`, { flag: 'a' }); } catch { /* not critical */ }
  }, { downloadsUrl: cloud ? `${cloud.url}/v1/downloads` : null, logFile: path.join(logDir, 'updates.log') });
  await openApp();
  // After sleep the pass has usually run out: heartbeat straight away instead of waiting.
  powerMonitor.on('resume', () => { if (heartbeatTimer) scheduleHeartbeat(3000); });

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length) return;
    mainWindow = createWindow();
    void openApp();
  });
}).catch((error) => { dialog.showErrorBox('Manasites could not start', String(error)); app.exit(1); });

// A Mac update that is downloaded and checked goes in once the app has exited (desktop/mac-updater.ts).
app.on('will-quit', () => finishUpdateOnQuit());

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});

// Let the server pause running builds and save its state before the app exits, and hand this
// computer's seat back so the account can be used elsewhere straight away.
let serverStopped = false;
let quitting = false;
app.on('before-quit', (event) => {
  // From here on nothing (a sign-in finishing, a heartbeat answering) starts the engine again.
  appQuitting = true;
  accountEpoch += 1;
  const holdsSeat = lastPass != null;
  if (serverStopped || (!host?.running && !holdsSeat)) return;
  event.preventDefault();
  if (quitting) return;
  quitting = true;
  stopHeartbeat();
  lastPass = null;
  void Promise.allSettled([host?.stop(), holdsSeat ? account.release() : undefined]).finally(() => { serverStopped = true; app.quit(); });
});
