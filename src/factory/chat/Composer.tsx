// The build chat's message box (BuildChat.tsx): the page and part chips, a box that grows with the
// text, the "+" menu (point at a part, or a difference from the last check), the cost hint and a round
// send button. Enter sends, Shift+Enter is a new line.
import { useEffect, useRef, useState, type RefObject } from 'react';
import { AlertTriangle, ArrowUp, Crosshair, FileText, Plus, X } from 'lucide-react';
import type { ChatPart } from '../chatTypes';
import type { PlainDifference } from '../differences';

const MAX_HEIGHT = 200;

export function Composer({ text, onText, part, pageName, phone, onClearPart, notice, locked, canSend, sending, hint, onSend, differences, onPickDifference, onPoint, box }: {
  text: string;
  onText: (value: string) => void;
  part: ChatPart | null;
  pageName: string | null;
  /** The person looks at the phone picture. */
  phone: boolean;
  onClearPart: () => void;
  /** Why nothing can be sent now (the build runs, the chat is busy). */
  notice: string | null;
  /** The box itself is off (not only the send button). */
  locked: boolean;
  canSend: boolean;
  sending: boolean;
  hint: string;
  onSend: () => void;
  differences: PlainDifference[];
  onPickDifference: (item: PlainDifference) => void;
  onPoint: () => void;
  box: RefObject<HTMLTextAreaElement | null>;
}) {
  const [menu, setMenu] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  // The box grows with the text, up to MAX_HEIGHT, then scrolls.
  useEffect(() => {
    const area = box.current;
    if (!area) return;
    area.style.height = 'auto';
    area.style.height = `${Math.min(MAX_HEIGHT, area.scrollHeight)}px`;
  }, [text, box]);

  useEffect(() => {
    if (!menu) return;
    const away = (event: PointerEvent) => { if (!menuRef.current?.contains(event.target as Node)) setMenu(false); };
    const key = (event: KeyboardEvent) => { if (event.key === 'Escape') { event.preventDefault(); setMenu(false); } };
    window.addEventListener('pointerdown', away);
    window.addEventListener('keydown', key, true);
    return () => { window.removeEventListener('pointerdown', away); window.removeEventListener('keydown', key, true); };
  }, [menu]);

  return (
    <form className="bc-composer" onSubmit={(event) => { event.preventDefault(); if (canSend) onSend(); }}>
      {notice && <p className="bc-blocked" role="status"><AlertTriangle />{notice}</p>}
      <div className={`bc-box${locked ? ' is-off' : ''}`}>
        {(pageName || part) && (
          <div className="bc-chips">
            {pageName && <span className="bc-chip" title="The page the change is for">{pageName}{phone ? ' · phone' : ''}</span>}
            {part && (
              <span className="bc-chip is-part"><Crosshair />{part.label}
                <button type="button" className="bc-x" aria-label="Clear the part" onClick={onClearPart}><X /></button>
              </span>
            )}
          </div>
        )}
        <textarea
          ref={box} rows={1} value={text} maxLength={2000} disabled={locked}
          aria-label="Ask for a change"
          placeholder="Ask for a change…"
          onChange={(event) => onText(event.target.value)}
          onKeyDown={(event) => { if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing) { event.preventDefault(); if (canSend) onSend(); } }}
        />
        <div className="bc-box__row">
          <div className="bc-plus" ref={menuRef}>
            <button type="button" className="bc-round bc-round--ghost" aria-label="Add a part or a difference" aria-expanded={menu} disabled={locked} onClick={() => setMenu((open) => !open)}><Plus /></button>
            {menu && (
              <div className="bc-menu" role="menu">
                <button type="button" role="menuitem" onClick={() => { setMenu(false); onPoint(); }}><Crosshair />Point at a part of the page</button>
                {differences.length > 0 && <p className="bc-menu__head">From the last check</p>}
                {differences.map((item) => (
                  <button key={item.id} type="button" role="menuitem" title={item.text} onClick={() => { setMenu(false); onPickDifference(item); }}><FileText /><span>{item.text}</span></button>
                ))}
              </div>
            )}
          </div>
          <span className="bc-hint">{hint}</span>
          <button type="submit" className="bc-round" aria-label="Plan it" title="Plan it (Enter)" disabled={!canSend}>{sending ? <span className="bc-dot-spin" aria-hidden /> : <ArrowUp />}</button>
        </div>
      </div>
    </form>
  );
}
