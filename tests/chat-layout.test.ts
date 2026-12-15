// The Live code workspace's layout and rules (BuildChat.tsx, build-chat.css, 2026-12-16; chat v2 shell
// 2026-12-16, plan section 5). Source checks: one tab (no separate Chat tab) on the web and the desktop,
// full window, the exit animation on Back, quiet motion, and every new control wired to a real handler.
import { readFileSync, readdirSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const read = (path: string) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');
const chatFiles = ['src/factory/BuildChat.tsx', ...readdirSync(new URL('../src/factory/chat/', import.meta.url)).map((name) => `src/factory/chat/${name}`)];
const source = chatFiles.map(read).join('\n');
// 2026-12-16 (chat v2 step 0): the thread and composer rules moved to chat/chat-thread.css, unchanged.
const shellCss = read('src/factory/build-chat.css');
const threadCss = read('src/factory/chat/chat-thread.css');
const css = `${shellCss}\n${threadCss}`;
const panel = read('src/factory/JobDetail.tsx');
const model = read('src/factory/panelModel.ts');

describe('Live code workspace', () => {
  it('is one tab, on the web and the desktop: no separate Chat tab, no web-only gate', () => {
    expect(panel).not.toMatch(/id: 'chat'/);
    expect(panel).not.toMatch(/chat: hosted/);
    expect(model).not.toMatch(/'chat'/);
    expect(panel).toMatch(/shownTab === 'code' && \(\s*<BuildChat/);
    expect(panel).toContain('running={running} ready={chatReady(');
  });

  it('covers the whole window, above the app rail and the build header, under dialogs and toasts', () => {
    expect(css).toMatch(/\.cw \{[^}]*position: fixed; inset: 0; z-index: 45;/);
    expect(source).toContain('role="dialog" aria-modal="true"');
    // Esc goes back (an open chat list over the chat closes first); pop-ups inside stop the key first
    // (capture phase), so one Esc never closes two layers.
    expect(source).toMatch(/event\.key === 'Escape' && !event\.defaultPrevented\) \{[\s\S]{0,300}?if \(state\.railOverlay\)[^\n]*\n\s*state\.requestClose\(\);/);
    // A menu or dialog still on screen never lets the same key close the workspace too.
    expect(source).toContain("if (root.current?.querySelector('.cw-pop, .cw-hist__pop, .cw-dlg, [role=\"alertdialog\"]')) return;");
    expect(source).toMatch(/addEventListener\('keydown', key, true\)/);
    expect(read('src/factory/chat/shellParts.tsx')).toMatch(/event\.preventDefault\(\);\s*event\.stopPropagation\(\);/);
  });

  it('has the chat left, a divider, and the right pane with Desktop / Phone / Code', () => {
    expect(css).toMatch(/grid-template-columns: var\(--cw-chat\) 1px minmax\(0, 1fr\);/);
    expect(source).toContain('role="separator"');
    for (const label of ['>Desktop<', '>Phone<', '>Code<']) expect(source).toContain(label);
    expect(source).toContain('<LiveCode jobId={jobId} running={running} embedded');
    expect(read('src/factory/LiveCode.tsx')).toContain('useFillHeight(mainBox, { min: 440 });');
  });

  it('shows one pane at a time on narrow windows', () => {
    expect(css).toMatch(/@media \(max-width: 839px\) \{[\s\S]*\.cw\[data-pane='chat'\] \.cw-right, \.cw\[data-pane='page'\] \.cw-chat \{ display: none; \}/);
  });

  it('closes with a short fade on Back, then unmounts; the page under it stays mounted (plan 5.9)', () => {
    expect(shellCss).toMatch(/\.cw \{[^}]*animation: cw-in 220ms cubic-bezier\(\.2, \.8, \.2, 1\) backwards;/);
    expect(shellCss).toMatch(/\.cw\[data-state='closing'\] \{ animation: cw-out 160ms cubic-bezier\(\.4, 0, 1, 1\) forwards; pointer-events: none; \}/);
    expect(shellCss).toMatch(/@keyframes cw-in \{ from \{ opacity: 0; transform: scale\(\.985\); \} \}/);
    expect(shellCss).toMatch(/@keyframes cw-out \{ to \{ opacity: 0; transform: scale\(\.985\); \} \}/);
    expect(source).toContain("data-state={closing ? 'closing' : 'open'}");
    expect(source).toContain("event.animationName === 'cw-out') finishClose();");
    expect(source).toContain('window.setTimeout(finishClose, 220);');
    expect(source).toContain('if (motionOff()) { finishClose(); return; }');
    // JobDetail: the earlier tab renders under the workspace; no tab fade and no scroll work around it.
    expect(panel).toContain("const bodyTab: PanelTab = shownTab === 'code' ? beforeCode.current : shownTab;");
    expect(panel).toContain("if (previous === 'code' || shownTab === 'code') return;");
    expect(panel).toContain("if (id === 'code' || tab === 'code') { setTab(id); return; }");
    expect(panel).toContain('inert={covered || undefined}');
    expect(panel).not.toMatch(/\{shownTab === '(timeline|issues|log|reports|compare)' &&/);
    expect(panel).toContain('prefetchChat(job.id)');
  });

  it('keeps motion small, and none under Calm or reduced motion', () => {
    expect(css).toMatch(/:root\[data-motion='off'\] \.cw,[^{]*\{ animation: none; \}/);
    expect(shellCss).toMatch(/@media \(prefers-reduced-motion: reduce\) \{\s*\.cw, \.cw-live i \{ animation: none; \}/);
    expect(threadCss).toMatch(/@media \(prefers-reduced-motion: reduce\) \{\s*\.bc-thread > \*, \.bc-live, \.bc-spin, \.bc-dot-spin \{ animation: none; \}/);
    expect(threadCss).toMatch(/:root\[data-motion='off'\] \.bc-thread > \*,[^{]*\{ animation: none; \}/);
    expect(shellCss).toMatch(/:root\[data-motion='off'\] \.cw \* \{ transition: none !important; \}/);
    expect(read('src/factory/chat/shellParts.tsx')).toContain('if (motionOff()) { setState(\'open\'); return; }');
    // Only opacity and transform move: no width or height transition in the shell.
    expect(shellCss).not.toMatch(/transition:[^;]*\b(width|height|grid-template-columns)\b/);
  });

  it('wires Share and Publish to real handlers; Publish is a hand-off, never a one-click publish (F12, F14)', () => {
    const share = read('src/factory/chat/ShareMenu.tsx');
    const publish = read('src/factory/chat/PublishDialog.tsx');
    const top = read('src/factory/chat/TopBar.tsx');
    expect(share).toContain('if (previewUrl) onCopyPreview(previewUrl);');
    expect(share).toContain('downloadFile(zip.url, zip.name)');
    expect(top).toContain('onSelect: onPublish');
    expect(top).toContain('onClick={onPublish}');
    expect(publish).toContain('Manasites does not publish for you.');
    expect(publish).toContain('onClick={() => { onOpenThemes(); onClose(); }}');
    expect(source).toContain('<PublishDialog open={publishOpen}');
    // No button reads just "Publish" (the top bar says "Publish…", which opens the hand-off).
    expect(source).not.toMatch(/>\s*Publish\s*</);
    expect(source).not.toMatch(/\bapi\.(publish|themePublish)/);
    expect(source).not.toMatch(/Claude|Kimi/);
  });

  it('turns off a feature the server has not built yet (501 NOT_BUILT), with no fake success', () => {
    const join = read('src/factory/BuildChat.tsx');
    expect(join).toContain("errorCode(error) === 'NOT_BUILT'");
    expect(join).toMatch(/const chatsOn = v2 && !notBuilt\.has\('chats'\);/);
    expect(join).toMatch(/const stoppable = Boolean\(v2 && !notBuilt\.has\('stop'\)/);
    expect(join).toMatch(/const newPicture = v2 && !notBuilt\.has\('check'\)/);
  });

  it('sends with a round button named "Plan it"', () => {
    expect(source).toContain('aria-label="Plan it"');
    expect(css).toMatch(/\.bc-round \{[^}]*border-radius: 999px;/);
  });
});
