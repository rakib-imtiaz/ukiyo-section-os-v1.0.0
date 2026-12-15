// The chat list of a build (chat v2, F1 and F2): "New chat", search (6 or more chats), the chats in
// date groups, rename in the row (F2 key or the row menu), delete with a clear warning (Delete key or
// the row menu). A build can have up to 50 chats; versions belong to the build, so deleting a chat
// keeps them. Layouts (plan 5.1): its own column at 1680 px and wider (it snaps, its content fades),
// over the chat column from 840 to 1679 px (slides in from the left over a light scrim), and a sheet
// from the left on phones. Esc is handled by the shell (BuildChat.tsx): it closes the top layer only.
import { useEffect, useMemo, useRef, useState, type KeyboardEvent as ReactKeyboardEvent } from 'react';
import { MoreHorizontal, PanelLeftClose, Pencil, Plus, Search, Trash2, X } from 'lucide-react';
import type { ChatSummary } from '../chatTypes';
import type { ChatRailProps } from './contract';
import { Menu, ShellDialog, useLayer } from './shellParts';
import { versionList } from './versions';

export type ChatGroup = { label: 'Today' | 'Yesterday' | 'Last 7 days' | 'Older'; chats: ChatSummary[] };

const DAY = 24 * 60 * 60 * 1000;
const startOfDay = (time: number) => { const date = new Date(time); date.setHours(0, 0, 0, 0); return date.getTime(); };

/** The chats newest first, in the groups "Today", "Yesterday", "Last 7 days", "Older" (empty groups left out). */
export function groupChats(chats: ChatSummary[], now = Date.now()): ChatGroup[] {
  const today = startOfDay(now);
  const groups: ChatGroup[] = [{ label: 'Today', chats: [] }, { label: 'Yesterday', chats: [] }, { label: 'Last 7 days', chats: [] }, { label: 'Older', chats: [] }];
  const sorted = [...chats].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt) || a.id.localeCompare(b.id));
  for (const chat of sorted) {
    const time = Date.parse(chat.updatedAt);
    const group = !Number.isFinite(time) ? 3 : time >= today ? 0 : time >= today - DAY ? 1 : time >= today - 6 * DAY ? 2 : 3;
    groups[group].chats.push(chat);
  }
  return groups.filter((group) => group.chats.length > 0);
}

/** The time on a row: "14:32" today and yesterday, the weekday in the last 7 days, else "Dec 10". */
export function rowTime(iso: string, now = Date.now()): string {
  const time = Date.parse(iso);
  if (!Number.isFinite(time)) return '';
  const today = startOfDay(now);
  if (time >= today - DAY) return new Date(time).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
  if (time >= today - 6 * DAY) return new Date(time).toLocaleDateString([], { weekday: 'short' });
  return new Date(time).toLocaleDateString([], { month: 'short', day: 'numeric' });
}

/** The words of the delete dialog. `made`: the version numbers the chat made (they stay). */
export function deleteText(made: number[]): string {
  const kept = made.length ? ` Versions it made (${versionList(made)}) stay in the theme and in the version list.` : ' Versions stay in the theme and in the version list.';
  return `The messages and pictures in this chat are deleted. This cannot be undone.${kept}`;
}

/** Search in the titles only (the browser has them): used at once while the server searches the text. */
export const titleHits = (chats: ChatSummary[], q: string) => {
  const needle = q.trim().toLowerCase();
  return needle ? chats.filter((chat) => chat.title.toLowerCase().includes(needle)) : [];
};

export function ChatRail({ chats, openId, runningChatId, layout, open, onClose, onOpen, onNew, onRename, onDelete, onSearch, maxChats, maxTitle, busy, madeIn, searchNonce = 0, now }: ChatRailProps & {
  /** The version numbers a chat made (for the delete dialog). */
  madeIn?: (chatId: string) => number[];
  /** Ctrl+K: a new number focuses the search field (and shows it with fewer than 6 chats). */
  searchNonce?: number;
  /** Tests: the time "now" for the groups. */
  now?: number;
}) {
  const sliding = layout !== 'column';
  const { mounted, state } = useLayer(open, sliding ? 160 : 0);
  const [renaming, setRenaming] = useState<string | null>(null);
  const [deleting, setDeleting] = useState<ChatSummary | null>(null);
  const [deleteBusy, setDeleteBusy] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [q, setQ] = useState('');
  const [hits, setHits] = useState<ChatSummary[] | null>(null);
  const [searchNote, setSearchNote] = useState<string | null>(null);
  const [searchShown, setSearchShown] = useState(false);
  const list = useRef<HTMLDivElement>(null);
  const search = useRef<HTMLInputElement>(null);
  const atCap = chats.length >= maxChats;
  const showSearch = chats.length >= 6 || searchShown || Boolean(q);

  // Ctrl+K: show and focus the search.
  useEffect(() => {
    if (!searchNonce) return;
    setSearchShown(true);
    const frame = requestAnimationFrame(() => search.current?.focus());
    return () => cancelAnimationFrame(frame);
  }, [searchNonce]);
  // The open chat's row is in view when the list opens or another chat opens (only the list scrolls).
  useEffect(() => {
    const box = list.current;
    const row = box?.querySelector<HTMLElement>('.cw-rail__open[aria-current="true"]')?.closest<HTMLElement>('.cw-rail__item');
    if (!box || !row || !mounted) return;
    const top = row.getBoundingClientRect().top - box.getBoundingClientRect().top + box.scrollTop;
    if (top < box.scrollTop || top + row.offsetHeight > box.scrollTop + box.clientHeight) box.scrollTop = Math.max(0, top - box.clientHeight / 3);
  }, [mounted, openId]);
  // Opened over the chat (not by Ctrl+K): the focus goes to the open chat's row.
  useEffect(() => {
    if (!open || !sliding || state !== 'open' || document.activeElement === search.current) return;
    list.current?.querySelector<HTMLButtonElement>('.cw-rail__open[aria-current="true"], .cw-rail__open')?.focus({ preventScroll: true });
  }, [open, sliding, state]);

  // Search: titles at once, then the server's answer (titles and message text). At most 80 characters.
  useEffect(() => {
    const value = q.trim().slice(0, 80);
    if (!value) { setHits(null); setSearchNote(null); return; }
    setHits(titleHits(chats, value));
    let alive = true;
    const timer = window.setTimeout(() => {
      onSearch(value).then((found) => { if (alive) { setHits(found); setSearchNote(null); } })
        .catch(() => { if (alive) setSearchNote('Searching chat names only.'); });
    }, 250);
    return () => { alive = false; window.clearTimeout(timer); };
  }, [q]); // eslint-disable-line react-hooks/exhaustive-deps

  const groups = useMemo(() => groupChats(chats, now), [chats, now]);

  const moveFocus = (event: ReactKeyboardEvent<HTMLButtonElement>, chat: ChatSummary) => {
    if (event.key === 'F2') { event.preventDefault(); setRenaming(chat.id); return; }
    if (event.key === 'Delete') { event.preventDefault(); askDelete(chat); return; }
    if (!['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(event.key)) return;
    event.preventDefault();
    const rows = [...(list.current?.querySelectorAll<HTMLButtonElement>('.cw-rail__open') ?? [])];
    const at = rows.indexOf(event.currentTarget);
    const next = event.key === 'Home' ? 0 : event.key === 'End' ? rows.length - 1 : event.key === 'ArrowDown' ? Math.min(rows.length - 1, at + 1) : Math.max(0, at - 1);
    rows[next]?.focus();
  };
  const askDelete = (chat: ChatSummary) => {
    if (chat.running || chat.id === runningChatId) return;
    setDeleteError(null);
    setDeleting(chat);
  };
  const doDelete = async () => {
    if (!deleting) return;
    setDeleteBusy(true);
    setDeleteError(null);
    try { await onDelete(deleting.id); setDeleting(null); }
    catch (error) { setDeleteError(error instanceof Error ? error.message : 'The chat could not be deleted.'); }
    finally { setDeleteBusy(false); }
  };

  const row = (chat: ChatSummary, match?: string) => {
    const isOpen = chat.id === openId;
    const running = chat.running || chat.id === runningChatId;
    if (renaming === chat.id) {
      return (
        <li key={chat.id} className="cw-rail__item">
          <RenameField title={chat.title} max={maxTitle}
            onDone={(title) => {
              setRenaming(null);
              if (title != null && title !== chat.title) void onRename(chat.id, title).catch(() => { /* the shell shows why */ });
              requestAnimationFrame(() => list.current?.querySelector<HTMLButtonElement>(`[data-chat="${CSS.escape(chat.id)}"]`)?.focus({ preventScroll: true }));
            }} />
        </li>
      );
    }
    return (
      <li key={chat.id} className={`cw-rail__item${isOpen ? ' is-open' : ''}${running ? ' is-running' : ''}`}>
        <button type="button" className="cw-rail__open" data-chat={chat.id} aria-current={isOpen ? 'true' : undefined} title={chat.title}
          onClick={() => onOpen(chat.id)} onKeyDown={(event) => moveFocus(event, chat)}>
          <span className="cw-rail__title">{chat.title}</span>
          {match && <span className="cw-rail__match">{match}</span>}
        </button>
        <span className="cw-rail__meta" aria-hidden={running ? undefined : true}>
          {running ? <i className="cw-dot" role="img" aria-label="The AI engine is working in this chat" title="The AI engine is working in this chat" /> : rowTime(chat.updatedAt, now)}
        </span>
        <Menu label={`More for “${chat.title}”`} title="Rename or delete" className="cw-rail__more" trigger={<MoreHorizontal aria-hidden />} align="end"
          items={[
            { key: 'rename', label: 'Rename', note: 'F2', icon: <Pencil />, onSelect: () => setRenaming(chat.id) },
            { key: 'delete', label: 'Delete', icon: <Trash2 />, destructive: true, disabled: running, note: running ? 'Stop the run first.' : 'Asks first. Versions stay.', onSelect: () => askDelete(chat) },
          ]} />
      </li>
    );
  };

  if (!mounted) return null;
  return (
    <>
      {sliding && <div className={`cw-rail__scrim cw-rail__scrim--${layout}`} data-state={state} onClick={onClose} aria-hidden />}
      <aside className={`cw-rail cw-rail--${layout}`} data-state={state} aria-label="Chats">
        <div className="cw-rail__head">
          <b>Chats</b>
          <span className="cw-rail__count">{chats.length}{chats.length >= maxChats - 5 ? ` of ${maxChats}` : ''}</span>
          <button type="button" className="cw-icon" aria-label="Hide the chat list" title="Hide the chat list (Ctrl+B)" onClick={onClose}><PanelLeftClose aria-hidden /></button>
        </div>
        <div className="cw-rail__top">
          <button type="button" className="cw-rail__new" disabled={busy || atCap} onClick={onNew} title={atCap ? undefined : 'New chat (Alt+N)'}>
            <Plus aria-hidden /><span>New chat</span>
          </button>
          {atCap && <p className="cw-rail__cap" role="status">{`This build has ${maxChats} chats. Delete one to start a new chat.`}</p>}
          {showSearch && (
            <label className="cw-rail__search">
              <Search aria-hidden />
              <span className="sr-only">Search chats</span>
              <input ref={search} type="search" placeholder="Search chats" value={q} maxLength={80} onChange={(event) => setQ(event.target.value)}
                onKeyDown={(event) => { if (event.key === 'Escape' && q) { event.preventDefault(); setQ(''); } if (event.key === 'ArrowDown') { event.preventDefault(); list.current?.querySelector<HTMLButtonElement>('.cw-rail__open')?.focus(); } }} />
              {q && <button type="button" className="cw-rail__clear" aria-label="Clear the search" onClick={() => { setQ(''); search.current?.focus(); }}><X aria-hidden /></button>}
            </label>
          )}
        </div>
        <div className="cw-rail__list" ref={list}>
          {hits ? (
            <>
              {searchNote && <p className="cw-rail__note">{searchNote}</p>}
              {hits.length
                ? <ul aria-label="Search results">{hits.map((chat) => row(chats.find((entry) => entry.id === chat.id) ?? chat, chat.match))}</ul>
                : <p className="cw-rail__none">No chat matches “{q.trim()}”.</p>}
            </>
          ) : groups.map((group) => (
            <section key={group.label} className="cw-rail__group" aria-label={group.label}>
              <h4>{group.label}</h4>
              <ul>{group.chats.map((chat) => row(chat))}</ul>
            </section>
          ))}
        </div>
      </aside>
      <ShellDialog
        open={deleting != null} onClose={() => { if (!deleteBusy) setDeleting(null); }} title="Delete this chat?" tone="danger"
        foot={<>
          <button type="button" className="cw-dbtn" disabled={deleteBusy} onClick={() => setDeleting(null)}>Cancel</button>
          <button type="button" className="cw-dbtn cw-dbtn--danger" disabled={deleteBusy} onClick={() => void doDelete()}>{deleteBusy ? 'Deleting…' : 'Delete chat'}</button>
        </>}
      >
        {deleting && <p className="cw-dlg__quote" title={deleting.title}>“{deleting.title}”</p>}
        <p>{deleteText(deleting ? madeIn?.(deleting.id) ?? [] : [])}</p>
        {deleteError && <p className="cw-dlg__error" role="alert">{deleteError}</p>}
      </ShellDialog>
    </>
  );
}

/** Rename in the row: Enter saves, Esc cancels, leaving the field saves. Plain text, trimmed, capped. */
function RenameField({ title, max, onDone }: { title: string; max: number; onDone: (title: string | null) => void }) {
  const [value, setValue] = useState(title);
  const field = useRef<HTMLInputElement>(null);
  const done = useRef(false);
  useEffect(() => { field.current?.focus(); field.current?.select(); }, []);
  const finish = (save: boolean) => {
    if (done.current) return;
    done.current = true;
    const clean = value.replace(/\s+/g, ' ').trim().slice(0, max);
    onDone(save && clean ? clean : null);
  };
  return (
    <div className="cw-rail__rename">
      <input ref={field} value={value} maxLength={max} aria-label="Chat name" onChange={(event) => setValue(event.target.value)}
        onBlur={() => finish(true)}
        onKeyDown={(event) => {
          if (event.key === 'Enter') { event.preventDefault(); finish(true); }
          if (event.key === 'Escape') { event.preventDefault(); finish(false); }
        }} />
      <small>{value.length} / {max}</small>
    </div>
  );
}
