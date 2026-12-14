// 2026-12-13 (owner: "Copy the list doesn't let me copy"): the desktop app refuses the page's clipboard
// call, the error was hidden and the button still said "Copied". One helper now copies everywhere.
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';

// No DOM in these tests: small fakes for window, navigator and document.
let execResult = false;
let boxes = 0;
const fakeDocument = {
  createElement: () => { boxes += 1; return { value: '', style: {}, setAttribute() {}, select() {}, remove() { boxes -= 1; } }; },
  body: { appendChild() {} },
  execCommand: () => execResult,
};
const load = async (bridge?: { copyText?: (text: string) => Promise<boolean> }) => {
  vi.resetModules();
  vi.stubGlobal('window', { manasitesDesktop: bridge ? { isDesktop: true, ...bridge } : undefined });
  vi.stubGlobal('document', fakeDocument);
  return import('../src/copy-text');
};
const setClipboard = (writeText?: (text: string) => Promise<void>) =>
  vi.stubGlobal('navigator', { platform: 'Win32', userAgent: 'test', clipboard: writeText ? { writeText } : undefined });
const setExecCommand = (result: boolean) => { execResult = result; };

afterEach(() => { vi.unstubAllGlobals(); });

describe('copyText', () => {
  it('desktop app: copies through the app bridge, not the refused web call', async () => {
    const web = vi.fn(async () => { throw new Error('Write permission denied.'); });
    setClipboard(web);
    const bridge = vi.fn(async () => true);
    const { copyText } = await load({ copyText: bridge });
    expect(await copyText('read_files,write_files')).toBe(true);
    expect(bridge).toHaveBeenCalledWith('read_files,write_files');
    expect(web).not.toHaveBeenCalled();
  });

  it('desktop 1.0.12 (no bridge) and the web: the clipboard API', async () => {
    const web = vi.fn(async () => {});
    setClipboard(web);
    const { copyText } = await load({});
    expect(await copyText('x')).toBe(true);
    expect(web).toHaveBeenCalledWith('x');
  });

  it('clipboard API refused: the old select-and-copy way, true only when it worked', async () => {
    setClipboard(async () => { throw new Error('denied'); });
    setExecCommand(true);
    let { copyText } = await load();
    expect(await copyText('x')).toBe(true);
    expect(boxes).toBe(0);   // the helper box is removed again
    setExecCommand(false);
    ({ copyText } = await load());
    expect(await copyText('x')).toBe(false);
  });

  it('every copy button uses the helper (no bare navigator.clipboard.writeText left)', () => {
    const root = path.join(__dirname, '..', 'src');
    for (const file of ['factory/ActivityFeed.tsx', 'factory/JobDetail.tsx', 'factory/StoreKeysGuide.tsx', 'hosted/StorePage.tsx', 'hosted/admin/parts.tsx']) {
      const source = readFileSync(path.join(root, file), 'utf8');
      expect(source, file).not.toMatch(/navigator\.clipboard(\?)?\.writeText/);
    }
    const guide = readFileSync(path.join(root, 'factory/StoreKeysGuide.tsx'), 'utf8');
    expect(guide).toContain("copied === 'copied' ? 'Copied'");   // "Copied" only after a real copy
    expect(guide).toContain('copyKeyHint()');                       // else: the list is selected, press Ctrl+C
  });

  it('the desktop bridge only writes, only for our window, with a size cap', () => {
    const main = readFileSync(path.join(__dirname, '..', 'desktop', 'main.ts'), 'utf8');
    const handler = main.slice(main.indexOf("ipcMain.handle('manasites:copy-text'"), main.indexOf("ipcMain.handle('manasites:open-path'"));
    expect(handler).toContain('fromOurWindow(event)');
    expect(handler).toContain('text.length > 1_000_000');
    expect(handler).toContain('clipboard.writeText(text)');
    expect(main).not.toMatch(/clipboard\.read/);
    const preload = readFileSync(path.join(__dirname, '..', 'desktop', 'preload.ts'), 'utf8');
    expect(preload).toContain("copyText: (text: string): Promise<boolean> => ipcRenderer.invoke('manasites:copy-text', text)");
  });
});
