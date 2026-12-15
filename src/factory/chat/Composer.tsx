// The build chat's message box (chat workspace v2; props: contract.ts ComposerProps). One rounded box:
// picture chips and the page and part chips on top, the text (it grows to 200 px), then one row: "+"
// (Add a picture, Point at a part of the page, a difference from the last check) and the model pill on
// the left, the mic and the send button on the right. While a plan or apply runs, send is Stop (F7).
// Under the box: the cost hint, or why nothing can be sent now. Enter sends, Shift+Enter is a new line,
// Up arrow in an empty box edits the last request. Pictures come in by paste, drop or the "+" menu
// (Attachments.tsx); they are the only API calls of this side (api.chatAttach, api.chatDetach).
import { useEffect, useRef, useState, type ClipboardEvent, type KeyboardEvent as ReactKeyboardEvent } from 'react';
import { ArrowUp, ChevronLeft, ChevronRight, Crosshair, FileText, ImagePlus, Mic, Pencil, Plus, RotateCcw, Square, X } from 'lucide-react';
import { PICTURE_TEXT, PictureChips, useDropZone, usePictures, useViewer } from './Attachments';
import type { ComposerProps } from './contract';
import { IconButton, menuKeys, useDismiss, usePresence } from './MessageActions';
import { ModelPicker } from './ModelPicker';
import { dictationHint, listen, micMode, pageAllowsMic, platformOf, withSpoken, type Listening } from './speech';

const MAX_HEIGHT = 200;
const MAX_TEXT = 2000;
export const TEXT_CUT = 'The box holds 2,000 characters. The rest was not pasted.';
const MIC_NOTE_KEY = 'manasites-chat-mic-note';
const PICTURE_NOTE_KEY = 'manasites-chat-picture-note';
export const MIC_FIRST_USE = 'Your browser turns speech into text. The sound goes to the browser’s speech service.';

const readList = (key: string): string[] => { try { const value = JSON.parse(localStorage.getItem(key) ?? '[]'); return Array.isArray(value) ? value.filter((entry) => typeof entry === 'string') : []; } catch { return []; } };
const writeList = (key: string, list: string[]) => { try { localStorage.setItem(key, JSON.stringify(list.slice(-200))); } catch { /* this visit only */ } };
const flag = (key: string) => { try { return localStorage.getItem(key) === '1'; } catch { return false; } };
const setFlag = (key: string) => { try { localStorage.setItem(key, '1'); } catch { /* this visit only */ } };

export function Composer(props: ComposerProps) {
  const {
    jobId, chatId, app, text, onText, part, pageName, phone, onClearPart, pictures, setPictures, maxPictures, maxPictureBytes,
    model, models, onModel, pricing, notice, locked, canSend, sending, hint, onSend, stoppable, stopping, onStop,
    busyElsewhere, onOpenChat, editNote, onRollBack, onDismissEditNote, onEditLast, differences, onPickDifference, onPoint, box, dropZone,
  } = props;
  const adder = usePictures({ jobId, chatId, pictures, setPictures, maxPictures, maxPictureBytes });
  const viewer = useViewer();
  const file = useRef<HTMLInputElement>(null);
  const canAdd = Boolean(chatId) && !locked;
  useDropZone(dropZone, canAdd, (files) => adder.add(files));

  // The box grows with the text, up to MAX_HEIGHT, then scrolls.
  useEffect(() => {
    const area = box.current;
    if (!area) return;
    area.style.height = 'auto';
    area.style.height = `${Math.min(MAX_HEIGHT, area.scrollHeight)}px`;
  }, [text, box]);

  const uploading = pictures.some((picture) => picture.status === 'uploading');
  const failed = pictures.some((picture) => picture.status === 'failed');
  const ready = canSend && !uploading && !failed && !stoppable && !sending;

  // The privacy line: the first time pictures are added in a chat, until that message goes.
  const [privacyFor, setPrivacyFor] = useState<string | null>(null);
  useEffect(() => {
    if (!chatId) return;
    if (!pictures.length) { if (privacyFor === chatId) setPrivacyFor(null); return; }
    if (privacyFor === chatId) return;
    const seen = readList(PICTURE_NOTE_KEY);
    if (seen.includes(chatId)) return;
    setPrivacyFor(chatId);
    writeList(PICTURE_NOTE_KEY, [...seen, chatId]);
  }, [pictures.length, chatId, privacyFor]);

  // --- "+" menu ---
  const [menu, setMenu] = useState<'closed' | 'main' | 'differences'>('closed');
  const shownMenu = useRef<'main' | 'differences'>('main');
  if (menu !== 'closed') shownMenu.current = menu;
  const plus = useRef<HTMLDivElement>(null);
  const plusMenu = useRef<HTMLDivElement>(null);
  const menuState = usePresence(menu !== 'closed');
  useDismiss(menu !== 'closed', plus, () => setMenu('closed'));
  useEffect(() => { if (menu !== 'closed') plusMenu.current?.querySelector<HTMLElement>('[role="menuitem"]:not([disabled])')?.focus(); }, [menu]);
  const full = pictures.length >= maxPictures;

  // --- Mic ---
  const mic = micMode(app);
  const platform = platformOf();
  const [listening, setListening] = useState(false);
  const [micLine, setMicLine] = useState<{ text: string; bad?: boolean } | null>(null);
  const session = useRef<Listening | null>(null);
  const before = useRef('');
  const latest = useRef(text);
  latest.current = text;
  useEffect(() => () => session.current?.stop(), []);
  useEffect(() => { if (locked) session.current?.stop(); }, [locked]);
  useEffect(() => { session.current?.stop(); }, [chatId]);
  useEffect(() => {
    if (!micLine || listening) return;
    const timer = setTimeout(() => setMicLine(null), micLine.bad ? 9000 : 7000);
    return () => clearTimeout(timer);
  }, [micLine, listening]);
  const toggleMic = () => {
    if (mic === 'system') { box.current?.focus(); setMicLine({ text: dictationHint(platform) }); return; }
    if (listening) { session.current?.stop(); return; }
    if (!pageAllowsMic()) {
      box.current?.focus();
      setMicLine({ text: `This page cannot use the microphone yet.${platform === 'other' ? '' : ` ${dictationHint(platform).replace(/\.$/, '')} instead.`}`, bad: true });
      return;
    }
    before.current = latest.current;
    const started = listen(
      (heard) => {
        const next = withSpoken(before.current, heard, MAX_TEXT);
        onText(next);
        if (next.length >= MAX_TEXT) session.current?.stop();
      },
      (error) => { session.current = null; setListening(false); setMicLine(error ? { text: error, bad: true } : null); },
    );
    if (!started) { setMicLine({ text: 'Speech input stopped. Try again.', bad: true }); return; }
    session.current = started;
    setListening(true);
    if (!flag(MIC_NOTE_KEY)) { setFlag(MIC_NOTE_KEY); setMicLine({ text: MIC_FIRST_USE }); } else setMicLine(null);
    box.current?.focus();
  };

  const keys = (event: ReactKeyboardEvent<HTMLTextAreaElement>) => {
    if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing) {
      event.preventDefault();
      if (ready) { session.current?.stop(); onSend(); }
      return;
    }
    if (event.key === 'ArrowUp' && !text && !pictures.length && !event.shiftKey && !event.altKey && !event.ctrlKey && !event.metaKey) {
      event.preventDefault();
      onEditLast();
    }
  };
  const paste = (event: ClipboardEvent<HTMLTextAreaElement>) => {
    const files = Array.from(event.clipboardData?.files ?? []);
    const plain = event.clipboardData?.getData('text/plain') ?? '';
    if (!files.length || plain) {
      // The box keeps the first 2,000 characters; say so when a paste is cut.
      const field = event.currentTarget;
      const room = MAX_TEXT - (field.value.length - Math.abs((field.selectionEnd ?? 0) - (field.selectionStart ?? 0)));
      if (plain.length > room) adder.setError(TEXT_CUT);
      return;
    }
    event.preventDefault();
    const images = files.filter((entry) => entry.type.startsWith('image/'));
    if (!canAdd) return;
    if (!images.length) { adder.setError(PICTURE_TEXT.type); return; }
    // A pasted screenshot has no real name ("Screenshot"); a copied file keeps its name.
    adder.add(images, true);
  };

  const placeholder = busyElsewhere ? 'The AI engine is working in another chat.' : 'Ask for a change, or paste a screenshot…';
  const chips = pictures.length > 0 || pageName || part;
  return (
    <form className="bc-composer" onSubmit={(event) => { event.preventDefault(); if (ready) onSend(); }}>
      {busyElsewhere && (
        <div className="bc-strip" role="status">
          <i className="bc-live" aria-hidden />
          <span>The AI engine is working in “<b title={busyElsewhere.title}>{busyElsewhere.title}</b>”.</span>
          <button type="button" className="bc-link" onClick={() => onOpenChat(busyElsewhere.chatId)}>Open that chat</button>
        </div>
      )}
      {editNote && (
        <div className="bc-strip bc-strip--edit" role="status">
          <Pencil aria-hidden />
          <div className="bc-strip__body">
            <span>{editNote.text}</span>
            {editNote.rollBack && <button type="button" className="bc-btn" onClick={() => onRollBack(editNote.rollBack!)}><RotateCcw />Roll back to V{editNote.rollBack.n}<small>Free</small></button>}
          </div>
          <IconButton label="Close the note" onClick={onDismissEditNote}><X /></IconButton>
        </div>
      )}
      <div className={`bc-box${locked ? ' is-off' : ''}${listening ? ' is-listening' : ''}`}>
        {chips && (
          <div className="bc-chips">
            <PictureChips pictures={pictures} onRemove={adder.remove} onRetry={adder.retry}
              onOpen={(picture) => viewer.open(picture.blob ? { blob: picture.blob, name: picture.name || 'Screenshot' } : { src: picture.thumb, name: picture.name || 'Screenshot' })} />
            {(pageName || part) && (
              <span className="bc-chips__context">
                {pageName && <span className="bc-chip" title="The page the change is for">{pageName}{phone ? ' · phone' : ''}</span>}
                {part && (
                  <span className="bc-chip is-part" title={part.label}><Crosshair aria-hidden /><span>{part.label}</span>
                    <button type="button" className="bc-x" aria-label="Clear the part" onClick={onClearPart}><X /></button>
                  </span>
                )}
              </span>
            )}
          </div>
        )}
        {privacyFor === chatId && pictures.length > 0 && <p className="bc-boxnote">{PICTURE_TEXT.privacy}</p>}
        {adder.error && (
          <p className="bc-boxnote is-bad" role="alert">
            <span>{adder.error}</span>
            <button type="button" className="bc-x" aria-label="Close the message" onClick={() => adder.setError(null)}><X /></button>
          </p>
        )}
        {failed && !adder.error && <p className="bc-boxnote is-bad" role="alert"><span>{pictures.find((picture) => picture.status === 'failed')?.error ?? 'A picture did not upload.'} Try again, or remove it.</span></p>}
        <textarea
          ref={box} rows={1} value={text} maxLength={MAX_TEXT} disabled={locked}
          aria-label="Ask for a change"
          placeholder={placeholder}
          onChange={(event) => { if (listening) session.current?.stop(); onText(event.target.value); if (micLine && !micLine.bad) setMicLine(null); }}
          onKeyDown={keys}
          onPaste={paste}
        />
        <div className="bc-box__row">
          <div className="bc-box__side">
            <div className="bc-plus" ref={plus}>
              <button type="button" className="bc-round bc-round--ghost" aria-label="Add a picture or a part of the page" data-tip="Add" aria-haspopup="menu" aria-expanded={menu !== 'closed'} disabled={locked}
                onClick={() => setMenu((value) => (value === 'closed' ? 'main' : 'closed'))}><Plus /></button>
              {menuState && (
                <div ref={plusMenu} className="bc-pop bc-pop--up bc-pop--plus" role="menu" aria-label="Add" data-state={menuState} onKeyDown={menuKeys}>
                  {shownMenu.current === 'main' ? (
                    <>
                      <button type="button" role="menuitem" disabled={!canAdd || full} onClick={() => { setMenu('closed'); file.current?.click(); }}>
                        <ImagePlus aria-hidden /><span>Add a picture</span>{full ? <small>{maxPictures} of {maxPictures}</small> : <small>PNG, JPEG, WebP</small>}
                      </button>
                      <button type="button" role="menuitem" onClick={() => { setMenu('closed'); onPoint(); }}>
                        <Crosshair aria-hidden /><span>Point at a part of the page</span>
                      </button>
                      <button type="button" role="menuitem" disabled={!differences.length} onClick={() => setMenu('differences')}>
                        <FileText aria-hidden /><span>Differences from the last check</span>{differences.length ? <><small>{differences.length}</small><ChevronRight aria-hidden /></> : <small>None</small>}
                      </button>
                      <p className="bc-pop__foot">You can also paste or drop a picture.</p>
                    </>
                  ) : (
                    <>
                      <button type="button" role="menuitem" className="bc-pop__back" onClick={() => setMenu('main')}><ChevronLeft aria-hidden /><span>From the last check</span></button>
                      <div className="bc-pop__list">
                        {differences.map((item) => (
                          <button key={item.id} type="button" role="menuitem" title={item.text} onClick={() => { setMenu('closed'); onPickDifference(item); }}><FileText aria-hidden /><span>{item.text}</span></button>
                        ))}
                      </div>
                    </>
                  )}
                </div>
              )}
            </div>
            <ModelPicker app={app} model={model} models={models} pricing={pricing} disabled={locked} onModel={onModel} />
          </div>
          <div className="bc-box__side">
            {mic && (
              <button type="button" className={`bc-round bc-round--ghost bc-mic${listening ? ' is-on' : ''}`} disabled={locked}
                aria-label={listening ? 'Stop listening' : mic === 'system' ? 'Dictate' : 'Speak'} aria-pressed={mic === 'browser' ? listening : undefined}
                data-tip={listening ? 'Stop listening' : mic === 'system' ? dictationHint(platform) : 'Speak your request'}
                onMouseDown={(event) => event.preventDefault()} onClick={toggleMic}><Mic /></button>
            )}
            {stoppable ? (
              <button type="button" className="bc-round bc-round--stop" aria-label="Stop" data-tip={stopping ? 'Stopping…' : 'Stop the run'} disabled={stopping} onClick={onStop}>
                {stopping ? <span className="bc-dot-spin" aria-hidden /> : <Square className="bc-fill" />}
              </button>
            ) : (
              <button type="submit" className="bc-round bc-round--send" aria-label="Plan it" data-tip="Plan it (Enter)" disabled={!ready}>
                {sending ? <span className="bc-dot-spin" aria-hidden /> : <ArrowUp />}
              </button>
            )}
          </div>
        </div>
      </div>
      <div className="bc-under">
        {micLine
          ? <span className={`bc-hint bc-hint--mic${micLine.bad ? ' is-bad' : ''}`} role="status"><Mic aria-hidden />{micLine.text}</span>
          : <span className={`bc-hint${notice ? ' is-notice' : ''}`} role={notice ? 'status' : undefined}>{notice ?? hint}</span>}
        <span className="bc-keys">Enter to send · Shift+Enter for a new line</span>
      </div>
      <input ref={file} type="file" accept="image/png,image/jpeg,image/webp" multiple hidden tabIndex={-1}
        onChange={(event) => { adder.add(Array.from(event.target.files ?? [])); event.target.value = ''; }} />
      {viewer.node}
    </form>
  );
}
