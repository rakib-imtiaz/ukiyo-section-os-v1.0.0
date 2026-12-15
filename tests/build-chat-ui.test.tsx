// The Live code workspace with the build chat (BuildChat.tsx, 2026-12-16) renders every card state
// without a crash (server render; no browser needed).
import { renderToString } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { BuildChat, NOT_READY_HINT, rollbackText } from '../src/factory/BuildChat';
import { versionsOf } from '../src/factory/chat/versions';
import type { ChatView } from '../src/factory/chatTypes';

const at = '2026-12-07T10:00:00.000Z';
const request = { text: 'Make the heading smaller on phones', page: '/', pageName: 'Home', part: { label: 'Hero', sectionId: 'template--1__hero', file: 'sections/en-hero.liquid' } };
const base = { createdAt: at, expiresAt: '2026-12-08T10:00:00.000Z', request, question: null, warnings: [], estimate: { aiUsd: 0.12, maxAiUsd: 1 }, planCost: { aiUsd: 0.03, chargedUsd: 0.09, owner: false }, error: null, changeId: null };
const view: ChatView = {
  messages: [
    { id: 'm1', at, role: 'user', text: request.text, request, proposalId: 'p1' },
    { id: 'm2', at, role: 'ai', text: 'Here is the plan.', proposalId: 'p1' },
    { id: 'm3', at, role: 'ai', text: 'The heading is smaller on phones.', proposalId: 'p1', changeId: 'c1' },
    { id: 'm4', at, role: 'user', text: 'And show 3 products per row', request: { ...request, part: null }, proposalId: 'p2' },
    { id: 'm5', at, role: 'ai', text: 'Plan for the grid.', proposalId: 'p2' },
    { id: 'm6', at, role: 'ai', text: 'Undone. The file is back as before this change.', changeId: 'c2' },
    { id: 'm7', at, role: 'user', text: 'Which page?', request: { ...request, part: null }, proposalId: 'p3' },
    { id: 'm8', at, role: 'ai', text: 'Which page do you mean?', proposalId: 'p3' },
  ],
  proposals: {
    p1: { ...base, id: 'p1', status: 'applied', summary: 'Smaller heading', steps: ['Heading 48 px → 36 px on phones'], files: [{ path: 'sections/en-hero.liquid', action: 'change', why: 'the heading' }], changeId: 'c1' },
    p2: { ...base, id: 'p2', status: 'proposed', summary: 'Grid', steps: ['3 per row on desktop', 'Names 22 px'], files: [{ path: 'sections/en-grid.liquid', action: 'change', why: '' }, { path: 'assets/en-grid.css', action: 'create', why: '' }], warnings: ['assets/en-grid.css is used on every page.'] },
    p3: { ...base, id: 'p3', status: 'question', summary: '', steps: [], files: [], question: 'Which page do you mean?' },
  },
  changes: {
    c1: { id: 'c1', proposalId: 'p1', undoOf: null, at, status: 'applied', files: [{ path: 'sections/en-hero.liquid', action: 'changed' }], upload: { sent: ['sections/en-hero.liquid'], failed: [{ key: 'x', error: 'y' }], note: null }, check: { status: 'done', tag: 'chat-abcd', route: '/', note: null, before: { matched: 3, total: 4, textScore: 0.91 }, after: { matched: 4, total: 4, textScore: 0.93 } }, cost: { aiUsd: 0.2, chargedUsd: 0.6, owner: false }, reply: 'Done' },
    c2: { id: 'c2', proposalId: null, undoOf: 'c0', at, status: 'undo', files: [{ path: 'sections/en-footer.liquid', action: 'changed' }], upload: { sent: [], failed: [], note: 'Demo: not uploaded.' }, check: { status: 'skipped', tag: null, route: '/', note: 'Demo: the page is not checked.', before: null, after: null }, cost: null, reply: null },
  },
  running: { kind: 'apply', id: 'p2', runId: 'p2-apply', startedAt: at, activity: ['Read sections/en-grid.liquid'] },
  blocked: null,
  pages: [{ route: '/', name: 'Home', template: 'index', shots: { desktop: 'factory/2/_home/shopify-desktop.png', mobile: null }, layout: { desktop: { width: 1440, height: 2000, sections: [{ id: 'template--1__hero', top: 0, height: 700, label: 'Hero', file: 'sections/en-hero.liquid' }] }, mobile: null }, match: { matched: 3, total: 4, textScore: 0.91 }, source: { kind: 'check', round: 2, at: null } }],
  pricing: { markup: 3, owner: false, credits: true },
  demo: true,
  limits: { planAiUsd: 0.25, applyAiUsd: 1, maxFiles: 6 },
};

const props = { jobId: 'j1', name: 'Hearth and Wick', host: 'shop.myshopify.com', reports: [], running: false, ready: true, match: 0.34, previewUrl: 'https://shop.myshopify.com/?preview_theme_id=5', zip: { url: '/zip', name: 'theme.zip' }, onClose: () => {} };
const render = (initial: ChatView, extra: Partial<Omit<typeof props, 'host'>> & { host?: string | null; initialMode?: 'desktop' | 'mobile' | 'code' } = {}) => renderToString(<BuildChat {...props} {...extra} initial={initial} />).replace(/<!-- -->/g, '');

describe('Live code workspace with the build chat', () => {
  it('renders the bar, the thread, every card state, the composer and the page view', () => {
    const applying: ChatView = { ...view, proposals: { ...view.proposals, p2: { ...view.proposals.p2, status: 'applying' } } };
    const html = render(applying);
    for (const text of ['Back', 'Hearth and Wick', 'Match <b>34%</b>', 'Open draft theme', 'Download theme zip', 'Home · Hero', '3 of 4 parts, words 91%', '4 of 4 parts, words 93%', 'See the code',
      'Applying', 'Read sections/en-grid.liquid', 'assets/en-grid.css (new)', 'used on every page', 'Question', 'Undone', 'did not reach the draft theme', 'Demo:', 'aria-label="Plan it"',
      'A plan costs at most $0.75', 'shop.myshopify.com · draft theme · not live', 'From check round 2', 'Desktop', 'Phone', 'Code',
      'V1', 'As built', 'V2', 'Current', 'Smaller heading', 'Theme files', 'role="log"']) expect(html).toContain(text);
    // Undo is on the current version only, and off while a run is going.
    expect(html).toMatch(/<button[^>]*disabled=""[^>]*><svg[^>]*>.*?<\/svg>Undo<small>Free<\/small>/);
    expect(html).not.toContain('Roll back to V1');
  });

  it('a plan waiting for Apply shows the cost in credits', () => {
    const idle: ChatView = { ...view, running: null };
    const html = render(idle, { host: null });
    expect(html).toContain('Plan · nothing changed yet');
    expect(html).toContain('about <b>$0.36</b> · at most <b>$3.00</b>');
    expect(html).toContain('Apply change');
    expect(html).toContain('draft theme · not live');
    expect(html).toMatch(/<button type="button" class="bc-btn"><svg[^>]*>.*?<\/svg>Undo<small>Free<\/small>/);
  });

  it('before the theme is checked: the code shows and the message box waits', () => {
    const html = render({ ...view, running: null, messages: [], proposals: {}, changes: {} }, { ready: false, running: true });
    expect(html).toContain(NOT_READY_HINT);
    expect(html).toMatch(/<textarea[^>]*disabled=""/);
    expect(html).toContain('lc--embedded');
    expect(html).toContain('Building');
    // Empty chat: the intro and V1 as the current version.
    expect(html).toContain('Ask for a change to this theme.');
    expect(html).toMatch(/As built.*V1.*Current/);
  });

  it('desktop app: no credits, the AI cost only', () => {
    const desktop: ChatView = { ...view, running: null, pricing: { markup: 1, owner: false, credits: false } };
    const html = render(desktop);
    expect(html).toContain('AI cost');
    expect(html).toContain('A plan’s AI cost is at most $0.25');
    expect(html).not.toMatch(/credit/i);
    expect(html).toContain('about <b>$0.12</b> · at most <b>$1.00</b>');
  });

  it('versions: roll back, a lock, undo rollback, an undone version keeps its number, a waived apply', () => {
    const change = (id: string, n: number, status: 'applied' | 'reverted', minute: number) => ({ ...view.changes.c1, id, n, status, proposalId: null, reply: `Change ${n}`, at: `2026-12-07T10:${String(minute).padStart(2, '0')}:00.000Z`, upload: { sent: [], failed: [], note: null } });
    const many: ChatView = {
      ...view, running: null,
      messages: [
        { id: 'a2', at, role: 'ai', text: 'Two', changeId: 'v2' }, { id: 'a3', at, role: 'ai', text: 'Three', changeId: 'v3' },
        { id: 'a4', at, role: 'ai', text: 'Four', changeId: 'v4' }, { id: 'a5', at, role: 'ai', text: 'Five', changeId: 'v5' },
        { id: 'a6', at, role: 'ai', text: 'Rolled back to V3. V4 and V5 are undone and stay in the chat.', changeId: 'r1' },
        { id: 'a8', at, role: 'ai', text: '', changeId: 'r0' },
        { id: 'a7', at, role: 'ai', text: 'Could not apply.', proposalId: 'pf' },
      ],
      proposals: { pf: { ...base, id: 'pf', status: 'failed', summary: 'Footer', steps: [], files: [{ path: 'sections/footer.liquid', action: 'change', why: '' }], applyCost: { aiUsd: 0.3, chargedUsd: 0.9, owner: false }, waived: true } },
      changes: {
        v2: change('v2', 2, 'applied', 1), v3: change('v3', 3, 'applied', 2), v4: change('v4', 4, 'applied', 3), v5: change('v5', 5, 'reverted', 4),
        r0: { ...view.changes.c2, id: 'r0', undoOf: 'v5', undid: ['v5'], backTo: 'v4', at: '2026-12-07T10:05:00.000Z' },
        r1: { ...view.changes.c2, id: 'r1', undoOf: 'v5', undid: ['v5', 'v4'], backTo: 'v3', at: '2026-12-07T10:05:30.000Z' },
      },
      versions: { oldestTarget: 'v3', lockReason: 'The build changed these files later.', undoRollback: 'r1' },
    };
    const html = render(many);
    expect(html).toContain('Roll back to V3');
    expect(html).not.toContain('Roll back to V2');
    expect(html).toContain('The build changed these files later.');
    expect(html).toContain('Undo rollback');
    expect(html).toContain('Rolled back to V3. V4 and V5 are undone and stay in the chat.');
    // A record with no text gets its line from the versions.
    expect(html).toContain('Rolled back to V4. V5 is undone.');
    // Only the newest record can be taken back; a single undo would say "Redo V5".
    expect(html).not.toContain('Redo V5');
    expect(render({ ...many, versions: { ...many.versions!, undoRollback: 'r0' } })).toContain('Redo V5');
    // A rollback that uploads now: its record is not in the changes yet, so the thread shows a working row.
    expect(render({ ...many, running: { kind: 'undo', id: 'r9', runId: null, startedAt: '2026-12-07T10:07:00.000Z', activity: [] } })).toContain('Putting the files back');
    expect(html).toMatch(/Change 5.*V5.*Undone/);
    expect(html).toContain('Not charged');
    const versions = versionsOf(many);
    expect(rollbackText(versions.find((entry) => entry.n === 3)!, versions, true)).toBe('V4 will be undone and stays charged. Free: no AI is used. This puts back the theme files the chat changed. It does not restore store data or edits made in Shopify’s theme editor.');
  });

  it('a very long name and a very long message stay whole in the markup', () => {
    const name = 'A'.repeat(90);
    const long = 'Make the heading '.repeat(60);
    const html = render({ ...view, running: null, messages: [{ id: 'x', at, role: 'user', text: long, request }] }, { name });
    expect(html).toContain(`title="${name}"`);
    expect(html).toContain(long.trim());
  });

  it('says AI engine, never a vendor name, and has no publish button', () => {
    const html = render(view);
    expect(html).not.toMatch(/Claude|Kimi/);
    expect(html).not.toMatch(/>Publish</);
    expect(html).toContain('AI engine');
  });
});
