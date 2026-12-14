import { rename } from 'node:fs/promises';
import path from 'node:path';
import { db, type FactoryJobRecord } from '../db';
import { buildsBlockedReason } from '../cloud-client';
import { driveJob, finishBuildNow, type DriveControl, type RunMode } from './convergence';
import { getFactorySettings } from './settings';
import { ACTIVE_STATUSES, type FactorySettings } from './types';
import { bindBuildStore, finishDownloadBuild, healBuildStores, isDownloadJob, releaseOrphanLeases } from './build-stores';
import { stopLeftoverSessions } from './session-registry';
import { prepareForRun, stopLocalReference } from './local-reference';
import { endMintRun, startMintRun } from './mint-keys';

type Driver = (jobId: string, control: DriveControl) => Promise<void>;
/** A build without a link: its local reference starts before each run and stops after it. */
interface ReferenceHooks { prepare: (jobId: string, signal: AbortSignal) => Promise<boolean>; stop: (jobId: string) => Promise<unknown> }

interface RunningSlot { abort: AbortController; kill: ((reason?: string) => void | Promise<void>) | null; mode?: RunMode; done?: Promise<void>; }

/** Why a queued build has not started: its account is at its number, or every slot / build store is busy. */
export type WaitReason = { kind: 'account'; limit: number; owner: boolean } | { kind: 'slot'; position: number } | { kind: 'paused' };

/** Hosted mode has no "Resume queue" button: a limit pause there ends by itself after this, and the
 *  next build tries again (an AI call refused by a limit costs nothing). */
export const HOSTED_LIMIT_PAUSE_MS = 5 * 60_000;

/** When a limit stop line says the limit opens again (runner.ts limitDetail), as epoch ms. */
export function limitOpensAt(detail: string | undefined | null): number | null {
  if (!detail) return null;
  const plan = /(?:resets|tries again) at (\d{4}-\d{2}-\d{2}T[\d:.]+Z)/.exec(detail);
  if (plan) return Date.parse(plan[1]) || null;
  const account = /opens again on (\d{4}-\d{2}-\d{2})(?: at (\d{2}:\d{2}) UTC)?/.exec(detail);
  return account ? Date.parse(`${account[1]}T${account[2] ?? '00:00'}:00Z`) || null : null;
}
/** A stop by the busy AI engine (convergence.ts busyStopText), not by the plan: the queue keeps going. */
export const isBusyStop = (detail: string | undefined | null) => Boolean(detail?.startsWith('AI engine busy'));

/** A limit stop older than this is never resumed by itself after Manasites starts (the person may
 *  have left it on purpose). */
export const AUTO_RESUME_MAX_AGE_MS = 2 * 60 * 60_000;

/** beforeLaunch's answer: start; refused (the policy moved the build out of the queue and said why);
 *  later (keep it queued and try again in a minute). */
export type LaunchAnswer = 'go' | 'refused' | 'later';
/**
 * Who may start when. The desktop app uses one server-wide number (Factory settings); hosted mode
 * (server/hosted/build-slots.ts) adds a number per account and holds the run's credits at launch.
 */
export interface LaunchPolicy {
  /** Builds the whole server runs at the same time. */
  serverSlots(settings: FactorySettings): Promise<number>;
  /** Builds this job's account may run at the same time (null = no limit). */
  accountLimit(job: FactoryJobRecord): Promise<{ limit: number; owner: boolean } | null>;
  /** Right before a run starts (its slot is already claimed, so the billing sweep leaves it alone). */
  beforeLaunch(job: FactoryJobRecord, mode: RunMode | undefined): Promise<LaunchAnswer>;
  /** Write why each queued build waits on its status line. */
  describeWaits?: boolean;
  waitText?(wait: WaitReason): string;
}
export const desktopLaunchPolicy: LaunchPolicy = {
  serverSlots: async (settings) => settings.concurrency,
  accountLimit: async () => null,
  beforeLaunch: async () => 'go',
};
const RETRY_LATER_MS = 60_000;
/** 2026-12-13 (lifecycle audit): a store takes one build at a time. The routes check this when a build
 *  is made or started, but two requests at the same moment both passed; the queue now checks too. */
export const STORE_WAIT_TEXT = 'Waiting — another build is working on this store. This build starts by itself when that one ends.';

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

  constructor(private driver: Driver = driveJob, private reference: ReferenceHooks = { prepare: prepareForRun, stop: stopLocalReference }, private policy: LaunchPolicy = desktopLaunchPolicy) {}

  /** Hosted mode installs its rules (server/hosted/mount.ts) before the scheduler boots. */
  setPolicy(policy: LaunchPolicy) { this.policy = policy; }
  /** Builds whose start was put off (the account service could not be reached): job → not before. */
  private deferred = new Map<string, number>();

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
    // 2026-12-13 (lifecycle audit): AI sessions an earlier (crashed) server left running stop first, so
    // a build queued again below never shares its folder and store with its old session.
    await stopLeftoverSessions().catch(() => []);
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
    // Builds a limit stopped shortly before Manasites closed still go on by themselves.
    for (const job of await db.listFactoryJobs()) if (job.status === 'blocked') this.resumeWhenOpen(job.id, job.status_detail);
    void this.tick();
  }

  /**
   * Starts queued builds, first come first served. A build starts only when its account runs fewer
   * builds than its number, the server has a free slot, and (download builds) a build store is free.
   * Each waiting build gets its reason (policy.describeWaits): its account's number, or its place in
   * line for a slot.
   */
  async tick() {
    if (this.ticking || this.closing) return;
    this.ticking = true;
    try {
      // Build stores held by builds that ended without freeing them (at most once a minute).
      await releaseOrphanLeases((jobId) => this.running.has(jobId)).catch(() => {});
      // Build stores taken out after a short error go back once they answer again (background, every 10 minutes per store).
      void healBuildStores().then((healed) => { if (healed) void this.tick(); }).catch(() => {});
      if (this.queuePaused) {
        // Hosted: each waiting build says why it waits (desktop shows the pause in its own banner).
        if (this.policy.describeWaits) await this.describeWaits((await db.listFactoryJobs()).filter((job) => job.status === 'queued' && !this.running.has(job.id)).map((job) => [job, { kind: 'paused' }]));
        return;
      }
      // Desktop builds need a valid Manasites pass to start; queued builds wait for the next one
      // (server/index.ts ticks again when a pass arrives).
      if (buildsBlockedReason()) return;
      const settings = await getFactorySettings();
      const serverSlots = Math.max(1, await this.policy.serverSlots(settings));
      for (;;) {
        // String()-wrap created_at: Postgres returns it as a Date, so .localeCompare would throw.
        const jobs = await db.listFactoryJobs();
        const queued = jobs.filter((job) => job.status === 'queued' && !this.running.has(job.id)).sort((a, b) => String(a.created_at).localeCompare(String(b.created_at)));
        if (!queued.length) return;
        const perAccount = new Map<string, number>();
        for (const job of jobs) if (job.account_id && this.running.has(job.id)) perAccount.set(job.account_id, (perAccount.get(job.account_id) ?? 0) + 1);
        // Stores a running build works on (download builds each have their own build store).
        const busyStores = new Set(jobs.filter((job) => this.running.has(job.id) && !isDownloadJob(job)).map((job) => job.store_url));
        const storeWaits: FactoryJobRecord[] = [];
        const stagger = this.lastLaunchAt + settings.launchStaggerSec * 1000 - Date.now();
        const staggered = stagger > 0 && this.running.size > 0;
        let canLaunch = this.running.size < serverSlots && !staggered;
        let next: string | null = null;
        let storeWait = false;
        let deferredWait = Infinity;
        const waits: Array<[FactoryJobRecord, WaitReason]> = [];
        for (const candidate of queued) {
          const account = candidate.account_id ? await this.policy.accountLimit(candidate) : null;
          if (account && (perAccount.get(candidate.account_id!) ?? 0) >= account.limit) { waits.push([candidate, { kind: 'account', limit: account.limit, owner: account.owner }]); continue; }
          if (!isDownloadJob(candidate) && busyStores.has(candidate.store_url)) { storeWaits.push(candidate); continue; }
          const notBefore = this.deferred.get(candidate.id) ?? 0;
          if (notBefore > Date.now()) { deferredWait = Math.min(deferredWait, notBefore - Date.now()); continue; }
          // Only the build that starts now leases a build store (bindBuildStore).
          if (canLaunch && !(await bindBuildStore(candidate))) { storeWait = true; waits.push([candidate, { kind: 'slot', position: 0 }]); continue; }
          if (canLaunch) { next = candidate.id; canLaunch = false; if (!isDownloadJob(candidate)) busyStores.add(candidate.store_url); continue; }
          waits.push([candidate, { kind: 'slot', position: 0 }]);
        }
        await this.describeWaits(waits);
        for (const job of storeWaits) {
          if (job.status_detail === STORE_WAIT_TEXT) continue;
          const updated = await db.updateFactoryJob(job.id, { status_detail: STORE_WAIT_TEXT }).catch(() => null);
          if (updated) await db.syncCloneProjectFromJob(updated).catch(() => {});
        }
        if (!next) {
          // Look again after the launch stagger, when a put-off start is due, and every minute while
          // builds wait for a build store (a freed store also ticks).
          const again = Math.min(staggered ? stagger : Infinity, deferredWait, storeWait ? 60_000 : Infinity);
          if (Number.isFinite(again)) this.scheduleTick(Math.max(again, 50));
          return;
        }
        this.launch(next);
      }
    } catch (error) {
      // 2026-12-13 (lifecycle audit): a database blip here was an unhandled rejection, which ends the
      // whole server (every running build with it). Log it and look again in 30 s.
      console.warn('[scheduler] could not check the build queue; trying again in 30 s:', error instanceof Error ? error.message : error);
      if (!this.closing) this.scheduleTick(30_000);
    } finally {
      this.ticking = false;
    }
  }

  /** Puts each waiting build's reason on its status line (only when it changed). */
  private async describeWaits(waits: Array<[FactoryJobRecord, WaitReason]>) {
    if (!this.policy.describeWaits || !this.policy.waitText) return;
    let position = 0;
    for (const [job, wait] of waits) {
      const reason: WaitReason = wait.kind === 'slot' ? { kind: 'slot', position: ++position } : wait;
      const text = this.policy.waitText(reason);
      if (job.status_detail === text) continue;
      const updated = await db.updateFactoryJob(job.id, { status_detail: text }).catch(() => null);
      if (updated) await db.syncCloneProjectFromJob(updated).catch(() => {});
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
      onUsageLimit: (detail) => { if (!isBusyStop(detail)) this.pauseQueueOnUsageLimit(detail); this.resumeWhenOpen(jobId, detail); },
      mode,
    };
    // A stopped run of this job may still be winding down (killing its sessions, saving its step
    // list): start only once it has, so two runs never work in one folder (Pause → Resume at once).
    // (Bounded: a run stuck in a long uninterruptible stage doesn't hold the slot forever.)
    // Claim the job BEFORE the driver runs: a job must never look 'queued' while (or after)
    // its driver executes, or a tick could relaunch it.
    // started: the run got past beforeLaunch (hosted mode: its credits are held now, not while queued).
    let started = false;
    // The run's token-mint key (SEC-01): made when the run starts, dropped when it ends (mint-keys.ts).
    let runKey: string | null = null;
    slot.done = this.afterWindDown(jobId, 30_000)
      .then(async () => {
        if (abort.signal.aborted) return; // stopped again before it got going
        const job = await db.getFactoryJob(jobId);
        if (!job) return;
        const answer = await this.policy.beforeLaunch(job, mode).catch((): LaunchAnswer => 'later');
        if (answer === 'later') { this.deferred.set(jobId, Date.now() + RETRY_LATER_MS); return; }
        this.deferred.delete(jobId);
        // Refused (not enough credits): the build left the queue; give its build store back unused.
        if (answer === 'refused') { if (isDownloadJob(job)) await db.releaseBuildStore(jobId).catch(() => {}); return; }
        // 2026-12-13 (lifecycle audit): Stop pressed while the credits were held. Without this check the
        // build was marked "Starting" over its "stopped" status, ran on, and a restart re-queued it.
        // (Its hold is settled when the slot frees: nothing ran, so nothing is charged.)
        if (abort.signal.aborted) return;
        started = true;
        runKey = startMintRun(jobId);
        await db.updateFactoryJob(jobId, { status: 'scaffolding', status_detail: 'Starting' });
        if (abort.signal.aborted) return;
        // A build without a website link: serve its own files first (local-reference.ts). On
        // failure the job is already marked failed with a plain message.
        if (!(await this.reference.prepare(jobId, abort.signal))) return;
        if (abort.signal.aborted) return;
        await this.driver(jobId, control);
      })
      .catch(() => {})
      // Only free OUR slot: a stopped run can finish after a resumed run of the same job took the
      // slot, and deleting that one would hide the new run and let a tick launch the job twice.
      // A download build gives its build store back once its run ends (zip saved first when finished).
      // (A Stop removes the slot before the run ends: then no other run of this job may hold it. A
      // server shutdown re-queues the build instead, so it keeps its store.)
      .then(async () => { if (!started) return; const ended = await db.getFactoryJob(jobId); const ours = this.running.get(jobId) === slot || !this.running.has(jobId); if (ended && isDownloadJob(ended) && ours && !this.closing) void finishDownloadBuild(ended).then(() => this.tick()).catch(() => {}); })
      .finally(() => { if (runKey) endMintRun(jobId, runKey); if (this.running.get(jobId) === slot) this.running.delete(jobId); if (!this.running.has(jobId)) void this.reference.stop(jobId).catch(() => {}); if (this.modes.get(jobId) === mode) { this.modes.delete(jobId); void this.saveModes(); } if (!this.closing) this.notifyIdle(jobId); void this.tick(); });
  }

  /**
   * A build hit a limit: no new build starts (each would stop at its first AI call). It ends by itself
   * when the limit says when it opens again; in hosted mode after HOSTED_LIMIT_PAUSE_MS at the latest,
   * because there is no button there (raising the limit takes effect within minutes, not at the date).
   */
  private pauseQueueOnUsageLimit(detail?: string) {
    void getFactorySettings().then((settings) => {
      if (!settings.pauseQueueOnUsageLimit || this.queuePaused) return;
      const spending = detail?.startsWith('AI engine spending limit');
      this.setQueuePaused(true, spending ? `${detail!.replace(/ Raise the limit.*$/, '')} New builds wait. Raise the limit or add credit with the AI provider, then press Resume queue.` : 'Usage limit detected — queue paused. Resume from the Factory settings.');
      const opens = limitOpensAt(detail);
      const latest = this.policy.describeWaits ? Date.now() + HOSTED_LIMIT_PAUSE_MS : null;
      const until = opens && latest ? Math.min(opens, latest) : opens ?? latest;
      if (until) {
        this.resumeTimer = setTimeout(() => { this.resumeTimer = null; this.setQueuePaused(false); }, Math.min(Math.max(until - Date.now(), 1_000), 2_147_000_000));
        this.resumeTimer.unref?.();
      }
    });
  }
  private resumeTimer: NodeJS.Timeout | null = null;

  /**
   * 2026-12-15 (build speed): a build stopped by the plan's limit or by a busy AI engine goes on by
   * itself a minute after the limit says it opens again; before, only the queue did and the build
   * waited for Resume. Only while nothing changed: still blocked by the same stop, not running.
   * Desktop only: a web build holds credits per run, and the web queue has its own 5-minute pause.
   */
  private jobResumeTimers = new Map<string, NodeJS.Timeout>();
  resumeWhenOpen(jobId: string, detail: string | null | undefined, now = Date.now()) {
    if (this.policy.describeWaits || !detail) return;
    const opens = limitOpensAt(detail);
    if (!opens || opens < now - AUTO_RESUME_MAX_AGE_MS) return;
    const old = this.jobResumeTimers.get(jobId);
    if (old) clearTimeout(old);
    const timer = setTimeout(() => { this.jobResumeTimers.delete(jobId); void this.autoResume(jobId, detail); }, Math.min(Math.max(opens - now + 60_000, 1_000), 2_147_000_000));
    timer.unref?.();
    this.jobResumeTimers.set(jobId, timer);
  }
  private async autoResume(jobId: string, detail: string) {
    if (this.closing) return;
    const job = await db.getFactoryJob(jobId).catch(() => null);
    if (!job || job.status !== 'blocked' || job.status_detail !== detail || this.running.has(jobId)) return;
    await this.retry(jobId).catch(() => {});
  }

  setQueuePaused(paused: boolean, reason: string | null = null) {
    if (this.resumeTimer) { clearTimeout(this.resumeTimer); this.resumeTimer = null; }
    this.queuePaused = paused;
    this.queuePausedReason = paused ? reason : null;
    void this.tick();   // paused: the waiting builds say why; resumed: they start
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
  /** 2026-12-13 (lifecycle audit): Delete right after Pause waits for the stopped run to finish up, so
   *  the folder is not deleted while its programs still hold files (EBUSY on Windows, half-deleted). */
  windDown(jobId: string, ms = 30_000) { return this.afterWindDown(jobId, ms); }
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
