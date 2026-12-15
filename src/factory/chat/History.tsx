// The version list behind the "V5 ▾" button in the workspace bar (BuildChat.tsx). It lists every
// version, also when its chat messages are gone (the chat keeps 200 messages, every change stays).
// On a phone it opens as a sheet from the bottom.
import { useEffect, useRef, useState } from 'react';
import { ChevronDown, Eye, Lock, RotateCcw } from 'lucide-react';
import { shotOf, type ChatVersion } from './versions';

const clock = (iso: string) => new Date(iso).toLocaleString([], { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });

export function History({ versions, busy, total, onRollBack, onView }: {
  versions: ChatVersion[];
  busy: boolean;
  /** "Chat $2.10" or "AI cost $0.70"; null when nothing was spent. */
  total: string | null;
  onRollBack: (version: ChatVersion) => void;
  onView: (version: ChatVersion) => void;
}) {
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const current = versions.find((version) => version.current) ?? versions[0];
  useEffect(() => {
    if (!open) return;
    const away = (event: PointerEvent) => { if (!box.current?.contains(event.target as Node)) setOpen(false); };
    const key = (event: KeyboardEvent) => { if (event.key === 'Escape') { event.preventDefault(); setOpen(false); } };
    window.addEventListener('pointerdown', away);
    window.addEventListener('keydown', key, true);
    return () => { window.removeEventListener('pointerdown', away); window.removeEventListener('keydown', key, true); };
  }, [open]);
  if (!current) return null;
  const newestFirst = [...versions].reverse();
  return (
    <div className="cw-hist" ref={box}>
      <button type="button" className="cw-vbtn" aria-expanded={open} aria-haspopup="dialog" title="All versions" onClick={() => setOpen((value) => !value)}>
        V{current.n}<ChevronDown aria-hidden />
      </button>
      {open && (
        <div className="cw-hist__pop" role="dialog" aria-label="Versions">
          <div className="cw-hist__head">
            <b>Versions</b>
            <span>{versions.length === 1 ? 'No chat changes yet' : `${versions.length - 1} chat change${versions.length === 2 ? '' : 's'}`}{total ? ` · ${total}` : ''}</span>
          </div>
          <ul>
            {newestFirst.map((version) => (
              <li key={version.id} className={`${version.current ? 'is-current' : ''}${version.state === 'reverted' ? ' is-undone' : ''}`}>
                <span className="bc-vtag">V{version.n}</span>
                <div className="cw-hist__main">
                  <p title={version.name}>{version.name}</p>
                  <small>{version.current ? 'Current' : version.state === 'reverted' ? 'Undone' : version.change ? 'Older version' : 'The theme as built'}{version.change ? ` · ${clock(version.change.at)}` : ''}</small>
                </div>
                <div className="cw-hist__act">
                  {shotOf(version.change, 'desktop') && !version.current && <button type="button" className="bc-icon" aria-label={`View V${version.n}`} title="View" onClick={() => { setOpen(false); onView(version); }}><Eye /></button>}
                  {version.canRollBack && <button type="button" className="bc-btn" disabled={busy} onClick={() => { setOpen(false); onRollBack(version); }}><RotateCcw />Roll back<small>Free</small></button>}
                  {version.lock && <span className="cw-hist__lock" title={version.lock}><Lock aria-label={version.lock} /></span>}
                </div>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
