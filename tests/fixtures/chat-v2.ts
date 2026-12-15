// Chat workspace v2 fixture (step 0, 2026-12-16): one build with 3 chats, pictures, every plan status,
// 12 versions (V1 as built + V2–V12), a rollback, an undo, a stopped plan run and a waived apply.
// Frozen after step 0: a change goes through the coordinator.
//
//   chatV2State()        the server's state file after the move to v2 (ChatStateV2), a fresh copy each call
//   chatV2View(options)  what GET /jobs/:id/chat?chat=<id> answers for one chat (the browser's ChatView)
//   viewOf(state, …)     the same, for a state a test changed
//
// Chats: k1 "Chat 1" (the moved v1 thread: V2–V6, a rollback to V4, a cancelled, an expired and a failed
// plan), k2 (auto title, Fastest: V7–V8, a question, a replaced plan, an edited request, thumbs down, a
// failed apply that was not charged), k3 (a 60-character title, Best quality, the open chat: a free
// quick answer, a stopped plan run, V9–V12, an undo of V12, and the open plan: a second try of a request
// with 2 pictures). Current version: V11. Variants: run 'plan' (a plan runs in k3) and run 'apply' (the
// open plan applies). `planning` and `applying` appear only in those variants. One liberty for coverage:
// the k2 question stays 'question' (a real server marks it 'superseded' when a newer request comes).
import type { ChangedFile, ChatChange as StoredChange, ChatMessage as StoredMessage, ChatMeta, ChatProposal as StoredProposal, ChatRequest as StoredRequest, ChatStateV2, StoredAttachment } from '../../server/factory/chat';
import type { ChatModel, ChatModelOption, ChatPageView, ChatSummary, ChatView, RunCost } from '../../src/factory/chatTypes';

export const CHAT_V2_JOB = 'job-chat-v2';
export const CHAT_IDS = { first: 'k1', header: 'k2', footer: 'k3' } as const;
export const CHAT_V2_IDS = {
  openPlan: 'p-k3-open', retriedPlan: 'p-k3-try1', stoppedPlan: 'p-k3-stop', waivedPlan: 'p-k2-waived', questionPlan: 'p-k2-q',
  replacedPlan: 'p-k2-sup', cancelledPlan: 'p-k1-cancel', expiredPlan: 'p-k1-expired', failedPlan: 'p-k1-fail',
  rollback: 'r1', undo: 'u1', currentVersion: 'c11', unsentPicture: 'a4', freeAnswer: 'm-k3-hi-ai', editedRequest: 'm-k2-1',
  runningPlan: 'p-k3-run',
} as const;
/** A title of exactly 60 characters (the limit). */
export const LONG_TITLE = 'Footer, colours and the product grid for the big spring sale';
/** A version name of about 120 characters (cut to one line in the version card). */
export const LONG_SUMMARY = 'Product grid shows three cards per row on desktop and two on phones, with the price under the name and a quick add button';

/** The three models and their caps in AI dollars (plan F6 and F5). */
export const CHAT_V2_MODELS: ChatModelOption[] = [
  { id: 'haiku', planAiUsd: 0.05, applyAiUsd: 0.25, pictureAiUsd: 0.005 },
  { id: 'sonnet', planAiUsd: 0.25, applyAiUsd: 1, pictureAiUsd: 0.03 },
  { id: 'opus', planAiUsd: 0.5, applyAiUsd: 2, pictureAiUsd: 0.06 },
];
export const CHAT_V2_LIMITS: ChatView['limits'] = { planAiUsd: 0.25, applyAiUsd: 1, maxFiles: 6, pictures: 4, pictureBytes: 2 * 1024 * 1024, pictureSide: 4096, chatPictures: 40, chats: 50, title: 60 };

const T0 = Date.parse('2026-12-10T09:00:00.000Z');
/** A time `minutes` after 2026-12-10 09:00 UTC. */
const at = (minutes: number) => new Date(T0 + minutes * 60_000).toISOString();
/** A web run: the credits charged are the AI cost × 3 (owner false). */
const cost = (aiUsd: number): RunCost => ({ aiUsd, chargedUsd: Math.round(aiUsd * 3 * 100) / 100, owner: false });
const SHA = (seed: string) => seed.repeat(64).slice(0, 64);

const req = (text: string, extra: Partial<StoredRequest> = {}): StoredRequest => ({ text, page: '/', pageName: 'Home', part: null, screen: 'desktop', ...extra });
const HERO = { label: 'Hero', sectionId: 'template--1__hero', file: 'sections/hero.liquid' };
const HEADER = { label: 'Header', sectionId: 'sections--1__header', file: 'sections/header.liquid' };
const FOOTER = { label: 'Footer', sectionId: 'sections--1__footer', file: 'sections/footer.liquid' };
const GRID = { label: 'Featured collection', sectionId: 'template--1__featured', file: 'sections/featured-collection.liquid' };

function plan(id: string, chatId: string, status: StoredProposal['status'], request: StoredRequest, minutes: number, extra: Partial<StoredProposal> = {}): StoredProposal {
  return {
    id, status, createdAt: at(minutes), expiresAt: at(minutes + 24 * 60), request,
    summary: '', steps: [], files: [], question: null, warnings: [], hashes: {},
    estimate: { aiUsd: 0.18, maxAiUsd: 1 }, planCost: cost(0.04), error: null, changeId: null, holds: [],
    chatId, model: request.model ?? 'sonnet', ...extra,
  };
}

function version(n: number, chatId: string, proposalId: string, minutes: number, files: string[], match: [number, number], model: ChatModel, aiUsd: number, reply: string): StoredChange {
  const changed: ChangedFile[] = files.map((file, index) => ({ path: file, action: 'changed', beforeSha: SHA(String((n + index) % 10)), afterSha: SHA(String((n + index + 1) % 10)) }));
  return {
    id: `c${n}`, proposalId, undoOf: null, at: at(minutes), status: 'applied', files: changed,
    upload: { sent: [...files], failed: [], note: null },
    check: { status: 'done', tag: `chat-v${n}`, route: '/', note: null, before: { matched: match[0], total: 8, textScore: 0.88 }, after: { matched: match[1], total: 8, textScore: 0.91 } },
    cost: cost(aiUsd), reply, n, chatId, model,
  };
}

/** One applied request: the user message, the plan, the "Here is the plan." reply and the version reply. */
function applied(state: ChatStateV2, n: number, chatId: string, minutes: number, text: string, summary: string, files: string[], match: [number, number], model: ChatModel, part: StoredRequest['part'], aiUsd: number) {
  const proposalId = `p${n}`;
  const request = req(text, { part, model });
  state.proposals[proposalId] = plan(proposalId, chatId, 'applied', request, minutes, {
    summary, steps: [summary], files: files.map((file) => ({ path: file, action: 'change', why: 'The part you pointed at.' })), changeId: `c${n}`, planCost: cost(model === 'haiku' ? 0.01 : 0.05), applyCost: cost(aiUsd),
  });
  state.changes[`c${n}`] = version(n, chatId, proposalId, minutes + 3, files, match, model, aiUsd, `${summary}.`);
  state.messages.push(
    { id: `m${n}-ask`, at: at(minutes), role: 'user', text, request, proposalId, chatId },
    { id: `m${n}-plan`, at: at(minutes + 1), role: 'ai', text: 'Here is the plan.', proposalId, chatId },
    { id: `m${n}-done`, at: at(minutes + 3), role: 'ai', text: `${summary}.`, proposalId, changeId: `c${n}`, chatId },
  );
}

/** A request that ended with a plan in `status` and one AI reply. */
function asked(state: ChatStateV2, id: string, chatId: string, minutes: number, text: string, status: StoredProposal['status'], reply: string, extra: Partial<StoredProposal> = {}, request = req(text)) {
  state.proposals[id] = plan(id, chatId, status, request, minutes, extra);
  state.messages.push(
    { id: `m-${id}-ask`, at: at(minutes), role: 'user', text, request, proposalId: id, chatId },
    { id: `m-${id}-ai`, at: at(minutes + 1), role: 'ai', text: reply, proposalId: id, chatId },
  );
}

const picture = (id: string, chatId: string, messageId: string | null, type: StoredAttachment['type'], width: number, height: number, bytes: number, name: string | null, minutes: number): StoredAttachment =>
  ({ id, type, bytes, width, height, name, chatId, messageId, at: at(minutes) });

/** The server's state file after the move to v2, a fresh copy each call. */
export function chatV2State(): ChatStateV2 {
  const chats: Record<string, ChatMeta> = {
    k1: { id: 'k1', title: 'Chat 1', titleSet: true, createdAt: at(0), updatedAt: at(240) },
    k2: { id: 'k2', title: 'Make the header stay at the top on phones', titleSet: false, createdAt: at(1440), updatedAt: at(1600), model: 'haiku' },
    k3: { id: 'k3', title: LONG_TITLE, titleSet: true, createdAt: at(2880), updatedAt: at(3200), model: 'opus' },
  };
  const state: ChatStateV2 = { v: 2, chats, lastChatId: 'k3', attachments: {}, messages: [], proposals: {}, changes: {}, running: null, unsettled: [], seq: 12, moving: null };

  // k1 "Chat 1": the moved v1 thread (model 'sonnet' on every plan, as the move sets it).
  applied(state, 2, 'k1', 0, 'Make the heading smaller on phones', 'Smaller hero heading on phones', ['sections/hero.liquid'], [5, 6], 'sonnet', HERO, 0.21);
  state.messages.find((message) => message.id === 'm2-done')!.feedback = { vote: 'up', at: at(5) };
  applied(state, 3, 'k1', 20, 'Make the header button darker', 'Darker button colour in the header', ['sections/header.liquid'], [6, 6], 'sonnet', HEADER, 0.18);
  state.proposals.p3.warnings = ['This changes a part every page uses (header, footer, colors, fonts or the page frame).'];
  applied(state, 4, 'k1', 40, 'Show 3 products per row', 'Three products per row on the home page', ['sections/featured-collection.liquid'], [6, 7], 'sonnet', GRID, 0.33);
  applied(state, 5, 'k1', 60, 'More space between the product cards', 'Wider gap between the product cards', ['assets/collection.css'], [7, 7], 'sonnet', GRID, 0.12);
  applied(state, 6, 'k1', 80, 'Round the corners of the product pictures', 'Rounded corners on the product pictures', ['assets/collection.css', 'sections/featured-collection.liquid'], [7, 7], 'sonnet', GRID, 0.27);
  // Rollback to V4: V5 and V6 are undone.
  state.changes.c5.status = 'reverted';
  state.changes.c6.status = 'reverted';
  state.changes.r1 = { id: 'r1', proposalId: 'p6', undoOf: 'c6', at: at(100), status: 'undo', files: state.changes.c6.files.map((file) => ({ ...file, beforeSha: file.afterSha, afterSha: file.beforeSha ?? SHA('0') })), upload: { sent: ['assets/collection.css', 'sections/featured-collection.liquid'], failed: [], note: null }, check: null, cost: null, reply: null, undid: ['c6', 'c5'], backTo: 'c4', chatId: 'k1' };
  state.messages.push({ id: 'm-r1', at: at(100), role: 'ai', text: 'Rolled back to V4. V5 and V6 are undone and stay in the chat.', changeId: 'r1', chatId: 'k1' });
  asked(state, 'p-k1-cancel', 'k1', 120, 'Move the newsletter form above the footer', 'cancelled', 'Here is the plan.', { summary: 'Newsletter form above the footer', steps: ['Move the form'], files: [{ path: 'sections/newsletter.liquid', action: 'change', why: 'The form.' }] });
  asked(state, 'p-k1-expired', 'k1', 160, 'Make the announcement bar scroll', 'expired', 'Here is the plan.', { summary: 'Scrolling announcement bar', steps: ['Add a slow scroll'], files: [{ path: 'sections/announcement-bar.liquid', action: 'change', why: 'The bar.' }] });
  asked(state, 'p-k1-fail', 'k1', 240, 'Change everything to look like Apple', 'failed', 'The AI engine stopped before it sent a plan.', { error: 'The AI engine stopped before it sent a plan.', planCost: { aiUsd: 0, chargedUsd: 0, owner: false } });

  // k2: auto title, Fastest. The first request was edited (rule A) before its plan was applied.
  applied(state, 7, 'k2', 1440, 'Make the header stay at the top on phones', 'The header stays at the top on phones', ['sections/header.liquid', 'assets/header.css'], [7, 7], 'haiku', HEADER, 0.04);
  const first = state.messages.find((message) => message.id === 'm7-ask')!;
  first.id = 'm-k2-1';
  first.edited = at(1441);
  first.edits = [{ text: 'Make the header sticky', at: at(1440) }];
  state.messages.find((message) => message.id === 'm7-done')!.feedback = { vote: 'down', reason: 'broke-layout', note: 'The logo now covers the menu on small phones.', at: at(1450) };
  asked(state, 'p-k2-q', 'k2', 1460, 'Change the menu', 'question', 'Which menu do you mean: the header menu or the footer menu?', { question: 'Which menu do you mean: the header menu or the footer menu?', planCost: cost(0.01) });
  asked(state, 'p-k2-sup', 'k2', 1480, 'Make the header blue', 'superseded', 'Here is the plan.', { summary: 'Blue header', steps: ['Header background blue'], files: [{ path: 'sections/header.liquid', action: 'change', why: 'The colour.' }] });
  applied(state, 8, 'k2', 1500, 'Make the logo smaller in the sticky header', 'Smaller logo in the sticky header', ['sections/header.liquid'], [7, 7], 'haiku', HEADER, 0.03);
  // A failed apply: the files were put back and it was not charged (waived).
  asked(state, 'p-k2-waived', 'k2', 1580, 'Put the footer colours in the header', 'failed', 'Here is the plan.', {
    summary: 'Footer colours in the header', steps: ['Copy the colours'], files: [{ path: 'sections/header.liquid', action: 'change', why: 'The colours.' }, { path: 'config/settings_data.json', action: 'change', why: 'The colour settings.' }],
    model: 'haiku', changeId: 'c-failed', applyCost: { aiUsd: 0.41, chargedUsd: 0, owner: false }, waived: true, error: 'The section schema was not valid JSON. The files were put back.',
  }, req('Put the footer colours in the header', { model: 'haiku', part: HEADER, attachments: [] }));
  state.messages.push({ id: 'm-p-k2-waived-fail', at: at(1590), role: 'ai', text: 'The section schema was not valid JSON. The files were put back.', proposalId: 'p-k2-waived', chatId: 'k2' });
  // A picture in k2 (on the waived request).
  state.attachments.a3 = picture('a3', 'k2', 'm-p-k2-waived-ask', 'image/webp', 800, 600, 64_000, 'footer-colors.webp', 1579);
  state.proposals['p-k2-waived'].request.attachments = [strip(state.attachments.a3)];
  state.messages.find((message) => message.id === 'm-p-k2-waived-ask')!.request = state.proposals['p-k2-waived'].request;

  // k3: the open chat. A free quick answer, a stopped plan run, V9–V12, an undo, and the open plan.
  state.messages.push(
    { id: 'm-k3-hi', at: at(2880), role: 'user', text: 'hi', request: req('hi'), chatId: 'k3' },
    { id: 'm-k3-hi-ai', at: at(2880), role: 'ai', text: 'Hi. Tell me what to change on this page. For example: "Make the heading smaller on phones." You see a plan and its cost before anything changes.', free: true, chatId: 'k3' },
  );
  asked(state, 'p-k3-stop', 'k3', 2890, 'Add a video behind the hero heading', 'stopped', 'Stopped. Nothing changed.', { planCost: cost(0.01), model: 'opus' }, req('Add a video behind the hero heading', { model: 'opus', part: HERO }));
  applied(state, 9, 'k3', 2900, 'Put the footer links in two columns', 'Footer links in two columns', ['sections/footer.liquid'], [7, 7], 'opus', FOOTER, 0.62);
  applied(state, 10, 'k3', 2950, 'Make the footer ink with white text', 'New footer colour: ink background, white text', ['sections/footer.liquid', 'config/settings_data.json'], [7, 8], 'opus', FOOTER, 1.98);
  state.proposals.p10.warnings = ['This changes a part every page uses (header, footer, colors, fonts or the page frame).'];
  applied(state, 11, 'k3', 3000, 'Three cards per row on desktop, two on phones, price under the name, quick add', LONG_SUMMARY, ['sections/featured-collection.liquid', 'snippets/card-product.liquid', 'assets/collection.css'], [8, 8], 'sonnet', GRID, 0.47);
  applied(state, 12, 'k3', 3050, 'Add a lime sale badge to the product cards', 'Sale badge in lime on the product cards', ['snippets/card-product.liquid'], [8, 8], 'opus', GRID, 0.58);
  // Undo of V12 (free).
  state.changes.c12.status = 'reverted';
  state.changes.u1 = { id: 'u1', proposalId: 'p12', undoOf: 'c12', at: at(3060), status: 'undo', files: state.changes.c12.files.map((file) => ({ ...file, beforeSha: file.afterSha, afterSha: file.beforeSha ?? SHA('0') })), upload: { sent: ['snippets/card-product.liquid'], failed: [], note: null }, check: null, cost: null, reply: null, undid: ['c12'], backTo: 'c11', chatId: 'k3' };
  state.messages.push({ id: 'm-u1', at: at(3060), role: 'ai', text: 'Undone. The file is back as before this change.', changeId: 'u1', chatId: 'k3' });

  // The open plan: a second try (Best quality) of a request with 2 pictures. The first try was replaced.
  state.attachments.a1 = picture('a1', 'k3', 'm-k3-last', 'image/png', 1568, 882, 412_000, null, 3150);
  state.attachments.a2 = picture('a2', 'k3', 'm-k3-last', 'image/jpeg', 1176, 1568, 268_000, 'phone-grid.jpg', 3151);
  state.attachments.a4 = picture('a4', 'k3', null, 'image/png', 640, 480, 38_000, null, 3199);
  const lastRequest = req('Make the grid look like these two screenshots: prices bold, no borders', { model: 'opus', part: GRID, attachments: [strip(state.attachments.a1), strip(state.attachments.a2)] });
  state.proposals['p-k3-try1'] = plan('p-k3-try1', 'k3', 'superseded', lastRequest, 3152, { summary: 'Bold prices', steps: ['Prices bold'], files: [{ path: 'snippets/card-product.liquid', action: 'change', why: 'The price.' }], planCost: cost(0.09), model: 'sonnet', replacedBy: 'p-k3-open' });
  state.proposals['p-k3-open'] = plan('p-k3-open', 'k3', 'proposed', lastRequest, 3160, {
    summary: 'Bold prices and cards with no borders, as in your screenshots',
    steps: ['Prices in bold, 16 px', 'No border around the cards', 'The same on phones'],
    files: [{ path: 'snippets/card-product.liquid', action: 'change', why: 'The price and the card.' }, { path: 'assets/collection.css', action: 'change', why: 'The border.' }],
    estimate: { aiUsd: 0.74, maxAiUsd: 2 }, planCost: cost(0.31), model: 'opus',
    hashes: { 'snippets/card-product.liquid': SHA('a'), 'assets/collection.css': SHA('b') },
  });
  state.messages.push(
    { id: 'm-k3-last', at: at(3150), role: 'user', text: lastRequest.text, request: lastRequest, proposalId: 'p-k3-open', tries: 2, chatId: 'k3' },
    { id: 'm-k3-try1-ai', at: at(3153), role: 'ai', text: 'Here is the plan.', proposalId: 'p-k3-try1', chatId: 'k3' },
    { id: 'm-k3-open-ai', at: at(3161), role: 'ai', text: 'Here is the plan. It follows your two screenshots.', proposalId: 'p-k3-open', chatId: 'k3' },
  );
  state.messages.sort((a, b) => a.at.localeCompare(b.at));
  return state;
}

function strip(stored: StoredAttachment) {
  const { chatId: _chat, messageId: _message, at: _at, ...attachment } = stored;
  return attachment;
}

/** Adds a run in k3: 'plan' (a new request plans; the open plan is replaced) or 'apply' (the open plan applies). */
export function withRun(state: ChatStateV2, kind: 'plan' | 'apply'): ChatStateV2 {
  if (kind === 'plan') {
    state.proposals['p-k3-open'].status = 'superseded';
    const request = req('Also make the price lime on sale items', { model: 'sonnet', part: GRID });
    state.proposals['p-k3-run'] = plan('p-k3-run', 'k3', 'planning', request, 3200, { planCost: null });
    state.messages.push({ id: 'm-k3-run', at: at(3200), role: 'user', text: request.text, request, proposalId: 'p-k3-run', chatId: 'k3' });
    state.running = { kind: 'plan', id: 'p-k3-run', runId: 'p-k3-run-plan', startedAt: at(3200), chatId: 'k3' };
  } else {
    state.proposals['p-k3-open'].status = 'applying';
    state.proposals['p-k3-open'].changeId = 'c13';
    state.running = { kind: 'apply', id: 'p-k3-open', runId: 'p-k3-open-apply', startedAt: at(3200), chatId: 'k3' };
  }
  return state;
}

const PAGES: ChatPageView[] = [
  {
    route: '/', name: 'Home', template: 'index',
    shots: { desktop: 'chat/chat-v11/_home/shopify-desktop.png', mobile: 'chat/chat-v11/_home/shopify-mobile.png' },
    layout: {
      desktop: { width: 1440, height: 5200, sections: [
        { id: 'sections--1__header', top: 0, height: 96, label: 'Header', file: 'sections/header.liquid' },
        { id: 'template--1__hero', top: 96, height: 760, label: 'Hero', file: 'sections/hero.liquid' },
        { id: 'template--1__featured', top: 856, height: 1400, label: 'Featured collection', file: 'sections/featured-collection.liquid' },
        { id: 'sections--1__footer', top: 4700, height: 500, label: 'Footer', file: 'sections/footer.liquid' },
      ] },
      mobile: { width: 390, height: 9100, sections: [{ id: 'template--1__hero', top: 64, height: 640, label: 'Hero', file: 'sections/hero.liquid' }] },
    },
    match: { matched: 8, total: 8, textScore: 0.91 }, source: { kind: 'change', round: null, at: at(3003) },
    shotVersion: { desktop: T0 + 3003 * 60_000, mobile: T0 + 3003 * 60_000 },
  },
  {
    route: '/collections/all', name: 'Catalog', template: 'collection',
    shots: { desktop: 'factory/3/_collections_all/shopify-desktop.png', mobile: null },
    layout: { desktop: { width: 1440, height: 2400, sections: [] }, mobile: null },
    match: { matched: 3, total: 5, textScore: 0.72 }, source: { kind: 'check', round: 3, at: null },
    shotVersion: { desktop: T0, mobile: null },
  },
];

/** The view of one chat, as a v2 server answers it. */
export function viewOf(state: ChatStateV2, chatId: string, options: { app?: 'web' | 'desktop'; owner?: boolean; pages?: boolean } = {}): ChatView {
  const replaced = new Set(Object.values(state.proposals).filter((proposal) => proposal.replacedBy).map((proposal) => proposal.id));
  const visible = (message: StoredMessage) => message.chatId === chatId && !(message.role === 'ai' && message.proposalId && replaced.has(message.proposalId));
  const proposals = Object.fromEntries(Object.values(state.proposals)
    .filter((proposal) => proposal.chatId === chatId || proposal.status === 'applied')
    .map((proposal) => { const { holds: _holds, hashes: _hashes, ...shown } = proposal; return [proposal.id, shown]; }));
  const summaries: ChatSummary[] = Object.values(state.chats).map((chat) => ({
    id: chat.id, title: chat.title, createdAt: chat.createdAt, updatedAt: chat.updatedAt,
    messages: state.messages.filter((message) => message.chatId === chat.id).length,
    running: state.running?.chatId === chat.id, ...(chat.model ? { model: chat.model } : {}),
  })).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  let ai = 0; let charged = 0;
  for (const proposal of Object.values(state.proposals)) {
    for (const run of [proposal.planCost, proposal.applyCost ?? (proposal.changeId ? state.changes[proposal.changeId]?.cost ?? null : null)]) {
      if (run) { ai += run.aiUsd; charged += run.chargedUsd; }
    }
  }
  const desktop = options.app === 'desktop';
  const owner = desktop || Boolean(options.owner);
  return {
    messages: state.messages.filter(visible),
    proposals,
    changes: state.changes,
    running: state.running ? { ...state.running, activity: state.running.kind === 'plan' ? ['Reading snippets/card-product.liquid', 'Searching for "price"'] : ['Editing snippets/card-product.liquid'] } : null,
    blocked: null,
    ...(options.pages === false ? {} : { pages: PAGES }),
    pricing: { markup: desktop ? 1 : 3, owner, credits: !desktop && !owner },
    demo: false,
    limits: CHAT_V2_LIMITS,
    versions: { oldestTarget: 'c3', lockReason: 'The build changed these files later.', undoRollback: 'u1' },
    chatId,
    chats: summaries,
    runningChatId: state.running?.chatId ?? null,
    models: CHAT_V2_MODELS,
    defaultModel: 'sonnet',
    spent: { aiUsd: Math.round(ai * 1e4) / 1e4, chargedUsd: Math.round(charged * 100) / 100, owner },
  };
}

/** The view of a chat of the fixture (default: k3, the last used chat, web app, no run). */
export function chatV2View(options: { chatId?: string; run?: 'plan' | 'apply' | null; app?: 'web' | 'desktop'; owner?: boolean; pages?: boolean } = {}): ChatView {
  const state = chatV2State();
  if (options.run) withRun(state, options.run);
  return viewOf(state, options.chatId ?? state.lastChatId, options);
}
