// Build chat versions (src/factory/chat/versions.ts, 2026-12-16): numbers, the current mark, the names,
// the rollback rules from the server, the chat total, and the picture paths the server writes.
import { describe, expect, it } from 'vitest';
import { chatTotal, shotFolder, shotOf, undoLine, undoneBy, versionList, versionsOf } from '../src/factory/chat/versions';
import type { ChatChange, ChatProposal, ChatView } from '../src/factory/chatTypes';

const change = (id: string, minute: number, status: ChatChange['status'], extra: Partial<ChatChange> = {}): ChatChange => ({
  id, proposalId: null, undoOf: null, at: `2026-12-16T10:${String(minute).padStart(2, '0')}:00.000Z`, status,
  files: [{ path: 'sections/hero.liquid', action: 'changed' }], upload: { sent: [], failed: [], note: null }, check: null, cost: null, reply: null, ...extra,
});
const proposal = (id: string, extra: Partial<ChatProposal> = {}): ChatProposal => ({
  id, status: 'applied', createdAt: '', expiresAt: '', request: { text: 'x', page: '/', pageName: 'Home', part: null }, summary: '', steps: [], files: [],
  question: null, warnings: [], estimate: { aiUsd: 0, maxAiUsd: 0 }, planCost: null, error: null, changeId: null, ...extra,
});
type Input = Pick<ChatView, 'changes' | 'proposals' | 'versions'>;
const input = (changes: ChatChange[], proposals: ChatProposal[] = [], versions?: ChatView['versions']): Input => ({
  changes: Object.fromEntries(changes.map((entry) => [entry.id, entry])), proposals: Object.fromEntries(proposals.map((entry) => [entry.id, entry])), versions,
});

describe('chat versions', () => {
  it('V1 is the theme as built and is current with no changes', () => {
    const list = versionsOf(input([]));
    expect(list).toHaveLength(1);
    expect(list[0]).toMatchObject({ id: 'base', n: 1, name: 'As built', current: true, canRollBack: false, lock: null });
  });

  it('numbers by order on an old server; an undone version keeps its number; an undo record gets none', () => {
    const list = versionsOf(input([change('b', 2, 'reverted'), change('a', 1, 'applied'), change('u', 3, 'undo', { undoOf: 'b' }), change('c', 4, 'applied')]));
    expect(list.map((entry) => [entry.id, entry.n, entry.state])).toEqual([['base', 1, 'base'], ['a', 2, 'applied'], ['b', 3, 'reverted'], ['c', 4, 'applied']]);
    expect(list.filter((entry) => entry.current).map((entry) => entry.id)).toEqual(['c']);
    // No rollback rules from the server: no rollback offered, no lock shown (step-by-step Undo only).
    expect(list.some((entry) => entry.canRollBack || entry.lock)).toBe(false);
  });

  it('uses the server number when there is one (numbers are never reused)', () => {
    const list = versionsOf(input([change('a', 1, 'reverted', { n: 2 }), change('b', 2, 'applied', { n: 6 })]));
    expect(list.map((entry) => entry.n)).toEqual([1, 2, 6]);
    expect(list.find((entry) => entry.current)?.n).toBe(6);
  });

  it('the newest applied version is current, not a newer undone one', () => {
    const list = versionsOf(input([change('a', 1, 'applied'), change('b', 2, 'reverted')]));
    expect(list.find((entry) => entry.current)?.id).toBe('a');
  });

  it('names: the plan summary, else the first line of the reply, else "Change"', () => {
    const list = versionsOf(input([
      change('a', 1, 'applied', { proposalId: 'p' }), change('b', 2, 'applied', { reply: '- **Hero:** smaller heading\nmore' }), change('c', 3, 'applied'),
    ], [proposal('p', { summary: '  Smaller heading ' })]));
    expect(list.slice(1).map((entry) => entry.name)).toEqual(['Smaller heading', 'Hero: smaller heading', 'Change']);
  });

  it('rollback: targets from the oldest allowed one; older ones carry the lock reason', () => {
    const changes = [change('a', 1, 'applied'), change('b', 2, 'applied'), change('c', 3, 'reverted'), change('d', 4, 'applied')];
    const list = versionsOf(input(changes, [], { oldestTarget: 'b', lockReason: 'The build changed these files later.', undoRollback: null }));
    const by = Object.fromEntries(list.map((entry) => [entry.id, entry]));
    expect(by.b.canRollBack).toBe(true);
    expect(by.a.canRollBack).toBe(false);
    expect(by.a.lock).toBe('The build changed these files later.');
    expect(by.base.lock).toBe('The build changed these files later.');
    expect(by.c.canRollBack).toBe(false); // undone: not a target
    expect(by.d.canRollBack).toBe(false); // current
    const all = versionsOf(input(changes, [], { oldestTarget: 'base', lockReason: null, undoRollback: null }));
    expect(all.filter((entry) => entry.canRollBack).map((entry) => entry.id)).toEqual(['base', 'a', 'b']);
    const none = versionsOf(input(changes, [], { oldestTarget: null, lockReason: null, undoRollback: null }));
    expect(none.some((entry) => entry.canRollBack)).toBe(false);
    expect(undoneBy(list, by.b).map((entry) => entry.n)).toEqual([5]);
  });

  it('undo and rollback lines', () => {
    const list = versionsOf(input([change('a', 1, 'applied'), change('b', 2, 'reverted'), change('c', 3, 'reverted')]));
    expect(undoLine(change('r', 4, 'undo', { undid: ['c', 'b'], backTo: 'a' }), list)).toBe('Rolled back to V2. V3 and V4 are undone.');
    expect(undoLine(change('r', 4, 'undo', { undid: ['a'], backTo: 'base' }), list)).toBe('Rolled back to V1. V2 is undone.');
    expect(undoLine(change('u', 4, 'undo', { undoOf: 'b' }), list)).toBe('Undid V3. The files are back as before it.');
    expect(versionList([4, 5, 6])).toBe('V4, V5 and V6');
  });

  it('the chat total counts every plan and apply once', () => {
    const view = input([change('a', 1, 'applied', { cost: { aiUsd: 0.2, chargedUsd: 0.6, owner: false } })], [
      proposal('p1', { changeId: 'a', planCost: { aiUsd: 0.03, chargedUsd: 0.09, owner: false } }),
      proposal('p2', { status: 'failed', planCost: { aiUsd: 0.05, chargedUsd: 0.15, owner: false }, applyCost: { aiUsd: 0.1, chargedUsd: 0.3, owner: false } }),
      proposal('p3', { status: 'cancelled', planCost: null }),
    ]);
    expect(chatTotal(view, (run) => run.chargedUsd)).toBe(1.14);
    expect(chatTotal(view, (run) => run.aiUsd)).toBe(0.38);
  });

  it('builds the same picture path as the server', () => {
    expect(shotFolder('/')).toBe('_home');
    expect(shotFolder('/pages/about')).toBe('_pages_about');
    const checked = change('a', 1, 'applied', { check: { status: 'done', tag: 'chat-ab12', route: '/pages/about', note: null, before: null, after: null } });
    expect(shotOf(checked, 'desktop')).toBe('chat/chat-ab12/_pages_about/shopify-desktop.png');
    expect(shotOf(checked, 'mobile')).toBe('chat/chat-ab12/_pages_about/shopify-mobile.png');
    expect(shotOf(change('b', 2, 'applied'), 'desktop')).toBeNull();
    expect(shotOf(null, 'desktop')).toBeNull();
  });
});
