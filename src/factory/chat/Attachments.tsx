// Pictures in the build chat (chat workspace v2, F5). Three ways in: paste (Ctrl+V) into the box, drop
// a file anywhere on the chat column, or "+" → "Add a picture". Each picture is made smaller in the
// browser (imageScale.ts), then uploaded with api.chatAttach (the only API calls of the thread side,
// with api.chatDetach). Chips show a 64 px picture, a progress ring, a "×" and, after a failed upload,
// "Try again". A click opens the picture large. In the thread, a request's pictures are thumbnails.
import { useEffect, useRef, useState, type RefObject } from 'react';
import { createPortal } from 'react-dom';
import { AlertTriangle, ImageOff, RotateCcw, X } from 'lucide-react';
import { api, errorCode } from '../api';
import type { ChatAttachment } from '../chatTypes';
import type { ComposerPicture } from './contract';
import { isPictureType, PictureError, scalePicture } from './imageScale';
import { usePresence } from './MessageActions';

export const PICTURE_TEXT = {
  many: (max: number) => `You can add ${max} picture${max === 1 ? '' : 's'} to one message.`,
  type: 'This file is not a picture we can read. Use PNG, JPEG or WebP.',
  large: 'This picture is too large, even after we made it smaller.',
  unreadable: 'This picture could not be read.',
  privacy: 'Pictures go to the AI engine with your request. Do not add passwords or private data.',
};

/** The chip's words for a failed upload. A route that is not built yet says so (no fake success). */
export function uploadErrorText(error: unknown): string {
  const code = errorCode(error);
  const status = (error as { status?: number } | null)?.status ?? 0;
  if (code === 'NOT_BUILT' || status === 501) return 'This server cannot take pictures yet.';
  if (status === 413) return PICTURE_TEXT.large;
  if (status === 415) return PICTURE_TEXT.type;
  if (status === 429) return 'Too many pictures in a short time. Wait a few minutes.';
  const message = error instanceof Error ? error.message : '';
  return message || 'The picture did not upload.';
}

/** The name a chip shows: the file name, or "Screenshot" for a pasted picture. */
export const pictureName = (name: string | null) => name || 'Screenshot';
/** Browsers name every pasted picture "image.png": that is a screenshot, not a file name. */
export const pastedName = (file: File) => (!file.name || /^image\.(png|jpe?g|webp|gif)$/i.test(file.name) ? null : file.name);

let made = 0;
const newKey = () => `pic-${Date.now().toString(36)}-${(made += 1)}`;
/** Uploads in progress, by chip key (the chip's "×" stops one). */
const uploads = new Map<string, AbortController>();

export interface PictureAdder {
  /** Adds files (from paste, drop or the file picker). `pasted`: no file names. */
  add: (files: File[], pasted?: boolean) => void;
  remove: (picture: ComposerPicture) => void;
  retry: (picture: ComposerPicture) => void;
  /** The last refusal (too many, wrong type, too large, unreadable), or null. */
  error: string | null;
  setError: (error: string | null) => void;
}

export function usePictures({ jobId, chatId, pictures, setPictures, maxPictures, maxPictureBytes }: {
  jobId: string; chatId: string | null; pictures: ComposerPicture[];
  setPictures: (update: (list: ComposerPicture[]) => ComposerPicture[]) => void;
  maxPictures: number; maxPictureBytes: number;
}): PictureAdder {
  const [error, setError] = useState<string | null>(null);
  const count = useRef(pictures.length);
  useEffect(() => { count.current = pictures.length; }, [pictures.length]);

  const patch = (key: string, change: Partial<ComposerPicture>) => setPictures((list) => list.map((item) => (item.key === key ? { ...item, ...change } : item)));

  const upload = (key: string, blob: Blob, name: string | null) => {
    if (!chatId) return;
    uploads.get(key)?.abort();
    const controller = new AbortController();
    uploads.set(key, controller);
    patch(key, { status: 'uploading', progress: 0, error: null });
    const body = name && typeof File !== 'undefined' ? new File([blob], name, { type: blob.type }) : blob;
    api.chatAttach(jobId, chatId, body, (fraction) => patch(key, { progress: Math.min(0.99, fraction) }), controller.signal)
      .then((attachment) => patch(key, { status: 'ready', progress: 1, attachment, error: null }))
      .catch((failure: unknown) => { if (errorCode(failure) !== 'ABORTED') patch(key, { status: 'failed', error: uploadErrorText(failure) }); })
      .finally(() => { if (uploads.get(key) === controller) uploads.delete(key); });
  };

  const add = (files: File[], pasted = false) => {
    setError(null);
    if (!chatId || !files.length) return;
    const room = Math.max(0, maxPictures - count.current);
    if (files.length > room) setError(PICTURE_TEXT.many(maxPictures));
    const taken = files.slice(0, room);
    const wrong = taken.filter((file) => !isPictureType(file.type));
    if (wrong.length) setError(PICTURE_TEXT.type);
    const good = taken.filter((file) => isPictureType(file.type));
    if (!good.length) return;
    count.current += good.length;
    const chips: ComposerPicture[] = good.map((file) => ({ key: newKey(), name: pasted ? pastedName(file) : file.name || null, thumb: '', status: 'uploading', progress: 0, attachment: null, error: null }));
    setPictures((list) => [...list, ...chips]);
    chips.forEach((chip, index) => {
      scalePicture(good[index], { maxBytes: maxPictureBytes })
        .then((scaled) => {
          patch(chip.key, { thumb: scaled.thumb, blob: scaled.blob });
          upload(chip.key, scaled.blob, chip.name);
        })
        .catch((failure: unknown) => {
          count.current = Math.max(0, count.current - 1);
          setPictures((list) => list.filter((item) => item.key !== chip.key));
          const problem = failure instanceof PictureError ? failure.problem : 'unreadable';
          setError(problem === 'large' ? PICTURE_TEXT.large : problem === 'type' ? PICTURE_TEXT.type : PICTURE_TEXT.unreadable);
        });
    });
  };

  const remove = (picture: ComposerPicture) => {
    uploads.get(picture.key)?.abort();
    uploads.delete(picture.key);
    // Only a picture uploaded from this box is removed on the server. A picture of an older request
    // (an edit under rule B) belongs to that request and stays.
    if (picture.attachment && picture.blob) void api.chatDetach(jobId, picture.attachment.id).catch(() => { /* removed after 24 hours anyway */ });
    count.current = Math.max(0, count.current - 1);
    setPictures((list) => list.filter((item) => item.key !== picture.key));
    setError(null);
  };

  const retry = (picture: ComposerPicture) => { if (picture.blob) upload(picture.key, picture.blob, picture.name); };

  return { add, remove, retry, error, setError };
}

/** Listens for picture files dropped on `zone` (the chat column) and marks it with data-dropping="true"
 *  while a file is over it. Files dropped elsewhere in the window are refused, so the page never
 *  opens the file in place of the app. */
export function useDropZone(zone: RefObject<HTMLElement | null>, enabled: boolean, onFiles: (files: File[]) => void) {
  const handler = useRef(onFiles);
  handler.current = onFiles;
  useEffect(() => {
    const element = zone.current;
    if (!element || !enabled) return;
    let depth = 0;
    const hasFiles = (event: DragEvent) => Array.from(event.dataTransfer?.types ?? []).includes('Files');
    const clear = () => { depth = 0; element.removeAttribute('data-dropping'); };
    const enter = (event: DragEvent) => { if (!hasFiles(event)) return; event.preventDefault(); depth += 1; element.setAttribute('data-dropping', 'true'); };
    const over = (event: DragEvent) => { if (!hasFiles(event)) return; event.preventDefault(); if (event.dataTransfer) event.dataTransfer.dropEffect = 'copy'; };
    const leave = (event: DragEvent) => { if (!hasFiles(event)) return; depth = Math.max(0, depth - 1); if (!depth) element.removeAttribute('data-dropping'); };
    const drop = (event: DragEvent) => {
      if (!hasFiles(event)) return;
      event.preventDefault();
      clear();
      const files = Array.from(event.dataTransfer?.files ?? []);
      if (files.length) handler.current(files);
    };
    const refuse = (event: DragEvent) => { if (hasFiles(event) && !element.contains(event.target as Node)) { event.preventDefault(); if (event.dataTransfer) event.dataTransfer.dropEffect = 'none'; } };
    element.addEventListener('dragenter', enter);
    element.addEventListener('dragover', over);
    element.addEventListener('dragleave', leave);
    element.addEventListener('drop', drop);
    window.addEventListener('dragover', refuse);
    window.addEventListener('drop', refuse);
    window.addEventListener('dragend', clear);
    return () => {
      element.removeEventListener('dragenter', enter);
      element.removeEventListener('dragover', over);
      element.removeEventListener('dragleave', leave);
      element.removeEventListener('drop', drop);
      window.removeEventListener('dragover', refuse);
      window.removeEventListener('drop', refuse);
      window.removeEventListener('dragend', clear);
      clear();
    };
  }, [zone, enabled]);
}

/** The upload ring over a chip: the real progress, or a turning ring while the picture is made smaller. */
function Ring({ value }: { value: number }) {
  const r = 11;
  const length = 2 * Math.PI * r;
  const known = value > 0;
  return (
    <svg className={`bc-ring${known ? '' : ' is-wait'}`} viewBox="0 0 28 28" aria-hidden>
      <circle cx="14" cy="14" r={r} className="bc-ring__track" />
      <circle cx="14" cy="14" r={r} className="bc-ring__bar" strokeDasharray={length} strokeDashoffset={known ? length * (1 - value) : length * 0.72} />
    </svg>
  );
}

/** The composer's picture chips. */
export function PictureChips({ pictures, onOpen, onRemove, onRetry }: {
  pictures: ComposerPicture[];
  onOpen: (picture: ComposerPicture) => void;
  onRemove: (picture: ComposerPicture) => void;
  onRetry: (picture: ComposerPicture) => void;
}) {
  return (
    <>
      {pictures.map((picture) => {
        const name = pictureName(picture.name);
        const state = picture.status === 'uploading' ? `Uploading, ${Math.round(picture.progress * 100)}%` : picture.status === 'failed' ? `Did not upload: ${picture.error ?? ''}` : 'Ready';
        return (
          <div key={picture.key} className={`bc-pic is-${picture.status}`} title={`${name} · ${state}`}>
            <button type="button" className="bc-pic__open" aria-label={`Open ${name} large. ${state}`} disabled={!picture.thumb} onClick={() => onOpen(picture)}>
              {picture.thumb ? <img src={picture.thumb} alt="" draggable={false} /> : <span className="bc-pic__blank" />}
            </button>
            {picture.status === 'uploading' && <Ring value={picture.progress} />}
            {picture.status === 'failed' && (
              <button type="button" className="bc-pic__retry" aria-label={`Try again: upload ${name}`} data-tip="Try again" disabled={!picture.blob} onClick={() => onRetry(picture)}>
                {picture.blob ? <RotateCcw /> : <AlertTriangle />}
              </button>
            )}
            <button type="button" className="bc-pic__x" aria-label={`Remove ${name}`} onClick={() => onRemove(picture)}><X /></button>
          </div>
        );
      })}
    </>
  );
}

/** A stored picture as a 64 px thumbnail; a grey tile when it cannot load. */
export function StoredThumb({ jobId, attachment, onOpen, onRemove }: { jobId: string; attachment: ChatAttachment; onOpen: (src: string, name: string) => void; onRemove?: () => void }) {
  const [broken, setBroken] = useState(false);
  const src = api.chatAttachmentUrl(jobId, attachment.id);
  const name = pictureName(attachment.name);
  return (
    <div className={`bc-pic is-ready${broken ? ' is-broken' : ''}`} title={`${name} · ${attachment.width} × ${attachment.height}`}>
      <button type="button" className="bc-pic__open" aria-label={`Open ${name} large`} disabled={broken} onClick={() => onOpen(src, name)}>
        {broken ? <span className="bc-pic__blank"><ImageOff aria-hidden /></span> : <img src={src} alt="" loading="lazy" draggable={false} onError={() => setBroken(true)} />}
      </button>
      {onRemove && <button type="button" className="bc-pic__x" aria-label={`Remove ${name}`} onClick={onRemove}><X /></button>}
    </div>
  );
}

// --- The large view --------------------------------------------------------------------------------

interface Shown { src?: string; blob?: Blob; name: string }

/** A picture viewer: `open({ src | blob, name })`; render `node` once. Esc or a click outside closes it. */
export function useViewer() {
  const [item, setItem] = useState<Shown | null>(null);
  const last = useRef<Shown | null>(null);
  if (item) last.current = item;
  const state = usePresence(item != null, 120);
  return {
    open: (shown: Shown) => setItem(shown),
    node: state && last.current ? <Viewer item={last.current} state={state} onClose={() => setItem(null)} /> : null,
  };
}

function Viewer({ item, state, onClose }: { item: Shown; state: 'open' | 'closing'; onClose: () => void }) {
  const [url, setUrl] = useState<string | null>(item.src ?? null);
  const [broken, setBroken] = useState(false);
  const close = useRef<HTMLButtonElement>(null);
  const done = useRef(onClose);
  done.current = onClose;
  useEffect(() => {
    if (!item.blob) { setUrl(item.src ?? null); return; }
    const made = URL.createObjectURL(item.blob);
    setUrl(made);
    return () => URL.revokeObjectURL(made);
  }, [item.blob, item.src]);
  useEffect(() => {
    const before = document.activeElement as HTMLElement | null;
    close.current?.focus();
    const key = (event: KeyboardEvent) => {
      if (event.key === 'Escape') { event.preventDefault(); event.stopPropagation(); done.current(); }
      if (event.key === 'Tab') { event.preventDefault(); close.current?.focus(); }
    };
    window.addEventListener('keydown', key, true);
    return () => { window.removeEventListener('keydown', key, true); before?.focus?.(); };
  }, []);
  if (typeof document === 'undefined') return null;
  return createPortal(
    <div className="bc-viewer" role="dialog" aria-modal="true" aria-label={item.name} data-state={state} onClick={(event) => { if (event.target === event.currentTarget) onClose(); }}>
      <figure className="bc-viewer__panel">
        <div className="bc-viewer__bar">
          <figcaption title={item.name}>{item.name}</figcaption>
          <button ref={close} type="button" className="bc-viewer__close" aria-label="Close" onClick={onClose}><X /></button>
        </div>
        {url && !broken
          ? <img src={url} alt={item.name} onError={() => setBroken(true)} />
          : <p className="bc-viewer__none"><ImageOff aria-hidden />This picture could not be shown.</p>}
      </figure>
    </div>,
    document.body,
  );
}
