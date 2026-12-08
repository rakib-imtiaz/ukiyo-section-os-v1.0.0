// Help → "Check for updates…" in the desktop app (owner 2026-12-08: "there is nothing fetching for
// updates"). The automatic check is silent, so the menu check always says what it found.
import { readFileSync } from 'node:fs';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const { shown, box, updater } = vi.hoisted(() => ({
  shown: [] as Array<{ message: string; detail: string; buttons: string[] }>,
  box: { response: 1 },
  updater: {
    setFeedURL: vi.fn(), on: vi.fn(), checkForUpdates: vi.fn(), quitAndInstall: vi.fn(),
    autoDownload: false, autoInstallOnAppQuit: false, logger: null as unknown,
  },
}));
vi.mock('electron', () => ({
  app: { isPackaged: true, getVersion: () => '1.0.9' },
  dialog: { showMessageBox: vi.fn(async (...args: unknown[]) => { shown.push(args[args.length - 1] as never); return { response: box.response }; }) },
}));
vi.mock('electron-updater', () => ({ autoUpdater: updater }));

const load = async () => {
  vi.resetModules();
  return import('../desktop/updater');
};

beforeEach(() => {
  shown.length = 0;
  box.response = 1;
  vi.clearAllMocks();
  vi.useFakeTimers();
});

describe('Check for updates (Help menu)', () => {
  it('says so when this build has no update address', async () => {
    const { checkForUpdatesFromMenu } = await load();
    await checkForUpdatesFromMenu(null);
    expect(updater.checkForUpdates).not.toHaveBeenCalled();
    expect(shown[0].message).toBe('This copy does not update itself');
    expect(shown[0].detail).toContain('1.0.9');
  });

  it('says "newest version" when the feed has nothing newer', async () => {
    const { checkForUpdatesFromMenu, startAutoUpdates } = await load();
    startAutoUpdates('https://example.test/feed/', () => null, () => {});
    updater.checkForUpdates.mockResolvedValueOnce({ isUpdateAvailable: false, updateInfo: { version: '1.0.9' } });
    await checkForUpdatesFromMenu(null);
    expect(shown[0].message).toBe('You have the newest version');
  });

  it('says which version is downloading', async () => {
    const { checkForUpdatesFromMenu, startAutoUpdates } = await load();
    startAutoUpdates('https://example.test/feed/', () => null, () => {});
    updater.checkForUpdates.mockResolvedValueOnce({ isUpdateAvailable: true, updateInfo: { version: '1.1.0' } });
    await checkForUpdatesFromMenu(null);
    expect(shown[0].message).toBe('Manasites 1.1.0 is downloading');
    expect(updater.quitAndInstall).not.toHaveBeenCalled();
  });

  it('offers the restart when a download is ready, and installs on "Restart now"', async () => {
    const { checkForUpdatesFromMenu, startAutoUpdates } = await load();
    startAutoUpdates('https://example.test/feed/', () => null, () => {});
    const onDownloaded = updater.on.mock.calls.find(([name]) => name === 'update-downloaded')![1] as (info: { version: string }) => Promise<void>;
    await onDownloaded({ version: '1.1.0' }); // the automatic prompt; the user chose Later (response 1)
    expect(updater.quitAndInstall).not.toHaveBeenCalled();
    shown.length = 0;
    box.response = 0;
    await checkForUpdatesFromMenu(null);
    expect(updater.checkForUpdates).not.toHaveBeenCalled();
    expect(shown[0]).toMatchObject({ message: 'Manasites 1.1.0 is ready to install', buttons: ['Restart now', 'Later'] });
    expect(updater.quitAndInstall).toHaveBeenCalledOnce();
  });

  it('says the check failed when the feed cannot be reached', async () => {
    const { checkForUpdatesFromMenu, startAutoUpdates } = await load();
    startAutoUpdates('https://example.test/feed/', () => null, () => {});
    updater.checkForUpdates.mockRejectedValueOnce(new Error('net::ERR_INTERNET_DISCONNECTED'));
    await checkForUpdatesFromMenu(null);
    expect(shown[0].message).toBe('Could not check for updates');
  });

  it('is in the Help menu, with the version under it', () => {
    const main = readFileSync('desktop/main.ts', 'utf8');
    expect(main).toMatch(/\{ label: 'Help', submenu: \[\s*\{ label: 'Check for updates…', click: \(\) => void checkForUpdatesFromMenu\(mainWindow\) \},\s*\{ label: `Version \$\{app\.getVersion\(\)\}`, enabled: false \},/);
  });
});
