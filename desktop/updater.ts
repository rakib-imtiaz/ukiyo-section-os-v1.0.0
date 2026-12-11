// Updates for the installed app.
//
// Windows (and any build given an update address, MANASITES_UPDATE_URL at build time): electron-updater
// downloads new versions quietly in the background and installs them on the next restart.
// Mac (unsigned, so no update address): desktop/mac-updater.ts finds the newest installer on the Cloud's
// download list, and downloads and installs it when the user asks (owner 2026-12-11: "add a button for
// check updates and it will check for updates and update it if we click").
// Both report one UpdateState to the window (Connections → "Manasites app", the side rail) and to
// Help → "Check for updates…". Running builds are paused by the normal quit flow and carry on after
// the restart. Dev runs and builds without an update address or a Cloud address never check.
import { accessSync, constants, existsSync, mkdirSync, readdirSync, rmSync } from 'node:fs';
import path from 'node:path';
import { app, dialog, shell, type BrowserWindow } from 'electron';
import { autoUpdater } from 'electron-updater';
import {
  bundleOf, cannotReplace, downloadInstaller, findMacRelease, isNewer, leftovers, readBundleInfo, stageFromInstaller, stagingPaths, swapOnExit,
  type MacRelease,
} from './mac-updater';

/** What the window shows about updates (mirrored in src/desktop-bridge.ts). */
export type UpdateState =
  | { kind: 'idle' }
  | { kind: 'checking' }
  | { kind: 'latest'; checkedAt: string }
  /** Mac: a newer version was found by the automatic check; nothing is downloaded yet. */
  | { kind: 'available'; version: string }
  | { kind: 'downloading'; version: string; percent: number }
  /** Mac: the download is checked and copied next to the app. */
  | { kind: 'preparing'; version: string }
  | { kind: 'ready'; version: string }
  /** Mac: downloaded, but this copy can't replace itself: the installer opens in Finder. */
  | { kind: 'manual'; version: string }
  /** No update address: the user downloads new versions from manasites.com. */
  | { kind: 'unsupported' }
  | { kind: 'failed'; message: string };

export const DOWNLOAD_PAGE = 'https://manasites.com/download.html';
const SIX_HOURS = 6 * 60 * 60 * 1000;

let mode: 'none' | 'feed' | 'mac' = 'none';
let state: UpdateState = { kind: 'idle' };
let getWindow: () => BrowserWindow | null = () => null;
let logLine: (line: string) => void = () => {};
let macDownloadsUrl = '';
/** Mac: the downloaded installer, for "Open the installer" when this copy can't replace itself. */
let macInstaller: string | null = null;
/** Mac: the swap to run when the app quits. */
let macSwap: { bundle: string; staged: string; old: string } | null = null;
/** Mac: the swap script writes what it did here (the app's updates.log). */
let macLogFile = '';
let reopenAfterSwap = false;
let prompted = false;

/** The current update state, for a window that opens or reloads. */
export function updateState(): UpdateState { return state; }

function setState(next: UpdateState) {
  state = next;
  const win = getWindow();
  if (win && !win.isDestroyed()) win.webContents.send('manasites:update-state', state);
}

/** "Update ready" box, once per version, for both ways of updating. */
async function promptReady(version: string) {
  if (prompted) return;
  prompted = true;
  const options = {
    type: 'info' as const, buttons: ['Restart now', 'Later'], defaultId: 0, cancelId: 1,
    title: 'Update ready', message: `Manasites ${version} is ready to install.`,
    detail: 'Restart to finish updating. Running builds pause and pick up again after the restart. If you choose Later, it installs the next time Manasites closes.',
  };
  const win = getWindow();
  const choice = win ? await dialog.showMessageBox(win, options) : await dialog.showMessageBox(options);
  if (choice.response === 0) installUpdate();
}

export function startAutoUpdates(feedUrl: string | undefined, window: () => BrowserWindow | null, log: (line: string) => void, mac?: { downloadsUrl: string | null; logFile: string }) {
  if (!app.isPackaged) return;
  getWindow = window;
  logLine = log;
  if (feedUrl) startFeed(feedUrl);
  else if (process.platform === 'darwin' && mac?.downloadsUrl) startMac(mac.downloadsUrl, mac.logFile);
}

function startFeed(feedUrl: string) {
  mode = 'feed';
  autoUpdater.setFeedURL({ provider: 'generic', url: feedUrl });
  autoUpdater.autoDownload = true;
  autoUpdater.autoInstallOnAppQuit = true;
  autoUpdater.logger = { info: (m: unknown) => logLine(`[update] ${String(m)}`), warn: (m: unknown) => logLine(`[update] ${String(m)}`), error: (m: unknown) => logLine(`[update] ${String(m)}`), debug: () => {} };

  let version = '';
  autoUpdater.on('update-available', (info: { version: string }) => { version = info.version; setState({ kind: 'downloading', version, percent: 0 }); });
  autoUpdater.on('download-progress', (progress: { percent: number }) => {
    if (version && state.kind !== 'ready') setState({ kind: 'downloading', version, percent: Math.min(99, Math.floor(progress.percent)) });
  });
  autoUpdater.on('update-not-available', () => { if (state.kind !== 'ready') setState({ kind: 'latest', checkedAt: new Date().toISOString() }); });
  autoUpdater.on('error', (error: unknown) => {
    logLine(`[update] ${String(error)}`);
    if (state.kind !== 'ready') setState({ kind: 'failed', message: 'Could not check for updates. Check your internet connection, then try again.' });
  });
  autoUpdater.on('update-downloaded', async (info: { version: string }) => {
    setState({ kind: 'ready', version: info.version });
    await promptReady(info.version);
  });

  const check = () => { autoUpdater.checkForUpdates().catch((error: unknown) => logLine(`[update] check failed: ${String(error)}`)); };
  setTimeout(check, 30_000).unref(); // after startup settles
  setInterval(check, SIX_HOURS).unref();
}

function startMac(downloadsUrl: string, logFile: string) {
  mode = 'mac';
  macDownloadsUrl = downloadsUrl;
  macLogFile = logFile;
  cleanMacLeftovers();
  // The automatic check only looks: the download (about 150 MB) starts when the user asks for it.
  const look = () => {
    if (!['idle', 'latest', 'failed'].includes(state.kind)) return;
    void findMacRelease(macDownloadsUrl, process.arch)
      .then((release) => {
        if (release && isNewer(release.version, app.getVersion())) { logLine(`[update] ${release.version} is available`); setState({ kind: 'available', version: release.version }); }
        else if (state.kind === 'idle') setState({ kind: 'latest', checkedAt: new Date().toISOString() });
      })
      .catch((error: unknown) => logLine(`[update] check failed: ${String(error)}`));
  };
  setTimeout(look, 30_000).unref();
  setInterval(look, SIX_HOURS).unref();
}

/** Removes a staged copy or an old copy left next to the app by an earlier update, and old installers. */
function cleanMacLeftovers() {
  try {
    const bundle = bundleOf(app.getPath('exe'));
    if (bundle) for (const leftover of leftovers(bundle, readdirSync(path.dirname(bundle)))) {
      if (leftover !== bundle) rmSync(leftover, { recursive: true, force: true });
    }
    rmSync(path.join(app.getPath('temp'), 'manasites-update'), { recursive: true, force: true });
  } catch (error) { logLine(`[update] cleanup: ${String(error)}`); }
}

const canWrite = (dir: string) => { try { accessSync(dir, constants.W_OK); return true; } catch { return false; } };

/** Mac: download, check and stage the new version. */
async function macUpdate(release: MacRelease) {
  const version = release.version;
  try {
    setState({ kind: 'downloading', version, percent: 0 });
    const dir = path.join(app.getPath('temp'), 'manasites-update');
    mkdirSync(dir, { recursive: true });
    const installer = path.join(dir, `Manasites-${version}-${process.arch === 'arm64' ? 'arm64' : 'x64'}.dmg`);
    logLine(`[update] downloading ${release.url}`);
    await downloadInstaller(release.url, installer, (percent) => setState({ kind: 'downloading', version, percent }));
    const bundle = bundleOf(app.getPath('exe'));
    const why = cannotReplace(bundle, canWrite);
    if (why || !bundle) {
      logLine(`[update] this copy can't replace itself (${why}): the installer opens in Finder`);
      macInstaller = installer;
      setState({ kind: 'manual', version });
      return;
    }
    setState({ kind: 'preparing', version });
    const current = await readBundleInfo(bundle);
    const { staged, old } = stagingPaths(bundle, version);
    await stageFromInstaller(installer, { id: current.id, version }, staged, dir);
    rmSync(installer, { force: true });
    macSwap = { bundle, staged, old };
    logLine(`[update] ${version} is ready at ${staged}`);
    setState({ kind: 'ready', version });
    await promptReady(version);
  } catch (error) {
    logLine(`[update] ${version} failed: ${String(error)}`);
    setState({ kind: 'failed', message: 'Could not download the update. Check your internet connection, then try again.' });
  }
}

/** Checks now (the button, Help menu, "Update required" screen) and starts the download when there is one. */
export async function checkNow(): Promise<UpdateState> {
  if (['downloading', 'preparing', 'ready'].includes(state.kind)) return state;
  if (mode === 'none') { setState({ kind: 'unsupported' }); return state; }
  setState({ kind: 'checking' });
  if (mode === 'feed') {
    try {
      logLine('[update] check asked by the user');
      const result = await autoUpdater.checkForUpdates();
      if (!result) setState({ kind: 'unsupported' });
      else if ((state as UpdateState).kind === 'ready') { /* downloaded while the check ran */ }
      else if (result.isUpdateAvailable) setState({ kind: 'downloading', version: result.updateInfo.version, percent: (state as UpdateState).kind === 'downloading' ? (state as { percent: number }).percent : 0 });
      else setState({ kind: 'latest', checkedAt: new Date().toISOString() });
    } catch (error) {
      logLine(`[update] check failed: ${String(error)}`);
      setState({ kind: 'failed', message: 'Could not check for updates. Check your internet connection, then try again.' });
    }
    return state;
  }
  try {
    logLine('[update] check asked by the user');
    const release = await findMacRelease(macDownloadsUrl, process.arch);
    if (!release || !isNewer(release.version, app.getVersion())) { setState({ kind: 'latest', checkedAt: new Date().toISOString() }); return state; }
    void macUpdate(release);
    return { kind: 'downloading', version: release.version, percent: 0 };
  } catch (error) {
    logLine(`[update] check failed: ${String(error)}`);
    setState({ kind: 'failed', message: 'Could not check for updates. Check your internet connection, then try again.' });
    return state;
  }
}

/** The second click: restart into the new version, open the installer, or open the download page. */
export function installUpdate() {
  if (state.kind === 'ready' && mode === 'feed') { autoUpdater.quitAndInstall(); return; }
  if (state.kind === 'ready' && mode === 'mac') { reopenAfterSwap = true; app.quit(); return; }
  if (state.kind === 'manual' && macInstaller && existsSync(macInstaller)) { void shell.openPath(macInstaller); return; }
  if (state.kind === 'unsupported' || state.kind === 'manual') void shell.openExternal(DOWNLOAD_PAGE);
}

/** Called from app 'will-quit': a staged Mac update is swapped in once the app has exited. */
export function finishUpdateOnQuit() {
  if (mode !== 'mac' || state.kind !== 'ready' || !macSwap) return;
  logLine(`[update] installing on exit${reopenAfterSwap ? ', then opening the new version' : ''}`);
  swapOnExit({ pid: process.pid, bundle: macSwap.bundle, staged: macSwap.staged, old: macSwap.old, reopen: reopenAfterSwap, log: macLogFile });
}

/** "Update required" screen: checks right away. False when this build can't update itself. */
export function checkForUpdatesNow(): boolean {
  if (mode === 'none') return false;
  void checkNow();
  return true;
}

/** What Help → "Check for updates…" found. */
export type UpdateCheckOutcome =
  | { kind: 'no-feed' }
  | { kind: 'latest' }
  | { kind: 'downloading'; version: string }
  | { kind: 'ready'; version: string }
  | { kind: 'manual'; version: string }
  | { kind: 'failed' };

/** The words of the "Check for updates…" result box (owner 2026-12-08: "there is nothing fetching for updates"). */
export function updateCheckDialog(outcome: UpdateCheckOutcome, current: string): { message: string; detail: string; buttons: string[] } {
  switch (outcome.kind) {
    case 'latest':
      return { message: 'You have the newest version', detail: `Manasites ${current} is the newest version. The app checks again on its own every few hours.`, buttons: ['OK'] };
    case 'downloading':
      return { message: `Manasites ${outcome.version} is downloading`, detail: `You have ${current}. The new version downloads in the background, so you can keep working. When it is ready, Manasites asks you to restart.`, buttons: ['OK'] };
    case 'ready':
      return { message: `Manasites ${outcome.version} is ready to install`, detail: `You have ${current}. Restart to finish updating. Running builds pause and pick up again after the restart. If you choose Later, it installs the next time Manasites closes.`, buttons: ['Restart now', 'Later'] };
    case 'manual':
      return { message: `Manasites ${outcome.version} is downloaded`, detail: `You have ${current}. This copy can't replace itself where it is. Open the installer, drag Manasites into Applications, then open it again.`, buttons: ['Open the installer', 'Later'] };
    case 'no-feed':
      return { message: 'This copy does not update itself', detail: `This copy of Manasites (${current}) has no update address. Download the newest installer from manasites.com.`, buttons: ['OK'] };
    case 'failed':
      return { message: 'Could not check for updates', detail: `You have ${current}. Check your internet connection, then try again from Help → Check for updates.`, buttons: ['OK'] };
  }
}

function outcomeOf(result: UpdateState): UpdateCheckOutcome {
  switch (result.kind) {
    case 'ready': return { kind: 'ready', version: result.version };
    case 'manual': return { kind: 'manual', version: result.version };
    case 'available': case 'downloading': case 'preparing': return { kind: 'downloading', version: result.version };
    case 'unsupported': return { kind: 'no-feed' };
    case 'failed': return { kind: 'failed' };
    default: return { kind: 'latest' };
  }
}

/**
 * Help → "Check for updates…": checks now and always says what it found, so the user can see the
 * app looks for new versions (the automatic check is silent until a download is ready).
 */
export async function checkForUpdatesFromMenu(window: BrowserWindow | null): Promise<void> {
  const outcome = outcomeOf(await checkNow());
  const text = updateCheckDialog(outcome, app.getVersion());
  const options = { type: outcome.kind === 'failed' ? 'warning' as const : 'info' as const, title: 'Check for updates', defaultId: 0, cancelId: text.buttons.length - 1, ...text };
  const choice = window ? await dialog.showMessageBox(window, options) : await dialog.showMessageBox(options);
  if ((outcome.kind === 'ready' || outcome.kind === 'manual') && choice.response === 0) installUpdate();
}
