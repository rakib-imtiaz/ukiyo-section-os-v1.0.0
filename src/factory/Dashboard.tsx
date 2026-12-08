import { useEffect, useState, type ReactNode } from 'react';
import { AlertTriangle, ArrowRight, CheckCircle2, Coins, Factory, FolderOpen, MoreVertical, PencilLine, PlayCircle, ShieldCheck, Square, Timer, X } from 'lucide-react';
import { brand, isHosted, money } from '../hosted/mode';
import { Badge, Button, ConfirmDialog, DropdownMenu, EmptyState, LiveDot, Progress, Skeleton, useToast, type BusyStep } from './ui';
import { FlipNumber, SpotlightCard } from './fx';
import { MiniRuler } from './MatchRuler';
import { api } from './api';
import { clearWizardDraft, getWizardDraft } from './NewJobWizard';
import { STATUS_META, buildActions, buildIdFromHash, formatDuration, isBuilding, isDownloadJob, plainDetail, rebuildText, runDurationMs, statGroup, type Job, type SchedulerStatus, type StatGroup } from './types';
import { ProjectThumb } from '../ProjectThumb';
import { BuildCards, BuildsHero, BuildsHomeSkeleton } from './BuildsHome';

const LEAVE_MS = 420;
const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/** Walks a list of step labels while `work` runs, so a fast API call still reads as
 *  deliberate progress (each step shows at least ~350ms) and a slow one never looks frozen. */
async function runSteps(labels: string[], work: () => Promise<unknown>, onStep: (steps: BusyStep[]) => void) {
  const show = (index: number) => onStep(labels.map((label, i) => ({ label, state: i < index ? 'done' : i === index ? 'active' : 'todo' })));
  show(0);
  const job = work();
  for (let index = 1; index < labels.length; index += 1) { await wait(380); show(index); }
  await job;
  await wait(320);
  onStep(labels.map((label) => ({ label, state: 'done' })));
  await wait(360);
}

type StatFilter = StatGroup;

function StatTile({ icon, label, value, alert, active, onClick }: { icon: React.ReactNode; label: string; value: number; alert?: boolean; active?: boolean; onClick?: () => void }) {
  return (
    <SpotlightCard
      className={`stat-tile flex items-center justify-between gap-2 p-4 sm:gap-3 sm:p-5${active ? ' is-active' : ''}`}
      role="button" tabIndex={0} aria-pressed={active} title={active ? 'Show all builds' : `Show only: ${label.toLowerCase()}`}
      onClick={onClick}
      onKeyDown={(event) => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); onClick?.(); } }}
    >
      <div className="min-w-0">
        <p className="text-[10.5px] font-bold uppercase leading-snug tracking-[0.08em] text-muted-foreground sm:text-xs sm:tracking-[0.12em]">{label}</p>
        <p className="mt-2 text-3xl font-bold leading-none tracking-tight">
          <FlipNumber value={value} />
        </p>
      </div>
      <div className={`flex size-9 shrink-0 items-center justify-center rounded-xl border [&_svg]:size-4 sm:size-11 sm:[&_svg]:size-5 ${alert && value > 0 ? 'border-warning/30 bg-warning/10 text-warning' : 'border-border bg-muted text-foreground'}`}>
        {icon}
      </div>
    </SpotlightCard>
  );
}

function JobCard({ job, onOpen, menuItems }: { job: Job; onOpen: () => void; menuItems: React.ComponentProps<typeof DropdownMenu>['items'] }) {
  const meta = STATUS_META[job.status] ?? { label: job.status, tone: 'secondary' as const };
  const running = isBuilding(job);
  const detail = job.status_detail
    ? plainDetail(job.status_detail)
    : `${job.referenceLabel ?? job.react_url.replace(/^https?:\/\//, '')} → ${isDownloadJob(job) ? 'theme zip' : job.store_url.replace('https://', '')}`;
  return (
    <SpotlightCard live={running} className="build-card flex flex-col" role="link" tabIndex={0} aria-label={`Open ${job.name}`}
      onClick={onOpen} onKeyDown={(event) => { if (event.key === 'Enter' && event.target === event.currentTarget) { event.preventDefault(); onOpen(); } }}>
      <div className="build-card__media">
        <ProjectThumb path={job.workspace_path} name={job.name} />
        <span className="build-card__status"><Badge variant={meta.tone}>{running && <LiveDot className="size-1.5" />}{meta.label}</Badge></span>
        {job.last_score != null && <span className={`build-card__score mm-score-chip${job.last_score >= job.score_threshold ? ' is-reached' : ''}`} title="How closely the store matches your website">{Math.round(job.last_score * 100)}%</span>}
      </div>

      <div className="flex items-start gap-2 px-4 pt-3.5">
        <div className="min-w-0 flex-1">
          <p className="flex items-center gap-1.5 truncate text-[17px] font-bold tracking-tight">{job.name}<ArrowRight className="build-card__arrow size-4 shrink-0 text-muted-foreground" /></p>
          <p className="mt-1 truncate text-[13.5px] font-medium text-muted-foreground">{detail}</p>
        </div>
        <div onClick={(event) => event.stopPropagation()} onKeyDown={(event) => event.stopPropagation()}>
          <DropdownMenu trigger={<MoreVertical className="size-4.5" />} label={`Actions for ${job.name}`} items={menuItems} />
        </div>
      </div>

      {job.last_score != null && (
        <div className="flex items-center gap-3 px-4 pt-3" title={`Match ${Math.round(job.last_score * 100)}% · target ${Math.round(job.score_threshold * 100)}%`}>
          <MiniRuler value={job.last_score} target={job.score_threshold} className="flex-1" />
          <span className="mm-mono text-[12px] text-muted-foreground">{job.score_history.length > 1 ? `${job.score_history.length} rounds` : '1 round'}</span>
        </div>
      )}

      <div className="mt-auto flex items-center gap-4 px-4 pb-3.5 pt-3 text-[12.5px] font-semibold text-muted-foreground">
        {/* What differs per build: where it is, how close it matches (once checked), time spent. */}
        <span className="text-foreground">
          {job.status === 'converged' ? 'Finished'
            : ['canceled', 'failed', 'aborted'].includes(job.status) ? 'Stopped'
            : ['paused', 'blocked'].includes(job.status) ? 'Paused'
            : job.status === 'draft' ? 'Not started'
            : job.iteration > 0 && job.auto_qa ? <>Round <span className="tabular-nums">{job.iteration} of {job.max_iterations}</span></>
            : 'First build'}
        </span>
        {job.last_score != null && (
          <span title={`Stops once the store matches your website this closely: ${Math.round(job.score_threshold * 100)}%`}>
            Match <span className={`tabular-nums ${job.last_score >= job.score_threshold ? 'text-success' : 'text-foreground'}`}>{Math.round(job.last_score * 100)}%</span>
            <span className="tabular-nums"> / {Math.round(job.score_threshold * 100)}%</span>
          </span>
        )}
        {job.cost && (
          <span className="inline-flex items-center gap-1 tabular-nums" title={`Credits this build has used, of its ${money(job.cost.budgetUsd)} budget${job.cost.live ? ' — still running' : ''}`}>
            <Coins className="size-3.5" />{money(job.cost.creditsUsd)}
          </span>
        )}
        <span className="ml-auto inline-flex items-center gap-1 tabular-nums"
          title={job.started_at || running ? `Latest run: started ${new Date(job.started_at ?? job.created_at).toLocaleString()}${job.finished_at ? `, ended ${new Date(job.finished_at).toLocaleString()}` : ''}. Rebuild starts the clock again.` : 'This build has not run yet'}>
          <Timer className="size-3.5" />{running ? `${formatDuration(runDurationMs(job))} so far` : job.started_at ? `last run ${formatDuration(runDurationMs(job))}` : 'not run yet'}
        </span>
      </div>
    </SpotlightCard>
  );
}

/** banner (web app): shown under the headline (the welcome card, src/hosted/WelcomeCard.tsx). */
export function Dashboard({ jobs, scheduler, loading, onOpen, onNew, refresh, banner }: {
  jobs: Job[]; scheduler: SchedulerStatus | null; loading: boolean;
  onOpen: (id: string) => void; onNew: () => void; refresh: () => void; banner?: ReactNode;
}) {
  const toast = useToast();
  const [confirm, setConfirm] = useState<{ kind: 'cancel' | 'delete' | 'rebuild'; job: Job } | null>(null);
  const [purge, setPurge] = useState(false);
  const [busy, setBusy] = useState<{ label: string; steps: BusyStep[] } | null>(null);
  const [leaving, setLeaving] = useState<Set<string>>(() => new Set());
  const hosted = isHosted();

  // A link to a build ("#builds/<id>") opens its panel once the list has loaded — if that build is
  // in it; an unknown one just shows the list.
  const [linked, setLinked] = useState(() => buildIdFromHash(window.location.hash));
  useEffect(() => {
    if (!linked || loading) return;
    if (jobs.some((job) => job.id === linked)) onOpen(linked);
    else if (window.location.hash === `#builds/${encodeURIComponent(linked)}`) window.history.replaceState(window.history.state, '', '#builds');
    setLinked(null);
  }, [linked, loading, jobs, onOpen]);

  const deleteJob = async (job: Job, purgeNow: boolean) => {
    const labels = ['Stopping anything still running', 'Removing the build history', ...(purgeNow ? [hosted ? 'Deleting its files' : 'Deleting the project folder'] : []), 'Tidying up'];
    try {
      await runSteps(labels, () => api.remove(job.id, purgeNow), (steps) => setBusy({ label: 'Deleting…', steps }));
      setConfirm(null); setBusy(null);
      setLeaving((current) => new Set(current).add(job.id));   // card collapses out
      await wait(LEAVE_MS);
      refresh();
      toast.push({
        title: `“${job.name}” deleted`,
        detail: hosted ? (purgeNow ? 'The build and its files are gone.' : 'The build and its history are gone.') : purgeNow ? 'The build and its project folder are gone.' : 'The build and its history are gone. The project folder is kept.',
        variant: 'success',
      });
    } catch (error) {
      setBusy(null); setConfirm(null);
      toast.push({ title: 'Could not delete the build', detail: error instanceof Error ? error.message : undefined, variant: 'destructive' });
    } finally {
      setTimeout(() => setLeaving((current) => { const next = new Set(current); next.delete(job.id); return next; }), 1500);
    }
  };

  // No toast of its own on success: the build list announces the new status ("<name>: Stopped by you").
  const cancelJob = async (job: Job) => {
    try {
      await runSteps([`Telling ${brand()} to stop`, 'Saving what was already built', 'Stopped'], () => api.cancel(job.id), (steps) => setBusy({ label: 'Stopping…', steps }));
      setConfirm(null); setBusy(null); refresh();
    } catch (error) {
      setBusy(null); setConfirm(null);
      toast.push({ title: 'Could not stop the build', detail: error instanceof Error ? error.message : undefined, variant: 'destructive' });
    }
  };
  // In-progress wizard draft (localStorage) — surfaced so a refresh never hides where you left off.
  const [draft, setDraft] = useState(getWizardDraft);

  /** One build action: "Build paused" when it worked, "Could not pause the build" (with the reason) when not. */
  const act = async (done: string, failed: string, action: () => Promise<unknown>) => {
    try { await action(); toast.push({ title: done, variant: 'default' }); refresh(); }
    catch (error) { toast.push({ title: failed, detail: error instanceof Error ? error.message : undefined, variant: 'destructive' }); }
  };

  const counts: Record<StatFilter, number> = { running: 0, queued: 0, converged: 0, stopped: 0, attention: 0 };
  for (const job of jobs) counts[statGroup(job.status)] += 1;
  // Clicking a stat tile shows only those builds; clicking it again shows all.
  const [filter, setFilter] = useState<StatFilter | null>(null);
  const toggleFilter = (next: StatFilter) => setFilter((current) => (current === next ? null : next));
  const shown = filter ? jobs.filter((job) => statGroup(job.status) === filter) : jobs;
  const FILTER_LABEL: Record<StatFilter, string> = { running: 'building', queued: 'waiting', converged: 'finished', stopped: 'stopped by you', attention: 'needing you' };
  // "Stopped" shows only when a build was stopped (or that filter is on), so the row stays four wide.
  const showStopped = counts.stopped > 0 || filter === 'stopped';
  const [query, setQuery] = useState('');

  /** A build's ⋯ menu. One name per action, the same as the panel: Resume (paused) or Retry (ended without finishing). */
  const menuFor = (job: Job): React.ComponentProps<typeof DropdownMenu>['items'] => {
    const can = buildActions(job);
    const retryLabel = can.retry ? 'Retry' : 'Resume';
    return [
      { label: 'Open details', onSelect: () => onOpen(job.id) },
      { label: retryLabel, onSelect: () => act(can.retry ? 'Retrying the build' : 'Build resumed', can.retry ? 'Could not retry the build' : 'Could not resume the build', () => api.retry(job.id)), disabled: !can.resume && !can.retry, title: 'Carry on from where it stopped' },
      { label: 'Rebuild', onSelect: () => setConfirm({ kind: 'rebuild', job }), disabled: !can.rebuild, title: isDownloadJob(job) ? 'Start this build again from the first step' : 'Start this build again from the first step, on the same store' },
      { label: 'Pause', onSelect: () => act('Build paused', 'Could not pause the build', () => api.pause(job.id)), disabled: !can.pause, title: 'Pause the build — you can resume it later' },
      { label: 'Stop', onSelect: () => setConfirm({ kind: 'cancel', job }), destructive: true, disabled: !can.stop, title: 'Stop this build' },
      { label: 'Delete', onSelect: () => { setPurge(false); setConfirm({ kind: 'delete', job }); }, destructive: true, disabled: !can.remove, title: can.remove ? undefined : 'Stop the build first' },
    ];
  };

  const dialogs = (
    <>
      <ConfirmDialog
        open={confirm?.kind === 'cancel'}
        title={`Stop “${confirm?.job.name}”?`}
        description={isDownloadJob(confirm?.job)
          ? `${brand()} stops working on this build. You can delete the build afterwards.`
          : `${brand()} stops working on this store. Anything already built on the draft theme is kept, and you can delete the build afterwards.`}
        confirmLabel="Stop build" destructive
        busy={confirm?.kind === 'cancel' ? busy : null}
        onCancel={() => setConfirm(null)}
        onConfirm={() => { if (confirm) void cancelJob(confirm.job); }}
      />
      <ConfirmDialog
        open={confirm?.kind === 'rebuild'}
        title={`Rebuild “${confirm?.job.name}”?`}
        description={rebuildText(confirm?.job)}
        confirmLabel="Rebuild"
        onCancel={() => setConfirm(null)}
        onConfirm={() => { if (confirm) { const { job } = confirm; setConfirm(null); void act('Rebuilding', 'Could not start the rebuild', () => api.rebuild(job.id)); } }}
      />
      <ConfirmDialog
        open={confirm?.kind === 'delete'}
        title={`Delete “${confirm?.job.name}”?`}
        description={isDownloadJob(confirm?.job)
          ? `Removes this build and its history from ${brand()}, with its theme zip and setup pack. Download them first if you want to keep them. Anything you already imported into your store stays there.`
          : `Removes this build and its history from ${brand()}. The draft theme, and the pages, menus and other content the build added, stay in your Shopify store; your current theme stays live until you publish.`}
        confirmLabel="Delete build" destructive
        busy={confirm?.kind === 'delete' ? busy : null}
        onCancel={() => setConfirm(null)}
        onConfirm={() => { if (confirm) void deleteJob(confirm.job, purge); }}
      >
        <label className="flex cursor-pointer items-center gap-2.5 text-[14px] font-semibold">
          <input type="checkbox" checked={purge} onChange={(event) => setPurge(event.target.checked)} className="size-4.5 accent-primary" />
          {hosted ? 'Also delete its files from Manasites' : 'Also delete the project folder on this computer'}
          <FolderOpen className="size-4 text-muted-foreground" />
        </label>
      </ConfirmDialog>
    </>
  );

  // The web app: the clean Builds home, v2 (BuildsHome.tsx). The desktop app keeps the cards below.
  if (hosted) {
    if (loading) return <BuildsHomeSkeleton />;
    const anyStoreBuild = jobs.some((job) => !isDownloadJob(job));
    return (
      <div className="cl-home">
        <BuildsHero jobs={jobs} counts={counts} filter={filter} onFilter={setFilter} onNew={onNew} onOpen={onOpen} />
        {banner && <div className="cl-banner">{banner}</div>}
        {draft && (
          <div className="cl-draft rise-in">
            <div>
              <b>Draft in progress: “{draft.name}”</b>
              <span>You left off on step {Math.min(Math.max(draft.step, 1), draft.total)} of {draft.total}. Everything you entered is saved in this browser.</span>
            </div>
            <Button onClick={onNew}>Resume where I left off <ArrowRight /></Button>
            <Button variant="ghost" onClick={() => { clearWizardDraft(); setDraft(null); }}>Discard draft</Button>
          </div>
        )}
        {jobs.length > 0 && <BuildCards jobs={jobs} counts={counts} filter={filter} onFilter={setFilter} query={query} onQuery={setQuery} onOpen={onOpen} menuFor={menuFor} leaving={leaving} />}
        {anyStoreBuild && <p className="cl-foot"><ShieldCheck aria-hidden />Your current theme stays live until you publish a new one.</p>}
        {dialogs}
      </div>
    );
  }

  if (loading) {
    return (
      <div className="flex flex-col gap-5">
        <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
          {[0, 1, 2, 3].map((index) => <Skeleton key={index} className="h-24 w-full" />)}
        </div>
        <div className="grid gap-4 lg:grid-cols-2">
          {[0, 1, 2, 3].map((index) => <Skeleton key={index} className="h-36 w-full" />)}
        </div>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-5">
      {scheduler?.queuePaused && !isHosted() && (
        <div className="rise-in flex flex-wrap items-center justify-between gap-3 rounded-xl border border-warning/30 bg-warning/5 px-5 py-3.5">
          <p className="flex items-center gap-2.5 text-[14px] font-semibold text-warning">
            <AlertTriangle className="size-4.5 shrink-0" />
            {scheduler.queuePausedReason ?? 'Queue paused.'}
          </p>
          <Button size="sm" variant="outline" onClick={() => act('Queue resumed', 'Could not resume the queue', api.resumeQueue)}>Resume queue</Button>
        </div>
      )}

      <div className={`stagger grid grid-cols-2 gap-4 ${showStopped ? 'sm:grid-cols-3 lg:grid-cols-5' : 'lg:grid-cols-4'}`}>
        {/* Every build counts in exactly one tile (types.ts statGroup): waiting = waiting to start or
            paused by you; finished = done or checked; stopped = stopped by you; needs you = everything else that stopped. */}
        <StatTile icon={<PlayCircle />} label="Building" value={counts.running} active={filter === 'running'} onClick={() => toggleFilter('running')} />
        <StatTile icon={<Timer />} label="Waiting" value={counts.queued} active={filter === 'queued'} onClick={() => toggleFilter('queued')} />
        <StatTile icon={<CheckCircle2 />} label="Finished" value={counts.converged} active={filter === 'converged'} onClick={() => toggleFilter('converged')} />
        {showStopped && <StatTile icon={<Square />} label="Stopped" value={counts.stopped} active={filter === 'stopped'} onClick={() => toggleFilter('stopped')} />}
        <StatTile icon={<AlertTriangle />} label="Needs you" value={counts.attention} alert active={filter === 'attention'} onClick={() => toggleFilter('attention')} />
      </div>

      {filter && jobs.length > 0 && (
        <div className="stat-filter rise-in">
          <span>Showing {shown.length} {shown.length === 1 ? 'build' : 'builds'} {FILTER_LABEL[filter]}</span>
          <button type="button" onClick={() => setFilter(null)}><X className="size-3.5" /> Show all</button>
        </div>
      )}

      {draft && (
        <SpotlightCard className="rise-in flex flex-wrap items-center gap-3.5 border-primary/30 p-4">
          <span className="flex size-11 shrink-0 items-center justify-center rounded-xl border border-primary/30 bg-primary/10 text-primary">
            <PencilLine className="size-5" />
          </span>
          <div className="min-w-0 flex-1">
            <p className="text-[14.5px] font-bold tracking-tight">Draft in progress — “{draft.name}”</p>
            {/* The wizard's phases (getWizardDraft: four, or three for a theme-zip build); never "step 5 of 4", whatever an older draft says. */}
            <p className="mt-0.5 text-[13px] font-medium text-muted-foreground">You left off on step {Math.min(Math.max(draft.step, 1), draft.total)} of {draft.total}. Everything you entered is saved in this browser.</p>
          </div>
          <Button onClick={onNew}>Resume where I left off <ArrowRight /></Button>
          <Button variant="ghost" onClick={() => { clearWizardDraft(); setDraft(null); }}>Discard draft</Button>
        </SpotlightCard>
      )}

      {!jobs.length ? (
        <EmptyState
          icon={<Factory />}
          title={draft ? 'No builds yet — but your draft is ready' : 'No builds yet'}
          description={draft ? 'Resume the draft above to finish setting up your first build.' : hosted ? 'Give Manasites your website, and the AI engine rebuilds it as a Shopify theme. Download the theme as a zip, or connect your store and Manasites builds it there.' : 'Give Manasites a website and a name. It creates the Shopify store, connects it, and rebuilds your website as a Shopify theme.'}
          action={<Button size="lg" onClick={onNew}>{draft ? 'Resume draft' : hosted ? 'Start a build' : 'Build a new store'}</Button>}
        />
      ) : (
        <div className="stagger grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {filter && !shown.length && <p className="col-span-full rounded-xl border border-dashed border-border p-6 text-center text-[13.5px] font-medium text-muted-foreground">No builds {FILTER_LABEL[filter]} right now.</p>}
          {shown.map((job) => (
            <div key={job.id} className={`job-slot${leaving.has(job.id) ? ' is-leaving' : ''}`}>
              <JobCard key={job.id} job={job} onOpen={() => onOpen(job.id)} menuItems={menuFor(job)} />
            </div>
          ))}
        </div>
      )}

      {dialogs}
    </div>
  );
}
