// Build progress — how much of the theme exists vs the plan, which step the build is on, how long
// it has run and roughly how long is left. Reads GET /jobs/:id/progress; page-by-page detail is
// tucked behind a toggle so the card stays small. Manasites Cloud builds also report their real step
// list (`steps` / `stepTotals`), shown behind its own toggle; other builds show what they always did.
// While it builds, `live` says what it is doing or waiting on right now (helpers, background jobs,
// Shopify slowing it down, the AI plan's limit), and when nothing has happened for a while the card
// offers what to do: carry on in the same session, or finish now and keep what is built.
import { useMemo, useRef, useState } from 'react';
import { Activity, AlertCircle, AlertTriangle, Bot, CheckCircle2, ChevronDown, Clock, Coins, FileCode2, Flag, Hourglass, Layers, LayoutTemplate, MinusCircle, RotateCw, TerminalSquare } from 'lucide-react';
import { api, usePoll } from './api';
import { formatDuration, liveSentence, type BuildStepStatus } from './types';
import { estimateLeftMs, isNotFoundName, planKey, progressCounts, steadyEta, type EtaMemory } from './panelModel';
import { isHosted } from '../hosted/mode';

const STEP_STATE: Record<BuildStepStatus, string> = { pending: 'to do', running: 'working on it', done: 'done', failed: 'will try again', skipped: 'skipped for now' };

/** Time left is never "under 1 min" — at least a minute. */
const left = (ms: number) => formatDuration(Math.max(ms, 60_000));

export interface BuildProgressActions {
  /** "Finish now" may be offered (the build is building or paused, not a check / fix run). */
  canFinish: boolean;
  busy: boolean;
  onFinishNow: () => void;
  /** A stuck build: carry on in the same AI session. */
  onRestart: () => void;
}

export function BuildProgressCard({ jobId, running, actions }: { jobId: string; running: boolean; actions?: BuildProgressActions }) {
  // Every 3 s while it builds: the plan, the files and the cost move together.
  const { data } = usePoll(() => api.progress(jobId), running ? 3000 : 30000, [jobId, running]);
  const [open, setOpen] = useState(false);
  const [stepsOpen, setStepsOpen] = useState(false);
  const [tasksOpen, setTasksOpen] = useState<boolean | null>(null);
  // The time box only counts down (panelModel.steadyEta): the last reading is kept between polls.
  const etaMemory = useRef<EtaMemory | null>(null);
  const counts = useMemo(() => (data ? progressCounts(data) : null), [data]);
  const etaShown = useMemo(() => {
    if (!data || !counts || !running) { etaMemory.current = null; return null; }
    etaMemory.current = steadyEta(etaMemory.current, estimateLeftMs(data, counts), Date.now(), planKey(counts, data));
    return etaMemory.current?.leftMs ?? null;
  }, [data, counts, running]);
  if (!data || !counts) return null;

  const { files, step } = data;
  const live = running ? data.live ?? null : null;
  const now = Date.now();
  const sentence = live ? liveSentence(live, now) : null;
  // The time estimate only means something while it writes: never during a wait.
  const waiting = Boolean(live && live.state !== 'working');
  const allPagesBuilt = counts.pagesTotal != null && counts.pagesTotal > 0 && counts.pagesDone >= counts.pagesTotal;
  const somethingBuilt = data.totals.pagesStarted > 0 || counts.pagesDone > 0;
  // The list of what it waits on is open by itself when waiting on it is all it does.
  const showTasks = tasksOpen ?? live?.state === 'waiting_jobs';
  const steps = data.steps?.length ? data.steps : null;
  const stepTotals = data.stepTotals ?? (steps ? { done: steps.filter((entry) => entry.status === 'done' || entry.status === 'skipped').length, total: steps.length } : null);
  // "4/11" from the server → "Step 4 of 11: …" when the Cloud's step list is known.
  const stepNumber = steps && step && /^\d+\/\d+$/.test(step.n) ? step.n.replace('/', ' of ') : null;
  // The bar: pages done of the plan (or steps done), never a second percentage next to the match.
  const share = counts.pagesTotal ? counts.pagesDone / counts.pagesTotal : stepTotals?.total ? stepTotals.done / stepTotals.total : 0;
  const fileCount = counts.files;
  // The page-not-found template is not a page of the site.
  const shownPages = data.pages.filter((page) => !isNotFoundName(page.name) && !isNotFoundName(page.route));
  const pagesLeft = counts.pagesTotal != null ? counts.pagesTotal - counts.pagesDone : null;
  const eta = !running ? null
    : etaShown === 0 || allPagesBuilt ? 'All pages are built'
    : waiting ? null
    : etaShown != null ? `About ${left(etaShown)} left`
    : 'Working out the time left';

  return (
    <div className="bp">
      <div className="bp-head">
        <div>
          <b>Build progress</b>
          <span>{running
            ? (step ? (stepNumber ? `Step ${stepNumber}: ${step.label}` : `Step: ${step.label}`) : stepTotals && stepTotals.total ? `${stepTotals.done} of ${stepTotals.total} steps done` : counts.pagesTotal ? 'Building the pages' : fileCount > 0 ? 'Writing the theme' : 'Planning the pages first')
            : allPagesBuilt ? 'Every planned page is built. Run a check to see how well it matches.'
            : pagesLeft != null && pagesLeft > 0 ? `${pagesLeft} page${pagesLeft === 1 ? '' : 's'} still to build` : data.planned ? 'Not finished' : 'Not planned yet'}</span>
        </div>
        <strong title="Pages built of the planned pages. This is not the match score.">{counts.pagesTotal ? <>{counts.pagesDone}<small>of {counts.pagesTotal} pages</small></> : <>{counts.pagesDone}<small>{counts.pagesDone === 1 ? 'page started' : 'pages started'}</small></>}</strong>
      </div>

      <div className="bp-bar" aria-hidden><i style={{ width: `${Math.round(share * 100)}%` }} /></div>

      {/* What it is doing or waiting on right now. */}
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

          {live.tasks.length > 0 && (
            <>
              <button type="button" className="bp-toggle" aria-expanded={showTasks} onClick={() => setTasksOpen(!showTasks)}>
                <ChevronDown className={showTasks ? 'is-open' : ''} /> {showTasks ? 'Hide what is running' : `See what is running (${live.tasks.length})`}
              </button>
              {showTasks && (
                <ul className="bp-tasks">
                  {live.tasks.map((task) => (
                    <li key={task.id}>
                      {task.kind === 'helper' ? <Bot className="bp-tasks__icon" /> : <TerminalSquare className="bp-tasks__icon" />}
                      <span className="bp-tasks__text">
                        <b title={task.label}>{task.label}</b>
                        {task.lastLine && <small title={task.lastLine}>{task.lastLine}</small>}
                      </span>
                      <span className="bp-tasks__time" title={task.kind === 'helper' ? 'An AI helper working on part of the build' : 'A background job (a check, an import, a script)'}>{formatDuration(now - task.startedAt)}</span>
                    </li>
                  ))}
                </ul>
              )}
            </>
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

      {/* Online the cost sits in the panel's Overview, next to the status and what to do. */}
      {data.cost && !isHosted() && (
        <p className="bp-cost" data-cost-kind={data.cost.kind} title={data.cost.kind === 'credits' ? 'Credits this build has used — you are charged what it actually used' : 'What Manasites Engine has spent on the Claude API for this build'}>
          <Coins />
          <span>{data.cost.kind === 'credits' ? 'Cost so far' : 'AI cost so far'} <b>${data.cost.usd.toFixed(2)}</b>{data.cost.budgetUsd != null && <> of the ${data.cost.budgetUsd.toFixed(2)} budget</>}{data.cost.kind === 'credits' ? ' (credits)' : ''}{data.cost.live && running ? ' · updating live' : ''}</span>
        </p>
      )}

      <div className="bp-stats">
        <div><LayoutTemplate /><span><b>{counts.pagesDone}{counts.pagesTotal != null && <small> of {counts.pagesTotal}</small>}</b>{counts.pagesTotal != null ? 'pages done' : 'pages started'}</span></div>
        <div><Layers /><span><b>{counts.sectionsBuilt}{counts.sectionsTotal != null && <small> of {counts.sectionsTotal}</small>}</b>{counts.sectionsTotal != null ? 'sections' : 'sections written'}</span></div>
        <div><FileCode2 /><span><b>{fileCount}</b>theme files</span></div>
        {/* Time left leads; "so far" is the small second line. Not running: how long the last run took. */}
        <div className="bp-time" title="Time of the latest run. Rebuild starts the clock again."><Clock />
          {running
            ? <span><b className="bp-time__left">{eta ?? 'Waiting'}</b>{formatDuration(data.elapsedMs)} so far</span>
            : <span><b>{formatDuration(data.elapsedMs)}</b>last run</span>}
        </div>
      </div>

      {steps && stepTotals && (
        <>
          <button type="button" className="bp-toggle" aria-expanded={stepsOpen} onClick={() => setStepsOpen((value) => !value)}>
            <ChevronDown className={stepsOpen ? 'is-open' : ''} /> {stepsOpen ? 'Hide steps' : `See all ${stepTotals.total} steps (${stepTotals.done} done)`}
          </button>
          {stepsOpen && (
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
          )}
        </>
      )}

      {shownPages.length > 0 && (
        <>
          <button type="button" className="bp-toggle" aria-expanded={open} onClick={() => setOpen((value) => !value)}>
            <ChevronDown className={open ? 'is-open' : ''} /> {open ? 'Hide pages' : `See all ${shownPages.length} pages`}
          </button>
          {open && (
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
          )}
        </>
      )}
    </div>
  );
}
