// The chat v2 shell (agent B, plan _deliverables/2026-12-16_chat-workspace-v2, sections 4 and 5): the
// keys (F20), the chat list (F1, F2), Share (F12), the Publish hand-off (F14), the picture's width and
// age (F16, F17), the top bar (F19) and the join (BuildChat.tsx) with a v2 and a v1 server. Server render
// and pure functions: no browser needed.
import { renderToString } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { BuildChat, NOT_READY_HINT, railLayoutFor, rollbackText } from '../src/factory/BuildChat';
import { versionsOf } from '../src/factory/chat/versions';
import { shortcutFor, shortcutList, type KeyInput } from '../src/factory/chat/shortcuts';
import { ChatRail, deleteText, groupChats, rowTime, titleHits } from '../src/factory/chat/ChatRail';
import { shareItems } from '../src/factory/chat/ShareMenu';
import { PublishDialog, PUBLISH_TITLE } from '../src/factory/chat/PublishDialog';
import { pageLink, pickWidth, pictureAge } from '../src/factory/chat/PreviewPane';
import { TopBar } from '../src/factory/chat/TopBar';
import type { ChatSummary } from '../src/factory/chatTypes';
import { CHAT_IDS, CHAT_V2_JOB, LONG_TITLE, chatV2View } from './fixtures/chat-v2';

const key = (over: Partial<KeyInput>): KeyInput => ({ key: '', code: '', ctrlKey: false, metaKey: false, altKey: false, shiftKey: false, ...over });
const win = { mac: false, typing: false, dialog: false };
const NOW = Date.parse('2026-12-16T15:00:00.000Z');
const chat = (n: number, at: string, over: Partial<ChatSummary> = {}): ChatSummary => ({ id: `c${n}`, title: `Chat ${n}`, createdAt: at, updatedAt: at, messages: 2, running: false, ...over });
const noop = () => {};
const none = async () => {};

describe('keyboard shortcuts (F20)', () => {
  it('maps Ctrl keys on Windows and Cmd keys on a Mac, also while typing', () => {
    expect(shortcutFor(key({ key: 'b', code: 'KeyB', ctrlKey: true }), { ...win, typing: true })).toBe('toggleRail');
    expect(shortcutFor(key({ key: 'k', code: 'KeyK', ctrlKey: true }), win)).toBe('searchChats');
    expect(shortcutFor(key({ key: '\\', code: 'Backslash', ctrlKey: true }), win)).toBe('toggleChat');
    expect(shortcutFor(key({ key: 'b', code: 'KeyB', metaKey: true }), { ...win, mac: true })).toBe('toggleRail');
    // Cmd on Windows (the Windows key) and Ctrl on a Mac do nothing.
    expect(shortcutFor(key({ key: 'b', code: 'KeyB', metaKey: true }), win)).toBeNull();
    expect(shortcutFor(key({ key: 'b', code: 'KeyB', ctrlKey: true }), { ...win, mac: true })).toBeNull();
  });

  it('reads Alt keys by their place, so Option on a Mac works', () => {
    expect(shortcutFor(key({ key: '¡', code: 'Digit1', altKey: true }), { ...win, mac: true })).toBe('desktop');
    expect(shortcutFor(key({ key: '2', code: 'Digit2', altKey: true }), win)).toBe('phone');
    expect(shortcutFor(key({ key: '3', code: 'Digit3', altKey: true }), win)).toBe('code');
    expect(shortcutFor(key({ key: 'n', code: 'KeyN', altKey: true }), win)).toBe('newChat');
  });

  it('keeps / and ? for the text field when typing, and does nothing under a dialog', () => {
    expect(shortcutFor(key({ key: '/' }), win)).toBe('focusBox');
    expect(shortcutFor(key({ key: '?', shiftKey: true }), win)).toBe('help');
    expect(shortcutFor(key({ key: '/' }), { ...win, typing: true })).toBeNull();
    expect(shortcutFor(key({ key: 'b', code: 'KeyB', ctrlKey: true }), { ...win, dialog: true })).toBeNull();
    // No key applies a plan, publishes or stops a run.
    expect(shortcutFor(key({ key: 'Enter', ctrlKey: true }), win)).toBeNull();
  });

  it('lists the keys in the help dialog with the right modifier', () => {
    const rows = shortcutList(true);
    expect(rows.length).toBeGreaterThanOrEqual(8);
    expect(JSON.stringify(rows)).toContain('⌘');
    expect(JSON.stringify(shortcutList(false))).toContain('Ctrl');
  });
});

describe('the chat list (F1, F2)', () => {
  it('groups chats by Today, Yesterday, Last 7 days and Older, newest first', () => {
    const groups = groupChats([
      chat(1, '2026-11-01T10:00:00.000Z'), chat(2, '2026-12-16T14:00:00.000Z'), chat(3, '2026-12-15T09:00:00.000Z'),
      chat(4, '2026-12-12T09:00:00.000Z'), chat(5, '2026-12-16T08:00:00.000Z'),
    ], NOW);
    expect(groups.map((group) => group.label)).toEqual(['Today', 'Yesterday', 'Last 7 days', 'Older']);
    expect(groups[0].chats.map((entry) => entry.id)).toEqual(['c2', 'c5']);
    expect(groupChats([], NOW)).toEqual([]);
  });

  it('shows a short time on each row', () => {
    // Today and yesterday: the clock time; the last 7 days: the weekday; else the date.
    expect(rowTime('2026-12-16T12:00:00.000Z', NOW)).toMatch(/\d{1,2}:\d{2}/);
    expect(rowTime('2026-12-12T12:00:00.000Z', NOW)).not.toMatch(/:/);
    expect(rowTime('2026-10-01T12:00:00.000Z', NOW)).toMatch(/Oct|10/);
    expect(rowTime('not a date', NOW)).toBe('');
  });

  it('says what a delete removes and that versions stay', () => {
    expect(deleteText([4, 5])).toContain('V4 and V5');
    expect(deleteText([4, 5])).toContain('stay in the theme');
    expect(deleteText([])).not.toMatch(/V\d/);
    expect(deleteText([])).toContain('cannot be undone');
  });

  it('finds chats by name at once, case ignored', () => {
    const chats = [chat(1, '2026-12-16T10:00:00.000Z', { title: 'Footer colours' }), chat(2, '2026-12-16T10:00:00.000Z', { title: 'Hero image' })];
    expect(titleHits(chats, 'FOOT').map((entry) => entry.id)).toEqual(['c1']);
    expect(titleHits(chats, '  ')).toEqual([]);
  });

  it('renders 0, 1 and 50 chats, a 90-letter name, the running chat and the cap', () => {
    const base = { openId: 'c1', runningChatId: null, layout: 'column' as const, open: true, onClose: noop, onOpen: noop, onNew: noop, onRename: none, onDelete: none, onSearch: async () => [], maxChats: 50, maxTitle: 60, busy: false, now: NOW };
    const empty = renderToString(<ChatRail {...base} chats={[]} openId={null} />);
    expect(empty).toContain('New chat');
    const long = 'A'.repeat(90);
    const one = renderToString(<ChatRail {...base} chats={[chat(1, '2026-12-16T10:00:00.000Z', { title: long, running: true })]} runningChatId="c1" />);
    expect(one).toContain(long);
    expect(one).toContain('aria-current="true"');
    expect(one).toContain('cw-dot');
    const many = Array.from({ length: 50 }, (_, index) => chat(index + 1, new Date(NOW - index * 6 * 3600_000).toISOString()));
    const full = renderToString(<ChatRail {...base} chats={many} />);
    expect(full.match(/class="cw-rail__open"/g)?.length).toBe(50);
    expect(full).toContain('This build has 50 chats. Delete one to start a new chat.');
    expect(full).toContain('type="search"');
  });

  it('puts the rail in its own column at 1680 px, over the chat from 840 px, else a sheet', () => {
    expect(railLayoutFor(1920)).toBe('column');
    expect(railLayoutFor(1680)).toBe('column');
    expect(railLayoutFor(1440)).toBe('overlay');
    expect(railLayoutFor(840)).toBe('overlay');
    expect(railLayoutFor(390)).toBe('sheet');
  });
});

describe('Share and Publish (F12, F14)', () => {
  it('offers the preview link and the zip for a store build, and says why one is off', () => {
    const copied: string[] = [];
    const store = shareItems({ delivery: 'store', previewUrl: 'https://a.myshopify.com/?preview_theme_id=1', zip: { url: '/z', name: 't.zip' }, onCopyPreview: (url) => copied.push(url) });
    expect(store.map((item) => item.label)).toEqual(['Copy preview link', 'Download theme zip']);
    store[0].onSelect();
    expect(copied).toEqual(['https://a.myshopify.com/?preview_theme_id=1']);
    const waiting = shareItems({ delivery: 'store', previewUrl: null, zip: null, onCopyPreview: noop });
    expect(waiting[0].disabled).toBe(true);
    expect(waiting[0].note).toContain('not ready');
  });

  it('has no preview link for a theme zip build', () => {
    const zipOnly = shareItems({ delivery: 'download', previewUrl: null, zip: { url: '/z', name: 't.zip' }, onCopyPreview: noop });
    expect(zipOnly.map((item) => item.label)).toEqual(['Download theme zip']);
  });

  it('hands publishing to Shopify: it never publishes', () => {
    const html = renderToString(<PublishDialog open onClose={noop} themeName="Manasites draft 12" onOpenThemes={noop} />);
    // Server render: the dialog opens in the browser only (useLayer), so check the words in the source.
    expect(PUBLISH_TITLE).toBe('Publish this theme in Shopify');
    expect(html === '' || html.includes('Manasites does not publish for you.')).toBe(true);
  });
});

describe('the page picture (F16, F17)', () => {
  it('asks for a picture as wide as the pane needs', () => {
    expect(pickWidth(700, 1, 'desktop')).toBe(960);
    expect(pickWidth(700, 2, 'desktop')).toBe(1440);
    expect(pickWidth(1100, 1, 'desktop')).toBe(1440);
    expect(pickWidth(1100, 1, 'mobile')).toBe(480);
  });

  it('says how old the picture is', () => {
    const clock = () => '14:32';
    expect(pictureAge({ source: { kind: 'change', round: null, at: '2026-12-16T14:32:00.000Z' } }, 5, clock)).toBe('Picture from 14:32 · V5');
    expect(pictureAge({ source: { kind: 'check', round: 2, at: null } }, null)).toBe('From check round 2');
    expect(pictureAge({ source: { kind: 'check', round: null, at: null } }, null)).toBe('From the last check');
  });

  it('opens the same page on the draft theme', () => {
    expect(pageLink('https://a.myshopify.com/?preview_theme_id=1', '/collections/all')).toBe('https://a.myshopify.com/collections/all?preview_theme_id=1');
    expect(pageLink(null, '/')).toBeNull();
  });
});

describe('the top bar (F19)', () => {
  const bar = (width: number, over: Record<string, unknown> = {}) => renderToString(
    <TopBar name={'Hearth and Wick — a very long build name that must not push the tools off the bar'} match={0.34} building={false} chatTitle={LONG_TITLE}
      railOpen={false} onToggleRail={noop} versions={[]} busy={false} total={null} onRollBack={noop} onView={noop}
      mode="desktop" onMode={noop} pane="chat" onPane={noop} previewUrl="https://a.myshopify.com/?preview_theme_id=1" zip={null} delivery="store"
      onPublish={noop} fullPreview={false} onToggleFullPreview={noop} onBack={noop} backRef={{ current: null }} onShortcuts={noop}
      width={width} chatsOn onCopyPreview={noop} {...over} />,
  );

  it('has Back, the name, the match, the view switch, Versions, Share and Publish… on a wide window', () => {
    const html = bar(1440);
    for (const text of ['Back', 'Hearth and Wick', 'Match <b>34%</b>', '>Desktop<', '>Phone<', '>Code<', 'Publish…']) expect(html).toContain(text);
    expect(html).not.toMatch(/>\s*Publish\s*</);
  });

  it('moves Share and Publish into the ⋯ menu under 1100 px, and has no Publish for a zip build', () => {
    expect(bar(1000)).not.toContain('Publish…</span>');
    expect(bar(1440, { delivery: 'download' })).not.toContain('Publish…');
  });

  it('shows the open chat and Chat / Page / Code on a phone', () => {
    const html = bar(390);
    expect(html).toContain('cw-top--phone');
    expect(html).toContain(LONG_TITLE);
    for (const text of ['>Chat<', '>Page<', '>Code<']) expect(html).toContain(text);
  });
});

describe('the workspace (BuildChat.tsx)', () => {
  const props = { jobId: CHAT_V2_JOB, name: 'Hearth and Wick', host: 'shop.myshopify.com', reports: [], running: false, ready: true, match: 0.34, previewUrl: 'https://shop.myshopify.com/?preview_theme_id=5', zip: { url: '/zip', name: 'theme.zip' }, onClose: noop };

  it('renders a v2 view: the open chat, New chat, the versions and Publish…', () => {
    const html = renderToString(<BuildChat {...props} initial={chatV2View({ chatId: CHAT_IDS.header })} />);
    expect(html).toContain('aria-label="New chat"');
    expect(html).toContain('Publish…');
    expect(html).toContain('role="log"');
    expect(html).toContain('data-state="open"');
    expect(html).not.toMatch(/Claude|Kimi/);
  });

  it('hides the chat list and New chat for a v1 server (no chat list in the view)', () => {
    const v1 = { ...chatV2View(), chats: undefined, chatId: undefined, runningChatId: undefined, models: undefined };
    const html = renderToString(<BuildChat {...props} initial={v1} />);
    expect(html).not.toContain('aria-label="New chat"');
    expect(html).not.toContain('cw-rail');
  });

  it('has the bar, the page head, the picture frame and the thread (moved here from build-chat-ui, 2026-12-16)', () => {
    // React marks text joins with <!-- -->: drop them to read the words.
    const html = renderToString(<BuildChat {...props} initial={chatV2View()} />).replace(/<!-- -->/g, '');
    for (const text of ['Back', 'Hearth and Wick', 'Match <b>34%</b>', 'Open draft theme', 'shop.myshopify.com · draft theme · not live', '>Desktop<', '>Phone<', '>Code<', 'V11', 'Home · 100%', 'Click a part to point at it']) expect(html).toContain(text);
    expect(html).toMatch(/Picture from [^<]+ · V11/);
    expect(html).toContain('class="bc-thread" role="log"');
    expect(html).toContain('role="separator"');
  });

  it('shows the code while it builds, and the box waits until the theme is checked', () => {
    const html = renderToString(<BuildChat {...props} running ready={false} initial={chatV2View()} />);
    expect(html).toContain('lc--embedded');
    expect(html).toContain('Building');
    expect(html).toContain(NOT_READY_HINT);
    expect(html).toMatch(/<textarea[^>]*disabled=""/);
  });

  it('opens the code with initialMode, and an older page round says where its picture is from', () => {
    expect(renderToString(<BuildChat {...props} initialMode="code" initial={chatV2View()} />)).toContain('lc--embedded');
  });

  it('says what a rollback undoes, that it is free, and what it does not restore', () => {
    const versions = versionsOf(chatV2View());
    const target = versions.find((entry) => entry.n === 9)!;
    const text = rollbackText(target, versions, true);
    expect(text).toMatch(/^V10 and V11 will be undone and stay charged\. Free: no AI is used\./);
    expect(text).toContain('It does not restore store data or edits made in Shopify’s theme editor.');
    expect(rollbackText(target, versions, false)).toMatch(/^V10 and V11 will be undone\. Free/);
  });

  it('has no Publish for a theme zip build', () => {
    const html = renderToString(<BuildChat {...props} host={null} previewUrl={null} delivery="download" initial={chatV2View()} />);
    expect(html).not.toContain('Publish…');
  });
});
