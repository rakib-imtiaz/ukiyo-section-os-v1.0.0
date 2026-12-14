// The desktop app's "new version" window (owner 2026-12-13: 1.0.11 updated itself without asking; "it
// should stop and ask"). The app downloads a new version in the background first (desktop/updater.ts),
// then this window asks: Update now (restart into it) or Later (asked again at the next start).
// Desktop only: the web app is always the newest version. Same window on Windows and Mac.
import { useEffect, useRef, useState } from 'react';
import { ArrowUpCircle, Sparkles } from 'lucide-react';
import { desktopBridge, type AppUpdateState } from './desktop-bridge';
import { Button, Spinner, usePresence } from './factory/ui';
import './update-prompt.css';

/** What the window shows for an update state, or null when it stays closed. */
export interface UpdatePromptContent {
  version: string;
  title: string;
  notes: string[];
  body: string;
  action: string;
}

export function updatePromptFor(state: AppUpdateState | null, current: string): UpdatePromptContent | null {
  if (!state || (state.kind !== 'ready' && state.kind !== 'manual') || state.later) return null;
  const notes = state.notes?.length ? state.notes : ['Fixes and improvements.'];
  return state.kind === 'ready'
    ? {
      version: state.version,
      title: `Manasites ${state.version} is ready`,
      notes,
      body: `You have ${current || 'an older version'}. The update is downloaded: Manasites restarts once to finish. Running builds pause and carry on after the restart.`,
      action: 'Update now',
    }
    : {
      version: state.version,
      title: `Manasites ${state.version} is downloaded`,
      notes,
      body: `You have ${current || 'an older version'}. This copy can't replace itself, so the installer opens: drag Manasites into Applications, then open it again.`,
      action: 'Open the installer',
    };
}

/** The window itself, without the desktop bridge (tests render this). */
export function UpdatePromptView({ content, open, busy, onUpdate, onLater, state = 'open', dark = false }: {
  content: UpdatePromptContent; open: boolean; busy: boolean; onUpdate: () => void; onLater: () => void; state?: string; dark?: boolean;
}) {
  const updateRef = useRef<HTMLButtonElement>(null);
  useEffect(() => { if (open) requestAnimationFrame(() => updateRef.current?.focus()); }, [open]);
  return (
    // Mounted beside the app, so it carries its own colour scope (.factory-root + the app's theme).
    <div className="factory-root update-prompt fixed inset-0 z-[60] flex items-center justify-center p-4" data-theme={dark ? 'dark' : 'light'}>
      <div className="dialog-overlay absolute inset-0" data-state={state} aria-hidden="true" onClick={() => { if (!busy) onLater(); }} />
      <div role="dialog" aria-modal="true" aria-labelledby="update-prompt-title" aria-describedby="update-prompt-body" aria-busy={busy} data-state={state}
        className="dialog-panel relative z-10 w-full max-w-[440px] rounded-xl border border-border bg-card p-6 shadow-2xl">
        {/* One text column beside the icon: title, notes and the note under them share one left edge. */}
        <div className="flex items-start gap-3.5">
          <span className="update-prompt__icon flex size-10 shrink-0 items-center justify-center rounded-full" aria-hidden><ArrowUpCircle className="size-5" /></span>
          <div className="min-w-0 flex-1">
            <h2 id="update-prompt-title" className="mm-head text-[18px] font-semibold leading-snug tracking-tight">{content.title}</h2>
            <p className="mt-1 text-[12px] font-semibold uppercase tracking-[0.08em] text-muted-foreground">What's new</p>
            <ul className="update-prompt__notes mt-2.5 flex list-none flex-col gap-2 p-0">
              {content.notes.map((note) => (
                <li key={note} className="flex items-start gap-2 text-[14px] font-medium leading-snug">
                  <Sparkles className="mt-[3px] size-3.5 shrink-0 text-muted-foreground" aria-hidden />
                  <span className="min-w-0 break-words">{note}</span>
                </li>
              ))}
            </ul>
            <p id="update-prompt-body" className="mt-4 text-[13.5px] font-medium leading-relaxed text-muted-foreground">{content.body}</p>
          </div>
        </div>
        <div className="mt-6 flex flex-wrap justify-end gap-2.5">
          <Button variant="outline" onClick={onLater} disabled={busy}>Later</Button>
          <Button ref={updateRef} onClick={onUpdate} disabled={busy} aria-live="polite">
            {busy ? <><Spinner className="size-4" /> Restarting…</> : content.action}
          </Button>
        </div>
      </div>
    </div>
  );
}

/** Mounted once for the whole app (src/main.tsx). Shows nothing on the web or in apps before 1.0.13. */
export function UpdatePrompt() {
  const updates = desktopBridge?.updates;
  const [update, setUpdate] = useState<AppUpdateState | null>(null);
  const [current, setCurrent] = useState('');
  const [busy, setBusy] = useState(false);
  const [closedFor, setClosedFor] = useState<string | null>(null);
  useEffect(() => {
    if (!updates) return;
    let live = true;
    void updates.get().then((state) => { if (live) setUpdate(state); }).catch(() => {});
    void desktopBridge?.version().then((version) => { if (live) setCurrent(version); }).catch(() => {});
    const stop = updates.onChange((state) => setUpdate(state));
    return () => { live = false; stop(); };
  }, [updates]);

  const content = updates ? updatePromptFor(update, current) : null;
  const open = Boolean(content) && content?.version !== closedFor;
  const { mounted, state } = usePresence(open, 240);
  const shown = useRef<UpdatePromptContent | null>(null);
  if (content) shown.current = content;

  const later = () => {
    if (busy || !shown.current) return;
    setClosedFor(shown.current.version);
    void updates?.later?.().catch(() => {});
  };
  const update_ = () => {
    if (busy) return;
    setBusy(true);
    void updates?.install().catch(() => setBusy(false));
    // "Open the installer" on a Mac copy that can't replace itself: the app keeps running.
    if (update?.kind === 'manual') window.setTimeout(() => { setBusy(false); later(); }, 1500);
  };
  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => { if (event.key === 'Escape') { event.preventDefault(); later(); } };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  });
  if (!mounted || !shown.current) return null;
  const dark = document.documentElement.getAttribute('data-app-theme') === 'dark';
  return <UpdatePromptView content={shown.current} open={open} busy={busy} onUpdate={update_} onLater={later} state={state} dark={dark} />;
}
