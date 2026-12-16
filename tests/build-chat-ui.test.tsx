// The build chat's thread and composer (chat/Thread.tsx, chat/Composer.tsx, chat workspace v2) render
// every card state without a crash (server render; no browser needed). The shell around them (top bar,
// page view, chat list) has its own tests.
import { createRef } from 'react';
import { renderToString } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { Composer } from '../src/factory/chat/Composer';
import type { ComposerProps, Pricing, ThreadProps } from '../src/factory/chat/contract';
import { Thread } from '../src/factory/chat/Thread';
import { versionsOf } from '../src/factory/chat/versions';
import type { ChatView } from '../src/factory/chatTypes';
import { CHAT_V2_MODELS } from './fixtures/chat-v2';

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

const noop = () => {};
/** The shell's money (BuildChat computes the same from view.pricing). */
const pricingOf = (chat: ChatView): Pricing => ({
  costWord: chat.pricing.credits ? 'Cost' : 'AI cost',
  cost: (ai) => (chat.pricing.credits ? Math.round(ai * chat.pricing.markup * 100) / 100 : ai),
  spentOf: (run) => (chat.pricing.credits ? run.chargedUsd : run.aiUsd),
  credits: chat.pricing.credits,
  owner: chat.pricing.owner,
});
const clean = (html: string) => html.replace(/<!-- -->/g, '');
const thread = (chat: ChatView, extra: Partial<ThreadProps> = {}) => clean(renderToString(
  <div className="bc-thread">
    <Thread
      jobId="j1" app="web" view={chat} versions={versionsOf(chat)} busy={Boolean(chat.running)} acting={null} shown={null} pricing={pricingOf(chat)}
      zip={{ url: '/zip', name: 'theme.zip' }} differences={[]} locked={false} editing={null}
      onApply={noop} onCancel={noop} onRevise={noop} onUndo={noop} onRollBack={noop} onUndoRollback={noop} onView={noop} onCode={noop}
      onSuggest={noop} onEdit={noop} onEditSend={noop} onEditCancel={noop} onRetry={noop} onFeedback={async () => {}} onOpenChat={noop}
      {...extra}
    />
  </div>,
));
const composer = (extra: Partial<ComposerProps> = {}) => clean(renderToString(
  <Composer
    jobId="j1" chatId="k1" app="web" text="" onText={noop} part={null} pageName="Home" phone={false} onClearPart={noop}
    pictures={[]} setPictures={noop} maxPictures={4} maxPictureBytes={2 * 1024 * 1024}
    model="sonnet" models={CHAT_V2_MODELS} onModel={noop} pricing={pricingOf(view)} notice={null} locked={false} canSend={false} sending={false}
    hint="A plan costs at most $0.75." onSend={noop} stoppable={false} stopping={false} onStop={noop} busyElsewhere={null} onOpenChat={noop}
    editNote={null} onRollBack={noop} onDismissEditNote={noop} onEditLast={noop} differences={[]} onPickDifference={noop} onPoint={noop}
    box={createRef<HTMLTextAreaElement>()} dropZone={createRef<HTMLElement>()}
    {...extra}
  />,
));

describe('build chat: thread and composer', () => {
  it('renders every card state: plan applying, version with its check, question, undo, demo note', () => {
    const applying: ChatView = { ...view, proposals: { ...view.proposals, p2: { ...view.proposals.p2, status: 'applying' } } };
    const html = thread(applying);
    for (const text of ['Theme files', 'View code', 'Download zip', 'V1', 'As built', 'V2', 'Current', 'Smaller heading', 'See the code',
      'Plan applied → V2', 'Match 75% → 100%', '3 of 4 parts, words 91% → 4 of 4 parts, words 93%',
      'Applying · changing the planned files', 'Read sections/en-grid.liquid', 'assets/en-grid.css', 'used on every page',
      'Question', 'Answer in the box below.', 'Undone. The file is back as before this change.', 'did not reach the draft theme', 'Demo:', 'AI engine']) expect(html).toContain(text);
    // Undo is on the current version only, and off while a run is going.
    expect(html).toMatch(/<button[^>]*disabled=""[^>]*><svg[^>]*>.*?<\/svg>Undo<small>Free<\/small>/);
    expect(html).not.toContain('Roll back to V1');
  });

  it('a plan waiting for Apply shows the cost in credits and the buttons', () => {
    const html = thread({ ...view, running: null });
    expect(html).toContain('Plan · nothing changed yet');
    expect(html).toContain('<span>Apply cost about <b>$0.36</b></span>\u00a0· <span>at most <b>$3.00</b></span>');
    for (const text of ['Apply change', 'Change the plan', 'Cancel']) expect(html).toContain(text);
    expect(html).toMatch(/<button type="button" class="bc-btn"><svg[^>]*>.*?<\/svg>Undo<small>Free<\/small>/);
  });

  it('an empty chat shows the start rows and V1 as the current version', () => {
    const html = thread({ ...view, running: null, messages: [], proposals: {}, changes: {} });
    expect(html).toContain('What do you want to change?');
    expect(html).toContain('You see a plan and its cost before anything changes.');
    expect(html).toContain('Make the header stay at the top on phones');
    expect(html).toContain('Paste a screenshot and say what is wrong.');
    expect(html).toMatch(/V1.*As built.*Current/);
  });

  it('desktop app: no credits, the AI cost only', () => {
    const desktop: ChatView = { ...view, running: null, pricing: { markup: 1, owner: false, credits: false } };
    const html = thread(desktop, { app: 'desktop', pricing: pricingOf(desktop) });
    expect(html).toContain('<span>Apply AI cost about <b>$0.12</b></span>\u00a0· <span>at most <b>$1.00</b></span>');
    expect(html).not.toMatch(/credit/i);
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
    const html = thread(many);
    expect(html).toContain('Roll back to V3');
    expect(html).not.toContain('Roll back to V2');
    expect(html).toContain('The build changed these files later.');
    expect(html).toContain('Undo rollback');
    expect(html).toContain('Rolled back to V3. V4 and V5 are undone and stay in the chat.');
    // A record with no text gets its line from the versions.
    expect(html).toContain('Rolled back to V4. V5 is undone.');
    // Only the newest record can be taken back; a single undo would say "Redo V5".
    expect(html).not.toContain('Redo V5');
    expect(thread({ ...many, versions: { ...many.versions!, undoRollback: 'r0' } })).toContain('Redo V5');
    // A rollback that uploads now: its record is not in the changes yet, so the thread shows a working row.
    expect(thread({ ...many, running: { kind: 'undo', id: 'r9', runId: null, startedAt: '2026-12-07T10:07:00.000Z', activity: [] } })).toContain('Putting the files back');
    expect(html).toMatch(/V5.*Change 5.*Undone/);
    // The waived failed apply: one red note, "Not applied", the files put back once, not charged.
    expect(html).toContain('Not applied. Could not apply. The files were put back.');
    expect(html).toContain('Not charged');
  });

  it('a very long request stays whole in the markup, with "Show all"', () => {
    const long = 'Make the heading '.repeat(60).trim();
    const html = thread({ ...view, running: null, messages: [{ id: 'x', at, role: 'user', text: long, request }] });
    expect(html).toContain(long);
    expect(html).toContain('bc-bubble is-clamped');
    expect(html).toContain('Show all');
  });

  it('the composer: picture chips, the page chip, Plan it or Stop, the model, the + menu button', () => {
    const idle = composer({ text: 'Make it bigger', canSend: true });
    expect(idle).toContain('aria-label="Plan it"');
    expect(idle).toContain('type="submit"');
    expect(idle).toContain('aria-label="Add a picture or a part of the page"');
    expect(idle).toContain('Model: Balanced. Change the model');
    expect(idle).toContain('Ask for a change, or paste a screenshot…');
    expect(idle).toMatch(/<textarea[^>]*maxLength="2000"/);
    expect(idle).not.toContain('aria-label="Stop"');
    const running = composer({ stoppable: true });
    expect(running).toContain('aria-label="Stop"');
    expect(running).not.toContain('aria-label="Plan it"');
    const chips = composer({ pictures: [
      { key: 'a', name: null, thumb: 'data:image/png;base64,AA', status: 'uploading', progress: 0.4, attachment: null, error: null },
      { key: 'b', name: 'footer.png', thumb: 'data:image/png;base64,AA', status: 'failed', progress: 0, attachment: null, error: 'This server cannot take pictures yet.' },
    ] });
    expect(chips).toContain('bc-pic is-uploading');
    expect(chips).toContain('bc-pic is-failed');
    expect(chips).toContain('This server cannot take pictures yet.');
    // A failed or uploading picture keeps Send off.
    expect(chips).toMatch(/<button[^>]*type="submit"[^>]*disabled=""|<button[^>]*disabled=""[^>]*type="submit"/);
  });

  it('the composer while another chat runs, and with an edit note', () => {
    const elsewhere = composer({ locked: true, busyElsewhere: { chatId: 'k3', title: 'Footer colours' } });
    expect(elsewhere).toContain('The AI engine is working in “<b title="Footer colours">Footer colours</b>”.');
    expect(elsewhere).toContain('Open that chat');
    expect(elsewhere).toMatch(/<textarea[^>]*disabled=""/);
    const note = composer({ editNote: { text: 'This request already made V11. Your edit is sent as a new request.', rollBack: versionsOf(view)[0] } });
    expect(note).toContain('This request already made V11.');
    expect(note).toContain('Roll back to V1<small>Free</small>');
  });

  it('says AI engine, never a vendor name, and has no publish button', () => {
    const html = thread(view) + composer();
    expect(html).not.toMatch(/Claude|Kimi/);
    expect(html).not.toMatch(/>Publish</);
    expect(html).toContain('AI engine');
  });
});
