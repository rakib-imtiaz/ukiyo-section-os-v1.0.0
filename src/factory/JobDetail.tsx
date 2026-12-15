import { useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Activity, ArrowLeft, Code2, Eye, LayoutGrid, Link2, Loader2, MoreHorizontal, Square, Store, Bug, CheckCircle2, CircleDashed, Columns2, Download, ExternalLink, FileText, Flag, FolderOpen, Globe, Hammer, Hourglass, KeyRound, LayoutDashboard, Palette, Pause, Play, RotateCcw, ScanSearch, ScrollText, Settings2, TerminalSquare, XCircle } from 'lucide-react';
import { Badge, ConfirmDialog, DropdownMenu, Select, Sheet, Skeleton, Tabs, useToast } from './ui';
import { CostMeter, openBudgetSettings } from './CostMeter';
import { WhatsDifferent } from './WhatsDifferent';
import { chatReady, friendlyError, isBudgetStop, matchMeter, shortWorkText, startRefusal, stopRow, storeWaitLine, visibleTabs, type PanelTab } from './panelModel';
import './build-panel.css';
import { api, errorCode, usePoll } from './api';
import { ActivityFeed } from './ActivityFeed';
import { BuildChat, prefetchChat } from './BuildChat';
import { BuildProgressCard } from './BuildProgressCard';
import { CheckPanel } from './CheckPanel';
import { STORE_PASSWORD_RESUME_TEXT, StorePasswordFix } from './StorePasswordFix';
import { CompareView } from './CompareView';
import { MatchRuler } from './MatchRuler';
import {
  STATUS_META, issueKindMeta,
  type ActivityEvent, type InteractionsReport, type Iteration, type Job, type ThemeExportState, type QaIssue, type QaSubscores, type SectionsReport, blockedHint, buildActions, isBuilding, isDownloadJob, plainDetail, plainRoundStatus, rebuildText, isDeveloperMode } from './types';
import { openTerminalSession } from '../TerminalPane';
import { openBrowserCompare } from '../BrowserPane';
import { brand, isHosted, money } from '../hosted/mode';
import { AddCreditsPrompt } from '../hosted/CreditsPill';
import { BudgetDialog, dollars } from '../hosted/BudgetDialog';
import { hostedApi } from '../hosted/api';
import { copyText } from '../copy-text';
import { matchPct } from './match';

/** Best-available Shopify preview URL for a job: prefer an explicit preview URL or dev theme id
 * if the job detail payload carries one (backend-dependent), else the store URL as-is. */
function shopifyPreviewUrl(job: Job, themeId?: number | null): string {
  const extras = job as Job & Partial<{ preview_url: string; dev_theme_id: number | string; preview_theme_id: number | string }>;
  if (typeof extras.preview_url === 'string' && extras.preview_url) return extras.preview_url;
  const devThemeId = themeId ?? extras.dev_theme_id ?? extras.preview_theme_id;
  if (devThemeId == null || devThemeId === '') return job.store_url;
  return `${job.store_url.replace(/\/+$/, '')}/?preview_theme_id=${encodeURIComponent(String(devThemeId))}`;
}

const host = (url: string) => url.replace(/^https?:\/\//, '').replace(/\/+$/, '');

/** Online, the first tab opens on this: where the build is, what it has cost, and what (if anything)
 *  to do. Builds that stopped or finished get their own box underneath instead of a "what to do" line. */
function BuildSummary({ job }: { job: Job }) {
  const meta = STATUS_META[job.status] ?? { label: job.status, tone: 'secondary' as const };
  // A build that stopped says why in its own box right under this one.
  const refused = startRefusal(job);
  const detail = refused || ['failed', 'blocked', 'aborted'].includes(job.status) ? '' : plainDetail(job.status_detail);
  const todo = refused ? 'See the red box above: fix what it names, then press Start again.'
    : job.status === 'draft' ? 'Press Start when you are ready.'
    : job.status === 'queued' ? 'Nothing — it starts by itself as soon as there is room.'
    : isBuilding(job) ? 'Nothing — it keeps going even if you close this page.'
    : job.status === 'paused' ? 'Press Resume to carry on from where it stopped.'
    : job.status === 'canceled' ? 'Press Rebuild to start it again, or delete the build.'
    : null;
  return (
    <dl className="grid grid-cols-[auto_1fr] items-baseline gap-x-4 gap-y-2 rounded-xl border border-border bg-card p-4 text-[13.5px] font-medium">
      <dt className="text-[11.5px] font-bold uppercase tracking-[0.08em] text-muted-foreground">Status</dt>
      <dd className="flex flex-wrap items-center gap-2"><Badge variant={meta.tone}>{meta.label}</Badge>{detail && <span className="text-muted-foreground">{detail}</span>}</dd>
      {todo && <>
        <dt className="text-[11.5px] font-bold uppercase tracking-[0.08em] text-muted-foreground">What to do</dt>
        <dd>{todo}</dd>
      </>}
    </dl>
  );
}

/** The server refused to start this build (credits, budget, AI limit): the reason, in red, and the
 *  buttons that fix it. Shown above the tabs, so it is seen on every tab. */
export function StartRefusedBox({ job, onLeave, onBudget }: { job: Job; onLeave?: () => void; /** Web app: opens the "Cost and budget" pop-up for this build. */ onBudget?: () => void }) {
  const refused = startRefusal(job);
  if (!refused) return null;
  const fixRun = job.status === 'checked';
  // The pop-up saves the budget and starts a Draft in one step.
  const startsItself = Boolean(onBudget) && !fixRun;
  return (
    <div className="pb-refused" role="alert">
      <p className="pb-refused__title">{fixRun ? 'The fix rounds could not start.' : 'This build could not start.'}</p>
      <p>{friendlyError(refused.reason)}</p>
      <div className="pb-refused__do">
        {/* Too little free credit: a lower budget can't help (a run needs $1 free, and the budget is already
            limited to what is free), so only Add credits. */}
        {refused.fix === 'credits' && (isHosted() ? <AddCreditsPrompt /> : <button type="button" className="jd-btn" onClick={() => openBudgetSettings(onLeave)}>Open Settings</button>)}
        {refused.fix === 'budget' && (onBudget
          ? <button type="button" className="jd-btn jd-btn--primary" onClick={onBudget}>Raise this build’s budget</button>
          : <button type="button" className="jd-btn" onClick={() => openBudgetSettings(onLeave)}>Raise “Budget per build”</button>)}
        {refused.fix === 'wait' && <span>Nothing to change. Press Start again when the limit resets.</span>}
        {refused.fix === 'support' && <span>Contact Manasites support. Nothing was charged.</span>}
      </div>
      {refused.fix !== 'wait' && refused.fix !== 'support' && <p className="pb-refused__note">{startsItself && refused.fix === 'budget' ? 'The build starts when you save the new budget.' : `Then press ${fixRun ? 'Fix' : 'Start'} again.`} Nothing was charged.</p>}
    </div>
  );
}

/** Finished builds: how to look at the draft theme, and that publishing happens in Shopify. A download
 *  build has no store of the customer's: the theme zip leads, then how to import it. Its store_url is a
 *  Manasites build store, so nothing here links to it. */
function NextSteps({ job, themeId, onThemes }: { job: Job; themeId: number | null; onThemes: () => void }) {
  if (isDownloadJob(job)) {
    return (
      <div className="rounded-xl border border-success/30 bg-success/5 p-4 text-[13.5px] font-medium leading-6">
        <p className="font-bold">{job.status === 'exhausted' ? 'The match stopped short of its goal. Differences shows what is still off. You can download the theme as it is.' : 'Your theme is ready to download.'}</p>
        <ThemeDownload job={job} lead />
        <p className="mt-3 border-t border-success/20 pt-3 font-bold">Then, in Shopify</p>
        <ol className="mt-1 list-decimal pl-5 text-muted-foreground">
          <li>Go to Online Store → Themes → Import → Upload zip file, and pick the theme zip. It arrives as a draft theme.</li>
          <li>Open the setup pack and add the pages, menus and products it lists.</li>
          <li>Preview the theme. When you’re happy, publish it. Your current theme stays live until you publish.</li>
        </ol>
        <p className="mt-2 text-[12.5px] text-muted-foreground">To see how each page turned out before you import it, open Compare. It shows each checked page next to your website.</p>
      </div>
    );
  }
  return (
    <div className="rounded-xl border border-success/30 bg-success/5 p-4 text-[13.5px] font-medium leading-6">
      <p className="font-bold">{job.status === 'exhausted' ? 'The match stopped short of its goal — Differences shows what is still off. You can look at the draft theme as it is.' : 'Your draft theme is ready to look at.'}</p>
      <ol className="mt-1.5 list-decimal pl-5 text-muted-foreground">
        <li>{themeId
          ? <>Preview it on your store: <button type="button" className="font-semibold text-foreground underline underline-offset-2" onClick={() => window.open(shopifyPreviewUrl(job, themeId), '_blank', 'noopener')}>Preview the draft theme <ExternalLink className="inline size-3.5" /></button></>
          : <>Preview it in Shopify: Online Store → Themes, then Preview on “{job.dev_theme_name}”.</>}</li>
        <li>When you’re happy, publish it in Shopify under Online Store → Themes. Your current theme stays live until you publish. <button type="button" className="font-semibold text-foreground underline underline-offset-2" onClick={onThemes}>Open Themes <ExternalLink className="inline size-3.5" /></button></li>
      </ol>
      <ThemeDownload job={job} />
    </div>
  );
}

const plural = (count: number, word: string) => `${count} ${word}${count === 1 ? '' : 's'}`;
/** "3 pages, 2 menus, 4 blog posts" — only the parts the build made. */
function setupSummary(setup: { pages: number; menus: number; products: number; posts: number; images: number }) {
  const parts = [setup.pages && plural(setup.pages, 'page'), setup.menus && plural(setup.menus, 'menu'), setup.products && plural(setup.products, 'product'), setup.posts && plural(setup.posts, 'blog post'), setup.images && plural(setup.images, 'image')].filter(Boolean);
  return parts.length ? parts.join(', ') : 'import and publish steps';
}

const megabytes = (bytes: number) => `${(bytes / 1024 / 1024).toFixed(bytes < 10 * 1024 * 1024 ? 1 : 0)} MB`;

/** The draft theme as a .zip, for Shopify's Online Store → Themes → Import → Upload zip file.
 *  `lead`: the main finish step of a download build (no divider above, its own wording). */
function ThemeDownload({ job, lead = false }: { job: Job; lead?: boolean }) {
  const toast = useToast();
  const [state, setState] = useState<ThemeExportState | null>(null);
  const running = state?.state === 'running';
  useEffect(() => {
    let alive = true;
    const load = () => api.exportStatus(job.id).then((next) => { if (alive) setState(next); }).catch(() => {});
    void load();
    const timer = running ? window.setInterval(load, 2000) : undefined;
    return () => { alive = false; if (timer) window.clearInterval(timer); };
  }, [job.id, running]);
  const prepare = () => api.exportTheme(job.id).then(() => setState({ state: 'running' })).catch((error: unknown) => toast.push({ title: 'Could not prepare the theme zip', detail: error instanceof Error ? friendlyError(error.message) : undefined, variant: 'destructive' }));
  return (
    <div className={lead ? 'mt-2' : 'mt-3 border-t border-success/20 pt-3'}>
      {!lead && <p className="font-bold">Download the theme</p>}
      <p className="text-muted-foreground">{lead
        ? 'Download the theme zip, then the setup pack below it.'
        : 'Upload it to any Shopify store: Online Store → Themes → Import → Upload zip file. It arrives as a draft theme, and your current theme stays live until you publish.'}</p>
      <div className="mt-2 flex flex-wrap items-center gap-2">
        {state?.state === 'done' ? (
          <>
            <a className="jd-btn jd-btn--primary" href={api.themeZipUrl(job.id)} download={state.result.fileName}><Download /> Download theme (.zip)</a>
            <span className="text-muted-foreground">{megabytes(state.result.bytes)} · {state.result.files} files · made {new Date(state.result.exportedAt).toLocaleString()}</span>
            <button type="button" className="font-semibold text-foreground underline underline-offset-2" onClick={() => void prepare()}>Make it again</button>
          </>
        ) : running ? (
          <span className="flex items-center gap-2 text-muted-foreground"><CircleDashed className="size-4 animate-spin" /> Preparing the zip{state.done ? ` · ${state.done} files read` : ''}…</span>
        ) : (
          <button type="button" className="jd-btn jd-btn--outline" onClick={() => void prepare()}><Download /> Prepare download</button>
        )}
      </div>
      {state?.state === 'error' && <p className="mt-1 text-destructive">{friendlyError(state.error, 'zip')}</p>}
      {state?.state === 'done' && state.result.warnings.filter((warning) => warning.includes('MB')).map((warning) => <p key={warning} className="mt-1 text-warning">{warning}</p>)}
      <p className="mt-1.5 text-[12.5px] text-muted-foreground">{lead
        ? 'The zip holds the theme only. Pages, menus and products are not in the zip: the setup pack lists them, so you can add them in your store.'
        : 'The zip holds the theme only. Pages, menus, products and images live in the store, so a different store needs them too.'}</p>
      {state?.state === 'done' && state.result.setup && (
        <p className="mt-1 text-[12.5px] text-muted-foreground">
          <a className="font-semibold text-foreground underline underline-offset-2" href={api.setupZipUrl(job.id)} download>Download the setup pack</a>{' '}
          — step-by-step list ({setupSummary(state.result.setup)}){state.result.setup.products ? ', products.csv for Shopify’s product import' : ''}{state.result.setup.images ? ' and the images' : ''}.
        </p>
      )}
      {state?.state === 'done' && !state.result.setup && state.result.setupError && <p className="mt-1 text-[12.5px] text-warning">The setup pack could not be made: {state.result.setupError}</p>}
    </div>
  );
}

function iterationIcon(iteration: Iteration) {
  if (iteration.status === 'interrupted' || iteration.status === 'killed') return <Pause className="size-4 text-muted-foreground" />;
  if (iteration.status === 'running') return <CircleDashed className="size-4.5 animate-spin text-foreground" />;
  if (['succeeded'].includes(iteration.status)) return <CheckCircle2 className="size-4.5 text-success" />;
  if (iteration.status === 'regressed') return <XCircle className="size-4.5 text-warning" />;
  return <XCircle className="size-4.5 text-destructive" />;
}

const kindMeta: Record<Iteration['kind'], { label: string; icon: React.ReactNode }> = {
  clone: { label: 'First build', icon: <Hammer className="size-4" /> },
  qa: { label: 'Checked against your website', icon: <ScanSearch className="size-4" /> },
  fix: { label: 'Fixed differences', icon: <Hammer className="size-4" /> },
};

/** Minimal markdown renderer (headings, bold, code, tables degrade to <pre>) — no extra deps. */
function Markdown({ text }: { text: string }) {
  const blocks = useMemo(() => text.split(/\n{2,}/), [text]);
  return (
    <div className="flex flex-col gap-2.5 text-[14px] font-medium leading-relaxed">
      {blocks.map((block, index) => {
        if (/^#{1,3}\s/.test(block)) {
          const level = block.match(/^(#{1,3})/)![1].length;
          const content = block.replace(/^#{1,3}\s*/, '');
          return level === 1
            ? <h2 key={index} className="text-[16px] font-bold tracking-tight">{content}</h2>
            : <h3 key={index} className={level === 2 ? 'text-[14.5px] font-bold' : 'text-xs font-bold uppercase tracking-[0.1em] text-muted-foreground'}>{content}</h3>;
        }
        if (block.includes('|---') || block.startsWith('    ') || block.startsWith('```')) {
          return <pre key={index} className="overflow-x-auto rounded-lg bg-muted p-3.5 text-[12.5px] leading-5">{block.replace(/^```\w*\n?|```$/g, '')}</pre>;
        }
        const html = block
          .replace(/&/g, '&amp;').replace(/</g, '&lt;')
          .replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')
          .replace(/~~(.+?)~~/g, '<del>$1</del>')
          .replace(/`([^`]+)`/g, '<code class="rounded bg-muted px-1 py-0.5 text-[12.5px]">$1</code>');
        return <p key={index} className="whitespace-pre-wrap" dangerouslySetInnerHTML={{ __html: html }} />;
      })}
    </div>
  );
}

/** presence / text / interaction as compact chips — shown on QA timeline rows. */
function SubscoreChips({ breakdown }: { breakdown: Record<string, unknown> | null }) {
  const subscores = (breakdown as { subscores?: QaSubscores } | null)?.subscores;
  if (!subscores) return null;
  const entries: Array<[string, number | null]> = [
    ['presence', subscores.presence], ['text', subscores.text], ['interaction', subscores.interaction],
  ];
  const shown = entries.filter(([, value]) => value != null) as Array<[string, number]>;
  if (!shown.length) return null;
  return (
    <span className="mt-1.5 flex flex-wrap items-center gap-1.5">
      {shown.map(([label, value]) => (
        <span key={label} className="inline-flex items-center gap-1.5 rounded-full border border-border bg-muted px-2 py-0.5 text-[11px] font-bold text-muted-foreground">
          {label}
          <span className="tabular-nums text-foreground">{matchPct(value)}%</span>
        </span>
      ))}
    </span>
  );
}

/** Iteration numbers that have machine-readable issue reports, from the reports listing. */
function issueIterations(reports: string[]): number[] {
  const iterations = new Set<number>();
  for (const name of reports) {
    const match = name.match(/^factory\/(?:sections|interactions)-(\d+)\.json$/);
    if (match) iterations.add(Number(match[1]));
  }
  return [...iterations].sort((a, b) => a - b);
}

type FlaggedIssue = QaIssue & { informational: boolean };

function IssueRow({ issue }: { issue: FlaggedIssue }) {
  const meta = issueKindMeta(issue.kind);
  return (
    <div className="rise-in rounded-xl border border-border bg-card p-3.5">
      <div className="flex flex-wrap items-center gap-2">
        <Badge variant={meta.tone}>{meta.label}</Badge>
        {issue.informational && <Badge variant="outline">informational</Badge>}
        <code className="rounded bg-muted px-1.5 py-0.5 text-[12px] font-semibold text-muted-foreground">{issue.page}</code>
      </div>
      <p className="mt-2 text-[14px] font-bold leading-snug">{issue.title}</p>
      {issue.detail && <p className="mt-1 whitespace-pre-wrap text-[13px] font-medium leading-relaxed text-muted-foreground">{issue.detail}</p>}
    </div>
  );
}

/** First-class defect list: merges sections-<iter>.json + interactions-<iter>.json issues. */
function IssuesTab({ jobId, reports }: { jobId: string; reports: string[] }) {
  const iterations = useMemo(() => issueIterations(reports), [reports]);
  const [selected, setSelected] = useState<number | null>(null);
  const iteration = selected != null && iterations.includes(selected) ? selected : iterations[iterations.length - 1];
  const [state, setState] = useState<{ iteration: number; issues: FlaggedIssue[] } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [groupBy, setGroupBy] = useState<'kind' | 'page'>('kind');
  const [kindFilter, setKindFilter] = useState<string | null>(null);

  useEffect(() => {
    if (iteration == null) return;
    let alive = true;
    setError(null);
    (async () => {
      // Either report may not exist yet (QA mid-run) — treat a missing file as empty, not an error.
      const [sections, interactions] = await Promise.all([
        api.reportJson<SectionsReport>(jobId, `factory/sections-${iteration}.json`).catch(() => null),
        api.reportJson<InteractionsReport>(jobId, `factory/interactions-${iteration}.json`).catch(() => null),
      ]);
      if (!alive) return;
      if (!sections && !interactions) { setError('The differences for this round could not be loaded yet.'); return; }
      const issues: FlaggedIssue[] = [
        ...(sections?.issues ?? []).map((issue) => ({ ...issue, informational: false })),
        ...(interactions?.issues ?? []).map((issue) => ({ ...issue, informational: false })),
        ...(interactions?.informational ?? []).map((issue) => ({ ...issue, informational: true })),
      ];
      setState({ iteration, issues });
    })();
    return () => { alive = false; };
  }, [jobId, iteration]);

  if (!iterations.length) {
    return <p className="text-[14px] font-medium text-muted-foreground">No differences yet — they show up here after the first check compares the draft theme with your website.</p>;
  }
  if (error) return <p className="text-[14px] font-medium text-muted-foreground">{error}</p>;
  if (!state || state.iteration !== iteration) return <Skeleton className="h-40 w-full" />;

  const kindCounts = new Map<string, number>();
  for (const issue of state.issues) kindCounts.set(issue.kind, (kindCounts.get(issue.kind) ?? 0) + 1);
  const filtered = kindFilter ? state.issues.filter((issue) => issue.kind === kindFilter) : state.issues;
  const scoring = state.issues.filter((issue) => !issue.informational).length;

  const groups = new Map<string, FlaggedIssue[]>();
  for (const issue of filtered) {
    const key = groupBy === 'page' ? issue.page : issue.kind;
    groups.set(key, [...(groups.get(key) ?? []), issue]);
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center gap-3">
        {iterations.length > 1 && (
          <Select value={String(iteration)} onChange={(event) => setSelected(Number(event.target.value))} className="h-9 w-44 text-[13px]">
            {iterations.map((entry) => <option key={entry} value={entry}>Round {entry}</option>)}
          </Select>
        )}
        <Tabs value={groupBy} onChange={(id) => setGroupBy(id as 'kind' | 'page')} className="h-9" tabs={[
          { id: 'kind', label: 'By kind' },
          { id: 'page', label: 'By page' },
        ]} />
        <span className="ml-auto text-[13px] font-semibold text-muted-foreground">
          {scoring} scoring · {state.issues.length - scoring} informational
        </span>
      </div>

      {kindCounts.size > 1 && (
        <div className="flex flex-wrap gap-2">
          {[...kindCounts.entries()].sort((a, b) => b[1] - a[1]).map(([kind, count]) => (
            <button
              key={kind} type="button" aria-pressed={kindFilter === kind}
              onClick={() => setKindFilter((current) => current === kind ? null : kind)}
              className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-[12.5px] font-semibold transition-all duration-150 active:scale-[0.97] ${
                kindFilter === kind ? 'border-primary bg-primary text-primary-foreground shadow-sm' : 'border-border bg-card text-foreground hover:bg-accent'}`}
            >
              {issueKindMeta(kind).label} <span className="tabular-nums opacity-70">{count}</span>
            </button>
          ))}
        </div>
      )}

      {!state.issues.length ? (
        <div className="flex items-center gap-3 rounded-xl border border-border bg-card p-5">
          <CheckCircle2 className="size-5 shrink-0 text-success" />
          <p className="text-[14px] font-semibold">No differences found in round {iteration} — the draft theme matched everything that was checked.</p>
        </div>
      ) : (
        [...groups.entries()].map(([key, entries]) => (
          <div key={key} className="flex flex-col gap-2">
            <p className="flex items-center gap-2 text-xs font-bold uppercase tracking-[0.1em] text-muted-foreground">
              {groupBy === 'page' ? <code className="rounded bg-muted px-1.5 py-0.5 text-[12px] normal-case">{key}</code> : issueKindMeta(key).label}
              <span className="tabular-nums">({entries.length})</span>
            </p>
            {entries.map((issue) => <IssueRow key={issue.id} issue={issue} />)}
          </div>
        ))
      )}
    </div>
  );
}

/**
 * Keeps the page from getting shorter under the pointer (owner 2026-12-13: switching "Live activity"
 * off near the end of the page pulled everything down by the feed's height). The build page's main
 * column keeps at least the height that is on screen now, and gives it back only as the page scrolls
 * up, so nothing on screen moves.
 */
const heldPages = new WeakMap<HTMLElement, () => void>();
function holdPageHeight(from: HTMLElement | null): () => void {
  const box = from?.closest<HTMLElement>('.bpage-main');
  const scroller = box?.closest<HTMLElement>('.glass-main');
  if (!box || !scroller) return () => {};
  const onScreen = () => Math.ceil(scroller.getBoundingClientRect().bottom - box.getBoundingClientRect().top);
  // Measure while an earlier hold still applies: without it the page gets shorter first and the
  // scroll position jumps up.
  let held = Math.min(box.offsetHeight, onScreen());
  heldPages.get(box)?.();
  box.style.minHeight = `${held}px`;
  const lower = () => {
    held = Math.min(held, onScreen());
    if (held <= 0) release(); else box.style.minHeight = `${held}px`;
  };
  const release = () => {
    scroller.removeEventListener('scroll', lower);
    if (heldPages.get(box) !== release) return;
    box.style.minHeight = '';
    heldPages.delete(box);
  };
  scroller.addEventListener('scroll', lower, { passive: true });
  heldPages.set(box, release);
  return release;
}

/** The last feed per build: a tab switch draws it at once instead of an empty box that then grows. */
const lastActivity = new Map<string, { events: ActivityEvent[]; streaming: boolean }>();

const LIVE_KEY = 'manasites-live-activity';
/** On/off live feed of what the build is doing (remembered per browser; on by default). The feed
 *  grows and shrinks in place (about 200 ms, none with reduced motion), and the switch stays put. */
function LiveActivity({ jobId, running }: { jobId: string; running: boolean }) {
  const [on, setOn] = useState(() => { try { return localStorage.getItem(LIVE_KEY) !== 'off'; } catch { return true; } });
  const self = useRef<HTMLDivElement>(null);
  const release = useRef<() => void>(() => {});
  // Another tab gets its own height (Live code sizes its box to the window).
  useEffect(() => () => release.current(), []);
  const toggle = () => {
    release.current = holdPageHeight(self.current);
    setOn((value) => { const next = !value; try { localStorage.setItem(LIVE_KEY, next ? 'on' : 'off'); } catch { /* private mode */ } return next; });
  };
  const { data: fetched, error } = usePoll(() => (on ? api.activity(jobId) : Promise.resolve(null)), running ? 3000 : 15000, [jobId, on]);
  if (fetched) lastActivity.set(jobId, fetched);
  const data = fetched ?? lastActivity.get(jobId) ?? null;
  return (
    <div ref={self} className="mb-5 flex flex-col">
      <div className="flex items-center justify-between gap-3">
        <div>
          <p className="text-[14px] font-bold">Live activity</p>
          <p className="text-[12.5px] font-medium text-muted-foreground">{on ? 'Every file the build writes and every step it takes, as it happens.' : 'Turned off — switch it on to watch the build work.'}</p>
        </div>
        <button type="button" role="switch" aria-checked={on} aria-label="Show live activity" onClick={toggle} className={`gs-switch${on ? ' is-on' : ''}`}><b /></button>
      </div>
      {/* Stays in the page while off, so it can close and open smoothly (build-panel.css jd-fold). */}
      <div className={`jd-fold${on ? ' is-open' : ''}`} aria-hidden={!on}><div className="jd-fold__inner">
        <ActivityFeed events={data?.events ?? []} live={running && on} title="What the build is doing" emptyText={error ? (isHosted() ? 'Live activity is not available for this build right now. The build keeps working in the meantime.' : 'Live activity is not available yet — it switches on the next time Manasites restarts (restarting now would stop this build). The build keeps working in the meantime.') : running ? 'Waiting for the build to write its first files…' : 'No activity recorded for this build.'} />
        {data && !data.streaming && running && <p className="mt-3 text-[12px] font-medium text-muted-foreground">This build started before step-by-step streaming was switched on, so only the files it writes are shown. New builds show every step.</p>}
      </div></div>
    </div>
  );
}

function LiveLog({ jobId, iterations }: { jobId: string; iterations: Iteration[] }) {
  const options = useMemo(() => {
    const seen = new Set<string>();
    return iterations
      .map((iteration) => ({ kind: iteration.kind === 'qa' ? 'qa' : iteration.kind, iter: iteration.iteration }))
      .filter((entry) => { const key = `${entry.kind}-${entry.iter}`; if (seen.has(key)) return false; seen.add(key); return true; });
  }, [iterations]);
  const [selected, setSelected] = useState<string>('');
  const active = selected || (options.length ? `${options[options.length - 1].kind}-${options[options.length - 1].iter}` : 'clone-0');
  const [kind, iter] = active.split('-');
  const { data } = usePoll(() => api.log(jobId, kind, Number(iter)), 2000, [jobId, active]);
  const preRef = useRef<HTMLPreElement>(null);
  const [follow, setFollow] = useState(true);
  useEffect(() => { if (follow && preRef.current) preRef.current.scrollTop = preRef.current.scrollHeight; }, [data, follow]);

  return (
    <div className="flex h-full flex-col gap-3">
      <div className="flex flex-wrap items-center gap-3">
        <Select value={active} onChange={(event) => setSelected(event.target.value)} className="h-9 w-60 text-[13px]">
          {(options.length ? options : [{ kind: 'clone', iter: 0 }]).map((option) => (
            <option key={`${option.kind}-${option.iter}`} value={`${option.kind}-${option.iter}`}>{option.kind} — iteration {option.iter}</option>
          ))}
        </Select>
        <label className="flex cursor-pointer items-center gap-2 text-[13px] font-semibold text-muted-foreground">
          <input type="checkbox" checked={follow} onChange={(event) => setFollow(event.target.checked)} className="size-4 accent-primary" /> auto-follow
        </label>
      </div>
      <div className="flex min-h-0 flex-1 flex-col overflow-hidden rounded-xl border border-border bg-terminal shadow-inner">
        <div className="flex items-center gap-1.5 border-b border-white/10 px-4 py-2.5">
          <span className="size-2.5 rounded-full bg-white/20" /><span className="size-2.5 rounded-full bg-white/20" /><span className="size-2.5 rounded-full bg-white/20" />
          <span className="ml-2 font-mono text-[11px] font-semibold tracking-wide text-zinc-400">{kind} · iteration {iter}</span>
        </div>
        <pre
          ref={preRef}
          onScroll={() => { const el = preRef.current; if (el && el.scrollTop + el.clientHeight < el.scrollHeight - 40) setFollow(false); }}
          className="min-h-0 flex-1 overflow-auto p-4 font-mono text-[12px] leading-5 text-zinc-100"
        >
          {data?.exists ? data.log : 'No log yet for this run.'}
        </pre>
      </div>
    </div>
  );
}

function Reports({ jobId, reports }: { jobId: string; reports: string[] }) {
  const [selected, setSelected] = useState<string | null>(null);
  const [content, setContent] = useState<string | null>(null);
  useEffect(() => {
    if (!selected) return;
    setContent(null);
    void api.report(jobId, selected).then(setContent).catch((error) => setContent(`Could not load: ${error.message}`));
  }, [jobId, selected]);
  const interesting = ['factory/qa-summary', 'final.md', 'BLOCKED.md', 'ABORTED.md'];
  const sorted = [...reports].sort((a, b) => {
    const rank = (name: string) => interesting.findIndex((entry) => name.includes(entry.replace('factory/', ''))) + (name.includes('factory/') ? 0 : 0.5);
    return rank(a) - rank(b) || b.localeCompare(a);
  });
  if (!reports.length) return <p className="text-[14px] font-medium text-muted-foreground">No reports yet — they appear as the clone and QA runs progress.</p>;
  return (
    <div className="flex flex-col gap-4">
      <div className="stagger flex flex-wrap gap-2">
        {sorted.map((name) => (
          <button
            key={name} type="button" onClick={() => setSelected(name)} aria-pressed={selected === name}
            className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-[13px] font-semibold transition-all duration-150 active:scale-[0.97] ${
              selected === name ? 'border-primary bg-primary text-primary-foreground shadow-sm' : 'border-border bg-card text-foreground hover:bg-accent'}`}
          >
            <FileText className="size-3.5" /> {name}
          </button>
        ))}
      </div>
      {selected && (content == null
        ? <Skeleton className="h-40 w-full" />
        : <div className="rise-in rounded-xl border border-border bg-card p-5"><Markdown text={content} /></div>)}
    </div>
  );
}

/** The build as its own page (web app, owner 2026-12-09: "each build opens as its own page instead of
 *  the side panel, with a side menu for these, vertically"). Same props as Sheet, in the page flow. */
function PageFrame({ open, onClose, title, head, children }: { open: boolean; onClose: () => void; title: ReactNode; head?: ReactNode; children: ReactNode; wide?: boolean | 'full' }) {
  // The top block ("All builds", the header) stays at the top while the page scrolls (owner
  // 2026-12-09: "this portion should be fixed / sticky"). Its height goes to --bp-top, so the match
  // bar and the side menu stick right under it (build-panel.css).
  const top = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const box = top.current;
    const page = box?.parentElement;
    if (!box || !page || typeof ResizeObserver === 'undefined') return;
    const note = () => page.style.setProperty('--bp-top', `${Math.ceil(box.getBoundingClientRect().height)}px`);
    note();
    const watch = new ResizeObserver(note);
    watch.observe(box);
    return () => watch.disconnect();
  }, [open, head != null]);
  if (!open) return null;
  return (
    <section className="bpage" aria-label="Build">
      <div className="bpage-top" ref={top}>
        <div className="bpage-crumbs">
          <button type="button" className="bpage-back" onClick={onClose}><ArrowLeft aria-hidden /> All builds</button>
          <span className="bpage-kind">{title}</span>
        </div>
        {head}
      </div>
      {children}
    </section>
  );
}

/** A box only on the page; in the Sheet its children stay direct children (the sticky tab bar and the
 *  tab fade look for them there). */
function Wrap({ on, className, children }: { on: boolean; className: string; children: ReactNode }) {
  return on ? <div className={className}>{children}</div> : <>{children}</>;
}

/** page: the web app shows the build as a page with a vertical menu; the desktop app keeps the panel. */
export function JobDetail({ jobId, onClose, onNavigate, onChanged, page = false }: { jobId: string | null; onClose: () => void; onNavigate?: (view: 'terminal' | 'browser') => void; onChanged?: () => void; page?: boolean }) {
  const { data, refresh } = usePoll(() => jobId ? api.getJob(jobId) : Promise.resolve(null), 3000, [jobId]);
  const toast = useToast();
  const [tab, setTab] = useState<PanelTab>('timeline');
  // Switching tabs: the panel keeps its height (a shorter tab no longer pulls the page up under the
  // pointer) and the new tab fades up into place. The tab bar sticks to the top of the panel; when it
  // is stuck there (scrolled past the header), the new tab opens at its start right under the bar, so
  // the bar stays where it is. Above that point the panel does not scroll at all (owner 2026-12-08:
  // "whenever I click the buttons the screen shifts").
  const panelBody = useRef<HTMLDivElement>(null);
  const scrollAfterSwitch = useRef<number | null>(null);
  const releaseHeight = useRef<number | undefined>(undefined);
  const switchTab = (id: PanelTab) => {
    // Live code is a full-window workspace over the page (chat v2, plan 5.9): opening or closing it
    // changes nothing on the page under it, so no scroll work and no height lock (a late jump on Back).
    if (id === 'code' || tab === 'code') { setTab(id); return; }
    if (page) {
      // The page scrolls with the app: keep the menu where it is; if the content was scrolled past its
      // top, bring the top of the section back into view.
      setTab(id);
      const grid = panelBody.current?.querySelector<HTMLElement>('.bpage-grid');
      // With the sticky top block, "scrolled past" means under that block (its scroll-margin keeps the
      // section's start just below it).
      const topBlock = panelBody.current?.closest('.bpage')?.querySelector<HTMLElement>('.bpage-top');
      const under = topBlock && getComputedStyle(topBlock).position === 'sticky' ? topBlock.getBoundingClientRect().bottom : 0;
      if (grid && grid.getBoundingClientRect().top < under) grid.scrollIntoView({ block: 'start' });
      return;
    }
    const box = panelBody.current;
    const scroller = box?.parentElement ?? null;
    // The box is as tall as the panel (h-full) and its tab content overflows it, so keep its content
    // height (scrollHeight, not offsetHeight): otherwise the new tab, short while it loads, lets the
    // browser pull the panel back to the top (measured live 2026-12-08: every click went to 0).
    if (box) { window.clearTimeout(releaseHeight.current); box.style.minHeight = `${box.scrollHeight}px`; }
    const bar = box?.querySelector<HTMLElement>(':scope > [role="tablist"]');
    if (scroller && bar) {
      const stuck = bar.getBoundingClientRect().top - scroller.getBoundingClientRect().top < 1 && scroller.scrollTop > 0;
      if (stuck) {
        // Where the bar sits when it is not stuck (measured without sticky for one moment).
        bar.style.position = 'static';
        scrollAfterSwitch.current = Math.max(0, bar.getBoundingClientRect().top - scroller.getBoundingClientRect().top + scroller.scrollTop);
        bar.style.position = '';
      } else {
        scrollAfterSwitch.current = scroller.scrollTop;
      }
    }
    setTab(id);
  };
  // A start refused while this panel is open gets a pop-up too (the box above the tabs stays).
  const refusalSeen = useRef<string | null | undefined>(undefined);
  useEffect(() => {
    const job = data?.job;
    if (!job) return;
    const refused = startRefusal(job);
    const key = refused ? `${job.id}:${job.status_detail}` : null;
    if (refusalSeen.current !== undefined && key && key !== refusalSeen.current) {
      toast.push({ title: 'The build could not start', detail: refused!.reason, variant: 'destructive' });
      setTab('timeline');
    }
    refusalSeen.current = key;
  }, [data?.job, toast]);
  const [confirmCancel, setConfirmCancel] = useState(false);
  const [confirmRebuild, setConfirmRebuild] = useState(false);
  const [confirmFinish, setConfirmFinish] = useState(false);
  // "Show me" on a difference: Compare opens at that page with that difference picked.
  const [compareFocus, setCompareFocus] = useState<{ route: string; issueId: string; nonce: number } | null>(null);
  const devMode = isDeveloperMode();
  const hosted = isHosted();
  // The draft theme's id, once the match card has looked it up (it powers the preview link).
  const [themeId, setThemeId] = useState<number | null>(null);
  useEffect(() => { setTab('timeline'); setConfirmCancel(false); setConfirmFinish(false); setThemeId(null); setCompareFocus(null); if (panelBody.current) panelBody.current.style.minHeight = ''; }, [jobId]);
  const job: Job | undefined = data?.job;
  // The build list behind this page asks again when this build's status changes (Rebuild, Resume, Stop,
  // or a change by itself), so its card is right when the person goes back (owner 2026-12-14).
  const savedOnChanged = useRef(onChanged);
  savedOnChanged.current = onChanged;
  useEffect(() => { if (job?.status) savedOnChanged.current?.(); }, [job?.status, job?.status_detail]);
  // A theme-zip build (web): no store links, the download is the finish step.
  const download = isDownloadJob(job);
  // Once per opened build: a build that has been checked opens on Compare (design 04's centre).
  const openedOn = useRef<string | null>(null);
  useEffect(() => {
    if (!job || openedOn.current === job.id) return;
    openedOn.current = job.id;
    if (job.last_score != null && !isBuilding(job)) setTab('compare');
  }, [job]);
  // A build waiting for another computer's build of the same store (D2) says Waiting, not Building.
  const storeWaiting = Boolean(job && isBuilding(job) && storeWaitLine(job.status_detail));
  const meta = job ? (storeWaiting ? { label: 'Waiting', tone: 'secondary' as const } : STATUS_META[job.status]) : null;

  // The theme zip, for the button under the route: offered only once it exists.
  const [zip, setZip] = useState<ThemeExportState | null>(null);
  useEffect(() => {
    if (!job?.id) return;
    let alive = true;
    void api.exportStatus(job.id).then((state) => { if (alive) setZip(state); }).catch(() => { if (alive) setZip(null); });
    return () => { alive = false; };
  }, [job?.id, job?.status]);

  // Online, the open panel is in the address bar as "#builds/<id>", so a build can be linked to and a
  // reload comes back to it. Replaced, not pushed: page history (#builds, #store, …) is the app shell's.
  useEffect(() => {
    if (!jobId || !hosted) return;
    const target = `#builds/${encodeURIComponent(jobId)}`;
    if (window.location.hash !== target && /^#builds(\/|$)/.test(window.location.hash)) window.history.replaceState(window.history.state, '', target);
    return () => { if (window.location.hash === target) window.history.replaceState(window.history.state, '', '#builds'); };
  }, [jobId, hosted]);

  // One command at a time: the buttons lock while a request is in flight, so a double press can
  // never send Pause/Resume twice (the server also guards against it). `done` null: no toast on
  // success, because the build list announces the new status itself (Stop).
  const [acting, setActing] = useState(false);
  // Web app: the "Cost and budget" pop-up for this build. 'start' = a Draft (save, then start); 'resume'
  // = stopped at its budget (save, then carry on); 'save' = only the budget (a running build: next run).
  const [budgetAsk, setBudgetAsk] = useState<'start' | 'resume' | 'save' | null>(null);
  const askBudget = (current: Job) => {
    const can = buildActions(current);
    setBudgetAsk(can.start ? 'start' : isBudgetStop(current) && (can.resume || can.retry) ? 'resume' : 'save');
  };
  const saveBudget = async (usd: number, remember: boolean) => {
    if (!job || !budgetAsk) return;
    const mode = budgetAsk;
    try {
      const saved = await hostedApi.setJobBudget(job.id, usd, remember);
      if (mode === 'start') await api.start(job.id);
      if (mode === 'resume') await api.retry(job.id);
      setBudgetAsk(null);
      if (mode !== 'save') setTab('code');
      toast.push({
        title: mode === 'start' ? 'Build started' : mode === 'resume' ? 'Build resumed' : 'Budget saved',
        detail: mode === 'save' && saved.appliesNextRun ? `${dollars(usd)} applies when the build resumes.` : `This build can use up to ${dollars(usd)} of credits.`,
        variant: 'default',
      });
      await refresh();
    } catch (error) {
      throw new Error(error instanceof Error ? friendlyError(error.message) : 'Something went wrong. Try again in a moment.');
    }
  };
  const act = async (done: string | null, failed: string, action: () => Promise<unknown>) => {
    if (acting) return;
    setActing(true);
    try { await action(); if (done) toast.push({ title: done, variant: 'default' }); await refresh(); }
    catch (error) {
      // The store asks for a password and the build has none: the box is on this page, so go to it.
      if (errorCode(error) === 'STORE_PASSWORD_MISSING') {
        toast.push({ title: 'Type the store password first', detail: 'Your store asks visitors for a password. Type it in the Store password box (now in view), then press the Save button under it.', variant: 'warning' });
        setTab('timeline');
        await refresh();
        window.setTimeout(() => revealStop(true), 120);
      } else toast.push({ title: failed, detail: error instanceof Error ? friendlyError(error.message) : undefined, variant: 'destructive' });
    }
    finally { setActing(false); }
  };

  // Save the store password, then carry on: two steps, two answers under the field (owner 2026-12-15:
  // "Could not save the store password" showed when the save had worked and only the resume was refused).
  const savePassword = async (current: Job, password: string, next: 'resume' | 'check' | 'rebuild'): Promise<string | null> => {
    if (acting) return null;
    setActing(true);
    try {
      try { await api.storefrontPassword(current.id, password); }
      catch (error) { return error instanceof Error ? friendlyError(error.message) : 'The password was not saved. Try again.'; }
      try {
        await (next === 'resume' ? api.retry(current.id) : next === 'rebuild' ? api.rebuild(current.id) : api.check(current.id));
        toast.push({ title: next === 'resume' ? 'Store password saved. The build carries on.' : next === 'rebuild' ? 'Store password saved. The rebuild has started.' : 'Store password saved. The check is running.', variant: 'default' });
        return null;
      } catch (error) {
        const why = error instanceof Error ? friendlyError(error.message) : '';
        // The reason may already say when to try again; then the button is named without saying it twice.
        const button = next === 'resume' ? 'Resume' : next === 'rebuild' ? 'Rebuild' : 'Run check';
        return `The password is saved, but the ${next === 'resume' ? 'build' : next === 'rebuild' ? 'rebuild' : 'check'} did not start${next === 'rebuild' ? '' : ' again'}.${why ? ` ${why}` : ''} ${/try again/i.test(why) ? `Then press ${button} at the top of this page.` : `Press ${button} at the top of this page to try again.`}`;
      }
    } finally { setActing(false); await refresh(); }
  };

  // The store admin opens in the user's own browser (owner 2026-12-11: Manasites opens no browser window of its own).
  const openAdmin = async (adminPath: string) => {
    if (!job || isDownloadJob(job)) return; // a Manasites build store: never opened for the customer
    const handle = job.store_url.replace(/^https?:\/\//, '').replace(/\.myshopify\.com.*$/i, '');
    window.open(`https://admin.shopify.com/store/${handle}${adminPath}`, '_blank', 'noopener');
  };

  const copyLink = async () => {
    if (!job) return;
    const link = `${window.location.origin}${window.location.pathname}#builds/${encodeURIComponent(job.id)}`;
    if (await copyText(link)) toast.push({ title: 'Build link copied', detail: 'Anyone signed in to this account can open it.', variant: 'default' });
    else toast.push({ title: 'Could not copy the link', detail: link, variant: 'warning' });
  };

  // Same state rules as the Dashboard card menu (mirrors the server's checks).
  const can = job ? buildActions(job) : null;
  const running = job ? isBuilding(job) : false;
  // A build (not a check / fix run) that is building, waiting to start or paused: it can be finished now.
  const canFinish = job ? ['queued', 'scaffolding', 'cloning', 'blocked', 'paused'].includes(job.status) : false;
  const progressOnTop = running || canFinish || job?.status === 'draft';
  const progressCard = job ? (
    <BuildProgressCard jobId={job.id} running={running} job={job} iterations={data?.iterations} reports={data?.reports} actions={{
      canFinish,
      busy: acting,
      onFinishNow: () => setConfirmFinish(true),
      onRestart: () => { void act('Carrying on in the same session', 'Could not restart the build', () => api.restartSession(job.id)); },
    }} />
  ) : null;

  // A build the budget stopped: plain words and the two choices (raise and resume / keep what is built).
  const budgetBox = (current: Job) => {
    const left = current.cost ? current.cost.budgetUsd - current.cost.creditsUsd : 0;
    // Enough left for one more run: the server needs at least $1 to start one (MIN_RUN_USD).
    const raised = Boolean(current.cost) && left >= 1;
    const resumable = buildActions(current).resume || buildActions(current).retry;
    return (
      <div className="pb-budget" role="status">
        <p className="pb-budget__title">This build stopped at its budget.</p>
        <p>{current.cost ? `It used ${money(current.cost.creditsUsd)} of its ${money(current.cost.budgetUsd)} budget. ` : ''}Everything built so far is kept. Choose what to do next:</p>
        <div className="pb-budget__choices">
          <div className="pb-budget__choice">
            <b>Raise the budget and carry on</b>
            <span>{raised ? `This build’s budget is now ${money(current.cost!.budgetUsd)}, so ${money(left)} is left.` : isHosted() ? 'Pick a new budget for this build. It carries on from where it stopped.' : 'Raise "Budget per build" on the AI engine page, then come back and press Resume.'}</span>
            {raised && resumable
              ? <button type="button" className="jd-btn jd-btn--primary" disabled={acting} onClick={() => { setTab('code'); void act('Build resumed', 'Could not resume the build', () => api.retry(current.id)); }}><Play /> Resume</button>
              : <button type="button" className="jd-btn jd-btn--primary" onClick={() => (isHosted() ? askBudget(current) : openBudgetSettings(onClose))}><Settings2 /> Raise budget</button>}
          </div>
          <div className="pb-budget__choice">
            <b>Keep what is built</b>
            <span>{isDownloadJob(current) ? 'The build ends here. The theme zip holds the pages built so far.' : 'The build ends here. The pages built so far stay on the draft theme.'}</span>
            {canFinish
              ? <button type="button" className="jd-btn jd-btn--outline" disabled={acting} onClick={() => setConfirmFinish(true)}><Flag /> Keep what is built</button>
              : <span className="pb-budget__note">Nothing to do: what is built is already kept.</span>}
          </div>
        </div>
      </div>
    );
  };

  // What went wrong and what to do — or, once it has finished, how to see the draft theme and where
  // to publish it (in Shopify: there is no publish button here).
  const nextBox = (current: Job) => {
    // A budget stop has its own box at the top of the panel (budgetBox).
    if (isBudgetStop(current)) return null;
    // "Your website is bigger than we counted" (server/hosted/estimate-flow.ts): one question, two answers.
    if (current.status === 'blocked' && current.estimate?.question) {
      return (
        <div className="rounded-xl border border-warning/40 bg-warning/10 p-4 text-[13.5px] font-semibold leading-6 text-warning" data-testid="estimate-question" data-stop-box>
          <p>{plainDetail(current.status_detail)}</p>
          {/* jd-ask__actions (build-panel.css): one line per button; full width each on a phone. */}
          <div className="jd-ask__actions mt-3">
            <button type="button" className="jd-btn jd-btn--primary" disabled={acting} onClick={() => { setTab('code'); void act('Build continues', 'Could not continue the build', () => api.retry(current.id)); }}><Play /> Continue · up to {dollars(current.estimate.question.toAtMostUsd)}</button>
            <button type="button" className="jd-btn jd-btn--outline" disabled={acting} onClick={() => setConfirmCancel(true)}><Square /> Stop here</button>
          </div>
        </div>
      );
    }
    if (['failed', 'blocked', 'aborted'].includes(current.status)) {
      // "At most" as a promise: the build paused at the owner's limit; the customer has nothing to do.
      const ownerCheck = current.estimate?.promise === true && /^We paused this build to check it/.test(current.status_detail ?? '');
      return (
        <div data-stop-box className={`rounded-xl border p-4 text-[13.5px] font-semibold leading-6 ${current.status === 'blocked' ? 'border-warning/40 bg-warning/10 text-warning' : 'border-destructive/40 bg-destructive/10 text-destructive'}`}>
          <p>{current.store_password_resume && !current.store_password_rebuild && !isHosted() ? STORE_PASSWORD_RESUME_TEXT : friendlyError(plainDetail(current.status_detail)) || 'The build stopped.'}</p>
          {/* The check saw only the store's password page: ask for the password right here. */}
          {current.needs_store_password
            ? (current.store_password_rebuild
              ? <StorePasswordFix busy={acting} actionLabel="Save and rebuild" onSave={(password) => savePassword(current, password, 'rebuild')} />
              : current.store_password_resume
              ? <StorePasswordFix busy={acting} actionLabel="Save and resume" onSave={(password) => savePassword(current, password, 'resume')} />
              : <StorePasswordFix busy={acting} onSave={(password) => savePassword(current, password, 'check')} />)
            : ownerCheck ? <p className="mt-1 font-medium text-muted-foreground">The Manasites team has been told. You don’t need to do anything.</p>
            : <p className="mt-1 font-medium text-muted-foreground">{current.status === 'blocked' ? blockedHint(current.status_detail) : isDownloadJob(current) ? 'Press Retry to try again. Anything already built is kept.' : 'Press Retry to try again. Anything already built on the draft theme is kept.'}</p>}
          {/* Online: a run that failed on our side is not charged (server/hosted/billing.ts waiveFor). */}
          {isHosted() && current.status === 'failed' && <p className="mt-1 font-medium text-muted-foreground">The run that failed is not charged.</p>}
          {/* Stopped for credits: "Add credits" right here, then Resume. */}
          {isHosted() && current.status === 'blocked' && !ownerCheck && /credit/i.test(current.status_detail ?? '') && <div className="mt-2"><AddCreditsPrompt /></div>}
        </div>
      );
    }
    if (['converged', 'checked', 'exhausted'].includes(current.status) && !isBuilding(current)) return <NextSteps job={current} themeId={themeId} onThemes={() => void openAdmin('/themes')} />;
    return null;
  };

  // Tabs appear only when they have something to show (panelModel.visibleTabs).
  const tabs = job ? visibleTabs({ status: job.status, lastScore: job.last_score, reports: data?.reports ?? [], developer: devMode }) : ['timeline' as PanelTab];
  const shownTab: PanelTab = tabs.includes(tab) ? tab : 'timeline';
  // Live code is a full-screen workspace over the page (BuildChat.tsx); Back and Esc return to the tab
  // that was open before it.
  const beforeCode = useRef<PanelTab>('timeline');
  useEffect(() => { if (shownTab !== 'code') beforeCode.current = shownTab; }, [shownTab]);
  // The tab under the workspace stays mounted while it is open (plan 5.9): on Back it is there at once,
  // with no new load and no second animation. It is inert while the workspace covers it.
  const bodyTab: PanelTab = shownTab === 'code' ? beforeCode.current : shownTab;
  const covered = shownTab === 'code';
  // After a tab switch: put the panel back where switchTab decided, before the browser paints.
  useLayoutEffect(() => {
    const target = scrollAfterSwitch.current;
    const box = panelBody.current;
    const scroller = box?.parentElement;
    scrollAfterSwitch.current = null;
    if (target == null || !box || !scroller) return;
    scroller.scrollTop = target;
    // Once the new tab has loaded, drop the extra height below the screen (a long tab no longer
    // leaves blank space under a short one), but never above what is on screen now: nothing moves.
    releaseHeight.current = window.setTimeout(() => {
      const pad = parseFloat(getComputedStyle(scroller).paddingTop) + parseFloat(getComputedStyle(scroller).paddingBottom);
      box.style.minHeight = `${Math.max(0, scroller.scrollTop + scroller.clientHeight - pad)}px`;
    }, 1500);
  }, [shownTab]);
  useEffect(() => () => window.clearTimeout(releaseHeight.current), []);
  const shownBefore = useRef<PanelTab | null>(null);
  useEffect(() => {
    const previous = shownBefore.current;
    shownBefore.current = shownTab;
    if (previous == null || previous === shownTab || !panelBody.current) return;
    // Opening or closing Live code: the workspace has its own fade; the page under it does not move.
    if (previous === 'code' || shownTab === 'code') return;
    // None with reduced motion or with Animations off (html[data-motion=off]).
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches || document.documentElement.dataset.motion === 'off') return;
    // A short fade (owner 2026-12-13: "no smooth transitions"): about 180 ms, the parts a little after each other.
    // The Live code workspace (.cw) has its own short fade: it is fixed to the window.
    panelBody.current.querySelectorAll<HTMLElement>(page ? '.bpage-main > :not(.jd-bar):not(.cw)' : ':scope > .job-tabs ~ :not(.cw)').forEach((part, index) => {
      part.animate?.([{ opacity: 0, transform: 'translateY(4px)' }, { opacity: 1, transform: 'none' }], { duration: 180, delay: Math.min(index, 3) * 25, easing: 'cubic-bezier(.2, .8, .2, 1)', fill: 'backwards' });
    });
  }, [shownTab, page]);

  // The stop box (why the build stopped, what to do, the store password field) sits right under the
  // sticky bars, so a scrolled page hides it (owner 2026-12-15: only "First build — Failed" showed).
  // revealStop brings it into view; a build that stops while the box is covered gets it shown once.
  const coveredTo = (body: HTMLElement) => {
    const stuck = [body.closest('.bpage')?.querySelector<HTMLElement>('.bpage-top'), body.querySelector<HTMLElement>('.bpage-main > .jd-bar')]
      .filter((part): part is HTMLElement => Boolean(part) && getComputedStyle(part!).position === 'sticky');
    return { bottom: Math.max(0, ...stuck.map((part) => part.getBoundingClientRect().bottom)), height: Math.max(0, ...stuck.map((part) => part.offsetHeight + (parseFloat(getComputedStyle(part).top) || 0))) };
  };
  const revealStop = (focusPassword: boolean) => {
    const body = panelBody.current;
    const box = body?.querySelector<HTMLElement>('[data-stop-box]');
    if (!body || !box) return;
    const still = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches || document.documentElement.dataset.motion === 'off';
    box.style.scrollMarginTop = `${coveredTo(body).height + 12}px`;
    box.scrollIntoView({ block: 'start', behavior: still ? 'auto' : 'smooth' });
    if (focusPassword) box.querySelector<HTMLInputElement>('#store-password-fix')?.focus({ preventScroll: true });
  };
  const stopKey = job && !running && ['blocked', 'failed'].includes(job.status) ? `${job.id}:${job.status}:${job.status_detail ?? ''}` : null;
  const stopShown = useRef<string | null>(null);
  useEffect(() => {
    const body = panelBody.current;
    const box = body?.querySelector<HTMLElement>('[data-stop-box]');
    if (!stopKey || stopShown.current === stopKey || !body || !box) return;
    stopShown.current = stopKey;
    const top = box.getBoundingClientRect().top;
    if (top < coveredTo(body).bottom || top > window.innerHeight - 80) revealStop(false);
  });
  const meter = job ? matchMeter(job) : null;
  // The check / fix card: only once checking means something (not while the first copy runs).
  const showCheck = job ? !(['draft', 'queued', 'scaffolding', 'cloning'].includes(job.status) && job.last_score == null) : false;
  const zipReady = zip?.state === 'done' ? zip : null;
  // The draft theme's own preview link (store builds), only once its id is known: without it the
  // link would open the live store.
  const draftUrl = job && !download ? (() => { const url = shopifyPreviewUrl(job, themeId); return url !== job.store_url ? url : null; })() : null;
  const tabItems: { id: PanelTab; label: ReactNode }[] = job ? [
    { id: 'timeline', label: hosted ? <><LayoutDashboard className="size-4" /> Overview</> : <><Activity className="size-4" /> Activity</> },
    ...(tabs.includes('compare') ? [{ id: 'compare' as const, label: <><Columns2 className="size-4" /> Compare</> }] : []),
    ...(tabs.includes('issues') ? [{ id: 'issues' as const, label: <><Bug className="size-4" /> Still different</> }] : []),
    { id: 'code', label: <span className="contents" onPointerEnter={() => prefetchChat(job.id)}><Code2 className="size-4" /> Live code{running && <span className="tab-live" title="Building now — watch it live" aria-label="live" />}</span> },
    ...(tabs.includes('log') ? [{ id: 'log' as const, label: <><ScrollText className="size-4" /> Log</> }, { id: 'reports' as const, label: <><FileText className="size-4" /> Reports</> }] : []),
  ] : [];
  const Frame = page ? PageFrame : Sheet;

  // The header (name, route, status, match, actions). On the page it sits in the sticky top block
  // with "All builds" (owner 2026-12-09: "this portion should be fixed / sticky"); in the sheet it
  // stays the first thing in the body.
  const headEl = job ? (
      <header className="mm-jd-head">
        <div className="mm-jd-head__who">
          <h2 className="pb-name">{job.name}</h2>
          {/* A download build's store_url is a Manasites build store: never shown or linked. */}
          <p className="pb-route"><span>{job.referenceLabel ?? host(job.react_url)}</span><span aria-label="to"> → </span><span>{download ? 'theme zip' : host(job.store_url)}</span></p>
          <div className="mm-jd-tags">
            {meta && <span className={`jd-pill jd-pill--${meta.tone}`}>{job.status === 'paused' ? <Pause /> : storeWaiting ? <Hourglass /> : job.running ? <CircleDashed className="animate-spin" /> : job.status === 'converged' ? <CheckCircle2 /> : null}{meta.label}{(job.status === 'qa_running' || job.status === 'fixing') && job.iteration > 0 ? ` · round ${job.iteration}` : ''}</span>}
            {download
              ? <span className="mm-tag mm-tag--draft" title="When the build finishes, you download the theme as a zip and import it in Shopify. Your current theme stays live until you publish.">Theme zip</span>
              : <span className="mm-tag mm-tag--draft" title={`Builds go to the unpublished theme “${job.dev_theme_name}”. Your current theme stays live until you publish.`}>Draft theme</span>}
          </div>
          {/* Every place to go, as small buttons under the route (owner 2026-12-13: "shift these items to
              here"; they sat behind the "…" menu). The row wraps on a narrow window. */}
          <div className="jd-links">
            {!download && <>
              <button type="button" className="jd-link" title="The live store, as shoppers see it" onClick={() => window.open(job.store_url, '_blank', 'noopener')}>
                <Store className="jd-link__icon" />
                <span><small>Store</small><b>Storefront <ExternalLink className="size-3.5" /></b></span>
              </button>
              <button type="button" className="jd-link" title="The store's Shopify admin, in your browser" onClick={() => void openAdmin('')}>
                <LayoutGrid className="jd-link__icon" />
                <span><small>Shopify</small><b>Admin <ExternalLink className="size-3.5" /></b></span>
              </button>
              <button type="button" className="jd-link" title={`The store's themes — the draft theme ${brand()} builds shows up here, ready to preview and publish`} onClick={() => void openAdmin('/themes')}>
                <Palette className="jd-link__icon" />
                <span><small>Theme</small><b>Themes <ExternalLink className="size-3.5" /></b></span>
              </button>
              {/* The draft theme on the customer's own store (never a Manasites build store). */}
              <button type="button" className="jd-link" title={themeId ? 'The unpublished draft theme on your store' : 'Opens your store; the preview link works once the draft theme is found'} onClick={() => window.open(shopifyPreviewUrl(job, themeId), '_blank', 'noopener')}>
                <Eye className="jd-link__icon" />
                <span><small>Draft</small><b>Preview draft theme <ExternalLink className="size-3.5" /></b></span>
              </button>
            </>}
            {/* A build from uploaded files has no live address to open (its local one is gone between runs). */}
            {!job.referenceLabel && (
              <button type="button" className="jd-link" title={job.react_url} onClick={() => window.open(job.react_url, '_blank', 'noopener')}>
                <Globe className="jd-link__icon" />
                <span><small>Source</small><b>Open website <ExternalLink className="size-3.5" /></b></span>
              </button>
            )}
            {zipReady && (
              <a className="jd-link" href={api.themeZipUrl(job.id)} download={zipReady.result.fileName} title={`${zipReady.result.files} files, made ${new Date(zipReady.result.exportedAt).toLocaleString()}`}>
                <Download className="jd-link__icon" />
                <span><small>Theme</small><b>Download theme zip</b></span>
              </a>
            )}
            {hosted && (
              <button type="button" className="jd-link" title="A link that opens this build" onClick={() => void copyLink()}>
                <Link2 className="jd-link__icon" />
                <span><small>Share</small><b>Copy build link</b></span>
              </button>
            )}
            {/* Desktop only: the build's folder on this computer. */}
            {!hosted && (
              <button type="button" className="jd-link" title={job.workspace_path} onClick={() => void fetch('/api/workspace/open-folder', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ path: job.workspace_path }) })}>
                <FolderOpen className="jd-link__icon" />
                <span><small>Files</small><b>Open project folder</b></span>
              </button>
            )}
          </div>
        </div>
        {/* Hidden until there is a score; then the goal is a labelled marker, not a second number. */}
        {meter && <MatchRuler className="mm-jd-head__match pb-match" value={meter.value} target={job.score_threshold} caption={meter.caption} history={job.score_history.map((entry) => entry.score)} />}
      <div className="jd-actions">
        {can?.start && <button type="button" disabled={acting} className="jd-btn jd-btn--primary" onClick={() => { if (isHosted() && job.estimate?.autoBudget !== true) { askBudget(job); return; } setTab('code'); void act('Build started', 'Could not start the build', () => api.start(job.id)); }}><Play /> Start</button>}
        {can?.pause && <button type="button" disabled={acting} className="jd-btn jd-btn--outline" title="Pause the build — you can resume it later" onClick={() => act('Build paused', 'Could not pause the build', () => api.pause(job.id))}><Pause /> Pause</button>}
        {(can?.resume || can?.retry) && (
          <button type="button" disabled={acting} className="jd-btn jd-btn--primary" title="Carry on from where it stopped" onClick={() => { setTab('code'); void act(can.resume ? 'Build resumed' : 'Retrying the build', can.resume ? 'Could not resume the build' : 'Could not retry the build', () => api.retry(job.id)); }}>
            {can.resume ? <><Play /> Resume</> : <><RotateCcw /> Retry</>}
          </button>
        )}
        {can?.rebuild && (
          <button type="button" disabled={acting} className="jd-btn jd-btn--primary" title={download ? 'Start this build again from the first step' : 'Start this build again from the first step, on the same store'} onClick={() => setConfirmRebuild(true)}>
            <Hammer /> Rebuild
          </button>
        )}
        {can?.stop && <button type="button" disabled={acting} className="jd-btn jd-btn--danger" title="Stop this build" onClick={() => setConfirmCancel(true)}><Square /> Stop</button>}
        {/* Only the developer tools are left behind "…" (the rest are buttons under the route), so it
            shows only in developer mode. */}
        {devMode && (
          <DropdownMenu
            label="Developer tools"
            triggerClassName="jd-more"
            trigger={<MoreHorizontal className="size-4" />}
            items={[
              { label: 'Compare side by side', icon: <Columns2 />, onSelect: () => { openBrowserCompare({ reactUrl: job.react_url, shopifyUrl: shopifyPreviewUrl(job) }); onNavigate?.('browser'); } },
              { label: 'Terminal in project', icon: <TerminalSquare />, onSelect: () => { openTerminalSession({ cwd: job.workspace_path, label: job.slug }); onNavigate?.('terminal'); } },
            ]}
          />
        )}
      </div>
      </header>
  ) : null;

  return (
    <Frame open={Boolean(jobId)} onClose={onClose} wide="full" head={page ? headEl : undefined} title={job ? <span className="mm-jd-name">{download ? 'Theme zip build' : 'Store build'}</span> : 'Loading…'}>
      {!job ? <Skeleton className="h-40 w-full" /> : (
        <div ref={panelBody} className={`mm-jd flex h-full flex-col gap-5${page ? ' is-page' : ''}`} inert={covered || undefined}>
          {/* Header: the project name, where it goes, one status pill; the match only once it has a score. */}
          {!page && headEl}

          {/* Stopped by the budget: the two choices come first, before anything else. */}
          {isBudgetStop(job) && !running && budgetBox(job)}

          {/* The server refused to start it: why, and what fixes it. */}
          {!running && <StartRefusedBox job={job} onLeave={onClose} onBudget={isHosted() ? () => askBudget(job) : undefined} />}

          {/* One bar under the header (owner 2026-12-08: fewer boxes above the tabs): what the build
              costs, live, next to the match check and its controls; while the first copy runs, the
              step it is on. The progress card (steps and page bars) lives in Overview. */}
          <Wrap on={page} className="bpage-grid">
          {page && (
            <aside className="bpage-side">
              <nav className="bpage-nav" role="tablist" aria-orientation="vertical" aria-label="Build sections">
                {tabItems.map((item) => (
                  <button key={item.id} type="button" role="tab" aria-selected={shownTab === item.id} className="bpage-nav__item" onClick={() => switchTab(item.id)} onPointerEnter={item.id === 'code' ? () => prefetchChat(job.id) : undefined}>{item.label}</button>
                ))}
              </nav>
              {job.cost && <CostMeter job={job} running={running} budgetStopped={isBudgetStop(job) && !running} onLeave={onClose} onRaiseBudget={isHosted() ? () => askBudget(job) : undefined} />}
            </aside>
          )}
          <Wrap on={page} className="bpage-main">
          <div className="jd-bar">
            {!page && job.cost && <CostMeter job={job} running={running} budgetStopped={isBudgetStop(job) && !running} onLeave={onClose} onRaiseBudget={isHosted() ? () => askBudget(job) : undefined} />}
            {showCheck
              ? <CheckPanel job={job} running={running} busy={acting} onChanged={() => { setTab('timeline'); void refresh(); }} onDraftTheme={setThemeId} />
              : running && (
                !storeWaitLine(job.status_detail)
                  ? (
                    <div className="jd-bar__now" role="status">
                      <Loader2 className="jd-spin" aria-hidden />
                      <p><b>Building now</b><span>{shortWorkText(plainDetail(job.status_detail) ?? '') || 'Getting ready…'}</span></p>
                    </div>
                  ) : (
                    // Another computer builds this store with the same account (D2): this one waits and starts by itself.
                    <div className="jd-bar__now is-wait" role="status">
                      <Hourglass className="jd-wait" aria-hidden />
                      <p><b>Waiting to start</b><span>{(() => { const text = plainDetail(job.status_detail).replace(/^Waiting\s+—\s+/, ''); return text.charAt(0).toUpperCase() + text.slice(1); })()}</span></p>
                    </div>
                  )
              )}
          </div>

          {/* What to do now (desktop: here; online: at the top of the first tab, with status). */}
          {!hosted && nextBox(job)}

          {!page && tabs.length > 1 && <Tabs className="job-tabs job-tabs--line" value={shownTab} onChange={(id) => switchTab(id as PanelTab)} tabs={tabItems} />}

          {/* Live code: the full-screen workspace with the build chat (web and desktop, owner 2026-12-16). */}
          {shownTab === 'code' && (
            <BuildChat
              jobId={job.id} name={job.name} host={download ? null : host(job.store_url)} reports={data!.reports}
              running={running} ready={chatReady({ lastScore: job.last_score, reports: data!.reports, running })} match={job.last_score}
              previewUrl={draftUrl} zip={zipReady ? { url: api.themeZipUrl(job.id), name: zipReady.result.fileName } : null}
              delivery={download ? 'download' : 'store'} themeName={download ? null : job.dev_theme_name} onOpenThemes={() => void openAdmin('/themes')}
              onClose={() => switchTab(beforeCode.current)}
            />
          )}
          {/* Overview: while it builds (or can still be finished) the progress card leads; once it
              has ended, the summary and the next steps come first. */}
          {bodyTab === 'timeline' && progressOnTop && progressCard}
          {bodyTab === 'timeline' && hosted && (
            <div className="mb-5 flex flex-col gap-3">
              <BuildSummary job={job} />
              {nextBox(job)}
            </div>
          )}
          {bodyTab === 'timeline' && !progressOnTop && progressCard}
          {bodyTab === 'timeline' && <LiveActivity jobId={job.id} running={running} />}

          {bodyTab === 'timeline' && (
            <div className="stagger flex flex-col">
              {!data!.iterations.length && <p className="text-[14px] font-medium text-muted-foreground">Nothing has happened yet.</p>}
              {data!.iterations.map((raw, index) => {
                // Only the newest round of a running build can still be in progress; older "running"
                // rows were cut off by a restart or a pause.
                const iteration = raw.status === 'running' && !(running && index === data!.iterations.length - 1) ? { ...raw, status: 'interrupted' } as Iteration : raw;
                // The newest round of a stopped build says why it stopped and what to do, not just "Failed".
                const stop = index === data!.iterations.length - 1 && !['succeeded', 'regressed'].includes(iteration.status) ? stopRow(job, running) : null;
                return (
                <div key={iteration.id} className={`jd-row jd-row--${stop ? (stop.tone === 'warning' ? 'paused' : 'failed') : iteration.status}`}>
                  <span className="jd-row__time">{new Date(iteration.started_at).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}</span>
                  <div className="flex flex-col items-center">
                    <span className="flex size-8 items-center justify-center rounded-full border border-border bg-card shadow-sm">{stop?.tone === 'warning' ? <Pause className="size-4 text-warning" /> : iterationIcon(iteration)}</span>
                    {index < data!.iterations.length - 1 && <div className="my-1 w-px flex-1 bg-border" />}
                  </div>
                  <div className="flex-1 pb-6">
                    <p className="flex flex-wrap items-center gap-2 text-[15px] font-bold leading-8">
                      {kindMeta[iteration.kind].icon} {kindMeta[iteration.kind].label}
                      {iteration.kind !== 'clone' && <span className="text-[13px] font-semibold text-muted-foreground">round {iteration.iteration}</span>}
                      {iteration.score != null && <Badge variant={iteration.status === 'regressed' ? 'warning' : 'info'}>Match {(iteration.score * 100).toFixed(1)}%{iteration.status === 'regressed' ? ' ↓' : ''}</Badge>}
                    </p>
                    <p className="mt-0.5 text-[13px] font-medium text-muted-foreground">
                      {stop ? <span className={`font-semibold ${stop.tone === 'warning' ? 'text-warning' : 'text-destructive'}`}>{stop.label}</span> : (() => { const text = plainRoundStatus(iteration.status); return text.charAt(0).toUpperCase() + text.slice(1); })()}
                      {iteration.breakdown ? ` · ${String((iteration.breakdown as { issues?: number }).issues ?? '—')} differences` : ''}
                    </p>
                    {iteration.kind === 'qa' && <SubscoreChips breakdown={iteration.breakdown} />}
                    {stop && (
                      <div className="jd-row__stop" data-testid="timeline-stop">
                        <p className="jd-row__why">{stop.why}</p>
                        <p className="jd-row__todo">{stop.todo}</p>
                        {stop.action === 'password' && <button type="button" className="jd-btn jd-btn--primary jd-row__act" onClick={() => revealStop(true)}><KeyRound /> Enter store password</button>}
                      </div>
                    )}
                  </div>
                </div>
                );
              })}
            </div>
          )}

          {bodyTab === 'issues' && (
            <WhatsDifferent
              jobId={job.id}
              reports={data!.reports}
              canFix={!running && job.last_score != null && !['draft', 'queued'].includes(job.status)}
              fixing={job.status === 'fixing'}
              onShowMe={(route, issueId) => { setCompareFocus({ route, issueId, nonce: Date.now() }); setTab('compare'); }}
              onFix={() => { setTab('timeline'); void act('Fixing the differences that are left', 'Could not start fixing', () => api.fix(job.id, 1)); }}
              developerView={<IssuesTab jobId={job.id} reports={data!.reports} />}
            />
          )}
          {bodyTab === 'log' && <div className="min-h-0 flex-1"><LiveLog jobId={job.id} iterations={data!.iterations} /></div>}
          {bodyTab === 'reports' && <Reports jobId={job.id} reports={data!.reports} />}
          {bodyTab === 'compare' && <CompareView jobId={job.id} reports={data!.reports} threshold={job.score_threshold} reactUrl={job.react_url} focus={compareFocus} />}
          </Wrap>
          </Wrap>
        </div>
      )}
      {isHosted() && job && (
        <BudgetDialog
          open={budgetAsk != null}
          onClose={() => setBudgetAsk(null)}
          subtitle={`${job.name} · ${job.react_url ? host(job.react_url) : 'your files'} → ${download ? 'theme zip' : host(job.store_url)}`}
          chargedUsd={job.cost?.creditsUsd ?? 0}
          currentUsd={job.cost?.budgetUsd ?? null}
          running={running}
          confirmLabel={(usd, cap) => (budgetAsk === 'start' ? `Start build · up to ${dollars(cap ?? usd)}` : budgetAsk === 'resume' ? `Resume · up to ${dollars(cap ?? usd)}` : `Save budget · ${dollars(usd)}`)}
          onConfirm={saveBudget}
        />
      )}
      <ConfirmDialog
        open={confirmRebuild}
        title={`Rebuild “${job?.name ?? ''}”?`}
        description={rebuildText(job)}
        confirmLabel="Rebuild"
        onCancel={() => setConfirmRebuild(false)}
        onConfirm={() => { setConfirmRebuild(false); if (job) { setTab('code'); void act('Rebuilding', 'Could not start the rebuild', () => api.rebuild(job.id)); } }}
      />
      <ConfirmDialog
        open={confirmFinish}
        title={`Finish “${job?.name ?? ''}” now?`}
        description={isDownloadJob(job)
          ? 'The build stops where it is and counts as finished. Everything built so far goes into the theme zip you download. The build’s remaining checks don’t run — press Run check (free) afterwards to see how well it matches.'
          : 'The build stops where it is and counts as finished. Everything built so far stays on the draft theme, which is not published. The build’s remaining checks don’t run — press Run check (free) afterwards to see how well it matches.'}
        confirmLabel="Finish now"
        onCancel={() => setConfirmFinish(false)}
        onConfirm={() => { setConfirmFinish(false); if (job) void act('Build finished', 'Could not finish the build', () => api.finishNow(job.id)); }}
      />
      <ConfirmDialog
        open={confirmCancel}
        title={`Stop “${job?.name ?? ''}”?`}
        description={isDownloadJob(job)
          ? `${brand()} stops working on this build. You can delete the build afterwards.`
          : `${brand()} stops working on this store. Anything already built on the draft theme is kept, and you can delete the build afterwards.`}
        confirmLabel="Stop build" destructive
        onCancel={() => setConfirmCancel(false)}
        onConfirm={() => { setConfirmCancel(false); if (job) void act(null, 'Could not stop the build', () => api.cancel(job.id)); }}
      />
    </Frame>
  );
}
