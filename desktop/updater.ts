// Automatic updates for the installed app (electron-updater).
//
// New versions are downloaded quietly in the background and installed on the next restart; the
// user can restart right away from a prompt. Running builds are paused by the normal quit flow
// and carry on after the restart. Only active when the build was given an update address
// (MANASITES_UPDATE_URL at build time) — dev runs and unconfigured builds never check.
import { app, dialog, type BrowserWindow } from 'electron';
import { autoUpdater } from 'electron-updater';

let configured = false;
let logLine: (line: string) => void = () => {};
/** The version that is downloaded and waits for a restart (null until then). */
let downloaded: string | null = null;

/** What Help → "Check for updates…" found. */
export type UpdateCheckOutcome =
  | { kind: 'no-feed' }
  | { kind: 'latest' }
  | { kind: 'downloading'; version: string }
  | { kind: 'ready'; version: string }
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
    case 'no-feed':
      return { message: 'This copy does not update itself', detail: `This copy of Manasites (${current}) has no update address. Download the newest installer from manasites.com.`, buttons: ['OK'] };
    case 'failed':
      return { message: 'Could not check for updates', detail: `You have ${current}. Check your internet connection, then try again from Help → Check for updates.`, buttons: ['OK'] };
  }
}

export function startAutoUpdates(feedUrl: string | undefined, window: () => BrowserWindow | null, log: (line: string) => void) {
  if (!feedUrl || !app.isPackaged) return;
  configured = true;
  logLine = log;
  autoUpdater.setFeedURL({ provider: 'generic', url: feedUrl });
  autoUpdater.autoDownload = true;
  autoUpdater.autoInstallOnAppQuit = true;
  autoUpdater.logger = { info: (m: unknown) => log(`[update] ${String(m)}`), warn: (m: unknown) => log(`[update] ${String(m)}`), error: (m: unknown) => log(`[update] ${String(m)}`), debug: () => {} };

  let prompted = false;
  autoUpdater.on('update-downloaded', async (info) => {
    downloaded = info.version;
    if (prompted) return;
    prompted = true;
    const options = {
      type: 'info' as const, buttons: ['Restart now', 'Later'], defaultId: 0, cancelId: 1,
      title: 'Update ready', message: `Manasites ${info.version} is ready to install.`,
      detail: 'Restart to finish updating. Running builds pause and pick up again after the restart. If you choose Later, it installs the next time Manasites closes.',
    };
    const win = window();
    const choice = win ? await dialog.showMessageBox(win, options) : await dialog.showMessageBox(options);
    if (choice.response === 0) autoUpdater.quitAndInstall();
  });

  const check = () => { autoUpdater.checkForUpdates().catch((error: unknown) => log(`[update] check failed: ${String(error)}`)); };
  setTimeout(check, 30_000).unref(); // after startup settles
  setInterval(check, 6 * 60 * 60 * 1000).unref();
}

/**
 * Checks for an update right away (the "Update required" screen). The download and the restart
 * prompt follow the normal flow above. False when this build has no update address.
 */
export function checkForUpdatesNow(): boolean {
  if (!configured) return false;
  autoUpdater.checkForUpdates().catch((error: unknown) => logLine(`[update] check failed: ${String(error)}`));
  return true;
}

/**
 * Help → "Check for updates…": checks now and always says what it found, so the user can see the
 * app looks for new versions (the automatic check is silent until a download is ready).
 */
export async function checkForUpdatesFromMenu(window: BrowserWindow | null): Promise<void> {
  let outcome: UpdateCheckOutcome;
  if (!configured) outcome = { kind: 'no-feed' };
  else if (downloaded) outcome = { kind: 'ready', version: downloaded };
  else {
    try {
      logLine('[update] check from the Help menu');
      const result = await autoUpdater.checkForUpdates();
      if (!result) outcome = { kind: 'no-feed' };
      else if (downloaded) outcome = { kind: 'ready', version: downloaded };
      else if (result.isUpdateAvailable) outcome = { kind: 'downloading', version: result.updateInfo.version };
      else outcome = { kind: 'latest' };
    } catch (error) {
      logLine(`[update] check failed: ${String(error)}`);
      outcome = { kind: 'failed' };
    }
  }
  const text = updateCheckDialog(outcome, app.getVersion());
  const options = { type: outcome.kind === 'failed' ? 'warning' as const : 'info' as const, title: 'Check for updates', defaultId: 0, cancelId: text.buttons.length - 1, ...text };
  const choice = window ? await dialog.showMessageBox(window, options) : await dialog.showMessageBox(options);
  if (outcome.kind === 'ready' && choice.response === 0) autoUpdater.quitAndInstall();
}
