// "Chat" tab: the build chat (server/factory/chat.ts). Chat on the left, the draft theme's page on
// the right. Click a part of the page to point at it, say what to change, see the plan and its cost,
// then Apply. Each change is uploaded to the draft theme, the page is checked again (free), and Undo
// puts the files back. On narrow screens a switch shows the chat or the page.
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { AlertTriangle, ArrowUp, Check, CircleDashed, Code2, Crosshair, Monitor, Smartphone, Undo2, X } from 'lucide-react';
import { api } from './api';
import { groupDifferences, type PlainDifference } from './differences';
import { Skeleton, useToast } from './ui';
import type { ChatChange, ChatMessage, ChatPageView, ChatPart, ChatProposal, ChatView, PageMatch, RunCost } from './chatTypes';
import type { SectionsReport } from './types';
import './build-chat.css';
import { ReplyText } from './chatText';

type Screen = 'desktop' | 'mobile';
const money = (usd: number) => `$${usd.toFixed(2)}`;

function latestSectionsRound(reports: string[]): number | null {
  let latest: number | null = null;
  for (const name of reports) {
    const match = /^factory\/sections-(\d+)\.json$/.exec(name);
    if (match) latest = Math.max(latest ?? 0, Number(match[1]));
  }
  return latest;
}

export function BuildChat({ jobId, host, reports, onSeeCode, initial }: {
  jobId: string;
  /** The store host for the picture's frame ("my-store.myshopify.com"); null for a theme zip build. */
  host: string | null;
  reports: string[];
  onSeeCode: () => void;
  /** Tests only: the first view, before the first load. */
  initial?: ChatView;
}) {
  const toast = useToast();
  const [view, setView] = useState<ChatView | null>(initial ?? null);
  const [pages, setPages] = useState<ChatPageView[]>(initial?.pages ?? []);
  const [route, setRoute] = useState<string | null>(initial?.pages?.[0]?.route ?? null);
  const [screen, setScreen] = useState<Screen>('desktop');
  const [part, setPart] = useState<ChatPart | null>(null);
  const [text, setText] = useState('');
  const [sending, setSending] = useState(false);
  const [acting, setActing] = useState<string | null>(null);
  const [pane, setPane] = useState<'chat' | 'page'>('chat');
  const [loadError, setLoadError] = useState<string | null>(null);
  const composer = useRef<HTMLTextAreaElement>(null);
  const thread = useRef<HTMLDivElement>(null);

  const load = useCallback(async (withPages: boolean) => {
    try {
      const next = await api.chat(jobId, withPages);
      setView(next);
      if (next.pages) setPages(next.pages);
      setLoadError(null);
    } catch (error) { setLoadError(error instanceof Error ? error.message : 'Could not load the chat.'); }
  }, [jobId]);

  useEffect(() => { setView(null); setPages([]); setRoute(null); setPart(null); setText(''); void load(true); }, [jobId, load]);

  // While a request runs: every 2 s. When it ends: once more with the new page pictures.
  const running = Boolean(view?.running);
  useEffect(() => {
    if (!running) return;
    const timer = window.setInterval(() => void load(false), 2000);
    return () => window.clearInterval(timer);
  }, [running, load]);
  const wasRunning = useRef(false);
  useEffect(() => {
    if (wasRunning.current && !running) void load(true);
    wasRunning.current = running;
  }, [running, load]);

  const page = pages.find((entry) => entry.route === route) ?? pages[0] ?? null;
  useEffect(() => { if (!route && pages[0]) setRoute(pages[0].route); }, [pages, route]);

  // Newest message in view.
  const messageCount = view?.messages.length ?? 0;
  useEffect(() => { thread.current?.scrollTo({ top: thread.current.scrollHeight }); }, [messageCount, view?.running?.kind]);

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

  const pricing = view?.pricing;
  const cost = (aiUsd: number) => (pricing?.credits && !pricing.owner ? aiUsd * pricing.markup : aiUsd);
  const costWord = pricing?.credits ? 'Cost' : 'AI cost';
  /** What a finished run cost the user: the credits charged (web app), or the AI cost (owner, desktop). */
  const spentOf = (run: RunCost) => (pricing?.credits && !run.owner ? run.chargedUsd : run.aiUsd);

  const pick = (box: ChatPart | null) => {
    setPart(box);
    setPane('chat');
    requestAnimationFrame(() => composer.current?.focus());
  };

  const act = async (key: string, failTitle: string, call: () => Promise<ChatView>) => {
    setActing(key);
    try { setView(await call()); }
    catch (error) { toast.push({ title: failTitle, detail: error instanceof Error ? error.message : undefined, variant: 'destructive' }); }
    finally { setActing(null); }
  };

  const send = async () => {
    const value = text.trim();
    if (!value || sending) return;
    setSending(true);
    try {
      setView(await api.chatAsk(jobId, { text: value, page: page?.route ?? null, pageName: page?.name ?? null, part }));
      setText('');
      setPart(null);
    } catch (error) {
      toast.push({ title: 'Could not send that', detail: error instanceof Error ? error.message : undefined, variant: 'destructive' });
    } finally { setSending(false); }
  };

  // The box ends at the bottom of the screen wherever the panel's header leaves its top (owner
  // 2026-12-08: the message box and "Plan it" sat below the screen). --bc-top is where the box
  // starts when the panel is scrolled to the top; build-panel.css turns it into the height.
  const boxRef = useRef<HTMLDivElement>(null);
  const loaded = Boolean(view);
  useLayoutEffect(() => {
    const box = boxRef.current;
    if (!box) return;
    const place = () => {
      const scroller = box.closest<HTMLElement>('.overflow-y-auto');
      box.style.setProperty('--bc-top', `${Math.round(box.getBoundingClientRect().top + (scroller?.scrollTop ?? 0))}px`);
    };
    place();
    window.addEventListener('resize', place);
    return () => window.removeEventListener('resize', place);
  }, [loaded]);

  if (!view) {
    return loadError ? <p className="bc-empty">{loadError}</p> : <Skeleton className="h-64 w-full" />;
  }

  const busy = Boolean(view.running) || sending;
  const newestApplied = Object.values(view.changes).filter((change) => change.status === 'applied' && !change.undoOf).sort((a, b) => b.at.localeCompare(a.at))[0] ?? null;
  const applyingFiles = view.running?.kind === 'apply' ? new Set(view.proposals[view.running.id]?.files.map((file) => file.path)) : new Set<string>();
  const firstAiFor = new Map<string, string>();
  for (const message of view.messages) if (message.role === 'ai' && message.proposalId && !message.changeId && !firstAiFor.has(message.proposalId)) firstAiFor.set(message.proposalId, message.id);
  const planning = view.running?.kind === 'plan' ? view.proposals[view.running.id] : null;

  const card = (message: ChatMessage) => {
    if (message.role === 'user') {
      const request = message.request;
      return (
        <div key={message.id} className="bc-msg">
          {request?.part && <span className="bc-part"><Crosshair />{[request.pageName, request.part.label].filter(Boolean).join(' · ')}</span>}
          <p>{message.text}</p>
        </div>
      );
    }
    const change = message.changeId ? view.changes[message.changeId] : null;
    const proposal = message.proposalId ? view.proposals[message.proposalId] : null;
    return (
      <div key={message.id} className="bc-ai">
        <div className="bc-who"><span className="bc-who__mark">m</span>AI engine</div>
        {change
          ? <ChangeCard change={change} text={message.text} canUndo={!busy && newestApplied?.id === change.id} acting={acting === change.id} costWord={costWord} spentOf={spentOf}
              onUndo={() => act(change.id, 'Could not undo', () => api.chatUndo(jobId, change.id))} onSeeCode={onSeeCode} />
          : proposal && firstAiFor.get(proposal.id) === message.id
            ? <PlanCard proposal={proposal} text={message.text} activity={view.running?.id === proposal.id ? view.running.activity : []} busy={busy} acting={acting === proposal.id} costWord={costWord} cost={cost} spentOf={spentOf}
                onApply={() => act(proposal.id, 'Could not apply the change', () => api.chatApply(jobId, proposal.id))}
                onCancel={() => act(proposal.id, 'Could not cancel', () => api.chatCancel(jobId, proposal.id))}
                onRevise={() => { setText(`${proposal.request.text}\n`); pick(proposal.request.part); }} />
            : <ReplyText className="bc-ai__text" text={message.text} />}
      </div>
    );
  };

  return (
    <div className="bc-wrap"><div ref={boxRef} className="bc" data-pane={pane}>
      <div className="bc-switch" role="group" aria-label="Show">
        <button type="button" aria-pressed={pane === 'chat'} onClick={() => setPane('chat')}>Chat</button>
        <button type="button" aria-pressed={pane === 'page'} onClick={() => setPane('page')}>Page</button>
      </div>

      <aside className="bc-chat" aria-label="Chat">
        <div className="bc-chat__head">
          <h3>Ask for a change</h3>
          <p>Point at a part of the page and say what to change. You see the plan and the cost before anything changes.</p>
          {view.demo && <p className="bc-note">Demo: changes stay in the build’s files. The draft theme is not updated and the page is not checked again.</p>}
        </div>

        <div className="bc-thread" ref={thread}>
          {!view.messages.length && <p className="bc-empty">No changes yet. Click a part of the page, then say what you want different.</p>}
          {view.messages.map(card)}
          {planning && !firstAiFor.has(planning.id) && (
            <div className="bc-ai">
              <div className="bc-who"><span className="bc-who__mark">m</span>AI engine</div>
              <div className="bc-card">
                <div className="bc-card__head"><span className="bc-tag bc-tag--now"><CircleDashed className="animate-spin" />Planning · nothing changes yet</span></div>
                <div className="bc-card__body"><Activity lines={view.running?.activity ?? []} fallback="Reading the theme files for this part." /></div>
              </div>
            </div>
          )}
        </div>

        {differences.length > 0 && (
          <div className="bc-sugg" aria-label="From the last check">
            <h4>From the last check</h4>
            {differences.map((item) => (
              <button key={item.id} type="button" disabled={busy} onClick={() => { setText(`Fix this: ${item.text}`); pick(part); }}><Crosshair />{item.text}</button>
            ))}
          </div>
        )}

        <form className="bc-composer" onSubmit={(event) => { event.preventDefault(); void send(); }}>
          {view.blocked && <p className="bc-blocked"><AlertTriangle />{view.blocked}</p>}
          {part && (
            <div className="bc-composer__part">
              <span className="bc-part"><Crosshair />{[page?.name, part.label].filter(Boolean).join(' · ')}{screen === 'mobile' ? ' · phone' : ''}</span>
              <button type="button" className="bc-x" aria-label="Clear the part" onClick={() => setPart(null)}><X /></button>
            </div>
          )}
          <textarea
            ref={composer} rows={2} value={text} maxLength={2000} disabled={Boolean(view.blocked)}
            placeholder="Say what to change. For example: make the heading smaller on phones."
            onChange={(event) => setText(event.target.value)}
            onKeyDown={(event) => { if (event.key === 'Enter' && !event.shiftKey) { event.preventDefault(); void send(); } }}
          />
          <div className="bc-composer__row">
            <span className="bc-hint">{pricing?.owner ? 'Owner account: no credits are used.' : `A plan costs at most ${money(cost(view.limits.planAiUsd))}.`}</span>
            <button type="submit" className="jd-btn jd-btn--primary" disabled={busy || Boolean(view.blocked) || !text.trim()}><ArrowUp />{sending ? 'Sending…' : 'Plan it'}</button>
          </div>
        </form>
      </aside>

      <section className="bc-page" aria-label="Draft theme">
        {!page ? (
          <p className="bc-empty">No page pictures yet. They appear after the first check of the draft theme. You can still ask for a change.</p>
        ) : (
          <>
            <div className="bc-page__bar">
              <label className="bc-select">
                <span className="sr-only">Page</span>
                <select value={page.route} onChange={(event) => { setRoute(event.target.value); setPart(null); }}>
                  {pages.map((entry) => <option key={entry.route} value={entry.route}>{entry.name}</option>)}
                </select>
              </label>
              <div className="bc-seg" role="group" aria-label="Screen">
                <button type="button" aria-pressed={screen === 'desktop'} onClick={() => setScreen('desktop')}><Monitor />Desktop</button>
                <button type="button" aria-pressed={screen === 'mobile'} onClick={() => setScreen('mobile')}><Smartphone />Phone</button>
              </div>
              <span className="bc-hint"><Crosshair />Click a part to point at it</span>
            </div>
            <PageShot jobId={jobId} page={page} screen={screen} host={host} picked={part?.sectionId ?? null} changing={applyingFiles} onPick={pick} />
          </>
        )}
      </section>
    </div></div>
  );
}

function Activity({ lines, fallback }: { lines: string[]; fallback: string }) {
  const shown = lines.slice(-3);
  return (
    <div className="bc-working">
      <i className="bc-live" />
      <div>{shown.length ? shown.map((line, index) => <p key={index}>{line}</p>) : <p>{fallback}</p>}</div>
    </div>
  );
}

const STATUS_WORD: Partial<Record<ChatProposal['status'], string>> = {
  cancelled: 'Cancelled', superseded: 'Replaced by a newer request', expired: 'Old plan: the files changed or 24 hours passed. Ask again.', applied: 'Applied',
};

function PlanCard({ proposal, text, activity, busy, acting, costWord, cost, spentOf, onApply, onCancel, onRevise }: {
  proposal: ChatProposal; text: string; activity: string[]; busy: boolean; acting: boolean; costWord: string; cost: (usd: number) => number; spentOf: (run: RunCost) => number;
  onApply: () => void; onCancel: () => void; onRevise: () => void;
}) {
  if (proposal.status === 'question') {
    return <div className="bc-card"><div className="bc-card__head"><span className="bc-tag">Question</span></div><div className="bc-card__body"><p>{text}</p><p className="bc-sub">Answer in the box below.</p></div></div>;
  }
  if (proposal.status === 'failed' && !proposal.files.length) {
    return <div className="bc-card"><div className="bc-card__head"><span className="bc-tag bc-tag--bad">No plan</span></div><div className="bc-card__body"><p>{text}</p></div></div>;
  }
  const open = proposal.status === 'proposed';
  const applying = proposal.status === 'applying';
  return (
    <div className={`bc-card${open ? '' : ' bc-card--quiet'}`}>
      <div className="bc-card__head">
        {applying
          ? <span className="bc-tag bc-tag--now"><CircleDashed className="animate-spin" />Applying</span>
          : <span className={`bc-tag${proposal.status === 'failed' ? ' bc-tag--bad' : ''}`}>{open ? 'Plan · nothing changed yet' : proposal.status === 'failed' ? 'Not applied' : STATUS_WORD[proposal.status] ?? proposal.status}</span>}
        {proposal.planCost && <span className="bc-meta">Plan {money(spentOf(proposal.planCost))}</span>}
      </div>
      <div className="bc-card__body">
        {text && <p>{text}</p>}
        {proposal.steps.length > 0 && <ol className="bc-steps">{proposal.steps.map((step, index) => <li key={index}>{step}</li>)}</ol>}
        {proposal.files.length > 0 && (
          <div className="bc-files">{proposal.files.map((file) => <code key={file.path} title={file.why}>{file.path}{file.action === 'create' ? ' (new)' : ''}</code>)}</div>
        )}
        {proposal.warnings.map((warning, index) => <p key={index} className="bc-warn"><AlertTriangle />{warning}</p>)}
        {open && (
          <div className="bc-cost"><span>{costWord}</span><span>about <b>{money(cost(proposal.estimate.aiUsd))}</b> · at most <b>{money(cost(proposal.estimate.maxAiUsd))}</b></span></div>
        )}
        {applying && <Activity lines={activity} fallback="Changing the planned files." />}
        {open && (
          <div className="bc-actions">
            <button type="button" className="jd-btn jd-btn--primary" disabled={busy || acting} onClick={onApply}><Check />{acting ? 'Starting…' : 'Apply change'}</button>
            <button type="button" className="bc-link" disabled={busy || acting} onClick={onRevise}>Change the plan</button>
            <button type="button" className="bc-link" disabled={acting} onClick={onCancel}>Cancel</button>
          </div>
        )}
      </div>
    </div>
  );
}

const matchText = (match: PageMatch | null) => (match ? `${match.matched} of ${match.total} parts${match.textScore != null ? `, words ${Math.round(match.textScore * 100)}%` : ''}` : '—');

function ChangeCard({ change, text, canUndo, acting, costWord, spentOf, onUndo, onSeeCode }: {
  change: ChatChange; text: string; canUndo: boolean; acting: boolean; costWord: string; spentOf: (run: RunCost) => number; onUndo: () => void; onSeeCode: () => void;
}) {
  const check = change.check;
  const head = change.status === 'reverted' ? <span className="bc-tag">Undone</span>
    : check?.status === 'running' ? <span className="bc-tag bc-tag--now"><CircleDashed className="animate-spin" />Checking the page</span>
      : change.status === 'undo' ? <span className="bc-tag bc-tag--ok"><Undo2 />Undone</span>
        : check?.status === 'done' ? <span className="bc-tag bc-tag--ok"><Check />Changed and checked</span>
          : <span className="bc-tag bc-tag--ok"><Check />Changed</span>;
  const spent = change.cost ? spentOf(change.cost) : null;
  return (
    <div className={`bc-card${change.status === 'reverted' ? ' bc-card--quiet' : ''}`}>
      <div className="bc-card__head">
        {head}
        <span className="bc-meta">{change.files.length} file{change.files.length === 1 ? '' : 's'}{spent != null ? ` · ${costWord.toLowerCase()} ${money(spent)}` : ''}</span>
      </div>
      <div className="bc-card__body">
        <ReplyText text={text} />
        {check?.status === 'done' && (
          <p className="bc-result">Page match: <b>{matchText(check.before)}</b> → <b>{matchText(check.after)}</b></p>
        )}
        {check && check.status !== 'done' && check.note && <p className="bc-sub">{check.note}</p>}
        {change.upload.note && <p className="bc-sub">{change.upload.note}</p>}
        {change.upload.failed.length > 0 && <p className="bc-warn"><AlertTriangle />{change.upload.failed.length} file{change.upload.failed.length === 1 ? '' : 's'} did not reach the draft theme. Run a check, then try again.</p>}
        <div className="bc-files">{change.files.map((file) => <code key={file.path}>{file.path}{file.action === 'created' ? ' (new)' : ''}</code>)}</div>
        {change.status !== 'undo' && (
          <div className="bc-actions">
            {canUndo && <button type="button" className="jd-btn" disabled={acting} onClick={onUndo}><Undo2 />{acting ? 'Undoing…' : 'Undo'}</button>}
            <button type="button" className="bc-link" onClick={onSeeCode}><Code2 />See the code</button>
          </div>
        )}
      </div>
    </div>
  );
}

function PageShot({ jobId, page, screen, host, picked, changing, onPick }: {
  jobId: string; page: ChatPageView; screen: Screen; host: string | null; picked: string | null; changing: Set<string>; onPick: (part: ChatPart) => void;
}) {
  const shot = page.shots[screen];
  const layout = page.layout[screen];
  const image = useRef<HTMLImageElement>(null);
  const [scale, setScale] = useState(0);
  useEffect(() => {
    const element = image.current;
    if (!element || !layout) return;
    const measure = () => setScale(element.clientWidth / layout.width);
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    return () => observer.disconnect();
  }, [layout, shot]);
  const when = page.source.kind === 'change'
    ? `After your change${page.source.at ? `, ${new Date(page.source.at).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}` : ''}`
    : page.source.round != null ? `From check round ${page.source.round}` : 'From the last check';
  return (
    <div className="bc-stage">
      <div className={`bc-frame bc-frame--${screen}`}>
        <div className="bc-frame__bar">
          <span className="bc-dots"><i /><i /><i /></span>
          <span className="bc-frame__url">{host ? `${host} · draft theme` : 'draft theme'}</span>
          <span className="bc-tag">{when}</span>
        </div>
        {!shot ? (
          <p className="bc-empty">No {screen === 'mobile' ? 'phone' : 'desktop'} picture of this page yet.</p>
        ) : (
          <div className="bc-shot">
            <img ref={image} src={api.screenshotUrl(jobId, shot)} alt={`The draft theme: ${page.name} (${screen === 'mobile' ? 'phone' : 'desktop'})`} onLoad={() => layout && image.current && setScale(image.current.clientWidth / layout.width)} />
            {scale > 0 && layout?.sections.map((box) => (
              <button
                key={box.id} type="button"
                className={`bc-sec${picked === box.id ? ' is-picked' : ''}${box.file && changing.has(box.file) ? ' is-now' : ''}`}
                style={{ top: box.top * scale, height: Math.max(box.height * scale, 14) }}
                onClick={() => onPick({ label: box.label, sectionId: box.id, file: box.file })}
                aria-label={`Point at ${box.label}`}
              >
                <span className="bc-sec__tag">{box.label}{box.file && changing.has(box.file) ? ' · changing now' : ''}</span>
              </button>
            ))}
          </div>
        )}
      </div>
      {!layout && shot && <p className="bc-sub">This picture is from before the page parts were saved. Run a check to point at parts.</p>}
    </div>
  );
}
