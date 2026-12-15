// The build chat's versions, as pure functions (tested in tests/chat-versions.test.ts).
// V1 is the theme as built. Each applied chat change is the next version (V2, V3…). A number is never
// used again: an undone version keeps its number and turns grey. Undo and rollback records get no number.
// New servers send the number (`change.n`) and the rollback rules (`view.versions`); old servers do not,
// then the numbers follow the order of the changes and only the newest change can be undone.
import type { ChatChange, ChatView, PageMatch, RunCost } from '../chatTypes';

export type Screen = 'desktop' | 'mobile';

export interface ChatVersion {
  /** 'base' for V1 (the theme as built), else the change id. */
  id: string;
  n: number;
  name: string;
  change: ChatChange | null;
  state: 'base' | 'applied' | 'reverted';
  current: boolean;
  /** The server allows a rollback to this version now. */
  canRollBack: boolean;
  /** Why a rollback to this version is not possible; null = no lock to show. */
  lock: string | null;
}

/** A change that is a version (not an undo or rollback record). */
export const isVersion = (change: ChatChange) => change.status !== 'undo' && !change.undoOf;

const firstLine = (text: string | null | undefined) => (text ?? '').replace(/\*\*/g, '').split('\n').map((line) => line.replace(/^\s*[-*•]\s+/, '').trim()).find(Boolean) ?? '';

/** The version's name: the plan's summary, else the first line of the reply, else "Change". */
export function versionName(change: ChatChange, view: Pick<ChatView, 'proposals'>): string {
  const summary = change.proposalId ? view.proposals[change.proposalId]?.summary?.trim() : '';
  return summary || firstLine(change.reply) || 'Change';
}

/** Every version, V1 first. Exactly one is current: the newest applied change, else V1. */
export function versionsOf(view: Pick<ChatView, 'changes' | 'proposals' | 'versions'>): ChatVersion[] {
  const changes = Object.values(view.changes).filter(isVersion).sort((a, b) => a.at.localeCompare(b.at) || a.id.localeCompare(b.id));
  const numbered = changes.map((change, index) => ({ change, n: typeof change.n === 'number' && change.n > 1 ? change.n : index + 2 })).sort((a, b) => a.n - b.n);
  const newest = [...numbered].reverse().find((entry) => entry.change.status === 'applied');
  const currentId = newest?.change.id ?? 'base';
  const list: ChatVersion[] = [
    { id: 'base', n: 1, name: 'As built', change: null, state: 'base', current: currentId === 'base', canRollBack: false, lock: null },
    ...numbered.map(({ change, n }) => ({
      id: change.id, n, name: versionName(change, view), change,
      state: change.status === 'reverted' ? 'reverted' as const : 'applied' as const,
      current: change.id === currentId, canRollBack: false, lock: null,
    })),
  ];
  const info = view.versions;
  if (!info) return list;
  const current = list.find((version) => version.current)!;
  // Targets: V1 and the applied versions before the current one, oldest first.
  const targets = list.filter((version) => !version.current && version.n < current.n && version.state !== 'reverted');
  const from = info.oldestTarget == null ? -1 : targets.findIndex((version) => version.id === info.oldestTarget);
  targets.forEach((version, index) => {
    if (from !== -1 && index >= from) version.canRollBack = true;
    else version.lock = info.lockReason;
  });
  return list;
}

/** "V4", "V4 and V5", "V4, V5 and V6". */
export function versionList(numbers: number[]): string {
  const names = numbers.map((n) => `V${n}`);
  return names.length <= 1 ? names.join('') : `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`;
}

/** The applied versions a rollback to `target` undoes, oldest first. */
export const undoneBy = (versions: ChatVersion[], target: ChatVersion) => versions.filter((version) => version.state === 'applied' && version.n > target.n);

/** The line for an undo or rollback record: "Rolled back to V3. V4 and V5 are undone." */
export function undoLine(change: ChatChange, versions: ChatVersion[]): string {
  const numberOf = (id: string | null | undefined) => (id === 'base' ? 1 : versions.find((version) => version.id === id)?.n ?? null);
  const undid = (change.undid ?? []).map(numberOf).filter((n): n is number => n != null).sort((a, b) => a - b);
  if (change.backTo) {
    const back = numberOf(change.backTo);
    const head = back != null ? `Rolled back to V${back}.` : 'Rolled back.';
    return undid.length ? `${head} ${versionList(undid)} ${undid.length === 1 ? 'is' : 'are'} undone.` : head;
  }
  const of = numberOf(change.undoOf);
  return of != null ? `Undid V${of}. The files are back as before it.` : 'Undone. The files are back as before this change.';
}

/** What the chat cost so far: every plan and every apply, as the person pays it. A v2 server sends
 *  `spent` (all chats of the build; `proposals` then holds the open chat only), and it wins. */
export function chatTotal(view: Pick<ChatView, 'proposals' | 'changes'> & Partial<Pick<ChatView, 'spent'>>, spentOf: (run: RunCost) => number): number {
  if (view.spent) return Math.round(spentOf(view.spent) * 100) / 100;
  let total = 0;
  for (const proposal of Object.values(view.proposals)) {
    if (proposal.planCost) total += spentOf(proposal.planCost);
    const apply = proposal.applyCost ?? (proposal.changeId ? view.changes[proposal.changeId]?.cost ?? null : null);
    if (apply) total += spentOf(apply);
  }
  return Math.round(total * 100) / 100;
}

/** The page folder name, the same as the server's shotFolder (server/factory/chat.ts). */
export const shotFolder = (route: string) => (route === '/' ? '_home' : route.replace(/\//g, '_'));

/** The picture the check after this change took (path for api.screenshotUrl), or null. */
export function shotOf(change: ChatChange | null, screen: Screen): string | null {
  const check = change?.check;
  if (!check || check.status !== 'done' || !check.tag || !check.route) return null;
  return `chat/${check.tag}/${shotFolder(check.route)}/shopify-${screen}.png`;
}

/** "3 of 4 parts, words 91%". */
export const matchText = (match: PageMatch | null) => (match ? `${match.matched} of ${match.total} parts${match.textScore != null ? `, words ${Math.round(match.textScore * 100)}%` : ''}` : '—');
