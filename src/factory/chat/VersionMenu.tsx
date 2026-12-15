// The version list behind the "V5" button in the workspace's top bar (chat v2, F15; was History.tsx:
// "history" now means the chat list). It lists every version of the build, from all chats, also when
// the chat messages are gone. Each row: the V badge (lime = current), the name, and one line of real
// data (state, time, the chat it was made in). View shows that version's picture; Roll back is free and
// asks first (the shell's confirm). On a phone it opens as a sheet from the bottom.
import { useEffect, useRef, useState } from 'react';
import { ChevronDown, Eye, Lock, RotateCcw } from 'lucide-react';
import { shotOf, type ChatVersion } from './versions';
import { useLayer } from './shellParts';

const clock = (iso: string) => new Date(iso).toLocaleString([], { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });

export function Versions({ versions, busy, total, onRollBack, onView, chatTitle, openChatId }: {
  versions: ChatVersion[];
  busy: boolean;
  /** "Chat $2.10" or "AI cost $0.70"; null when nothing was spent. */
  total: string | null;
  onRollBack: (version: ChatVersion) => void;
  onView: (version: ChatVersion) => void;
  /** The title of the chat a version was made in (v2), for "Made in …" when it is not the open chat. */
  chatTitle?: (chatId: string) => string | null;
  openChatId?: string | null;
}) {
  const [open, setOpen] = useState(false);
  const { mounted, state } = useLayer(open, 90);
  const box = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const current = versions.find((version) => version.current) ?? versions[0];
  useEffect(() => {
    if (!open) return;
    const away = (event: PointerEvent) => { if (!box.current?.contains(event.target as Node)) setOpen(false); };
    const key = (event: KeyboardEvent) => {
      if (event.key !== 'Escape' || event.defaultPrevented) return;
      event.preventDefault(); event.stopPropagation(); setOpen(false); button.current?.focus({ preventScroll: true });
    };
    window.addEventListener('pointerdown', away);
    window.addEventListener('keydown', key, true);
    return () => { window.removeEventListener('pointerdown', away); window.removeEventListener('keydown', key, true); };
  }, [open]);
  if (!current) return null;
  const newestFirst = [...versions].reverse();
  const changes = versions.length - 1;
  return (
    <div className="cw-hist" ref={box}>
      <button ref={button} type="button" className="cw-vbtn" aria-expanded={open} aria-haspopup="dialog" title="All versions"
        aria-label={`Versions. Current: V${current.n}`} onClick={() => setOpen((value) => !value)}>
        <span>V{current.n}</span><ChevronDown aria-hidden />
      </button>
      {mounted && (
        <div className="cw-hist__pop" role="dialog" aria-label="Versions" data-state={state}>
          <div className="cw-hist__head">
            <b>Versions</b>
            <span>{changes === 0 ? 'No chat changes yet' : `${changes} chat change${changes === 1 ? '' : 's'}`}{total ? ` · ${total}` : ''}</span>
          </div>
          {changes === 0 && <p className="cw-hist__empty">V1 is the theme as built. Each change you apply makes a new version.</p>}
          <ul>
            {newestFirst.map((version) => {
              const from = version.change?.chatId && version.change.chatId !== openChatId ? chatTitle?.(version.change.chatId) ?? null : null;
              const stateWord = version.current ? 'Current' : version.state === 'reverted' ? 'Undone' : version.change ? 'Older version' : 'The theme as built';
              return (
                <li key={version.id} className={`${version.current ? 'is-current' : ''}${version.state === 'reverted' ? ' is-undone' : ''}`}>
                  <span className={`cw-vtag${version.current ? ' is-current' : ''}`}>V{version.n}</span>
                  <div className="cw-hist__main">
                    <p title={version.name}>{version.name}</p>
                    <small title={from ? `Made in “${from}”` : undefined}>
                      {stateWord}{version.change ? ` · ${clock(version.change.at)}` : ''}{from ? ` · Made in “${from}”` : ''}
                    </small>
                  </div>
                  <div className="cw-hist__act">
                    {shotOf(version.change, 'desktop') && !version.current && (
                      <button type="button" className="cw-icon" aria-label={`View V${version.n}`} title="View" onClick={() => { setOpen(false); onView(version); }}><Eye aria-hidden /></button>
                    )}
                    {version.canRollBack && (
                      <button type="button" className="bc-btn" disabled={busy} title={busy ? 'Wait for the AI engine to finish.' : `Roll back to V${version.n}. Free: no AI is used.`}
                        onClick={() => { setOpen(false); onRollBack(version); }}><RotateCcw />Roll back<small>Free</small></button>
                    )}
                    {version.lock && <span className="cw-hist__lock" title={version.lock}><Lock aria-label={version.lock} /></span>}
                  </div>
                </li>
              );
            })}
          </ul>
        </div>
      )}
    </div>
  );
}
