// The Live code workspace's layout and rules (BuildChat.tsx, build-chat.css, 2026-12-16). Source checks:
// one tab (no separate Chat tab) on the web and the desktop, full window, quiet motion, no dropped features.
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
    // Esc goes back; pop-ups inside stop the key first (capture phase).
    expect(source).toMatch(/event\.key === 'Escape' && !event\.defaultPrevented\) onCloseRef\.current\(\)/);
    expect(source).toMatch(/addEventListener\('keydown', key, true\)/);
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

  it('keeps motion small, and none under Calm or reduced motion', () => {
    expect(css).toMatch(/:root\[data-motion='off'\] \.cw,[^{]*\{ animation: none; \}/);
    expect(shellCss).toMatch(/@media \(prefers-reduced-motion: reduce\) \{\s*\.cw, \.cw-live i \{ animation: none; \}/);
    expect(threadCss).toMatch(/@media \(prefers-reduced-motion: reduce\) \{\s*\.bc-thread > \*, \.bc-live, \.bc-spin, \.bc-dot-spin \{ animation: none; \}/);
    expect(threadCss).toMatch(/:root\[data-motion='off'\] \.bc-thread > \*,[^{]*\{ animation: none; \}/);
    expect(css).toMatch(/animation: cw-in \.16s ease-out;/);
  });

  it('drops what has no backing: mic, read aloud, share, thumbs, engine choice, picture attach, Publish', () => {
    expect(source).not.toMatch(/\b(Mic|ThumbsUp|ThumbsDown|Volume2|Share2|ImagePlus|Paperclip)\b/);
    expect(source).not.toMatch(/>\s*Publish\s*</);
    expect(source).not.toMatch(/Claude|Kimi/);
  });

  it('sends with a round button named "Plan it"', () => {
    expect(source).toContain('aria-label="Plan it"');
    expect(css).toMatch(/\.bc-round \{[^}]*border-radius: 999px;/);
  });
});
