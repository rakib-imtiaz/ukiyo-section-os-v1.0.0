// "Live code": the build's full-screen workspace (owner 2026-12-16: "when I click the live code it
// takes the full screen space … so that users do full fledged work on it", web and desktop). It covers
// the whole app window. Top: Back (or Esc), the build's name, the match, the version list, the right
// pane's switch (Desktop / Phone / Code) and the links out. Left: the build chat (server/factory/chat.ts):
// point at a part, ask for a change, see the plan and its cost, Apply; every change is a version (V2,
// V3…) that can be undone or rolled back for free. Right: the draft theme's page picture with clickable
// parts, or the theme code as the AI engine writes it. Before the theme is checked, the code shows and
// the message box waits. On narrow screens one pane shows at a time.
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';
import { createPortal } from 'react-dom';
import { ArrowLeft, Code2, Download, ExternalLink, MessagesSquare, Monitor, PanelRight, Smartphone } from 'lucide-react';
import { api } from './api';
import { groupDifferences, type PlainDifference } from './differences';
import { ConfirmDialog, Skeleton, useToast } from './ui';
import { matchPct } from './match';
import { copyText } from '../copy-text';
import { isHosted } from '../hosted/mode';
import type { ChatChange, ChatPageView, ChatPart, ChatProposal, ChatView, RunCost } from './chatTypes';
import type { SectionsReport } from './types';
import { Thread, money } from './chat/Thread';
import { Composer } from './chat/Composer';
import { History } from './chat/History';
import { PreviewPane, type PaneMode } from './chat/PreviewPane';
import { chatTotal, undoneBy, versionList, versionsOf, type ChatVersion } from './chat/versions';
import './build-chat.css';
import './chat/chat-thread.css';

function latestSectionsRound(reports: string[]): number | null {
  let latest: number | null = null;
  for (const name of reports) {
    const match = /^factory\/sections-(\d+)\.json$/.exec(name);
    if (match) latest = Math.max(latest ?? 0, Number(match[1]));
  }
  return latest;
}

/** Typed text survives closing and opening the workspace (per build, this visit only). */
const drafts = new Map<string, string>();
const WIDTH_KEY = 'manasites-chat-width';
const readWidth = () => { try { const value = Number(localStorage.getItem(WIDTH_KEY)); return Number.isFinite(value) && value >= 320 ? value : null; } catch { return null; } };

export const NOT_READY_HINT = 'You can ask for changes once the theme is built and checked.';

export function BuildChat({ jobId, name, host, reports, running, ready, match, previewUrl, zip, onClose, initial, initialMode }: {
  jobId: string;
  /** The build's name, in the top bar. */
  name: string;
  /** The store host for the picture's caption ("my-store.myshopify.com"); null for a theme zip build. */
  host: string | null;
  reports: string[];
  /** The build runs now: the code is being written and the chat waits. */
  running: boolean;
  /** The theme is built and checked: the chat can take requests. */
  ready: boolean;
  /** The build's match, 0–1, or null before the first check. */
  match: number | null;
  /** "Open draft theme" (store builds, once the draft theme's id is known). */
  previewUrl: string | null;
  zip: { url: string; name: string } | null;
  onClose: () => void;
  /** Tests only: the first view, before the first load. */
  initial?: ChatView;
  initialMode?: PaneMode;
}) {
  const toast = useToast();
  const [view, setView] = useState<ChatView | null>(initial ?? null);
  const [pages, setPages] = useState<ChatPageView[]>(initial?.pages ?? []);
  const [route, setRoute] = useState<string | null>(initial?.pages?.[0]?.route ?? null);
  // While the build runs (or before its first check) the code leads; afterwards the page picture.
  const [mode, setMode] = useState<PaneMode>(initialMode ?? (ready ? 'desktop' : 'code'));
  const [codeFile, setCodeFile] = useState<string | null>(null);
  const [part, setPart] = useState<ChatPart | null>(null);
  const [text, setTextState] = useState(() => drafts.get(jobId) ?? '');
  const setText = (value: string) => { setTextState(value); drafts.set(jobId, value); };
  const [sending, setSending] = useState(false);
  const [acting, setActing] = useState<string | null>(null);
  const [pane, setPane] = useState<'chat' | 'page'>('chat');
  const [shown, setShown] = useState<string | null>(null);
  const [confirm, setConfirm] = useState<ChatVersion | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [width, setWidth] = useState<number | null>(readWidth);
  const composer = useRef<HTMLTextAreaElement>(null);
  const thread = useRef<HTMLDivElement>(null);
  const body = useRef<HTMLDivElement>(null);
  const back = useRef<HTMLButtonElement>(null);

  const load = useCallback(async (withPages: boolean) => {
    try {
      const next = await api.chat(jobId, withPages);
      setView(next);
      if (next.pages) setPages(next.pages);
      setLoadError(null);
    } catch (error) { setLoadError(error instanceof Error ? error.message : 'Could not load the chat.'); }
  }, [jobId]);

  useEffect(() => { if (!initial) void load(true); }, [jobId, load]); // eslint-disable-line react-hooks/exhaustive-deps

  // While a request runs: every 2 s. When it ends: once more with the new page pictures. When the build
  // stops running (it may now be checked), once more too.
  const chatRunning = Boolean(view?.running);
  useEffect(() => {
    if (!chatRunning) return;
    const timer = window.setInterval(() => void load(false), 2000);
    return () => window.clearInterval(timer);
  }, [chatRunning, load]);
  const wasRunning = useRef({ chat: chatRunning, build: running });
  useEffect(() => {
    if ((wasRunning.current.chat && !chatRunning) || (wasRunning.current.build && !running)) void load(true);
    wasRunning.current = { chat: chatRunning, build: running };
  }, [chatRunning, running, load]);
  // The theme became ready while the workspace is open: show the page.
  const wasReady = useRef(ready);
  useEffect(() => { if (!wasReady.current && ready && mode === 'code' && !codeFile) setMode('desktop'); wasReady.current = ready; }, [ready]); // eslint-disable-line react-hooks/exhaustive-deps

  const page = pages.find((entry) => entry.route === route) ?? pages[0] ?? null;
  useEffect(() => { if (!route && pages[0]) setRoute(pages[0].route); }, [pages, route]);

  // Newest message in view.
  const messageCount = view?.messages.length ?? 0;
  useEffect(() => { const box = thread.current; if (box) box.scrollTop = box.scrollHeight; }, [messageCount, view?.running?.kind, view?.running?.activity.length]);

  // "From the last check": up to 3 open differences on this page.
  const round = useMemo(() => latestSectionsRound(reports), [reports]);
  const [differences, setDifferences] = useState<PlainDifference[]>([]);
  useEffect(() => {
    if (round == null || !page) { setDifferences([]); return; }
    let alive = true;
    void Promise.all([
      api.reportJson<SectionsReport>(jobId, `factory/sections-${round}.json`).catch(() => null),
      api.acceptedIssues(jobId).catch(() => ({ issues: [] })),
    ]).then(([report, accepted]) => {
      if (!alive) return;
      const groups = groupDifferences(report?.issues ?? [], new Set(accepted.issues.map((entry) => entry.key)));
      setDifferences(groups.find((group) => group.page === page.route)?.open.slice(0, 3) ?? []);
    });
    return () => { alive = false; };
  }, [jobId, round, page?.route]); // eslint-disable-line react-hooks/exhaustive-deps

  // Esc goes back (pop-ups inside close first: they stop the key in the capture phase).
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;
  useEffect(() => {
    const key = (event: KeyboardEvent) => { if (event.key === 'Escape' && !event.defaultPrevented) onCloseRef.current(); };
    window.addEventListener('keydown', key);
    document.documentElement.classList.add('cw-open');
    return () => { window.removeEventListener('keydown', key); document.documentElement.classList.remove('cw-open'); };
  }, []);
  // The workspace is drawn into the app's .factory-root (its colours), outside the build page: a parent
  // with a transform (the page's own fade-in) would otherwise hold a fixed box inside it (seen 2026-12-16
  // at 1920 px: the workspace sat inside the page instead of over the window).
  const anchor = useRef<HTMLSpanElement>(null);
  const [mount, setMount] = useState<HTMLElement | null>(null);
  useLayoutEffect(() => { setMount(anchor.current?.closest<HTMLElement>('.factory-root') ?? document.body); }, []);
  useLayoutEffect(() => {
    if (!mount) return;
    (ready && composer.current && !composer.current.disabled ? composer.current : back.current)?.focus({ preventScroll: true });
  }, [mount]); // eslint-disable-line react-hooks/exhaustive-deps

  const pricing = view?.pricing;
  const credits = Boolean(pricing?.credits && !pricing.owner);
  const cost = (aiUsd: number) => (credits ? aiUsd * (pricing?.markup ?? 1) : aiUsd);
  const costWord = pricing?.credits ? 'Cost' : 'AI cost';
  /** What a finished run cost the person: the credits charged (web app), or the AI cost (owner, desktop). */
  const spentOf = (run: RunCost) => (pricing?.credits && !run.owner ? run.chargedUsd : run.aiUsd);

  const versions = useMemo(() => (view ? versionsOf(view) : []), [view]);
  const current = versions.find((version) => version.current) ?? null;
  const shownVersion = shown ? versions.find((version) => version.id === shown && !version.current) ?? null : null;
  const total = view ? chatTotal(view, spentOf) : 0;

  const focusBox = () => requestAnimationFrame(() => composer.current?.focus());
  const pick = (box: ChatPart | null) => { setPart(box); setPane('chat'); focusBox(); };

  const act = async (key: string, failTitle: string, call: () => Promise<ChatView>) => {
    setActing(key);
    try { setView(await call()); }
    catch (error) { toast.push({ title: failTitle, detail: error instanceof Error ? error.message : undefined, variant: 'destructive' }); }
    finally { setActing(null); }
  };

  const busy = Boolean(view?.running) || sending;
  const notice = !ready ? NOT_READY_HINT : view?.blocked ?? null;
  const locked = !ready || !view || Boolean(view.blocked);
  const canSend = !locked && !busy && Boolean(text.trim());
  const openPlan = view ? Object.values(view.proposals).some((proposal) => proposal.status === 'proposed') : false;
  const hint = !view ? '' : pricing?.owner && isHosted() ? 'Owner account: no credits are used.'
    : openPlan && text.trim() ? 'A new request replaces the open plan.'
    : pricing?.credits ? `A plan costs at most ${money(cost(view.limits.planAiUsd))}.`
    : `A plan’s AI cost is at most ${money(view.limits.planAiUsd)}.`;

  const send = async () => {
    const value = text.trim();
    if (!value || sending || locked) return;
    setSending(true);
    try {
      setView(await api.chatAsk(jobId, { text: value, page: page?.route ?? null, pageName: page?.name ?? null, part, screen: mode === 'mobile' ? 'mobile' : 'desktop' }));
      setText('');
      setPart(null);
    } catch (error) {
      toast.push({ title: 'Could not send that', detail: error instanceof Error ? error.message : undefined, variant: 'destructive' });
    } finally { setSending(false); }
  };

  const showCode = (file?: string) => { setCodeFile(file ?? null); setMode('code'); setPane('page'); };
  const viewVersion = (version: ChatVersion) => { setShown(version.id); if (mode === 'code') setMode('desktop'); setPane('page'); };
  const rollBack = (version: ChatVersion) => setConfirm(version);
  const doRollBack = (version: ChatVersion) => {
    setConfirm(null);
    setShown(null);
    void act(version.id, 'Could not roll back', () => api.chatRollback(jobId, version.id));
  };

  const actions = {
    onApply: (proposal: ChatProposal) => void act(proposal.id, 'Could not apply the change', () => api.chatApply(jobId, proposal.id)),
    onCancel: (proposal: ChatProposal) => void act(proposal.id, 'Could not cancel', () => api.chatCancel(jobId, proposal.id)),
    onRevise: (proposal: ChatProposal) => { setText(`${proposal.request.text}\n`); pick(proposal.request.part); },
    onUndo: (change: ChatChange) => void act(change.id, 'Could not undo', () => api.chatUndo(jobId, change.id)),
    onRollBack: rollBack,
    onUndoRollback: (change: ChatChange) => void act(change.id, 'Could not undo the rollback', () => api.chatUndoRollback(jobId, change.id)),
    onView: viewVersion,
    onCode: showCode,
    onCopy: (value: string) => void copyText(value).then((ok) => toast.push(ok ? { title: 'Reply copied', variant: 'default' } : { title: 'Could not copy the reply', variant: 'warning' })),
    onAskAgain: (value: string, again: ChatPart | null) => { setText(value); pick(again); },
  };

  // The divider between the chat and the right pane: drag it, or use the arrow keys.
  const clampWidth = (value: number) => {
    const total = body.current?.clientWidth ?? 1440;
    return Math.round(Math.min(Math.max(320, value), Math.max(320, Math.min(760, total - 360))));
  };
  const saveWidth = (value: number) => { setWidth(value); try { localStorage.setItem(WIDTH_KEY, String(value)); } catch { /* this visit only */ } };
  const drag = (event: ReactPointerEvent<HTMLDivElement>) => {
    const box = body.current;
    if (!box || event.button !== 0) return;
    event.preventDefault();
    const left = box.getBoundingClientRect().left;
    const handle = event.currentTarget;
    handle.setPointerCapture(event.pointerId);
    box.classList.add('is-dragging');
    const move = (next: PointerEvent) => setWidth(clampWidth(next.clientX - left));
    const up = (next: PointerEvent) => {
      handle.removeEventListener('pointermove', move); handle.removeEventListener('pointerup', up); handle.removeEventListener('pointercancel', up);
      box.classList.remove('is-dragging');
      saveWidth(clampWidth(next.clientX - left));
    };
    handle.addEventListener('pointermove', move); handle.addEventListener('pointerup', up); handle.addEventListener('pointercancel', up);
  };
  const chatWidth = width ?? null;

  const changing = view?.running?.kind === 'apply' ? new Set(view.proposals[view.running.id]?.files.map((file) => file.path)) : new Set<string>();
  const totalText = total > 0 ? `${pricing?.credits ? 'Chat' : 'AI cost'} ${money(total)}` : null;
  const switchMode = (next: PaneMode) => { setMode(next); if (next !== 'code') setCodeFile(null); setPane('page'); };

  const intro = (
    <div className="bc-intro">
      <p className="bc-intro__title">Ask for a change to this theme.</p>
      <ol>
        <li>Click a part of the page, or pick a difference from the last check.</li>
        <li>Say what to change. You see the plan and its cost first.</li>
        <li>Press Apply. Undo and roll back are free.</li>
      </ol>
      {differences.length > 0 && (
        <div className="bc-sugg" aria-label="From the last check">
          <h4>From the last check</h4>
          {differences.map((item) => (
            <button key={item.id} type="button" disabled={locked} title={item.text} onClick={() => { setText(`Fix this: ${item.text}`); pick(part); }}>{item.text}</button>
          ))}
        </div>
      )}
    </div>
  );

  const workspace = (
    <div className="cw" role="dialog" aria-modal="true" aria-label={`Live code: ${name}`} data-pane={pane} data-mode={mode}>
      <header className="cw-top">
        <button ref={back} type="button" className="cw-back" onClick={onClose} title="Back to the build (Esc)"><ArrowLeft aria-hidden /><span>Back</span></button>
        <div className="cw-title">
          <h2 title={name}>{name}</h2>
          {match != null && <span className="cw-match" title="How close the draft theme is to your website, from the last check">Match <b>{matchPct(match)}%</b></span>}
          {running && <span className="cw-live" role="status"><i aria-hidden />Building</span>}
        </div>
        {view && versions.length > 0 && <History versions={versions} busy={busy || Boolean(acting)} total={totalText} onRollBack={rollBack} onView={viewVersion} />}
        <div className="cw-tools">
          <div className="cw-seg" role="group" aria-label="Right pane">
            <button type="button" aria-pressed={mode === 'desktop'} onClick={() => switchMode('desktop')}><Monitor aria-hidden />Desktop</button>
            <button type="button" aria-pressed={mode === 'mobile'} onClick={() => switchMode('mobile')}><Smartphone aria-hidden />Phone</button>
            <button type="button" aria-pressed={mode === 'code'} onClick={() => switchMode('code')}><Code2 aria-hidden />Code</button>
          </div>
          {previewUrl && <a className="cw-out" href={previewUrl} target="_blank" rel="noopener noreferrer" title="The unpublished draft theme on your store"><ExternalLink aria-hidden /><span>Open draft theme</span></a>}
          {zip && <a className="cw-out" href={zip.url} download={zip.name} title="The theme as a zip, for Shopify’s theme import"><Download aria-hidden /><span>Download theme zip</span></a>}
        </div>
        <div className="cw-switch" role="group" aria-label="Show">
          <button type="button" aria-pressed={pane === 'chat'} onClick={() => setPane('chat')}><MessagesSquare aria-hidden />Chat</button>
          <button type="button" aria-pressed={pane === 'page'} onClick={() => setPane('page')}><PanelRight aria-hidden />{mode === 'code' ? 'Code' : 'Page'}</button>
        </div>
      </header>

      <div className="cw-body" ref={body} style={chatWidth ? { ['--cw-chat' as string]: `${chatWidth}px` } : undefined}>
        <aside className="cw-chat" aria-label="Chat">
          <div className="bc-thread" ref={thread} role="log" aria-label="Chat messages">
            {!view
              ? (loadError
                ? <div className="bc-empty"><p>The chat could not load. {loadError}</p><button type="button" className="bc-btn" onClick={() => void load(true)}>Try again</button></div>
                : <Skeleton className="h-40 w-full" />)
              : <Thread view={view} versions={versions} busy={busy} acting={acting} shown={shownVersion?.id ?? null} costWord={costWord} cost={cost} spentOf={spentOf} credits={credits} zip={zip} intro={intro} {...actions} />}
          </div>
          <Composer
            text={text} onText={setText} part={part} pageName={page?.name ?? null} phone={mode === 'mobile'} onClearPart={() => setPart(null)}
            notice={notice} locked={locked} canSend={canSend} sending={sending} hint={locked ? '' : hint} onSend={() => void send()}
            differences={differences} onPickDifference={(item) => { setText(`Fix this: ${item.text}`); focusBox(); }}
            onPoint={() => { if (mode === 'code') setMode('desktop'); setShown(null); setPane('page'); }}
            box={composer}
          />
        </aside>
        <div className="cw-divider" role="separator" aria-orientation="vertical" aria-label="Resize the chat" tabIndex={0}
          aria-valuenow={chatWidth ?? undefined} aria-valuemin={320} aria-valuemax={760}
          onPointerDown={drag}
          onDoubleClick={() => { setWidth(null); try { localStorage.removeItem(WIDTH_KEY); } catch { /* fine */ } }}
          onKeyDown={(event) => {
            if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
            event.preventDefault();
            const now = body.current?.querySelector<HTMLElement>('.cw-chat')?.offsetWidth ?? 420;
            saveWidth(clampWidth(now + (event.key === 'ArrowLeft' ? -24 : 24)));
          }} />
        <section className="cw-right" aria-label={mode === 'code' ? 'Theme code' : 'Draft theme'}>
          <PreviewPane
            jobId={jobId} running={running} host={host} pages={pages} page={page}
            onRoute={(next) => { setRoute(next); setPart(null); setShown(null); }}
            mode={mode} picked={part?.sectionId ?? null} changing={changing} onPick={pick}
            version={shownVersion} currentN={current?.n ?? 1} busy={busy || Boolean(acting)}
            onBack={() => setShown(null)} onRollBack={rollBack}
            codeFile={codeFile} onShowCode={() => showCode()}
          />
        </section>
      </div>

      <ConfirmDialog
        open={confirm != null}
        title={confirm ? `Roll back to V${confirm.n}?` : ''}
        description={confirm ? rollbackText(confirm, versions, credits) : ''}
        confirmLabel={confirm ? `Roll back to V${confirm.n}` : 'Roll back'}
        onCancel={() => setConfirm(null)}
        onConfirm={() => { if (confirm) doRollBack(confirm); }}
      />
    </div>
  );
  // Server render (tests): in place. In the browser: an empty marker here, the workspace in the app root.
  if (typeof document === 'undefined') return workspace;
  return <><span ref={anchor} hidden />{mount && createPortal(workspace, mount)}</>;
}

/** The rollback confirm: what is undone, that it is free, and that it restores theme files only. */
export function rollbackText(target: ChatVersion, versions: ChatVersion[], credits: boolean): string {
  const undone = undoneBy(versions, target).map((version) => version.n);
  const what = undone.length ? `${versionList(undone)} will be undone${credits ? ` and stay${undone.length === 1 ? 's' : ''} charged` : ''}. ` : '';
  return `${what}Free: no AI is used. This puts back the theme files the chat changed. It does not restore store data or edits made in Shopify’s theme editor.`;
}
