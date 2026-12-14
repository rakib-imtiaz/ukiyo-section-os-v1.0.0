// Build progress — the build map (BuildMapConsole.tsx, model in buildMap.ts) on top: the build's stages with
// their times, every planned page as a block whose rows are its sections, the counters, what is at
// work and, after a check, the differences. Under it, what it is doing or waiting on right now (with
// what to do when it looks stuck), "Finish now", and the step and page lists behind toggles.
//
// Reads GET /jobs/:id/progress (every 3 s while it builds), Live code's recent files (which rows just
// changed) and the newest check reports (which sections match and which are still different).
// BuildProgressCard fetches; BuildProgressView only draws, so the layout lab can show it with fixtures.
import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { Activity, AlertCircle, AlertTriangle, CheckCircle2, ChevronDown, Flag, Hourglass, MinusCircle, RotateCw } from 'lucide-react';
import { api, usePoll } from './api';
import { formatDuration, liveSentence, type BuildProgress, type BuildStepStatus, type InteractionsReport, type Iteration, type Job, type SectionsReport } from './types';
import { buildEta, isNotFoundName, progressCounts, rememberProgress } from './panelModel';
import { reportRounds } from './match';
import { BuildMap } from './BuildMapConsole';
import { buildMapView, CHECK_ROUNDS_READ, type CheckRound } from './buildMap';
import { SpeedChip } from './SpeedChip';
import { isHosted } from '../hosted/mode';

const STEP_STATE: Record<BuildStepStatus, string> = { pending: 'to do', running: 'working on it', done: 'done', failed: 'will try again', skipped: 'skipped for now' };

/** Time left is never "under 1 min" — at least a minute. */
const left = (ms: number) => formatDuration(Math.max(ms, 60_000));

/** Live code's `since` far in the future: the answer lists the files and their times, without content. */
const LIST_ONLY = 8_640_000_000_000_000;

export interface BuildProgressActions {
  /** "Finish now" may be offered (the build is building or paused, not a check / fix run). */
  canFinish: boolean;
  busy: boolean;
  onFinishNow: () => void;
  /** A stuck build: carry on in the same AI session. */
  onRestart: () => void;
}

type MapJob = Pick<Job, 'id' | 'name' | 'status' | 'last_score' | 'iteration' | 'delivery' | 'checkProgress'>;
type MapIteration = Pick<Iteration, 'kind' | 'iteration' | 'status' | 'started_at' | 'finished_at'>;

/** Theme files and when they changed, every 5 s while it builds (no file contents). */
function useRecentFiles(jobId: string, running: boolean) {
  const [recent, setRecent] = useState<{ files: Array<{ path: string; mtime: number }>; now: number } | null>(null);
  useEffect(() => {
    setRecent(null);
    if (!running) return undefined;
    let alive = true;
    const read = async () => {
      if (document.hidden) return;
      try { const answer = await api.code(jobId, LIST_ONLY); if (alive) setRecent({ files: answer.recent, now: answer.now }); } catch { /* the next read tries again */ }
    };
    void read();
    const id = window.setInterval(() => void read(), 5000);
    return () => { alive = false; window.clearInterval(id); };
  }, [jobId, running]);
  return recent;
}

/** The newest check rounds (sections + interactions reports) and the differences marked "It's fine". */
function useCheckRounds(jobId: string, reports: string[], status: string) {
  const rounds = useMemo(() => reportRounds(reports).slice(-CHECK_ROUNDS_READ), [reports]);
  const key = rounds.join(',');
  const [checks, setChecks] = useState<{ key: string; rounds: CheckRound[] } | null>(null);
  const [accepted, setAccepted] = useState<Set<string>>(new Set());
  useEffect(() => {
    if (!rounds.length) { setChecks(null); return undefined; }
    let alive = true;
    void Promise.all(rounds.map(async (round) => {
      const [sections, interactions] = await Promise.all([
        api.reportJson<SectionsReport>(jobId, `factory/sections-${round}.json`).catch(() => null),
        api.reportJson<InteractionsReport>(jobId, `factory/interactions-${round}.json`).catch(() => null),
      ]);
      return { round, sections, interactions } as CheckRound;
    })).then((loaded) => { if (alive) setChecks({ key, rounds: loaded }); });
    return () => { alive = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [jobId, key]);
  useEffect(() => {
    if (!rounds.length) return undefined;
    let alive = true;
    void api.acceptedIssues(jobId).then((answer) => { if (alive) setAccepted(new Set(answer.issues.map((entry) => entry.key))); }).catch(() => {});
    return () => { alive = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [jobId, key, status]);
  return { checks: checks?.key === key ? checks.rounds : null, accepted };
}

export function BuildProgressCard({ jobId, running, actions, job, iterations = [], reports = [] }: {
  jobId: string; running: boolean; actions?: BuildProgressActions;
  job: MapJob; iterations?: MapIteration[]; reports?: string[];
}) {
  // Every 3 s while it builds: the plan, the files and the cost move together.
  const { data: fetched } = usePoll(() => api.progress(jobId), running ? 3000 : 30000, [jobId, running]);
  // Until the first answer, the last reading (from this page or the Builds card): the map draws at
  // once instead of popping in and pushing the page down (owner 2026-12-13: "no smooth transitions").
  const data = useMemo(() => rememberProgress(jobId, fetched), [jobId, fetched]);
  const fetchedAt = useMemo(() => Date.now(), [data]);
  // The time box only counts down (panelModel.steadyEta), with the same memory as the Builds card.
  const etaShown = useMemo(() => buildEta(jobId, fetched, running), [jobId, fetched, running]);
  const recent = useRecentFiles(jobId, running);
  const { checks, accepted } = useCheckRounds(jobId, reports, job.status);
  if (!data) return null;
  // Desktop: the build's speed, next to the time left, while the build is not finished (SpeedChip.tsx).
  const speed = !isHosted() && (running || SPEED_STATUSES.has(job.status)) ? <SpeedChip jobId={jobId} etaMs={running ? etaShown : null} /> : null;
  return <BuildProgressView data={data} running={running} actions={actions} job={job} iterations={iterations} etaShown={etaShown} recent={recent} checks={checks} accepted={accepted} fetchedAt={fetchedAt} speed={speed} />;
}

/** Not running, but its speed still counts for the next run: waiting, paused or stopped. */
const SPEED_STATUSES = new Set(['queued', 'paused', 'blocked']);

export function BuildProgressView({ data, running, actions, job, iterations, etaShown, recent, checks, accepted, fetchedAt, frozen = false, speed = null }: {
  data: BuildProgress; running: boolean; actions?: BuildProgressActions;
  job: MapJob; iterations: MapIteration[]; etaShown: number | null;
  recent: { files: Array<{ path: string; mtime: number }>; now: number } | null;
  checks: CheckRound[] | null; accepted: ReadonlySet<string>;
  fetchedAt: number;
  /** Layout lab screenshots: timers stand still. */
  frozen?: boolean;
  /** The speed chip (desktop), drawn after the counters. */
  speed?: ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const [stepsOpen, setStepsOpen] = useState(false);
  const counts = useMemo(() => progressCounts(data), [data]);
  const live = running ? data.live ?? null : null;
  const now = Date.now();
  const sentence = live ? liveSentence(live, now) : null;
  // The time estimate only means something while it writes: never during a wait.
  const waiting = Boolean(live && live.state !== 'working');
  const allPagesBuilt = counts.pagesTotal != null && counts.pagesTotal > 0 && counts.pagesDone >= counts.pagesTotal;
  const somethingBuilt = data.totals.pagesStarted > 0 || counts.pagesDone > 0;
  const eta = !running ? null
    : etaShown === 0 || allPagesBuilt ? 'All pages are built'
    : waiting ? 'Waiting'
    : etaShown != null ? `About ${left(etaShown)} left`
    : 'Working out the time left';
  const view = useMemo(
    () => buildMapView({ progress: data, job, running, iterations, recent, checks, accepted, eta }),
    [data, job, running, iterations, recent, checks, accepted, eta],
  );
  const steps = data.steps?.length ? data.steps : null;
  const stepTotals = data.stepTotals ?? (steps ? { done: steps.filter((entry) => entry.status === 'done' || entry.status === 'skipped').length, total: steps.length } : null);
  // The page-not-found template is not a page of the site.
  const shownPages = data.pages.filter((page) => !isNotFoundName(page.name) && !isNotFoundName(page.route));

  return (
    <div className="bp bp--map">
      <BuildMap view={view} fetchedAt={fetchedAt} frozen={frozen} countersEnd={speed} />

      {/* What it is doing or waiting on right now (the helpers themselves are in the map's "At work"). */}
      {live && sentence && (
        <div className="bp-live-wrap" aria-live="polite">
          <p className={`bp-live bp-live--${sentence.tone}`}>
            {sentence.tone === 'stuck' ? <AlertTriangle /> : sentence.tone === 'wait' || live.state === 'waiting_jobs' ? <Hourglass /> : <Activity />}
            <span>{sentence.text}</span>
          </p>
          {live.shopify && (
            <p className="bp-note">Shopify is limiting how fast the draft theme’s pages can be loaded, so checks run slower for a while. The build waits and retries by itself.</p>
          )}
          {live.aiLimit && live.state !== 'waiting_ai_limit' && live.aiLimit.utilization != null && (
            <p className="bp-note">Your AI plan has used {Math.round(live.aiLimit.utilization * 100)}% of its {live.aiLimit.window === 'seven_day' ? 'weekly' : live.aiLimit.window === 'five_hour' ? '5-hour' : 'current'} allowance. If it runs out, the build pauses and keeps everything built.</p>
          )}

          {live.state === 'quiet' && actions && (
            <div className="bp-alert">
              <p>You can carry on in the same AI session, from where it stopped — nothing built is lost.{actions.canFinish && somethingBuilt ? ' Or finish now and keep what is built.' : ''}</p>
              <div className="bp-alert__actions">
                <button type="button" className="jd-btn jd-btn--primary" disabled={actions.busy} onClick={actions.onRestart}><RotateCw /> Continue where it stopped</button>
                {actions.canFinish && somethingBuilt && <button type="button" className="jd-btn jd-btn--outline" disabled={actions.busy} onClick={actions.onFinishNow}><Flag /> Finish now</button>}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Paused (by you, or waiting for you) with pages built: it can end here. */}
      {!running && actions?.canFinish && somethingBuilt && (
        <div className="bp-finish">
          <span>{counts.pagesTotal ? `${counts.pagesDone} of ${counts.pagesTotal} pages are built.` : `${counts.pagesDone} page${counts.pagesDone === 1 ? ' is' : 's are'} started.`} You can finish the build here and keep what is built, or press Resume to carry on.</span>
          <button type="button" className="jd-btn jd-btn--outline" disabled={actions.busy} onClick={actions.onFinishNow}><Flag /> Finish now</button>
        </div>
      )}

      {/* Every page is built and it is only checking now: the owner may stop there. */}
      {running && actions?.canFinish && allPagesBuilt && live?.state !== 'quiet' && (
        <div className="bp-finish">
          <span>Every planned page is built. The build is checking its work now — you can finish here and check it yourself later.</span>
          <button type="button" className="jd-btn jd-btn--outline" disabled={actions.busy} onClick={actions.onFinishNow}><Flag /> Finish now</button>
        </div>
      )}

      {(steps && stepTotals) || shownPages.length > 0 ? (
        <div className="bp-toggles">
          {steps && stepTotals && (
            <button type="button" className="bp-toggle" aria-expanded={stepsOpen} onClick={() => setStepsOpen((value) => !value)}>
              <ChevronDown className={stepsOpen ? 'is-open' : ''} /> {stepsOpen ? 'Hide steps' : `See all ${stepTotals.total} steps (${stepTotals.done} done)`}
            </button>
          )}
          {shownPages.length > 0 && (
            <button type="button" className="bp-toggle" aria-expanded={open} onClick={() => setOpen((value) => !value)}>
              <ChevronDown className={open ? 'is-open' : ''} /> {open ? 'Hide pages' : `See all ${shownPages.length} pages`}
            </button>
          )}
        </div>
      ) : null}

      {/* Both lists slide open and closed (theme.css collapse-panel); they stay in the page while closed. */}
      {steps && (
        <div className={`collapse-panel bp-fold${stepsOpen ? ' is-open' : ''}`} aria-hidden={!stepsOpen}><div className="collapse-panel__inner">
        <ul className="bp-pages bp-steps">
          {steps.map((entry) => (
            <li key={entry.id} className={`is-${entry.status}`}>
              {entry.status === 'done' ? <CheckCircle2 className="bp-pages__icon" />
                : entry.status === 'failed' ? <AlertCircle className="bp-pages__icon bp-steps__warn" />
                : entry.status === 'skipped' ? <MinusCircle className="bp-pages__icon bp-steps__muted" />
                : <span className="bp-pages__dot" />}
              <span className="bp-pages__name" title={entry.title}>{entry.title}</span>
              <span className="bp-pages__count">{STEP_STATE[entry.status] ?? entry.status}</span>
            </li>
          ))}
        </ul>
        </div></div>
      )}

      {shownPages.length > 0 && (
        <div className={`collapse-panel bp-fold${open ? ' is-open' : ''}`} aria-hidden={!open}><div className="collapse-panel__inner">
        <ul className="bp-pages">
          {shownPages.map((page) => {
            const done = page.built >= page.planned;
            return (
              <li key={page.route || page.name} className={done ? 'is-done' : page.hasTemplate ? 'is-started' : ''}>
                {done ? <CheckCircle2 className="bp-pages__icon" /> : <span className="bp-pages__dot" />}
                <span className="bp-pages__name">{page.name}</span>
                <span className="bp-pages__bar"><i style={{ width: `${Math.round((page.built / page.planned) * 100)}%` }} /></span>
                <span className="bp-pages__count">{page.built}/{page.planned}</span>
              </li>
            );
          })}
        </ul>
        </div></div>
      )}
    </div>
  );
}
