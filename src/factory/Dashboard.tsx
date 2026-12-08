import { useEffect, useState, type ReactNode } from 'react';
import { AlertTriangle, ArrowRight, FolderOpen, Pause, Play, ShieldCheck } from 'lucide-react';
import { brand, isHosted } from '../hosted/mode';
import { Button, ConfirmDialog, DropdownMenu, useToast, type BusyStep } from './ui';
import { api } from './api';
import { clearWizardDraft, getWizardDraft } from './NewJobWizard';
import { buildActions, buildIdFromHash, isDownloadJob, rebuildText, statGroup, type Job, type SchedulerStatus, type StatGroup } from './types';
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
  // A count on the board shows only those builds; clicking it again shows all.
  const [filter, setFilter] = useState<StatFilter | null>(null);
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

  // The Builds home, v2 (BuildsHome.tsx), in both apps since 2026-12-09 (owner: the desktop app gets
  // every web change). The desktop app adds its own queue: one Pause/Resume button for all builds.
  if (loading) return <BuildsHomeSkeleton />;
  const anyStoreBuild = jobs.some((job) => !isDownloadJob(job));
  // The queue is shared by every customer online: only the desktop app (one person) can pause it.
  const queue = !hosted && scheduler && jobs.length > 0 ? scheduler : null;
  const queueButton = queue ? (
    <button type="button" className="cl-btn cl-btn--quiet" aria-pressed={queue.queuePaused}
      title={queue.queuePaused ? 'Let waiting builds start again' : 'Waiting builds don’t start until you resume. Builds that run now carry on.'}
      onClick={() => void act(queue.queuePaused ? 'Queue resumed' : 'Queue paused', 'Could not change the queue', queue.queuePaused ? api.resumeQueue : api.pauseQueue)}>
      {queue.queuePaused ? <><Play aria-hidden /> Resume queue</> : <><Pause aria-hidden /> Pause queue</>}
    </button>
  ) : null;
  return (
    <div className="cl-home">
      <BuildsHero jobs={jobs} counts={counts} filter={filter} onFilter={setFilter} onNew={onNew} onOpen={onOpen} extraAction={queueButton} />
      {queue?.queuePaused && (
        <div className="cl-queue rise-in" role="status">
          <AlertTriangle aria-hidden />
          <span>{queue.queuePausedReason ?? 'Queue paused. Waiting builds start when you resume it.'}</span>
          <button type="button" className="cl-btn cl-btn--quiet" onClick={() => void act('Queue resumed', 'Could not resume the queue', api.resumeQueue)}><Play aria-hidden /> Resume queue</button>
        </div>
      )}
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
