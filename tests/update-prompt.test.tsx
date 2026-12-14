// 2026-12-13 (owner): 1.0.11 downloaded 1.0.12 and installed it on a restart without asking; "it should
// stop and ask". Since 1.0.13 the app downloads first, then its own window asks Update now / Later, and
// Later asks again at the next start (closing the app no longer installs).
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { createElement } from 'react';
import { renderToString } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { notesOf } from '../desktop/release-notes';
import { UpdatePromptView, updatePromptFor } from '../src/UpdatePrompt';

const read = (...parts: string[]) => readFileSync(path.join(__dirname, '..', ...parts), 'utf8');

describe("What's new lines", () => {
  it('takes 3 plain lines from markdown, HTML or a notes list', () => {
    expect(notesOf('## 1.0.13\n- **Safer** builds\n- Store password field\n* Copy works\n- A fourth line')).toEqual(['Safer builds', 'Store password field', 'Copy works']);
    expect(notesOf('<ul><li>One &amp; two</li><li>Three</li></ul>')).toEqual(['One & two', 'Three']);
    expect(notesOf([{ version: '1.0.13', note: '1. First\n2. Second' }])).toEqual(['First', 'Second']);
    expect(notesOf(null)).toEqual([]);
    expect(notesOf(`- ${'x'.repeat(300)}`)[0]).toHaveLength(108);
  });

  it('the release notes file is short and plain', () => {
    const lines = notesOf(read('desktop', 'release-notes.md'));
    expect(lines.length).toBeGreaterThan(0);
    expect(lines.length).toBeLessThanOrEqual(3);
    for (const line of lines) {
      expect(line.length).toBeLessThan(110);
      expect(line).not.toMatch(/Claude|Anthropic|\.tsx?\b|token|API/);   // customer words only
    }
  });
});

describe('the update window', () => {
  it('opens only for a downloaded update the user has not put off', () => {
    expect(updatePromptFor({ kind: 'ready', version: '1.0.13', notes: ['Safer builds'] }, '1.0.12')).toMatchObject({ title: 'Manasites 1.0.13 is ready', action: 'Update now', notes: ['Safer builds'] });
    expect(updatePromptFor({ kind: 'ready', version: '1.0.13' }, '1.0.12')?.notes).toEqual(['Fixes and improvements.']);
    expect(updatePromptFor({ kind: 'manual', version: '1.0.13' }, '1.0.12')?.action).toBe('Open the installer');
    expect(updatePromptFor({ kind: 'ready', version: '1.0.13', later: true }, '1.0.12')).toBeNull();
    for (const kind of ['idle', 'checking', 'unsupported'] as const) expect(updatePromptFor({ kind }, '1.0.12')).toBeNull();
    expect(updatePromptFor({ kind: 'downloading', version: '1.0.13', percent: 40 }, '1.0.12')).toBeNull();
    expect(updatePromptFor(null, '1.0.12')).toBeNull();
  });

  it('renders the version, the notes, Later and Update now, in the app theme', () => {
    const content = updatePromptFor({ kind: 'ready', version: '1.0.13', notes: ['Safer builds', 'Store password field'] }, '1.0.12')!;
    const html = renderToString(createElement(UpdatePromptView, { content, open: true, busy: false, onUpdate: () => {}, onLater: () => {}, dark: true }));
    expect(html).toContain('Manasites 1.0.13 is ready');
    expect(html).toContain('You have 1.0.12.');
    expect(html).toContain('Safer builds');
    expect(html).toContain('>Later<');
    expect(html).toContain('Update now');
    expect(html).toContain('data-theme="dark"');
    expect(html).toContain('role="dialog"');
    const busy = renderToString(createElement(UpdatePromptView, { content, open: true, busy: true, onUpdate: () => {}, onLater: () => {} }));
    expect(busy).toContain('Restarting…');
  });

  it('is mounted once for the whole app and does nothing on the web', () => {
    expect(read('src', 'main.tsx')).toContain('<UpdatePrompt />');
    const source = read('src', 'UpdatePrompt.tsx');
    expect(source).toContain('const updates = desktopBridge?.updates;');
    expect(source).toContain('const content = updates ? updatePromptFor(update, current) : null;');
  });
});

describe('the updater asks first', () => {
  const updater = read('desktop', 'updater.ts');
  it('never installs on quit and has no native "Update ready" box any more', () => {
    expect(updater).toContain('autoUpdater.autoInstallOnAppQuit = false;');
    expect(updater).not.toContain('promptReady');
    expect(updater.match(/showMessageBox/g)).toHaveLength(2);   // only Help → Check for updates (window / no window)
  });
  it('Mac downloads first, then asks; Later is kept for this run only', () => {
    expect(updater).toContain('void macUpdate(release); }');
    expect(updater).toContain('laterFor = state.version;');
    expect(updater).toContain("next.version === laterFor ? { ...next, later: true } : next");
    expect(updater).toContain('notes: notesOf(info.releaseNotes)');
  });
  it('the Later call is wired for our window only', () => {
    expect(read('desktop', 'main.ts')).toContain("ipcMain.handle('manasites:update-later', (event) => { if (fromOurWindow(event)) updateLater(); });");
    expect(read('desktop', 'preload.ts')).toContain("later: (): Promise<void> => ipcRenderer.invoke('manasites:update-later'),");
  });
  it('the release build puts the notes into the update feed', () => {
    const pack = read('scripts', 'desktop', 'pack.mjs');
    expect(pack).toContain("const releaseNotesFile = path.join(root, 'desktop', 'release-notes.md');");
    expect(pack).toContain('releaseInfo: { releaseNotesFile }');
  });
});
