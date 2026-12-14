// "Check for updates" button (owner 2026-12-11: "add a button for check updates and it will check for
// updates and update it if we click"). Windows keeps electron-updater; the unsigned Mac app finds,
// downloads, checks and swaps in the new version itself (desktop/mac-updater.ts).
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { updateView } from '../src/app-update';
import { keepStaged } from '../desktop/mac-updater';

// The real helpers: the Mac flow tests below mock some of them.
const { bundleOf, cannotReplace, isNewer, isOurDownloadHost, leftovers, pickMacRelease, stagingPaths, SWAP_SCRIPT } =
  await vi.importActual<typeof import('../desktop/mac-updater')>('../desktop/mac-updater');

describe('versions and the download list', () => {
  it('compares versions by number, not by text', () => {
    expect(isNewer('1.0.12', '1.0.9')).toBe(true);
    expect(isNewer('1.0.9', '1.0.12')).toBe(false);
    expect(isNewer('1.0.12', '1.0.12')).toBe(false);
    expect(isNewer('2.0.0', '1.99.99')).toBe(true);
    expect(isNewer('v1.1.0', '1.0.11')).toBe(true);
    expect(isNewer('1.0.12-beta.1', '1.0.12')).toBe(false);
  });

  const list = {
    windows: { url: 'https://manasites.com/dl/abc/windows/Manasites-Setup-1.0.12-x64.exe', version: '1.0.12' },
    macArm: { url: 'https://manasites.com/dl/abc/mac/Manasites-1.0.12-arm64.dmg', version: '1.0.12' },
    macIntel: { url: 'https://manasites.com/dl/abc/mac/Manasites-1.0.12-x64.dmg', version: '1.0.12' },
  };

  it('picks the installer for this Mac processor', () => {
    expect(pickMacRelease(list, 'arm64')).toEqual({ version: '1.0.12', url: list.macArm.url });
    expect(pickMacRelease(list, 'x64')).toEqual({ version: '1.0.12', url: list.macIntel.url });
  });

  it('refuses anything that is not ours: other hosts, http, a wrong file name, a missing entry', () => {
    expect(pickMacRelease({ macArm: { url: 'https://evil.example/Manasites-1.0.12-arm64.dmg', version: '1.0.12' } }, 'arm64')).toBeNull();
    expect(pickMacRelease({ macArm: { url: 'https://manasites.com.evil.example/Manasites-1.0.12-arm64.dmg', version: '1.0.12' } }, 'arm64')).toBeNull();
    expect(pickMacRelease({ macArm: { url: 'http://manasites.com/dl/Manasites-1.0.12-arm64.dmg', version: '1.0.12' } }, 'arm64')).toBeNull();
    expect(pickMacRelease({ macArm: { url: 'https://manasites.com/dl/Manasites-1.0.11-arm64.dmg', version: '1.0.12' } }, 'arm64')).toBeNull();
    expect(pickMacRelease({ macArm: { url: 'https://manasites.com/dl/Manasites-1.0.12-x64.dmg', version: '1.0.12' } }, 'arm64')).toBeNull();
    expect(pickMacRelease({ macArm: { url: 'https://manasites.com/dl/Manasites-1.0.12-arm64.dmg', version: 'latest' } }, 'arm64')).toBeNull();
    expect(pickMacRelease({ macArm: { url: null, version: null } }, 'arm64')).toBeNull();
    expect(pickMacRelease(null, 'arm64')).toBeNull();
    expect(isOurDownloadHost('https://dl.manasites.com/x')).toBe(true);
    expect(isOurDownloadHost('https://notmanasites.com/x')).toBe(false);
  });
});

describe('where the Mac app lives', () => {
  it('finds the .app folder from the program path', () => {
    expect(bundleOf('/Applications/Manasites.app/Contents/MacOS/Manasites')).toBe('/Applications/Manasites.app');
    expect(bundleOf('/usr/local/bin/node')).toBeNull();
  });

  it('knows when this copy cannot replace itself', () => {
    const yes = () => true;
    expect(cannotReplace('/Applications/Manasites.app', yes)).toBeNull();
    expect(cannotReplace('/Volumes/Manasites 1.0.11/Manasites.app', yes)).toBe('runs-from-installer');
    expect(cannotReplace('/private/var/folders/x/T/AppTranslocation/1234/d/Manasites.app', yes)).toBe('translocated');
    expect(cannotReplace('/Applications/Manasites.app', () => false)).toBe('folder-locked');
    expect(cannotReplace(null, yes)).toBe('not-a-bundle');
  });

  it('stages the new copy next to the app, hidden, and cleans only its own leftovers', () => {
    expect(stagingPaths('/Applications/Manasites.app', '1.0.13')).toEqual({ staged: '/Applications/.Manasites-1.0.13-update.app', old: '/Applications/.Manasites-old.app' });
    expect(leftovers('/Applications/Manasites.app', ['Manasites.app', '.Manasites-1.0.13-update.app', '.Manasites-old.app', 'Safari.app', '.Other-old.app', '.Manasites-old.app.txt', 'Manasites-old.app']))
      .toEqual(['/Applications/.Manasites-1.0.13-update.app', '/Applications/.Manasites-old.app']);
  });
});

// The swap script, run for real in sh on dummy folders (Git Bash on Windows, sh on Mac and Linux).
const sh = spawnSync('sh', ['-c', 'echo ok'], { encoding: 'utf8' }).stdout?.trim() === 'ok';
describe.skipIf(!sh)('the swap script', () => {
  let dir = '';
  beforeEach(() => { dir = mkdtempSync(path.join(tmpdir(), 'mswap-')).replace(/\\/g, '/'); });
  afterEach(() => { rmSync(dir, { recursive: true, force: true }); });
  const make = (folder: string, mark: string) => { mkdirSync(`${folder}/Contents`, { recursive: true }); writeFileSync(`${folder}/Contents/mark.txt`, mark); };
  const swap = (cur: string, staged: string, old: string) => spawnSync('sh', ['-c', SWAP_SCRIPT, 'manasites-update', '999999', cur, staged, old, '0', `${dir}/updates.log`], { encoding: 'utf8' });

  it('swaps the new copy in after the app has exited, and removes the old one', () => {
    make(`${dir}/Manasites.app`, 'old'); make(`${dir}/.Manasites-1.0.13-update.app`, 'new');
    expect(swap(`${dir}/Manasites.app`, `${dir}/.Manasites-1.0.13-update.app`, `${dir}/.Manasites-old.app`).status).toBe(0);
    expect(readFileSync(`${dir}/Manasites.app/Contents/mark.txt`, 'utf8')).toBe('new');
    expect(existsSync(`${dir}/.Manasites-1.0.13-update.app`)).toBe(false);
    expect(existsSync(`${dir}/.Manasites-old.app`)).toBe(false);
    expect(readFileSync(`${dir}/updates.log`, 'utf8')).toContain('installed');
  });

  it('keeps the old app when the new copy is missing', () => {
    make(`${dir}/Manasites.app`, 'old');
    expect(swap(`${dir}/Manasites.app`, `${dir}/.Manasites-1.0.13-update.app`, `${dir}/.Manasites-old.app`).status).toBe(1);
    expect(readFileSync(`${dir}/Manasites.app/Contents/mark.txt`, 'utf8')).toBe('old');
  });

  it('does not move the app into an old copy left from an earlier try', () => {
    make(`${dir}/Manasites.app`, 'old'); make(`${dir}/.Manasites-1.0.13-update.app`, 'new'); make(`${dir}/.Manasites-old.app`, 'older');
    expect(swap(`${dir}/Manasites.app`, `${dir}/.Manasites-1.0.13-update.app`, `${dir}/.Manasites-old.app`).status).toBe(0);
    expect(readFileSync(`${dir}/Manasites.app/Contents/mark.txt`, 'utf8')).toBe('new');
    expect(existsSync(`${dir}/.Manasites-old.app`)).toBe(false);
  });

  it('refuses paths that are not the expected names, and touches nothing', () => {
    make(`${dir}/Manasites.app`, 'old'); make(`${dir}/Documents`, 'mine');
    expect(swap(`${dir}/Manasites.app`, `${dir}/Documents`, `${dir}/.Manasites-old.app`).status).toBe(1);
    expect(swap(`${dir}/Manasites.app`, `${dir}/.Manasites-1.0.13-update.app`, `${dir}/Documents`).status).toBe(1);
    expect(readFileSync(`${dir}/Documents/Contents/mark.txt`, 'utf8')).toBe('mine');
    expect(readFileSync(`${dir}/Manasites.app/Contents/mark.txt`, 'utf8')).toBe('old');
  });
});

// The Mac flow in desktop/updater.ts, with the Mac-only steps (download, hdiutil, the swap) mocked.
const hoisted = vi.hoisted(() => ({
  sent: [] as unknown[],
  box: { response: 1 },
  temp: '',
  mac: {
    findMacRelease: vi.fn(), downloadInstaller: vi.fn(), readBundleInfo: vi.fn(), stageFromInstaller: vi.fn(), swapOnExit: vi.fn(),
    cannotReplace: vi.fn((): string | null => null),
  },
  electron: { quit: vi.fn(), openPath: vi.fn(async () => ''), openExternal: vi.fn(async () => undefined), showMessageBox: vi.fn() },
  dialog: { showMessageBox: vi.fn() },
}));
vi.mock('electron', () => ({
  app: {
    isPackaged: true, getVersion: () => '1.0.12', quit: hoisted.electron.quit,
    getPath: (name: string) => (name === 'exe' ? '/Applications/Manasites.app/Contents/MacOS/Manasites' : hoisted.temp),
  },
  dialog: { showMessageBox: hoisted.dialog.showMessageBox.mockImplementation(async () => ({ response: hoisted.box.response })) },
  shell: { openPath: hoisted.electron.openPath, openExternal: hoisted.electron.openExternal },
}));
vi.mock('electron-updater', () => ({ autoUpdater: { setFeedURL: vi.fn(), on: vi.fn(), checkForUpdates: vi.fn(), quitAndInstall: vi.fn() } }));
vi.mock('../desktop/mac-updater', async (actual) => ({ ...(await actual<object>()), ...hoisted.mac }));

describe('the Mac update flow', () => {
  const platform = process.platform;
  const window = { isDestroyed: () => false, webContents: { send: (_channel: string, state: unknown) => hoisted.sent.push(state) } };
  const load = async () => {
    vi.resetModules();
    const updater = await import('../desktop/updater');
    updater.startAutoUpdates(undefined, () => window as never, () => {}, { downloadsUrl: 'https://api.manasites.com/v1/downloads', logFile: '/tmp/updates.log' });
    return updater;
  };
  const settle = async () => { for (let i = 0; i < 20; i += 1) await Promise.resolve(); };

  beforeEach(() => {
    Object.defineProperty(process, 'platform', { value: 'darwin' });
    vi.useFakeTimers();
    hoisted.sent.length = 0;
    hoisted.box.response = 1;
    hoisted.temp = mkdtempSync(path.join(tmpdir(), 'mupd-'));
    vi.clearAllMocks();
    hoisted.mac.cannotReplace.mockReturnValue(null);
    hoisted.mac.readBundleInfo.mockResolvedValue({ id: 'com.manasites.desktop', version: '1.0.12' });
    hoisted.mac.downloadInstaller.mockImplementation(async (_url: string, file: string, onProgress: (p: number) => void) => { writeFileSync(file, 'dmg'); onProgress(42); onProgress(100); });
  });
  afterEach(() => {
    Object.defineProperty(process, 'platform', { value: platform });
    vi.useRealTimers();
    rmSync(hoisted.temp, { recursive: true, force: true });
  });

  it('says "up to date" when the list has nothing newer, and downloads nothing', async () => {
    const updater = await load();
    hoisted.mac.findMacRelease.mockResolvedValueOnce({ version: '1.0.12', url: 'https://manasites.com/dl/x/mac/Manasites-1.0.12-arm64.dmg' });
    expect((await updater.checkNow()).kind).toBe('latest');
    expect(hoisted.mac.downloadInstaller).not.toHaveBeenCalled();
  });

  it('one click downloads, checks and stages the new version; "Restart now" swaps it in and reopens', async () => {
    const updater = await load();
    hoisted.mac.findMacRelease.mockResolvedValueOnce({ version: '1.0.13', url: 'https://manasites.com/dl/x/mac/Manasites-1.0.13-arm64.dmg' });
    expect(await updater.checkNow()).toEqual({ kind: 'downloading', version: '1.0.13', percent: 0 });
    await settle();
    expect(hoisted.sent).toContainEqual({ kind: 'downloading', version: '1.0.13', percent: 42 });
    expect(hoisted.sent).toContainEqual({ kind: 'preparing', version: '1.0.13' });
    // The app in the installer must have this app's bundle id and the version the list promised.
    expect(hoisted.mac.stageFromInstaller).toHaveBeenCalledWith(expect.stringMatching(/Manasites-1\.0\.13-(arm64|x64)\.dmg$/), { id: 'com.manasites.desktop', version: '1.0.13' }, '/Applications/.Manasites-1.0.13-update.app', expect.any(String));
    expect(updater.updateState()).toEqual({ kind: 'ready', version: '1.0.13' });
    // 1.0.13: the app's own window asks (src/UpdatePrompt.tsx), never a native box.
    expect(hoisted.dialog.showMessageBox).not.toHaveBeenCalled();
    // Not answered yet: nothing restarts. A second check does not download again.
    expect(hoisted.electron.quit).not.toHaveBeenCalled();
    expect((await updater.checkNow()).kind).toBe('ready');
    expect(hoisted.mac.downloadInstaller).toHaveBeenCalledOnce();
    // The button's "Restart to update": quits; the swap runs on exit and reopens the app.
    updater.installUpdate();
    expect(hoisted.electron.quit).toHaveBeenCalledOnce();
    updater.finishUpdateOnQuit();
    expect(hoisted.mac.swapOnExit).toHaveBeenCalledWith(expect.objectContaining({ bundle: '/Applications/Manasites.app', staged: '/Applications/.Manasites-1.0.13-update.app', old: '/Applications/.Manasites-old.app', reopen: true }));
  });

  it('"Later" (1.0.13): closing the app installs nothing; the window stays quiet until the next start', async () => {
    const updater = await load();
    hoisted.mac.findMacRelease.mockResolvedValueOnce({ version: '1.0.13', url: 'https://manasites.com/dl/x/mac/Manasites-1.0.13-arm64.dmg' });
    await updater.checkNow(); await settle();
    updater.updateLater();
    expect(updater.updateState()).toEqual({ kind: 'ready', version: '1.0.13', later: true });
    updater.finishUpdateOnQuit();
    expect(hoisted.mac.swapOnExit).not.toHaveBeenCalled();
  });

  it('the next start keeps the staged newer copy (asks again, no new download) and removes the rest', () => {
    const found = ['/A/.Manasites-1.0.13-update.app', '/A/.Manasites-1.0.11-update.app', '/A/.Manasites-old.app', '/A/.Manasites-1.0.14-update.app'];
    expect(keepStaged(found, '1.0.12')).toEqual({ keep: { path: '/A/.Manasites-1.0.14-update.app', version: '1.0.14' }, remove: found.filter((entry) => !entry.includes('1.0.14')) });
    expect(keepStaged(['/A/.Manasites-1.0.12-update.app', '/A/.Manasites-old.app'], '1.0.12')).toEqual({ keep: null, remove: ['/A/.Manasites-1.0.12-update.app', '/A/.Manasites-old.app'] });
  });

  it('opens the installer in Finder when this copy cannot replace itself', async () => {
    hoisted.mac.cannotReplace.mockReturnValue('folder-locked');
    const updater = await load();
    hoisted.mac.findMacRelease.mockResolvedValueOnce({ version: '1.0.13', url: 'https://manasites.com/dl/x/mac/Manasites-1.0.13-arm64.dmg' });
    await updater.checkNow(); await settle();
    expect(updater.updateState()).toEqual({ kind: 'manual', version: '1.0.13' });
    expect(hoisted.mac.stageFromInstaller).not.toHaveBeenCalled();
    updater.installUpdate();
    expect(hoisted.electron.openPath).toHaveBeenCalledWith(expect.stringMatching(/Manasites-1\.0\.13-(arm64|x64)\.dmg$/));
    updater.finishUpdateOnQuit();
    expect(hoisted.mac.swapOnExit).not.toHaveBeenCalled();
  });

  it('says the update failed (and keeps the app) when the download or the check of the installer fails', async () => {
    const updater = await load();
    hoisted.mac.findMacRelease.mockResolvedValueOnce({ version: '1.0.13', url: 'https://manasites.com/dl/x/mac/Manasites-1.0.13-arm64.dmg' });
    hoisted.mac.stageFromInstaller.mockRejectedValueOnce(new Error('the installer holds version 1.0.11, not 1.0.13'));
    await updater.checkNow(); await settle();
    expect(updater.updateState().kind).toBe('failed');
    updater.finishUpdateOnQuit();
    expect(hoisted.mac.swapOnExit).not.toHaveBeenCalled();
  });

  it('1.0.13 (owner 2026-12-13): the automatic check downloads and stages first, then the window asks', async () => {
    const updater = await load();
    hoisted.mac.findMacRelease.mockResolvedValueOnce({ version: '1.0.13', url: 'https://manasites.com/dl/x/mac/Manasites-1.0.13-arm64.dmg' });
    await vi.advanceTimersByTimeAsync(30_000); await settle();
    expect(hoisted.mac.downloadInstaller).toHaveBeenCalledOnce();
    expect(updater.updateState()).toEqual({ kind: 'ready', version: '1.0.13' });
    expect(hoisted.dialog.showMessageBox).not.toHaveBeenCalled();
    expect(hoisted.electron.quit).not.toHaveBeenCalled();
  });
});

describe('the button words', () => {
  it('has a label and an action for every state', () => {
    expect(updateView({ kind: 'idle' }).button).toEqual({ label: 'Check for updates', action: 'check', primary: false });
    expect(updateView({ kind: 'latest', checkedAt: '' }).status.text).toBe('Up to date');
    expect(updateView({ kind: 'checking' }).button.action).toBeNull();
    expect(updateView({ kind: 'available', version: '1.0.13' }).button).toEqual({ label: 'Update to 1.0.13', action: 'check', primary: true });
    expect(updateView({ kind: 'downloading', version: '1.0.13', percent: 42 }).button).toEqual({ label: 'Downloading 42%', action: null, primary: false });
    expect(updateView({ kind: 'preparing', version: '1.0.13' }).button.action).toBeNull();
    // The status names the version, the button shows the percent: the row never says the same thing twice.
    expect(updateView({ kind: 'downloading', version: '1.0.13', percent: 42 }).status.text).toBe('Getting 1.0.13');
    expect(updateView({ kind: 'ready', version: '1.0.13' }).button).toEqual({ label: 'Restart to update', action: 'install', primary: true });
    expect(updateView({ kind: 'manual', version: '1.0.13' }).button.label).toBe('Open the installer');
    expect(updateView({ kind: 'unsupported' }).button.label).toBe('Download page');
    expect(updateView({ kind: 'failed', message: 'x' }).button).toEqual({ label: 'Try again', action: 'check', primary: false });
  });

  it('shows a rail row only while there is something to do or to watch', () => {
    expect(updateView({ kind: 'idle' }).rail).toBeNull();
    expect(updateView({ kind: 'latest', checkedAt: '' }).rail).toBeNull();
    expect(updateView({ kind: 'failed', message: 'x' }).rail).toBeNull();
    expect(updateView({ kind: 'available', version: '1.0.13' }).rail).toEqual({ label: 'Update to 1.0.13', action: 'check' });
    expect(updateView({ kind: 'ready', version: '1.0.13' }).rail).toEqual({ label: 'Restart to update', action: 'install' });
  });

  it('is wired: the version line in the rail, the bridge and the quit hook', () => {
    const main = readFileSync('desktop/main.ts', 'utf8');
    expect(main).toContain("ipcMain.handle('manasites:update-check'");
    expect(main).toContain("app.on('will-quit', () => finishUpdateOnQuit());");
    expect(main).toMatch(/downloadsUrl: cloud \? `\$\{cloud\.url\}\/v1\/downloads` : null/);
    expect(readFileSync('desktop/preload.ts', 'utf8')).toContain("ipcRenderer.on('manasites:update-state'");
    // 2026-12-13: the Connections page is gone; the version line at the rail's bottom shows the state.
    expect(readFileSync('src/rail/VersionLine.tsx', 'utf8')).toContain('const update = useAppUpdate();');
    expect(readFileSync('src/DesktopRail.tsx', 'utf8')).toContain('<VersionLine tip={tip} />');
  });
});
