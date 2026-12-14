// The website picture of the new-build wizard, kept by the wizard (owner 2026-12-13: "Is this your
// website?" took a new picture after every Back / Next). The run belongs to the wizard, not to its step:
// it keeps going while the owner is on Store, App keys or Review, and the step shows it again at once.
// Its own module (no window at load), so the rules can be tested without a browser.
import { useEffect, useRef, useState } from 'react';
import { api } from './api';
import type { PreviewRun } from './types';

/** The run the wizard keeps (in its draft too): its id and the source it shows (previewKey). */
export interface KeptPreview { id: string; key: string }
export type PreviewSource = { path?: string; url?: string };
/** What step 2 takes a picture of: the files when they can run (canPictureFiles), else the link. */
export function previewSourceOf(reactFilesPath: string, siteUrl: string, canRun: boolean): PreviewSource | null {
  return reactFilesPath && canRun ? { path: reactFilesPath } : siteUrl.trim() ? { url: siteUrl.trim() } : null;
}
/** One string per source: a new zip (a new folder) or another link is another picture. */
export const previewKey = (source: PreviewSource | null) => (source ? JSON.stringify([source.path ?? null, source.url ?? null]) : '');
const FINISHED: PreviewRun['phase'][] = ['done', 'failed', 'stopped'];

/** One address per picture for the whole session (the server's URL carries a time stamp): Back / Next
 *  and the review then show it from the browser's cache at once, never loading it again. */
const shotUrls = new Map<string, string>();
export function pictureUrl(id: string): string {
  let url = shotUrls.get(id);
  if (!url) { url = api.previewScreenshotUrl(id); shotUrls.set(id, url); }
  return url;
}
export const previewBusy = (run: PreviewRun | null | undefined) => Boolean(run && !FINISHED.includes(run.phase));

/** What the picture step does when it opens (owner 2026-12-13: "No matter how many times I do Next or
 *  Back it shouldn't take time to show the screen"):
 *   'keep'   — the wizard already has the run for these files or this link: show it at once.
 *   'status' — after a reload: ask the server for the kept run (it may still be going, or done).
 *   'start'  — nothing kept for this source (first time, a new zip, another link): a new run.
 *  The server also gives back the same run for the same source (`reusablePreview`), so even a start
 *  is quick; "Take a new picture" and "Try again" send `fresh` instead. */
export function previewOpenAction(kept: KeptPreview | null, key: string, run: PreviewRun | null): 'keep' | 'status' | 'start' {
  if (!kept || kept.key !== key) return 'start';
  return run && run.id === kept.id ? 'keep' : 'status';
}

/**
 * The picture step's run, owned by the wizard (not by the step): it keeps running while the owner is on
 * Store, App keys or Review, and the step shows it again at once. Only Cancel (reset) or closing the
 * wizard stops a run that is still going. `open`: the picture step is on screen (only then is a run
 * started); the poll goes on in the background until the run finishes.
 */
export function useKeptPreview(source: PreviewSource | null, open: boolean, stored: KeptPreview | null) {
  const key = previewKey(source);
  const [kept, setKept] = useState<KeptPreview | null>(stored);
  const [run, setRun] = useState<PreviewRun | null>(null);
  const [error, setError] = useState<string | null>(null);
  // "Try again" / "Take a new picture": a new request, with `fresh`.
  const [ask, setAsk] = useState(0);
  const runRef = useRef(run); runRef.current = run;
  const keptRef = useRef(kept); keptRef.current = kept;
  // The request in flight or answered (key + ask). React runs effects twice in development: the second
  // run sees the same request and does nothing, so a run is never started twice or stopped by accident.
  const asked = useRef<string | null>(null);

  useEffect(() => {
    if (!source) { if (open) setError('Nothing to preview yet.'); return; }
    const action = ask > 0 ? 'start' : previewOpenAction(keptRef.current, key, runRef.current);
    // Off the picture step only a kept run is looked up (a reload on Review shows its picture); a new
    // run starts only when the step is open.
    if (!open && action !== 'status') return;
    const request = `${key}|${ask}|${open}`;
    if (asked.current === request) return;
    asked.current = request;
    const wanted = () => asked.current === request;
    const apply = (preview: PreviewRun) => { setKept({ id: preview.id, key }); setRun(preview); };
    const start = async () => {
      // An older run for other files or another link is not wanted any more.
      const old = runRef.current;
      if (old && previewBusy(old) && keptRef.current?.key !== key) void api.stopPreview(old.id).catch(() => {});
      try {
        const { preview } = await api.startPreview(ask > 0 ? { ...source, fresh: true } : source);
        if (wanted()) apply(preview); else if (previewBusy(preview)) void api.stopPreview(preview.id).catch(() => {});
      } catch (caught) { if (wanted()) setError(caught instanceof Error ? caught.message : 'Could not start the preview.'); }
    };
    if (open) setError(null);
    if (action === 'keep') return;
    if (action === 'status') {
      const id = keptRef.current!.id;
      // Stopped when the wizard was closed, or gone (the app restarted): taken again once the step is open.
      // A failed one shows why, with Try again.
      void api.previewStatus(id).then(({ preview }) => {
        if (!wanted()) return;
        if (preview.phase !== 'stopped') apply(preview); else if (open) void start();
      }).catch(() => { if (wanted() && open) void start(); });
      return;
    }
    if (ask === 0) setRun(null);
    void start();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, key, ask]);

  // The poll: on every step, until the run finishes (Back then shows where it got to).
  const busy = previewBusy(run);
  useEffect(() => {
    if (!run || !busy) return;
    const id = run.id;
    const timer = setInterval(() => {
      void api.previewStatus(id).then(({ preview }) => setRun((now) => (now?.id === id ? preview : now))).catch(() => { /* transient */ });
    }, 1500);
    return () => clearInterval(timer);
  }, [run?.id, busy]); // eslint-disable-line react-hooks/exhaustive-deps

  /** Cancel / close: stop a run that is still going (it holds the account's one preview slot). */
  const stop = () => { const now = runRef.current; if (now && previewBusy(now)) void api.stopPreview(now.id).catch(() => {}); };
  // Closing the wizard stops it. Deferred one tick: React's development double effect must not stop it.
  const mounts = useRef(0);
  useEffect(() => {
    mounts.current += 1;
    const me = mounts.current;
    return () => { window.setTimeout(() => { if (mounts.current === me) stop(); }, 0); };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const forSource = kept && kept.key === key && run && run.id === kept.id ? run : null;
  return {
    key, kept, error,
    /** The run for the current files or link (null while it is being looked up or started). */
    run: forSource,
    retake: () => { setError(null); setAsk((value) => value + 1); },
    stop,
    clear: () => { stop(); runRef.current = null; keptRef.current = null; setKept(null); setRun(null); setError(null); asked.current = null; },
  };
}
