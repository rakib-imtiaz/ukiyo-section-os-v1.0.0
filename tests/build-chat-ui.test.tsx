// The "Chat" tab renders every card state without a crash (server render; no browser needed).
import { renderToString } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { BuildChat } from '../src/factory/BuildChat';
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
    c1: { id: 'c1', proposalId: 'p1', undoOf: null, at, status: 'applied', files: [{ path: 'sections/en-hero.liquid', action: 'changed' }], upload: { sent: ['sections/en-hero.liquid'], failed: [], note: null }, check: { status: 'done', tag: 'chat-abcd', route: '/', note: null, before: { matched: 3, total: 4, textScore: 0.91 }, after: { matched: 4, total: 4, textScore: 0.93 } }, cost: { aiUsd: 0.2, chargedUsd: 0.6, owner: false }, reply: 'Done' },
    c2: { id: 'c2', proposalId: null, undoOf: 'c0', at, status: 'undo', files: [{ path: 'sections/en-footer.liquid', action: 'changed' }], upload: { sent: [], failed: [{ key: 'x', error: 'y' }], note: 'Demo: not uploaded.' }, check: { status: 'skipped', tag: null, route: '/', note: 'Demo: the page is not checked.', before: null, after: null }, cost: null, reply: null },
  },
  running: { kind: 'apply', id: 'p2', runId: 'p2-apply', startedAt: at, activity: ['Read sections/en-grid.liquid'] },
  blocked: null,
  pages: [{ route: '/', name: 'Home', template: 'index', shots: { desktop: 'factory/2/_home/shopify-desktop.png', mobile: null }, layout: { desktop: { width: 1440, height: 2000, sections: [{ id: 'template--1__hero', top: 0, height: 700, label: 'Hero', file: 'sections/en-hero.liquid' }] }, mobile: null }, match: { matched: 3, total: 4, textScore: 0.91 }, source: { kind: 'check', round: 2, at: null } }],
  pricing: { markup: 3, owner: false, credits: true },
  demo: true,
  limits: { planAiUsd: 0.25, applyAiUsd: 1, maxFiles: 6 },
};

describe('Chat tab', () => {
  it('renders the thread, every card state, the composer and the page view', () => {
    const applying: ChatView = { ...view, proposals: { ...view.proposals, p2: { ...view.proposals.p2, status: 'applying' } } };
    const html = renderToString(<BuildChat jobId="j1" host="shop.myshopify.com" reports={[]} onSeeCode={() => {}} initial={applying} />).replace(/<!-- -->/g, "");
    for (const text of ['Ask for a change', 'Home · Hero', 'Changed and checked', '3 of 4 parts, words 91%', '4 of 4 parts, words 93%', 'Undo', 'See the code',
      'Applying', 'Read sections/en-grid.liquid', 'assets/en-grid.css (new)', 'used on every page', 'Question', 'Undone', 'did not reach the draft theme', 'Demo:', 'Plan it',
      'A plan costs at most $0.75', 'shop.myshopify.com · draft theme', 'From check round 2', 'Desktop', 'Phone']) expect(html).toContain(text);
    // Undo is offered on the newest applied change only, and not while a run is going.
    expect(html.match(/Undoing…|>Undo</g)).toBeNull();
  });

  it('a plan waiting for Apply shows the cost in credits', () => {
    const idle: ChatView = { ...view, running: null };
    const html = renderToString(<BuildChat jobId="j1" host={null} reports={[]} onSeeCode={() => {}} initial={idle} />).replace(/<!-- -->/g, "");
    expect(html).toContain('Plan · nothing changed yet');
    expect(html).toContain('about <b>$0.36</b> · at most <b>$3.00</b>');
    expect(html).toContain('Apply change');
    expect(html).toMatch(/<svg[^>]*>.*?<\/svg>Undo</);
  });
});
