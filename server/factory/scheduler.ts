import { rename } from 'node:fs/promises';
import path from 'node:path';
import { db } from '../db';
import { buildsBlockedReason } from '../cloud-client';
import { driveJob, finishBuildNow, type DriveControl, type RunMode } from './convergence';
import { getFactorySettings } from './settings';
import { ACTIVE_STATUSES } from './types';
import { bindBuildStore, finishDownloadBuild, isDownloadJob } from './build-stores';
import { prepareForRun, stopLocalReference } from './local-reference';

type Driver = (jobId: string, control: DriveControl) => Promise<void>;
/** A build without a link: its local reference starts before each run and stops after it. */
interface ReferenceHooks { prepare: (jobId: string, signal: AbortSignal) => Promise<boolean>; stop: (jobId: string) => Promise<unknown> }

interface RunningSlot { abort: AbortController; kill: ((reason?: string) => void | Promise<void>) | null; mode?: RunMode; done?: Promise<void>; }

/**
 * In-process slot manager: fills free slots FIFO from queued jobs, staggers launches,
 * pauses the whole queue on usage limits, and recovers interrupted jobs on boot.
 */
export class FactoryScheduler {
  private running = new Map<string, RunningSlot>();
  private queuePaused = false;
  private queuePausedReason: string | null = null;
  private lastLaunchAt = 0;
  private ticking = false;
  /** Set by shutdown(): nothing new starts while the server is closing. */
  private closing = false;
  private staggerTimer: NodeJS.Timeout | null = null;
  /** Check / fix runs waiting for a slot (kept in settings too, so a restart doesn't turn them
   *  into a full build that would redo the first step). */
  private modes = new Map<string, RunMode>();
  private async saveModes() { await db.setSetting('factory_run_modes', JSON.stringify(Object.fromEntries(this.modes))).catch(() => {}); }

  constructor(private driver: Driver = driveJob, private reference: ReferenceHooks = { prepare: prepareForRun, stop: stopLocalReference }) {}

  /** Told when a job stops running (its run ended, or it was stopped before it started) — hosted
   *  mode settles the run's credits then (server/hosted/billing.ts). */
  private idleListeners = new Set<(jobId: string) => void>();
  onIdle(listener: (jobId: string) => void): () => void {
    this.idleListeners.add(listener);
    return () => { this.idleListeners.delete(listener); };
  }
  private notifyIdle(jobId: string) {
    for (const listener of this.idleListeners) { try { listener(jobId); } catch { /* a listener's problem */ } }
  }

  /** Best-effort clone-project mirror update for statuses set outside the driver (pause/cancel/retry/boot). */
  private async syncMirror(jobId: string) {
    const job = await db.getFactoryJob(jobId).catch(() => null);
    if (job) await db.syncCloneProjectFromJob(job).catch(() => {});
  }

  get status() {
    return { running: [...this.running.keys()], queuePaused: this.queuePaused, queuePausedReason: this.queuePausedReason };
  }

  /** Builds cut off by a restart go straight back in the queue (the driver resumes from disk
   *  state), so a restart never leaves a build waiting for someone to press Resume. A build that
   *  keeps getting cut off (3 restarts within 30 minutes) is parked as blocked instead, so a crash
   *  loop cannot spin forever. */
  async boot() {
    // Restart history per build lives in settings, so it survives the restarts it is counting.
    const KEY = 'factory_restart_history';
    let history: Record<string, number[]> = {};
    try { for (const [id, mode] of Object.entries(JSON.parse(String((await db.getSetting('factory_run_modes')) ?? '{}')) as Record<string, RunMode>)) this.modes.set(id, mode); } catch { /* none */ }
    try { history = JSON.parse(String((await db.getSetting(KEY)) ?? '{}')) as Record<string, number[]>; } catch { history = {}; }
    for (const job of await db.listFactoryJobs()) {
      if (ACTIVE_STATUSES.includes(job.status as typeof ACTIVE_STATUSES[number])) {
        const recent = [...(history[job.id] ?? []).filter((at) => Date.now() - at < 30 * 60_000), Date.now()];
        history[job.id] = recent;
        if (recent.length > 3) {
          await db.updateFactoryJob(job.id, { status: 'blocked', status_detail: 'Interrupted by several server restarts — press Resume when Manasites is stable' });
        } else {
          await db.updateFactoryJob(job.id, { status: 'queued', status_detail: 'Carrying on after Manasites restarted' });
        }
        await this.syncMirror(job.id);
      }
    }
    await db.setSetting(KEY, JSON.stringify(history)).catch(() => {});
    void this.tick();
  }

  async tick() {
    if (this.ticking || this.closing) return;
    this.ticking = true;
    try {
      if (this.queuePaused) return;
      // Desktop builds need a valid Manasites pass to start; queued builds wait for the next one
      // (server/index.ts ticks again when a pass arrives).
      if (buildsBlockedReason()) return;
      const settings = await getFactorySettings();
      while (this.running.size < settings.concurrency) {
        // String()-wrap created_at: Postgres returns it as a Date, so .localeCompare would throw.
        const jobs = await db.listFactoryJobs();
        const queued = jobs.filter((job) => job.status === 'queued' && !this.running.has(job.id)).sort((a, b) => String(a.created_at).localeCompare(String(b.created_at)));
        if (!queued.length) return;
        const wait = this.lastLaunchAt + settings.launchStaggerSec * 1000 - Date.now();
        if (wait > 0 && this.running.size > 0) { this.scheduleTick(wait); return; }
        // First come, first served. A download build (web) also needs a free Manasites build store,
        // and one account runs one download build at a time, so one customer cannot fill the pool.
        let next: string | null = null;
        let waiting = false;
        for (const candidate of queued) {
          if (isDownloadJob(candidate)) {
            const accountBusy = Boolean(candidate.account_id) && jobs.some((job) => job.id !== candidate.id && job.account_id === candidate.account_id && isDownloadJob(job) && this.running.has(job.id));
            if (accountBusy || !(await bindBuildStore(candidate))) { waiting = true; continue; }
          }
          next = candidate.id;
          break;
        }
        // Builds waiting for a build store: look again in a minute (a freed store also ticks).
        if (!next) { if (waiting) this.scheduleTick(60_000); return; }
        this.launch(next);
      }
    } finally {
      this.ticking = false;
    }
  }

  private scheduleTick(delayMs: number) {
    if (this.staggerTimer) clearTimeout(this.staggerTimer);
    this.staggerTimer = setTimeout(() => { this.staggerTimer = null; void this.tick(); }, delayMs);
  }

  private launch(jobId: string) {
    this.lastLaunchAt = Date.now();
    const abort = new AbortController();
    const mode = this.modes.get(jobId);
    const slot: RunningSlot = { abort, kill: null, mode };
    this.running.set(jobId, slot);
    const control: DriveControl = {
      signal: abort.signal,
      registerKill: (kill) => { slot.kill = kill; },
      onUsageLimit: () => this.pauseQueueOnUsageLimit(),
      mode,
    };
    // A stopped run of this job may still be winding down (killing its sessions, saving its step
    // list): start only once it has, so two runs never work in one folder (Pause → Resume at once).
    // (Bounded: a run stuck in a long uninterruptible stage doesn't hold the slot forever.)
    // Claim the job BEFORE the driver runs: a job must never look 'queued' while (or after)
    // its driver executes, or a tick could relaunch it.
    slot.done = this.afterWindDown(jobId, 30_000)
      .then(async () => {
        if (abort.signal.aborted) return; // stopped again before it got going
        await db.updateFactoryJob(jobId, { status: 'scaffolding', status_detail: 'Starting' });
        // A build without a website link: serve its own files first (local-reference.ts). On
        // failure the job is already marked failed with a plain message.
        if (!(await this.reference.prepare(jobId, abort.signal))) return;
        await this.driver(jobId, control);
      })
      .catch(() => {})
      // Only free OUR slot: a stopped run can finish after a resumed run of the same job took the
      // slot, and deleting that one would hide the new run and let a tick launch the job twice.
      // A download build gives its build store back once its run ends (zip saved first when finished).
      // (A Stop removes the slot before the run ends: then no other run of this job may hold it. A
      // server shutdown re-queues the build instead, so it keeps its store.)
      .then(async () => { const ended = await db.getFactoryJob(jobId); const ours = this.running.get(jobId) === slot || !this.running.has(jobId); if (ended && isDownloadJob(ended) && ours && !this.closing) void finishDownloadBuild(ended).then(() => this.tick()).catch(() => {}); })
      .finally(() => { if (this.running.get(jobId) === slot) this.running.delete(jobId); if (!this.running.has(jobId)) void this.reference.stop(jobId).catch(() => {}); if (this.modes.get(jobId) === mode) { this.modes.delete(jobId); void this.saveModes(); } if (!this.closing) this.notifyIdle(jobId); void this.tick(); });
  }

  private pauseQueueOnUsageLimit() {
    void getFactorySettings().then((settings) => {
      if (settings.pauseQueueOnUsageLimit && !this.queuePaused) {
        this.queuePaused = true;
        this.queuePausedReason = 'Usage limit detected — queue paused. Resume from the Factory settings.';
      }
    });
  }

  setQueuePaused(paused: boolean, reason: string | null = null) {
    this.queuePaused = paused;
    this.queuePausedReason = paused ? reason : null;
    if (!paused) void this.tick();
  }

  isRunning(jobId: string) { return this.running.has(jobId); }

  /** Stopped runs still finishing up (their slot is already free), by job. */
  private windingDown = new Map<string, Promise<void>>();
  private trackWindDown(jobId: string, slot: RunningSlot) {
    const done = slot.done;
    if (!done) return;
    this.windingDown.set(jobId, done);
    void done.finally(() => { if (this.windingDown.get(jobId) === done) this.windingDown.delete(jobId); });
  }
  /** Waits (at most `ms`) for a stopped run of this job to finish up. */
  private async afterWindDown(jobId: string, ms = 15_000) {
    const done = this.windingDown.get(jobId);
    if (!done) return;
    let timer: NodeJS.Timeout | undefined;
    await Promise.race([done.catch(() => {}), new Promise<void>((resolve) => { timer = setTimeout(resolve, ms); })]);
    if (timer) clearTimeout(timer);
  }

  /** Kill the job's active CLI/QA process and free its slot. */
  async stop(jobId: string, status: 'paused' | 'canceled') {
    const slot = this.running.get(jobId);
    if (slot) { slot.abort.abort(); void slot.kill?.('killed'); this.running.delete(jobId); this.trackWindDown(jobId, slot); }
    const mode = slot?.mode ?? this.modes.get(jobId);
    this.modes.delete(jobId); void this.saveModes();
    // Stopping a hand-started check / fix run just ends it — the build keeps its last score.
    if (mode && status === 'paused') {
      await db.updateFactoryJob(jobId, { status: 'checked', status_detail: `Stopped by you — ${mode.kind === 'check' ? 'check' : 'fix rounds'} not finished` });
      await this.syncMirror(jobId);
      if (!slot) this.notifyIdle(jobId); // stopped while waiting: no run will end to say so
      void this.tick();
      return;
    }
    await db.updateFactoryJob(jobId, {
      // The stop shows as "<build>: Stopped by you" with this line under it (one toast, one spelling).
      status, status_detail: status === 'paused' ? 'Paused by user — press Retry to resume' : 'Anything already built on the draft theme is kept.',
      ...(status === 'canceled' ? { finished_at: new Date().toISOString() } : {}),
    });
    await this.syncMirror(jobId);
    if (!slot) this.notifyIdle(jobId);
    void this.tick();
  }

  /** "Finish now": stop the build where it is (waiting until its session has wound down, so nothing
   *  writes behind it) and mark it finished — what is built stays on the draft theme. */
  async finishNow(jobId: string, finish: (jobId: string) => Promise<void> = finishBuildNow) {
    const slot = this.running.get(jobId);
    if (slot) { slot.abort.abort(); void slot.kill?.('killed'); this.running.delete(jobId); this.trackWindDown(jobId, slot); }
    this.modes.delete(jobId); void this.saveModes();
    await this.afterWindDown(jobId, 30_000);
    await finish(jobId);
    await this.syncMirror(jobId);
    if (!slot) this.notifyIdle(jobId);
    void this.tick();
  }

  /** Start a finished or cancelled build over from the first step, on the same store and project.
   *  The old run's reports and logs are moved aside (kept, not deleted); theme files stay so the new
   *  run can build on them. */
  async rebuild(jobId: string) {
    const job = await db.getFactoryJob(jobId);
    if (!job) throw new Error('Job not found.');
    if (this.running.has(jobId)) throw new Error('Job is currently running.');
    if (!['canceled', 'converged', 'exhausted', 'failed', 'aborted', 'blocked', 'paused', 'checked'].includes(job.status)) throw new Error(`Cannot rebuild a job in status '${job.status}'.`);
    // Just stopped? Let that run close its logs before they are moved aside.
    await this.afterWindDown(jobId);
    const stamp = new Date().toISOString().replace(/[:.]/g, '-');
    const reports = path.join(job.workspace_path, 'qa', 'reports');
    const logs = path.join(job.workspace_path, 'factory', 'logs');
    for (const dir of [reports, logs]) await rename(dir, `${dir}-before-rebuild-${stamp}`).catch(() => {});
    await db.clearFactoryIterations(jobId);
    await db.updateFactoryJob(jobId, { status: 'queued', status_detail: 'Rebuilding from the start', error: null, finished_at: null, started_at: null, score_history: [], last_score: null, iteration: 0 });
    await this.syncMirror(jobId);
    void this.tick();
  }

  /** One check, or N fix rounds (each followed by a check), from what is on disk. */
  async runMode(jobId: string, mode: RunMode) {
    const job = await db.getFactoryJob(jobId);
    if (!job) throw new Error('Job not found.');
    if (this.running.has(jobId) || ['queued', ...ACTIVE_STATUSES].includes(job.status as typeof ACTIVE_STATUSES[number])) throw new Error('This build is busy — stop it first.');
    if (job.status === 'draft') throw new Error('Start the build first.');
    this.modes.set(jobId, mode); await this.saveModes();
    await db.updateFactoryJob(jobId, { status: 'queued', status_detail: mode.kind === 'check' ? 'Check starting' : `Fixing differences — up to ${mode.rounds} round${mode.rounds === 1 ? '' : 's'}`, error: null, finished_at: null });
    await this.syncMirror(jobId);
    void this.tick();
  }

  /** Re-queue a blocked/paused/exhausted/failed job; the driver resumes from disk state. */
  async retry(jobId: string) {
    const job = await db.getFactoryJob(jobId);
    if (!job) throw new Error('Job not found.');
    if (this.running.has(jobId)) throw new Error('Job is currently running.');
    if (!['blocked', 'paused', 'exhausted', 'failed', 'aborted'].includes(job.status)) throw new Error(`Cannot retry a job in status '${job.status}'.`);
    await db.updateFactoryJob(jobId, { status: 'queued', status_detail: 'Re-queued', error: null, finished_at: null });
    await this.syncMirror(jobId);
    void this.tick();
  }

  /** Stops every running build for a server shutdown. Waits until their process trees have been
   *  told to stop: the server exits right after this, and on Windows a taskkill cut off half way
   *  leaves the AI's child processes running behind a closed app. */
  async shutdown(windDownMs = 5000) {
    this.closing = true;
    if (this.staggerTimer) clearTimeout(this.staggerTimer);
    const slots = [...this.running];
    await Promise.allSettled(slots.map(([, slot]) => { slot.abort.abort(); return slot.kill?.('killed'); }));
    // Then a moment for the drivers to wind down (QA browsers closed, step results kept for the
    // next run) — never long: the desktop host force-stops the server after 20 seconds.
    let timer: NodeJS.Timeout | undefined;
    await Promise.race([Promise.allSettled(slots.map(([, slot]) => slot.done)), new Promise<void>((resolve) => { timer = setTimeout(resolve, windDownMs); })]);
    if (timer) clearTimeout(timer);
    for (const [jobId] of slots) {
      // A clean quit isn't a failure: back in the queue, so the build carries on by itself the
      // next time Manasites starts (crash loops are still caught by boot()'s restart counter).
      await db.updateFactoryJob(jobId, { status: 'queued', status_detail: 'Paused when Manasites closed — carries on when it opens again' });
      await this.syncMirror(jobId);
    }
    this.running.clear();
  }
}

export const factoryScheduler = new FactoryScheduler();
