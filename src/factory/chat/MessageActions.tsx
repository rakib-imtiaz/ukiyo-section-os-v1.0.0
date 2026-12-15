// The small actions under chat messages (chat workspace v2, F3 and F8–F11), and the parts the thread
// and the composer share: an icon button with a tooltip, a hook that closes a menu (click outside,
// Esc), and a hook that keeps a menu on screen while it fades out.
// - Under an AI engine reply: Read aloud, Copy, Try again (a small arrow picks another model), thumbs
//   up and down. Thumbs down opens a small box: a reason, a note, Send, and the next steps.
// - Under the person's request: Edit and Copy.
// Copy, Read aloud and the box need no server; Try again, Edit and the thumbs go up to the shell.
import { useEffect, useRef, useState, type KeyboardEvent as ReactKeyboardEvent, type MouseEvent, type ReactNode, type RefObject } from 'react';
import { Check, ChevronDown, Copy, Pencil, RotateCcw, Square, ThumbsDown, ThumbsUp, Volume2, X } from 'lucide-react';
import { motionOff } from '../../motion';
import { errorCode } from '../api';
import type { ChatFeedbackInput, ChatMessage, ChatModel, FeedbackReason } from '../chatTypes';
import { plainText, modelName } from './chatText';
import { MODEL_LABELS, MODEL_ORDER, type AppKind } from './contract';
import { platformOf, speak, stopSpeaking, useCanSpeak, useSpeaking } from './speech';

// --- Shared parts ----------------------------------------------------------------------------------

/** A 28 px icon button with the same words in its aria-label and its tooltip. */
export function IconButton({ label, tip, onClick, onMouseDown, disabled, pressed, expanded, className, children }: {
  label: string;
  /** The tooltip, when it says more than the label (e.g. "Makes a new plan. Costs up to $0.75."). */
  tip?: string;
  onClick: (event: MouseEvent<HTMLButtonElement>) => void;
  onMouseDown?: (event: MouseEvent<HTMLButtonElement>) => void;
  disabled?: boolean;
  pressed?: boolean;
  expanded?: boolean;
  className?: string;
  children: ReactNode;
}) {
  return (
    <button
      type="button" className={['bc-icon', className].filter(Boolean).join(' ')} aria-label={label} data-tip={tip ?? label}
      aria-pressed={pressed} aria-expanded={expanded} disabled={disabled} onClick={onClick} onMouseDown={onMouseDown}
    >{children}</button>
  );
}

/** Keeps a pop-up mounted for `exitMs` after it closes, so it can fade out ('closing'). No delay under Calm. */
export function usePresence(open: boolean, exitMs = 90): 'open' | 'closing' | null {
  const [shown, setShown] = useState(open);
  useEffect(() => {
    if (open) { setShown(true); return; }
    if (!shown) return;
    if (motionOff()) { setShown(false); return; }
    const timer = setTimeout(() => setShown(false), exitMs);
    return () => clearTimeout(timer);
  }, [open, shown, exitMs]);
  return open ? 'open' : shown ? 'closing' : null;
}

/** Closes a pop-up on a click outside `box` and on Esc. Esc is taken in the capture phase and marked
 *  as handled, so the workspace does not also go Back. */
export function useDismiss(open: boolean, box: RefObject<HTMLElement | null>, onClose: () => void) {
  const close = useRef(onClose);
  close.current = onClose;
  useEffect(() => {
    if (!open) return;
    const away = (event: PointerEvent) => { if (!box.current?.contains(event.target as Node)) close.current(); };
    const key = (event: KeyboardEvent) => { if (event.key === 'Escape' && !event.defaultPrevented) { event.preventDefault(); event.stopPropagation(); close.current(); } };
    window.addEventListener('pointerdown', away);
    window.addEventListener('keydown', key, true);
    return () => { window.removeEventListener('pointerdown', away); window.removeEventListener('keydown', key, true); };
  }, [open, box]);
}

/** Arrow keys move between the items of a menu; Home and End go to the ends. */
export function menuKeys(event: ReactKeyboardEvent<HTMLElement>) {
  if (!['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(event.key)) return;
  const items = Array.from(event.currentTarget.querySelectorAll<HTMLElement>('[role^="menuitem"]:not([disabled])'));
  if (!items.length) return;
  event.preventDefault();
  const at = items.indexOf(document.activeElement as HTMLElement);
  const next = event.key === 'Home' ? 0 : event.key === 'End' ? items.length - 1
    : event.key === 'ArrowDown' ? (at + 1) % items.length : (at - 1 + items.length) % items.length;
  items[next]?.focus();
}

/** The error words of a refused action. A route that is not built yet says so plainly (no fake success). */
export function actionError(error: unknown, notBuilt: string): string {
  if (errorCode(error) === 'NOT_BUILT') return notBuilt;
  const status = (error as { status?: number } | null)?.status;
  if (status === 0 || error instanceof TypeError) return 'No connection. Try again.';
  const message = error instanceof Error ? error.message : '';
  return message && !/^HTTP \d+$/.test(message) ? message : 'That did not work. Try again.';
}

// --- Copy and Read aloud ---------------------------------------------------------------------------

export function CopyButton({ text, label = 'Copy' }: { text: string; label?: string }) {
  const [state, setState] = useState<'idle' | 'done' | 'failed'>('idle');
  useEffect(() => {
    if (state === 'idle') return;
    const timer = setTimeout(() => setState('idle'), state === 'done' ? 1500 : 5000);
    return () => clearTimeout(timer);
  }, [state]);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(plainText(text));
      setState('done');
    } catch {
      setState('failed');
    }
  };
  return (
    <>
      <IconButton label={state === 'done' ? 'Copied' : label} onClick={() => void copy()} className={state === 'done' ? 'is-done' : undefined}>
        {state === 'done' ? <Check /> : <Copy />}
      </IconButton>
      {state === 'failed' && <span className="bc-act-note is-bad" role="alert">Could not copy. Select the text and press {platformOf() === 'mac' ? 'Cmd' : 'Ctrl'}+C.</span>}
    </>
  );
}

export function ReadAloudButton({ id, text }: { id: string; text: string }) {
  const can = useCanSpeak();
  const speaking = useSpeaking(id);
  if (!can) return null;
  return (
    <IconButton label={speaking ? 'Stop reading' : 'Read aloud'} pressed={speaking} className={speaking ? 'is-on' : undefined}
      onClick={() => { if (speaking) stopSpeaking(); else speak(id, text); }}>
      {speaking ? <Square className="bc-fill" /> : <Volume2 />}
    </IconButton>
  );
}

// --- Try again -------------------------------------------------------------------------------------

export function RetryButton({ app, models, tip, disabled, onRetry }: {
  app: AppKind;
  /** The models the server offers (view.models); empty: no arrow. */
  models: ChatModel[];
  /** "Makes a new plan. Costs up to $0.75." */
  tip: string;
  disabled: boolean;
  onRetry: (model?: ChatModel) => void;
}) {
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLSpanElement>(null);
  const state = usePresence(open);
  useDismiss(open, box, () => setOpen(false));
  return (
    <span className="bc-split" ref={box}>
      <IconButton label="Try again" tip={tip} disabled={disabled} onClick={() => onRetry()}><RotateCcw /></IconButton>
      {models.length > 1 && (
        <IconButton label="Try again with another model" className="bc-icon--arrow" disabled={disabled} expanded={open} onClick={() => setOpen((value) => !value)}>
          <ChevronDown />
        </IconButton>
      )}
      {state && (
        <div className="bc-pop bc-pop--up" role="menu" data-state={state} aria-label="Try again with" onKeyDown={menuKeys}>
          {MODEL_ORDER.filter((id) => models.includes(id)).map((id) => (
            <button key={id} type="button" role="menuitem" onClick={() => { setOpen(false); onRetry(id); }}>
              <span>Try again with {MODEL_LABELS[id].label}</span>
              {app === 'desktop' && <small>{modelName(id, app)}</small>}
            </button>
          ))}
        </div>
      )}
    </span>
  );
}

// --- Thumbs ----------------------------------------------------------------------------------------

export const FEEDBACK_REASONS: Array<{ id: FeedbackReason; label: string }> = [
  { id: 'wrong-part', label: 'Wrong part of the page' },
  { id: 'not-what-i-asked', label: 'Did not do what I asked' },
  { id: 'broke-layout', label: 'Broke the layout' },
  { id: 'too-slow', label: 'Too slow' },
  { id: 'other', label: 'Other' },
];
export const NOTE_MAX = 300;

export interface NextSteps {
  /** Try again (same model), or null when the reply cannot be tried again. */
  retry: (() => void) | null;
  /** Try again with Best quality, or null (already Best quality, or no try again). */
  retryBest: (() => void) | null;
  /** "Roll back to V{n}" when the reply made a version, or null. */
  rollBack: { label: string; run: () => void } | null;
}

/** Under an AI engine reply: Read aloud, Copy, Try again, thumbs; thumbs down opens the reason box. */
export function ReplyActions({ reply, app, speech, retry, next, busy, onFeedback }: {
  reply: ChatMessage;
  app: AppKind;
  /** What Read aloud says (the text, a plan's summary and steps). */
  speech: string;
  /** Try again, or null when this reply cannot be tried again. */
  retry: { tip: string; models: ChatModel[]; run: (model?: ChatModel) => void } | null;
  next: NextSteps;
  busy: boolean;
  /** Null: no thumbs (a free quick answer). */
  onFeedback: ((reply: ChatMessage, feedback: ChatFeedbackInput) => Promise<void>) | null;
}) {
  const [vote, setVote] = useState<'up' | 'down' | null>(reply.feedback?.vote ?? null);
  const [sending, setSending] = useState<'up' | 'down' | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [box, setBox] = useState<'closed' | 'open' | 'saved'>('closed');
  useEffect(() => { setVote(reply.feedback?.vote ?? null); }, [reply.feedback?.vote]);

  const send = async (feedback: ChatFeedbackInput) => {
    if (!onFeedback) return false;
    setSending(feedback.vote ?? vote);
    setError(null);
    try {
      await onFeedback(reply, feedback);
      setVote(feedback.vote);
      return true;
    } catch (failure) {
      setError(actionError(failure, 'This server cannot save feedback yet.'));
      return false;
    } finally {
      setSending(null);
    }
  };

  return (
    <>
      <div className="bc-acts">
        <ReadAloudButton id={reply.id} text={speech} />
        <CopyButton text={reply.text} />
        {retry && <RetryButton app={app} models={retry.models} tip={retry.tip} disabled={busy} onRetry={retry.run} />}
        {onFeedback && (
          <>
            <IconButton label={vote === 'up' ? 'Remove the thumbs up' : 'Good reply'} pressed={vote === 'up'} className={vote === 'up' ? 'is-on' : undefined}
              disabled={sending != null} onClick={() => { setBox('closed'); void send({ vote: vote === 'up' ? null : 'up' }); }}>
              <ThumbsUp className={vote === 'up' ? 'bc-fill' : undefined} />
            </IconButton>
            <IconButton label={vote === 'down' ? 'Remove the thumbs down' : 'Bad reply'} pressed={vote === 'down'} expanded={box !== 'closed'} className={vote === 'down' ? 'is-on' : undefined}
              disabled={sending != null}
              onClick={() => {
                if (vote === 'down') { setBox('closed'); void send({ vote: null }); return; }
                setError(null);
                setBox((state) => (state === 'closed' ? 'open' : 'closed'));
              }}>
              <ThumbsDown className={vote === 'down' ? 'bc-fill' : undefined} />
            </IconButton>
          </>
        )}
        {error && box === 'closed' && <span className="bc-act-note is-bad" role="alert">{error}</span>}
      </div>
      {box !== 'closed' && (
        <FeedbackBox app={app} saved={box === 'saved'} sending={sending === 'down'} error={error} next={next} busy={busy}
          onClose={() => { setBox('closed'); setError(null); }}
          onSend={async (reason, note) => { if (await send({ vote: 'down', ...(reason ? { reason } : {}), ...(note ? { note } : {}) })) setBox('saved'); }} />
      )}
    </>
  );
}

function FeedbackBox({ app, saved, sending, error, next, busy, onSend, onClose }: {
  app: AppKind; saved: boolean; sending: boolean; error: string | null; next: NextSteps; busy: boolean;
  onSend: (reason: FeedbackReason | null, note: string) => void; onClose: () => void;
}) {
  const [reason, setReason] = useState<FeedbackReason | null>(null);
  const [note, setNote] = useState('');
  const steps = [next.retry, next.retryBest, next.rollBack].some(Boolean);
  return (
    <div className="bc-fb" role="group" aria-label="What went wrong?">
      <div className="bc-fb__head">
        <b>{saved ? (app === 'web' ? 'Saved. The Manasites team can read this.' : 'Saved with this chat.') : 'What went wrong?'}</b>
        <IconButton label="Close" onClick={onClose}><X /></IconButton>
      </div>
      {!saved && (
        <>
          <div className="bc-fb__reasons" role="radiogroup" aria-label="Reason">
            {FEEDBACK_REASONS.map((item) => (
              <button key={item.id} type="button" role="radio" aria-checked={reason === item.id} className="bc-choice" onClick={() => setReason((value) => (value === item.id ? null : item.id))}>{item.label}</button>
            ))}
          </div>
          <textarea className="bc-fb__note" rows={2} maxLength={NOTE_MAX} value={note} placeholder="Add a note (optional)" aria-label="A note (optional)"
            onChange={(event) => setNote(event.target.value.slice(0, NOTE_MAX))} />
          <div className="bc-fb__row">
            <span className="bc-fb__count">{note.length > NOTE_MAX - 60 ? `${NOTE_MAX - note.length} characters left` : ''}</span>
            <button type="button" className="bc-btn bc-btn--main" disabled={sending} onClick={() => onSend(reason, note.trim())}>{sending ? 'Sending…' : 'Send'}</button>
          </div>
          {error && <p className="bc-fb__error" role="alert">{error}</p>}
        </>
      )}
      {steps && (
        <div className="bc-fb__next">
          {next.retry && <button type="button" className="bc-btn" disabled={busy} onClick={next.retry}><RotateCcw />Try again</button>}
          {next.retryBest && <button type="button" className="bc-btn" disabled={busy} onClick={next.retryBest}><RotateCcw />Try again with Best quality</button>}
          {next.rollBack && <button type="button" className="bc-btn" disabled={busy} onClick={next.rollBack.run}><RotateCcw />{next.rollBack.label}<small>Free</small></button>}
        </div>
      )}
    </div>
  );
}

// --- Under the person's request ----------------------------------------------------------------------

export function RequestActions({ message, busy, editable, onEdit }: { message: ChatMessage; busy: boolean; editable: boolean; onEdit: (message: ChatMessage) => void }) {
  return (
    <div className="bc-acts bc-acts--user">
      {editable && (
        <IconButton label="Edit" tip={busy ? 'Stop the run first.' : 'Edit'} disabled={busy} onClick={() => onEdit(message)}><Pencil /></IconButton>
      )}
      <CopyButton text={message.text} />
    </div>
  );
}
