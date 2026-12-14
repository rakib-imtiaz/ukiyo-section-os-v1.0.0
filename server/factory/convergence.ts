import { spawn } from 'node:child_process';
import { createHash, randomUUID } from 'node:crypto';
import { recordBuild, recordStage } from './engines';
import { access, appendFile, mkdir, readFile, readdir, rename, rm, stat, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { config } from '../config';
import { db, type FactoryJobRecord } from '../db';
import { decrypt } from '../security';
import { CloudPassError, CloudRequestError, cloudFetch, cloudRequired } from '../cloud-client';
import { checkIssues, runQa, summarizeCheck } from './qa';
import { appendFixRecord, countBy, fixPagesOf, jobValues, meanStepCost, planFixRound, roundStopReason, readFixRecords, recordRoundResult, renderFixStepPrompt, savePromptCopy, sectionFilesFor, sharedFixStep, type PlannedFixStep } from './fix-steps';
import { holdFor, hostedEngineCap } from '../hosted/holds';
import { afterPlanning, noteStepCost, pageStepCap } from '../hosted/estimate-flow';
import { guardedLedgerTotal } from './ledger-guard';
import { QaCaptureError, runQaViaCloud } from './qa-cloud';
import { buildSpawnEnv, clearSignalFiles, cloneBlockerSignals, effectiveModel, engineLedgerPath, forgetCloneSession, modelCapNote, noteActivity, removeWorkspaceTranscripts, resumableCloneSession, spawnClone, spawnFix, spawnFixStep, spawnStep, stepSignalPath, type CloudStep, type RunHandle } from './runner';
import { ensureThemeConfig, refreshMintWiring, refreshSafetyScripts, trustWorkspace } from './scaffolder';
import { mintKeyEnv } from './mint-keys';
import { DraftThemeError, draftTheme, uploadToDraft } from './theme-sync';
import { rememberJobToken } from './redact';
import { getFactorySettings } from './settings';
import { dropOpenStepTimes, pageProgress, readLocalBuild, readStepProgress, stampSteps, stepsDir, writeLocalBuild, writeStepProgress, type LocalBuild, type StepEntry, type StepProgress } from './progress';
import { ACTIVE_STATUSES, type FactorySettings, type RunResult, type SessionUsage } from './types';
import { resourcePath } from '../runtime-paths';
import { killTree, ownProcessGroup } from '../platform/proc';
import { hostedConfig } from '../hosted/config';
import { effectiveSpeed, readBuildSpeed, speedWake } from './build-speed';
import { holdPcSlot, pcGate, pcWake, releasePcSlot, type PcWait } from './pc-slots';
import { exportWhenFinished } from './theme-export';
import { localRecipe, localStepService, type StepCall } from './step-service';
import { envAny } from '../../engine/src/env-names';

const min = (minutes: number) => minutes * 60_000;

const PROMPT_TEMPLATE = resourcePath('templates', 'factory', 'prompts', 'fix-session.md');

async function fileExists(target: string) { return access(target).then(() => true, () => false); }

/**
 * Post-convergence live swap (Task 2). The bundled /clone-theme command no longer publishes to
 * the live theme during the initial clone (that shipped an un-converged clone to customers and
 * the fix loop only ever pushed to the dev theme). Instead the swap happens HERE, exactly once,
 * after the QA↔fix loop converges — and only when the job opted into autoswap. Publishing the dev
 * theme (role=main) atomically makes the converged clone the live theme.
 */
async function publishDevThemeToLive(job: FactoryJobRecord): Promise<{ ok: boolean; detail: string }> {
  try {
    const clientId = decrypt(job.client_id_cipher);
    const clientSecret = decrypt(job.client_secret_cipher);
    const shop = new URL(job.store_url).host;
    const mintResponse = await fetch(`https://${shop}/admin/oauth/access_token`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ client_id: clientId, client_secret: clientSecret, grant_type: 'client_credentials' }),
    });
    if (!mintResponse.ok) return { ok: false, detail: `token mint HTTP ${mintResponse.status}` };
    const token = ((await mintResponse.json()) as { access_token: string }).access_token;
    const api = `https://${shop}/admin/api/${config.shopify.apiVersion}`;
    const headers = { 'X-Shopify-Access-Token': token, 'Content-Type': 'application/json' };

    rememberJobToken(job.id, token);
    // SEC-07: the theme the server confirmed for this build (database), never only the workspace's word.
    // A different id in qa/state/theme.json stops the publish. The name lookup is for a build with no
    // draft theme on record at all.
    let devThemeId: number | undefined;
    try {
      devThemeId = (await draftTheme(job, shop, token, { allowLive: true })).id;
    } catch (error) {
      if (!(error instanceof DraftThemeError) || error.code !== 'none') return { ok: false, detail: error instanceof Error ? error.message : 'draft theme check failed' };
    }
    // 2026-12-13 (store safety audit): no lookup by name any more. A theme with the same name can be
    // another build's theme, or the owner's live one: publishing it would be a guess.
    if (!devThemeId) return { ok: false, detail: 'the build has no confirmed draft theme, so nothing was published' };

    const publish = await fetch(`${api}/themes/${devThemeId}.json`, {
      method: 'PUT', headers, body: JSON.stringify({ theme: { id: devThemeId, role: 'main' } }),
    });
    if (!publish.ok) return { ok: false, detail: `publish HTTP ${publish.status}: ${(await publish.text()).slice(0, 150)}` };
    return { ok: true, detail: `dev theme ${devThemeId} published to live` };
  } catch (error) {
    return { ok: false, detail: error instanceof Error ? error.message : 'unknown publish error' };
  }
}

/** 2026-12-13 (store safety audit): a build never writes to the store's live theme. */
export const LIVE_THEME_STOP = "Stopped: this build's theme is your store's live theme now, so Manasites won't change it. Nothing more was sent. To keep working on it, press Rebuild: it makes a new draft theme.";

/** Marks that this build's auto-publish already happened (a file, so no database change is needed). */
const AUTOSWAP_DONE = path.join('factory', 'autoswap.done');
export async function autoswapAlreadyDone(job: Pick<FactoryJobRecord, 'workspace_path'>): Promise<boolean> {
  return Boolean(job.workspace_path) && fileExists(path.join(job.workspace_path, AUTOSWAP_DONE));
}

/**
 * Runs the guarded live swap when autoswap is on; returns a suffix for the converged status_detail.
 * 2026-12-13 (store safety audit): only in the build's own run (never a later Check or Fix, which the
 * owner starts after looking at the result) and only once per build. Before, a Check after the owner
 * had gone back to the old theme published the build's theme again, with no new consent.
 */
async function autoswapSuffix(job: FactoryJobRecord, mode?: RunMode): Promise<string> {
  if (!job.autoswap) return '';
  if (mode) return ' · Not published automatically: auto-publish runs only once, at the end of the first build.';
  if (await autoswapAlreadyDone(job)) return ' · Not published automatically again: this build was already published once.';
  // HARD GUARD: never publish an unverified clone. Intake (routes POST /jobs) rejects
  // autoswap without auto-QA, but a legacy or hand-edited job row could still carry the
  // combination — refuse here too so no code path can swap an un-QA'd clone to live.
  if (!job.auto_qa) return ' · autoswap SKIPPED: auto-QA is off, so this clone is unverified and will not be published live.';
  const result = await publishDevThemeToLive(job);
  if (result.ok) await mkdir(path.join(job.workspace_path, 'factory'), { recursive: true }).then(() => writeFile(path.join(job.workspace_path, AUTOSWAP_DONE), `${new Date().toISOString()} ${result.detail}\n`)).catch(() => {});
  return result.ok
    ? ` · Published to live (${result.detail}).`
    : ` · WARNING: autoswap to live FAILED — clone left on the dev theme (${result.detail}).`;
}

// --- Keep-BEST iteration (snapshot/restore of the dev theme across the QA<->fix loop) ---

const SNAPSHOT_TIMEOUT_MS = 10 * 60_000;
/** Restore the best iteration only when the final score fell below it by MORE than this. */
const BEST_RESTORE_EPSILON = 0.005;

/** Kill a snapshot node process and any children (plain kill orphans them on Windows). */
function killSnapshotTree(child: ReturnType<typeof spawn>) {
  killTree(child);
}

/**
 * Run `node qa/snapshot.mjs <save|restore> <iter>` in the workspace (contract:
 * templates/factory/workspace/qa/snapshot.mjs — save captures the dev theme's installable
 * files to qa/state/theme-snapshots/iter-<n>/, restore pushes that snapshot back to the dev
 * theme). Bounded, output appended to the iteration log; failure is NON-FATAL — a missed
 * snapshot must never break the convergence loop — but always logged.
 */
async function runSnapshot(job: FactoryJobRecord, action: 'save' | 'restore', iteration: number, logPath: string, signal?: AbortSignal): Promise<{ ok: boolean; detail: string }> {
  const log = (text: string) => appendFile(logPath, text).catch(() => {});
  // 2026-12-13 (lifecycle audit): a stopped run's snapshot (a restore can take minutes) no longer
  // carries on and writes an old theme state over a newer run's fixes.
  if (signal?.aborted) return { ok: false, detail: 'stopped' };
  const script = path.join(job.workspace_path, 'qa', 'snapshot.mjs');
  if (!(await fileExists(script))) {
    const detail = 'qa/snapshot.mjs not found in workspace';
    await log(`[factory ${new Date().toISOString()}] snapshot ${action} ${iteration} skipped: ${detail}\n`);
    return { ok: false, detail };
  }
  await log(`[factory ${new Date().toISOString()}] snapshot ${action} ${iteration}\n`);
  return new Promise((resolve) => {
    const finish = (ok: boolean, detail: string) => { void log(`[factory ${new Date().toISOString()}] snapshot ${action} ${iteration}: ${ok ? 'ok' : `FAILED — ${detail}`}\n`); resolve({ ok, detail }); };
    let child: ReturnType<typeof spawn>;
    // snapshot.mjs mints a store token: it gets the run's key (SEC-01, mint-keys.ts).
    try { child = spawn(process.execPath, [script, action, String(iteration)], { cwd: job.workspace_path, shell: false, windowsHide: true, detached: ownProcessGroup, env: buildSpawnEnv(mintKeyEnv(job.id)) }); }
    catch (error) { finish(false, error instanceof Error ? error.message : 'spawn failed'); return; }
    let settled = false;
    const once = (ok: boolean, detail: string) => { if (!settled) { settled = true; clearTimeout(timer); finish(ok, detail); } };
    const timer = setTimeout(() => { killSnapshotTree(child); once(false, `timed out after ${SNAPSHOT_TIMEOUT_MS / 60_000}m`); }, SNAPSHOT_TIMEOUT_MS);
    child.stdout?.on('data', (chunk: Buffer) => void log(chunk.toString('utf8')));
    child.stderr?.on('data', (chunk: Buffer) => void log(chunk.toString('utf8')));
    child.on('error', (error) => once(false, error.message));
    child.on('exit', (code) => once(code === 0, `exited ${code ?? 'n/a'}`));
    signal?.addEventListener('abort', () => { killSnapshotTree(child); once(false, 'stopped'); }, { once: true });
  });
}

/**
 * When a loop stops without converging and an earlier iteration scored meaningfully better
 * than the final one, push that iteration's theme snapshot back to the dev theme so the job
 * ends on its BEST state, not its last. Returns a status_detail suffix describing what happened.
 */
async function maybeRestoreBest(job: FactoryJobRecord, best: { iteration: number; score: number } | null, finalScore: number, finalIteration: number, logPath: string, signal?: AbortSignal): Promise<string> {
  if (!best || best.iteration === finalIteration || best.score - finalScore <= BEST_RESTORE_EPSILON) return '';
  const result = await runSnapshot(job, 'restore', best.iteration, logPath, signal);
  if (result.detail === 'stopped') return '';
  return result.ok
    ? ` · restored best iteration ${best.iteration} (score ${(best.score * 100).toFixed(1)}%) over final (score ${(finalScore * 100).toFixed(1)}%)`
    : ` · WARNING: best iteration ${best.iteration} scored ${(best.score * 100).toFixed(1)}% but its snapshot could not be restored (${result.detail}) — dev theme left on the final state`;
}

/**
 * keepIterations pruning (Task 3). Iteration artifacts (screenshots, QA/section/interaction
 * reports, per-iteration logs, fix prompts/sentinels) grew unbounded because keepIterations was
 * persisted but never consumed. After each iteration, drop artifacts for iterations older than the
 * keep window. The floor of 2 guarantees the previous iteration survives — runQa reads iter-1 for
 * its "fixed since last iteration" delta.
 */
async function pruneIterationArtifacts(job: FactoryJobRecord, keep: number, currentIteration: number, preserveSnapshotIteration: number | null = null) {
  const cutoff = currentIteration - Math.max(2, keep);
  if (cutoff < 1) return;
  const root = job.workspace_path;
  const factoryReports = path.join(root, 'qa', 'reports', 'factory');
  const logs = path.join(root, 'factory', 'logs');
  const targets: string[] = [];
  for (let n = 1; n <= cutoff; n++) {
    // Theme snapshots ride the same window, EXCEPT the best iteration's — it must survive
    // until the loop ends so keep-BEST restore can push it back to the dev theme.
    if (n !== preserveSnapshotIteration) targets.push(path.join(root, 'qa', 'state', 'theme-snapshots', `iter-${n}`));
    targets.push(
      path.join(root, 'qa', 'screenshots', 'factory', String(n)),
      path.join(factoryReports, `qa-summary-${n}.md`),
      path.join(factoryReports, `qa-summary-${n}.capture-failed.md`),
      path.join(factoryReports, `sections-${n}.md`),
      path.join(factoryReports, `sections-${n}.json`),
      path.join(factoryReports, `interactions-${n}.md`),
      path.join(factoryReports, `interactions-${n}.json`),
      path.join(root, 'qa', 'reports', `fix-complete-${n}.md`),
      path.join(logs, `qa-${n}.log`),
      path.join(logs, `fix-${n}.log`),
      path.join(root, 'factory', `fix-prompt-${n}.md`),
    );
  }
  await Promise.all(targets.map((target) => rm(target, { recursive: true, force: true }).catch(() => {})));
}

async function firstLines(target: string, count = 6) {
  try { return (await readFile(target, 'utf8')).split(/\r?\n/).filter(Boolean).slice(0, count).join(' | ').slice(0, 500); } catch { return ''; }
}

/** A run the user started by hand from the build panel: one check, or fix rounds (each fix is
 *  followed by a check). Both work from what is on disk and never re-run the first build step. */
export type RunMode = { kind: 'check' } | { kind: 'fix'; rounds: number };
/** registerKill: the hook that stops whatever runs right now (resolves once the process trees were
 *  told to stop — the scheduler waits for that on quit, so nothing outlives the app). */
export interface DriveControl { signal: AbortSignal; registerKill: (kill: ((reason?: string) => void | Promise<void>) | null) => void; onUsageLimit?: (detail?: string) => void; mode?: RunMode; }

/** A limit stop's status line: the runner's own words when it knows which limit and when it opens
 *  again (runner.ts limitDetail), else the general line. */
export const limitStopText = (detail: string | undefined, general = 'Usage limit reached — retry later') =>
  detail && /^AI (?:plan|engine spending) limit/.test(detail) ? detail : general;

/** "AI busy" (429 / 529, runner.ts BUSY_PATTERNS): a step waits and runs again this many times. */
export const BUSY_RETRIES = 3;
/** Wait before busy retry n (1-based): 1, 2, then 4 minutes. */
export const busyWaitMs = (attempt: number) => 60_000 * 2 ** Math.max(0, attempt - 1);
/** Still busy after the retries: the build stops and (desktop) goes on by itself this much later. */
export const BUSY_RESUME_MS = 15 * 60_000;
/** The stop line for a build the busy AI engine stopped. On the desktop app the scheduler resumes it
 *  at that time (limitOpensAt); the web app has no automatic resume for a stopped build. */
export const busyStopText = (now = Date.now()) => config.hosted
  ? 'AI engine busy — press Resume in a few minutes'
  : `AI engine busy — tries again at ${new Date(now + BUSY_RESUME_MS).toISOString()}`;

async function transition(jobId: string, status: string, detail: string | null = null, extra: Partial<FactoryJobRecord> = {}) {
  const job = await db.updateFactoryJob(jobId, { status, status_detail: detail, ...extra });
  // A finished build (converged / exhausted / failed / aborted / canceled) → one usage 'build' line.
  if (job && extra.finished_at) void recordBuild(job, null).catch(() => {});
  // A finished build with a draft theme → save the theme zip for download (best effort).
  // (A download build is exported by the scheduler before its build store is given back.)
  if (job && extra.finished_at && job.delivery !== 'download' && !(config.hosted && hostedConfig.demo)) void exportWhenFinished(job).catch(() => {});
  // Keep the clone-project mirror (kind='clone', linked by factory_job_id) in step with the
  // job on every lifecycle transition — cloning/qa/fixing/converged/exhausted/blocked/failed.
  // Best-effort: a mirror hiccup must never break the convergence loop itself.
  if (job) await db.syncCloneProjectFromJob(job).catch(() => {});
  return job;
}

async function awaitRun(handle: RunHandle, control: DriveControl) {
  control.registerKill(handle.kill);
  // Paused / cancelled / quitting while this session was being set up: the stop already called the
  // (then empty) kill hook, so stop this session now instead of letting it run unwatched.
  if (control.signal.aborted) void handle.kill('killed');
  try { return await handle.result; } finally { control.registerKill(null); }
}

/** Highest iteration i for which qa-summary-<i>.md exists (resume-awareness). */
async function lastCompletedQaIteration(job: FactoryJobRecord) {
  try {
    const files = await readdir(path.join(job.workspace_path, 'qa', 'reports', 'factory'));
    const iterations = files.map((file) => /^qa-summary-(\d+)\.md$/.exec(file)?.[1]).filter(Boolean).map(Number);
    return iterations.length ? Math.max(...iterations) : 0;
  } catch { return 0; }
}

async function renderFixPrompt(job: FactoryJobRecord, iteration: number, summaryPath: string, regressed: boolean) {
  const template = await readFile(PROMPT_TEMPLATE, 'utf8');
  const banner = regressed
    ? '\n7. **REGRESSION WARNING:** the previous fix iteration LOWERED the match score. Re-read your previous edits in `seed/edits.log`, prefer restoring from `seed/.snapshots/` where your change broke something, and be conservative.'
    : '';
  const rendered = template
    .replaceAll('{{ITER}}', String(iteration))
    .replaceAll('{{NAME}}', job.name)
    .replaceAll('{{ROOT}}', job.workspace_path)
    .replaceAll('{{REACT_URL}}', job.react_url)
    .replaceAll('{{STORE_URL}}', job.store_url)
    .replaceAll('{{PREFIX}}', job.prefix)
    .replaceAll('{{REPORT_PATH}}', path.join(job.workspace_path, summaryPath))
    .replaceAll('{{REGRESSION_BANNER}}', banner);
  const promptPath = path.join(job.workspace_path, 'factory', `fix-prompt-${iteration}.md`);
  await writeFile(promptPath, rendered);
  return promptPath;
}

async function recordIteration(job: FactoryJobRecord, iteration: number, kind: string, logPath: string | null) {
  return db.createFactoryIteration({ job_id: job.id, iteration, kind, status: 'running', score: null, breakdown: null, report_path: null, log_path: logPath });
}

/**
 * The per-slot driver: scaffold -> clone -> (QA <-> fix)* -> converged/exhausted/blocked.
 * Scaffolding happens before queueing (routes) — this driver starts at the clone step and
 * is resume-aware: it inspects the workspace to skip completed stages on retry.
 */
export async function driveJob(jobId: string, control: DriveControl) {
  await driveStages(jobId, control);
  await settleIfLeftRunning(jobId, control.signal.aborted);
}

/** The text of a build whose run ended but was still marked as running (settleIfLeftRunning). */
export const LEFT_RUNNING_DETAIL = 'The build stopped before its next step. Press Resume to try again.';

/**
 * Every way out of a run sets a resting status (checked, converged, blocked, …). If one ever does
 * not, the build would show "Building your theme" for good: Run check says it is busy, and the
 * deploy guard counts it as running. So a run that ended without a stop (pause, cancel, shutdown:
 * those set their own status) and left a running status parks the build as blocked.
 */
export async function settleIfLeftRunning(jobId: string, stopped: boolean) {
  if (stopped) return;
  const job = await db.getFactoryJob(jobId).catch(() => null);
  if (!job || !(ACTIVE_STATUSES as string[]).includes(job.status)) return;
  await transition(jobId, 'blocked', LEFT_RUNNING_DETAIL);
}

async function driveStages(jobId: string, control: DriveControl) {
  const settings = await getFactorySettings();
  let job = await db.getFactoryJob(jobId);
  if (!job) return;

  try {
    // Headless `claude -p` ignores the scoped allowlist unless the workspace is trusted.
    // Ensure it on every run (idempotent) so resumed jobs are covered too.
    await trustWorkspace(job.workspace_path);
    // SEC-01: an older workspace still has the permanent mint key in job.json and a qa/lib.mjs that
    // reads it. Take the key out and give it the current lib.mjs (reads FACTORY_MINT_KEY).
    await refreshMintWiring(job.workspace_path);
    // 2026-12-13: builds made before the live-theme guard get the guarded push and theme scripts.
    await refreshSafetyScripts(job.workspace_path);

    // Hand-started check / fix rounds: straight to the loop, never the first build step.
    if (control.mode) { await runConvergenceLoop(job, settings, control); return; }

    // --- Stage 1: the build. Manasites Cloud configured (desktop), or a web build → the recipe
    // arrives one step at a time, one short AI session per step; otherwise (internal edition, dev,
    // MANASITES_HOSTED_STEP_BUILDS=off) one headless /clone-theme session from the local templates.
    const steps = await stepSource(job);
    const built = steps ? await runStepBuild(job, settings, control, steps) : await runLocalClone(job, settings, control);
    if (!built) return;

    job = (await db.getFactoryJob(jobId))!;
    if (!job.auto_qa) {
      const swap = await autoswapSuffix(job, control.mode);
      await transition(job.id, 'converged', `Clone complete — QA skipped (auto-QA off)${swap}`, { finished_at: new Date().toISOString() });
      return;
    }

    // --- Stage 2: QA <-> fix convergence loop (resume past completed iterations) ---
    await runConvergenceLoop(job, settings, control);
  } catch (error) {
    if (control.signal.aborted) return;
    await transition(jobId, 'failed', error instanceof Error ? error.message : 'Unexpected factory error', { error: error instanceof Error ? error.message : String(error), finished_at: new Date().toISOString() });
  }
}

/** Check rounds from before this clone compared an empty theme — set them aside, start over. */
async function setAsideEarlierChecks(job: FactoryJobRecord) {
  const roundReports = path.join(job.workspace_path, 'qa', 'reports', 'factory');
  if (await fileExists(roundReports)) await rename(roundReports, `${roundReports}-before-clone-${Date.now()}`).catch(() => {});
  await db.updateFactoryJob(job.id, { score_history: [], last_score: null });
}

/**
 * Stage 1 without Manasites Cloud: one headless `claude -p /clone-theme` session (the bundled
 * command in .claude/commands). Skipped when final.md already exists. True = the clone is ready.
 */
async function runLocalClone(job: FactoryJobRecord, settings: FactorySettings, control: DriveControl): Promise<boolean> {
  const finalPath = path.join(job.workspace_path, 'qa', 'reports', 'final.md');
  // A blocked run can write final.md too ("run ended BLOCKED") — that is not a finished clone.
  // Only a final.md with no blocker file beside it, and not itself reporting a block, counts.
  const blockerLeft = (await Promise.all(cloneBlockerSignals(job).map(fileExists))).some(Boolean);
  const finalText = await readFile(finalPath, 'utf8').catch(() => null);
  const cloneDone = finalText !== null && !blockerLeft && !/status:\s*\**\s*(blocked|aborted)/i.test(finalText.slice(0, 1500));
  if (cloneDone) return true;

  if (finalText !== null) await rm(finalPath, { force: true }).catch(() => {});
  // A prior blocked/aborted run leaves BLOCKED.md/ABORTED.md on disk; without clearing
  // them the signal poller would instantly re-settle the fresh CLI on the stale file,
  // making retry-after-block impossible. Clear before re-spawning.
  await clearSignalFiles(cloneBlockerSignals(job));
  await transition(job.id, 'cloning', 'Headless /clone-theme run in progress', { started_at: job.started_at ?? new Date().toISOString() });
  const iterationRow = await recordIteration(job, 0, 'clone', path.join('factory', 'logs', 'clone-0.log'));
  const timeouts = { inactivityMs: min(settings.inactivityTimeoutMin), wallClockMs: min(settings.cloneTimeoutMin) };
  // An interrupted build (a restart, Pause → Resume, a stuck session restarted) carries on in its
  // own AI session, so the work already done isn't paid for again. Claude Code only: Manasites
  // Engine keeps no session to resume.
  const resumeId = settings.buildEngine !== 'manasites' ? await resumableCloneSession(job) : null;
  if (resumeId) await noteActivity(job.workspace_path, 'Carrying on in the same AI session, from where the build stopped', 'clone-0', 'step');
  let handle = spawnClone(job, settings.secretScrub, timeouts, settings.cloneModel, resumeId ? { sessionId: resumeId } : undefined);
  let outcome = await awaitRun(handle, control);
  // That session could not be continued (it never started): a fresh one instead.
  if (resumeId && outcome.outcome === 'exit' && !handle.sessionId() && !control.signal.aborted) {
    await forgetCloneSession(job);
    await noteActivity(job.workspace_path, 'The earlier AI session could not be continued — starting a fresh one', 'clone-0', 'step');
    handle = spawnClone(job, settings.secretScrub, timeouts, settings.cloneModel);
    outcome = await awaitRun(handle, control);
  }

  if (outcome.outcome === 'spawn_error') {
    await db.finishFactoryIteration(iterationRow.id, 'failed');
    await transition(job.id, 'failed', outcome.detail ?? 'Could not launch the Claude CLI — check the path in Settings.', { error: outcome.detail ?? null, finished_at: new Date().toISOString() });
    return false;
  }

  if (outcome.outcome === 'aborted') {
    await db.finishFactoryIteration(iterationRow.id, 'failed');
    await transition(job.id, 'aborted', await firstLines(outcome.signalFile!) || 'Identity mismatch (ABORTED.md)', { finished_at: new Date().toISOString() });
    return false;
  }
  if (outcome.outcome === 'blocked') {
    await db.finishFactoryIteration(iterationRow.id, 'failed');
    await transition(job.id, 'blocked', await firstLines(outcome.signalFile!) || 'Blocked (BLOCKED.md)');
    return false;
  }
  if (outcome.outcome === 'usage_limit' || outcome.outcome === 'ai_busy') {
    await db.finishFactoryIteration(iterationRow.id, 'failed');
    // "AI plan limit reached — resets at <time>" when the plan said when; the panel shows the time.
    const detail = outcome.outcome === 'ai_busy' ? busyStopText() : limitStopText(outcome.detail);
    await transition(job.id, 'blocked', detail);
    control.onUsageLimit?.(detail);
    return false;
  }
  if (outcome.outcome === 'budget') {
    await db.finishFactoryIteration(iterationRow.id, 'failed');
    await transition(job.id, 'blocked', outcome.detail ?? 'Build budget reached');
    return false;
  }
  if (outcome.outcome === 'timeout' || outcome.outcome === 'inactivity') {
    await db.finishFactoryIteration(iterationRow.id, 'timed_out');
    await transition(job.id, 'blocked', `CLI stalled: ${outcome.detail ?? outcome.outcome}`);
    return false;
  }
  if (outcome.outcome === 'killed') {
    await db.finishFactoryIteration(iterationRow.id, 'killed');
    return false; // pause/cancel already set the job status
  }
  if (outcome.outcome !== 'final') {
    await db.finishFactoryIteration(iterationRow.id, 'failed');
    await transition(job.id, 'failed', outcome.detail ?? `Clone run exited (${outcome.exitCode ?? 'n/a'}) without writing final.md`, { error: outcome.detail ?? null, finished_at: new Date().toISOString() });
    return false;
  }
  await db.finishFactoryIteration(iterationRow.id, 'succeeded', { report_path: path.join('qa', 'reports', 'final.md') });
  await forgetCloneSession(job);
  await setAsideEarlierChecks(job);
  return true;
}

/** The status line of a build finished with "Finish now". */
const NOTHING_TO_FIX = (score: number | null) => `Stopped at ${score == null ? 'this' : `${(score * 100).toFixed(1)}%`} match: nothing left to fix. The differences left are all marked "It's fine".`;

export const FINISHED_EARLY = 'Finished early by you — the build’s last checks didn’t run. Press Run check (free) to see how well it matches.';

/**
 * "Finish now": the build stops where it is and counts as finished. Runs once its session has
 * stopped (scheduler.finishNow). Everything built stays on the draft theme. Unless the build wrote
 * its own final report, a short one says it was finished early and which pages are built. A blocker
 * note from before is set aside (renamed, not deleted), or the build would count as unfinished.
 */
export async function finishBuildNow(jobId: string) {
  const job = await db.getFactoryJob(jobId);
  if (!job) return;
  const reports = path.join(job.workspace_path, 'qa', 'reports');
  const finalPath = path.join(reports, 'final.md');
  const stamp = new Date().toISOString();
  for (const blocker of cloneBlockerSignals(job)) {
    if (await fileExists(blocker)) await rename(blocker, blocker.replace(/\.md$/, `-before-finish-${stamp.replace(/[:.]/g, '-')}.md`)).catch(() => {});
  }
  if (!(await fileExists(finalPath))) {
    const { pages } = await pageProgress(job.workspace_path).catch(() => ({ pages: [] as Awaited<ReturnType<typeof pageProgress>>['pages'] }));
    const rows = pages.map((page) => `| ${page.name} | ${page.built >= page.planned ? 'built' : page.hasTemplate ? 'started' : 'not built'} | ${page.built}/${page.planned} |`);
    await mkdir(reports, { recursive: true });
    await writeFile(finalPath, [
      `# ${job.name} — finished early`,
      '',
      `**Status:** finished early by you on ${stamp.slice(0, 10)}. The build stopped before writing its own final report.`,
      '',
      `Everything built so far is on the draft theme "${job.dev_theme_name}", which is not published. Your current theme stays live until you publish.`,
      '',
      ...(rows.length ? ['## Pages', '', '| Page | State | Sections |', '|---|---|---|', ...rows, ''] : []),
      'The build’s own last checks did not all run. Press **Run check** (free) in the app to see how well the draft theme matches your website.',
      '',
    ].join('\n'));
  }
  await forgetCloneSession(job);
  await transition(job.id, 'converged', FINISHED_EARLY, { finished_at: stamp });
}

// --- Stage 1 with Manasites Cloud: the recipe one step at a time ----------------------------------
//
// The recipe never touches this computer's disk. For each step the Cloud hands out (after checking
// the pass and that this account owns the build) the prompt is piped into `claude -p` on stdin;
// the step ends when it writes its signal file (factory/steps/<id>.done), and the result goes back
// to the Cloud, which decides what comes next. Page steps run side by side (pageConcurrency). The
// Cloud keeps the step history, so Resume continues at the first unfinished step. After every step
// Claude Code's transcript for this workspace is deleted (the CLI also runs with
// --no-session-persistence); logs hold only the readable events, never the raw stream.
//
// Web (hosted) builds run the same loop against the local step service (step-service.ts): the
// same recipe and the same next/result rules, with the step history in factory/steps-build.json.
// Every step is its own short engine session; all of them spend from the build's one ledger, so the
// build's budget cap holds across steps.

/** True when this server talks to Manasites Cloud (MANASITES_CLOUD_URL) — the recipe then comes from
 *  there. Not tied to the edition: an internal build with a Cloud configured uses it too. */
export const recipeFromCloud = () => cloudRequired;

/**
 * True when web (hosted) builds run as step sessions in this process (the default). One long
 * /clone-theme session re-reads its whole history on every AI call, which made it the main cost of
 * a build. MANASITES_HOSTED_STEP_BUILDS=off goes back to that single session.
 */
export const hostedStepBuilds = () => config.hosted && !/^(off|0|false|no)$/i.test(envAny('MANASITES_HOSTED_STEP_BUILDS')?.trim() ?? '');

/**
 * True when web (hosted) fix rounds run in short steps (fix-steps.ts; the default). One long fix
 * session re-read the whole report and its own history on every AI call ($10 for one round of a
 * 10-page site). MANASITES_HOSTED_FIX_STEPS=off goes back to that single session.
 */
export const hostedFixSteps = () => config.hosted && !/^(off|0|false|no)$/i.test(envAny('MANASITES_HOSTED_FIX_STEPS')?.trim() ?? '');

/** Where a step build gets its steps: Manasites Cloud over HTTP, or the local step service. */
export interface StepSource { call: StepCall; local: boolean }

/**
 * The step source for this job's build, or null for one /clone-theme session. A web build that
 * already started (or finished) its first build stage as one session before step builds were
 * turned on stays on that session, so its work is not done again: it has no step build yet, but a
 * started run with a build log. A Rebuild clears both, so it runs in steps.
 */
export async function stepSource(job: FactoryJobRecord): Promise<StepSource | null> {
  if (recipeFromCloud()) return { call: (route, body) => cloudFetch(route, body), local: false };
  if (!hostedStepBuilds()) return null;
  const workspace = job.workspace_path;
  const singleSession = !(await fileExists(path.join(stepsDir(workspace), 'build.json')))
    && Boolean(job.started_at) && await fileExists(path.join(workspace, 'factory', 'logs', 'clone-0.log'));
  return singleSession ? null : { call: localStepService(job), local: true };
}

type PlanEntry = { id: string; kind: string; title: string; status: StepEntry['status']; page?: string };
interface NextAnswer { step?: CloudStep; wait?: boolean; done?: boolean; blocked?: string; code?: string; plan?: PlanEntry[]; recipeVersion?: string }

/** What to tell the person when the Cloud said no (or couldn't be reached). */
function cloudProblem(error: unknown): string {
  // No usable pass while a build runs (its text is about starting builds — this one stopped).
  if (error instanceof CloudPassError) {
    if (error.code === 'OFFLINE') return "Manasites can't reach its servers, so the build paused before its next step. Check your internet connection, then press Resume.";
    if (error.code === 'SIGNED_OUT') return 'Sign in to Manasites again, then press Resume — the build carries on where it stopped.';
    return error.message;
  }
  if (error instanceof CloudRequestError) {
    switch (error.code) {
      case 'ACCOUNT_INACTIVE': return 'Your Manasites plan is not active, so the build stopped before its next step. Renew it, then press Resume.';
      case 'SIGNED_OUT': case 'PASS_REQUIRED': case 'PASS_INVALID': return 'Sign in to Manasites again, then press Resume — the build carries on where it stopped.';
      case 'PASS_EXPIRED': case 'OFFLINE': return "Manasites can't reach its servers, so the build paused before its next step. Check your internet connection, then press Resume.";
      case 'RATE_LIMITED': return 'Manasites Cloud asked the app to slow down. Press Resume in a few minutes.';
      case 'STORE_BUSY': return `${error.message.replace(/\s*Try again when that build has finished\.?$/, '').trim()} Press Resume when that build has finished.`;
      case 'NOT_CONFIGURED': return 'Manasites Cloud is not configured for this copy of Manasites.';
      default: return `Manasites Cloud: ${error.message}`;
    }
  }
  return error instanceof Error ? error.message : 'Manasites Cloud could not be reached.';
}

/** Postgres hands back started_at as a Date, and String(Date) drops the milliseconds: the old
 *  `new Date(String(x))` never matched the ISO time saved in build.json, so on the web server every
 *  Resume and every restart started a new step build from step 1 (found 2026-11-29). */
const instant = (value: unknown) => (value instanceof Date ? value.getTime() : new Date(String(value)).getTime());
export const sameInstant = (a: unknown, b: unknown) => a != null && b != null && instant(a) === instant(b);

/** The page list from qa/state/inventory.json, in the compact shape POST /v1/builds/:id/pages takes. */
async function inventoryPages(workspace: string): Promise<Array<Record<string, unknown>> | null> {
  let raw: { pages?: unknown };
  try { raw = JSON.parse(await readFile(path.join(workspace, 'qa', 'state', 'inventory.json'), 'utf8')) as { pages?: unknown }; } catch { return null; }
  if (!Array.isArray(raw.pages)) return null;
  const str = (value: unknown, max: number) => (typeof value === 'string' && value.trim() ? value.trim().slice(0, max) : undefined);
  return raw.pages.filter((page): page is Record<string, unknown> => Boolean(page) && typeof page === 'object' && typeof (page as { route?: unknown }).route === 'string').slice(0, 200).map((page) => {
    const bands = Number(page.band_count ?? (Array.isArray(page.bands) ? page.bands.length : NaN));
    const model = page.model === 'opus' || page.model === 'sonnet' ? page.model : page.complexity === 'complex' ? 'opus' : page.complexity === 'simple' ? 'sonnet' : undefined;
    return {
      route: str(page.route, 200), name: str(page.name, 60), handle: str(page.shopify_handle ?? page.handle, 120),
      template: str(page.template ?? page.shopify_template, 120), file: str(page.react_file, 200),
      ...(Number.isInteger(bands) && bands > 0 ? { bands } : {}), ...(model ? { model } : {}), type: str(page.type, 20),
    };
  });
}

/** Creates the step build (Cloud or local) for this job's run and resets the local step state. */
async function createCloudBuild(job: FactoryJobRecord, startedAt: string, keepSteps = false, call: StepCall = cloudFetch): Promise<LocalBuild> {
  // Old signal files would end the new build's steps the moment they start.
  if (!keepSteps) await rm(stepsDir(job.workspace_path), { recursive: true, force: true }).catch(() => {});
  // A Rebuild lists the pages already built: their page steps check them instead of rewriting.
  let rebuiltRoutes: string[] = [];
  try {
    const already = JSON.parse(await readFile(path.join(job.workspace_path, 'qa', 'state', 'already-built.json'), 'utf8')) as { pages?: Array<{ route?: unknown }> };
    rebuiltRoutes = withinBudget((already.pages ?? []).map((page) => page.route).filter((route): route is string => typeof route === 'string' && route.length <= 200).slice(0, 200));
  } catch { /* not a rebuild */ }
  const created = await call<{ buildId: string; recipeVersion?: string; plan?: PlanEntry[] }>('/v1/builds', {
    name: job.name, prefix: job.prefix, storeHost: new URL(job.store_url).host, reactUrl: job.react_url,
    root: job.workspace_path, devThemeName: job.dev_theme_name, qaEngine: job.qa_engine, rebuiltRoutes,
    // This app beats while its build runs (POST /alive): the build holds its store only while it beats (D2).
    heartbeat: true,
    // Web builds: no AI check step after each page (cost plan C5); the free check runs after the build.
    ...(config.hosted ? { verifySteps: false } : {}),
  });
  const build: LocalBuild = { buildId: created.buildId, jobStartedAt: startedAt, createdAt: new Date().toISOString(), recipeVersion: created.recipeVersion ?? null, pagesHash: null };
  await writeLocalBuild(job.workspace_path, build);
  return build;
}

/** Uploads the inventory's pages whenever they changed since the last upload (chunked: the Cloud
 *  takes small bodies). The Cloud plans one build step and one check step per page. */
async function syncPages(job: FactoryJobRecord, build: LocalBuild, call: StepCall): Promise<LocalBuild> {
  const pages = await inventoryPages(job.workspace_path);
  if (!pages?.length) return build;
  const hash = createHash('sha256').update(JSON.stringify(pages)).digest('hex').slice(0, 32);
  if (hash === build.pagesHash) return build;
  const chunks: Array<Array<Record<string, unknown>>> = [[]];
  let size = 0;
  for (const page of pages) {
    const bytes = JSON.stringify(page).length + 1;
    if (size + bytes > 12_000 && chunks[chunks.length - 1].length) { chunks.push([]); size = 0; }
    chunks[chunks.length - 1].push(page);
    size += bytes;
  }
  for (const [index, chunk] of chunks.entries()) await call(`/v1/builds/${build.buildId}/pages`, { pages: chunk, replace: index === 0 });
  const next = { ...build, pagesHash: hash };
  await writeLocalBuild(job.workspace_path, next);
  return next;
}

/** Deletes Claude Code's transcripts for this job's workspace (never anything else). */
async function cleanTranscripts(job: FactoryJobRecord, sessionIds?: string[]) {
  await removeWorkspaceTranscripts(job.workspace_path, sessionIds ? { sessionIds } : {}).catch(() => []);
}

/** Step requests go through the Cloud's 16 kB JSON parser (measured after gzip is inflated), so
 *  everything this app sends to /v1/builds stays well under it: ~8 kB of lists per request. */
const STEP_BODY_BUDGET = 8 * 1024;

/** The results to deliver late with the next /next call: as many as fit the budget (at most 150). */
function unackedBatch(unacked: StepProgress['unacked']): StepProgress['unacked'] {
  const batch: StepProgress['unacked'] = [];
  let bytes = 0;
  for (const entry of unacked.slice(0, 150)) {
    bytes += Buffer.byteLength(JSON.stringify(entry)) + 1;
    if (bytes > STEP_BODY_BUDGET && batch.length) break;
    batch.push(entry);
  }
  return batch;
}

/** As many routes as fit the step-request budget (a Rebuild of a big site lists every built page). */
function withinBudget(routes: string[]): string[] {
  const kept: string[] = [];
  let bytes = 0;
  for (const route of routes) {
    bytes += Buffer.byteLength(JSON.stringify(route)) + 1;
    if (bytes > STEP_BODY_BUDGET) break;
    kept.push(route);
  }
  return kept;
}

/** Page build and page check steps: the Cloud retries them, then skips just that page. */
const isPageStep = (step: CloudStep) => step.kind === 'page' || step.kind === 'verify' || /^(page|verify):/.test(step.id);

const STEP_OUTCOME: Record<RunResult['outcome'], string> = {
  sentinel: 'done', final: 'done', blocked: 'blocked', aborted: 'aborted', exit: 'failed',
  timeout: 'timeout', inactivity: 'inactivity', killed: 'killed', usage_limit: 'usage_limit', spawn_error: 'spawn_error',
  // Still busy after its retries: a limit for the Cloud too, so the step keeps both of its tries.
  ai_busy: 'usage_limit',
  // Manasites Engine stopped at the build's budget cap: the Cloud knows it as a blocked step.
  budget: 'blocked',
};

/**
 * One running build per store (decision D2, 2026-12-14). While another computer on this account
 * builds the same store, the Cloud answers 409 STORE_BUSY: the build waits (no steps, no heartbeat)
 * and asks again every `retryMs`. While it builds, it tells the Cloud it is alive every
 * `heartbeatMs`; the Cloud frees the store 10 minutes after the last beat (app closed, PC asleep).
 * Tests shorten the times.
 */
export const STORE_WAIT = { retryMs: 60_000, heartbeatMs: 2 * 60_000 };
const storeBusy = (error: unknown): error is CloudRequestError => error instanceof CloudRequestError && error.code === 'STORE_BUSY';
/** The Cloud's first sentence: "Another computer (NAME) is building this store with your account." */
const storeHolderText = (error: CloudRequestError) => error.message.replace(/\s*Try again when that build has finished\.?$/, '').trim();
/** Like the local queue's STORE_WAIT_TEXT (scheduler.ts), with the other computer's name from the Cloud. */
export const storeWaitText = (error: CloudRequestError) => {
  const who = storeHolderText(error);
  return `Waiting — ${who.charAt(0).toLowerCase()}${who.slice(1)} This build starts by itself when that one ends.`;
};
/** Resolves after ms, or at once when the signal aborts (Pause, Stop, quit). */
const pauseFor = (ms: number, signal: AbortSignal) => new Promise<void>((resolve) => {
  if (signal.aborted) { resolve(); return; }
  const finish = () => { clearTimeout(timer); signal.removeEventListener('abort', finish); resolve(); };
  const timer = setTimeout(finish, ms);
  signal.addEventListener('abort', finish, { once: true });
});

/** Stage 1 in steps (Manasites Cloud, or the local step service of a web build). True when the step
 *  source says every step is finished. */
async function runStepBuild(job: FactoryJobRecord, settings: FactorySettings, control: DriveControl, source: StepSource): Promise<boolean> {
  const workspace = job.workspace_path;
  const call = source.call;
  // What to tell the person when the step source said no. Local steps never need sign-in or a network.
  const problem = (error: unknown) => (source.local ? `The build stopped before its next step: ${error instanceof Error ? error.message : 'unknown error'} Press Resume to try again.` : cloudProblem(error));
  const working = source.local ? 'Building your theme' : 'Building with Manasites Cloud';
  const startedAt = job.started_at ?? new Date().toISOString();
  // Resume after a blocker: the old BLOCKED.md / ABORTED.md must not end the new run at once.
  await clearSignalFiles(cloneBlockerSignals(job));
  // A build made before the app wrote the theme's config files: add them, and put them on its draft
  // theme now (its skeleton push is long done), or Shopify won't preview it (scaffolder.ts).
  const configAdded = await ensureThemeConfig(workspace, job.name).catch(() => []);
  if (configAdded.length && await fileExists(path.join(workspace, 'qa', 'state', 'theme.json'))) await uploadToDraft(job).catch(() => {});

  // Same run (Resume, a restart) → the same Cloud build, continuing at its first unfinished step.
  // A Rebuild resets started_at → a new build.
  let found: LocalBuild | null = null;
  while (!found) {
    try {
      const existing = await readLocalBuild(workspace);
      found = existing && sameInstant(existing.jobStartedAt, startedAt) ? existing : await createCloudBuild(job, startedAt, false, call);
    } catch (error) {
      if (control.signal.aborted) return false; // stopped meanwhile: the stop set the status
      // Another computer builds this store (D2): wait, then ask again. Pause or Stop ends the wait.
      if (storeBusy(error)) {
        await transition(job.id, 'cloning', storeWaitText(error), { started_at: startedAt });
        await pauseFor(STORE_WAIT.retryMs, control.signal);
        if (control.signal.aborted) return false;
        continue;
      }
      await transition(job.id, 'blocked', problem(error), { started_at: startedAt });
      return false;
    }
  }
  let build: LocalBuild = found;
  // Stopped while the Cloud build was being looked up / created: keep the status the stop set, but
  // remember the run's start so Resume continues this Cloud build instead of creating another.
  if (control.signal.aborted) { if (!job.started_at) await db.updateFactoryJob(job.id, { started_at: startedAt }); return false; }

  const session = randomUUID();
  const saved = await readStepProgress(workspace);
  // A step left "running" by a crash has no known end: its time is dropped, never guessed.
  const progress: StepProgress = saved?.buildId === build.buildId ? { ...saved, steps: dropOpenStepTimes(Array.isArray(saved.steps) ? saved.steps : []), unacked: saved.unacked ?? [] } : { buildId: build.buildId, recipeVersion: build.recipeVersion, updatedAt: '', state: 'running', detail: null, steps: [], unacked: [] };
  progress.state = 'running';
  progress.detail = null;
  const running = new Map<string, { step: CloudStep; handle: RunHandle; ended: Promise<{ id: string; result: RunResult }> }>();
  // Builds from the local recipe (web builds, desktop step builds) run at most 3 steps side by side:
  // the server runs a few builds at once. The setting picks 1 to 3 (web default 3, desktop 2).
  // Desktop (2026-12-15): the build's own speed from its card (build-speed.ts), read again before
  // the loop fills free slots, so a change applies at the next free slot without a pause; one page
  // fewer for 10 minutes while the AI engine is busy.
  const cap = source.local ? 3 : 4;
  const slotLimit = async () => {
    const own = config.hosted ? null : await readBuildSpeed(workspace);
    const chosen = Math.min(cap, Math.max(1, own ?? settings.pageConcurrency ?? 2));
    return config.hosted ? chosen : effectiveSpeed(chosen, job.id);
  };
  let limit = await slotLimit();
  let ranSteps = 0;
  let recreated = false;
  let notedMemory = false;
  // D2: the Cloud said another computer builds this store (set by /next; the loop then waits).
  let busy: CloudRequestError | null = null;
  // D2: this build holds its store (a /next went through): beat every heartbeatMs until it ends.
  let holdsStore = false;
  const beat = (release = false) => call(`/v1/builds/${build.buildId}/alive`, release ? { release: true } : {}).then(() => {}, () => {});
  const beater = source.local ? null : setInterval(() => { if (holdsStore && !control.signal.aborted) void beat(); }, STORE_WAIT.heartbeatMs);
  beater?.unref?.();

  const save = async (plan?: PlanEntry[]) => {
    // The times (build map) live only here: the Cloud's plan has none, so they carry over by step id.
    const previous = progress.steps;
    if (plan) progress.steps = plan.map((entry) => ({ id: entry.id, kind: entry.kind, title: entry.title, status: entry.status, ...(entry.page ? { page: entry.page } : {}) }));
    progress.steps = progress.steps.map((entry) => (running.has(entry.id) ? { ...entry, status: 'running' as const } : entry.status === 'running' ? { ...entry, status: 'pending' as const } : entry));
    progress.steps = stampSteps(progress.steps, previous, new Set(running.keys()), Date.now());
    progress.updatedAt = new Date().toISOString();
    await writeStepProgress(workspace, progress).catch(() => {});
  };
  const describe = () => {
    const titles = [...running.values()].map((entry) => entry.step.title);
    const done = progress.steps.filter((entry) => entry.status === 'done').length;
    const where = progress.steps.length ? ` (${done} of ${progress.steps.length} steps done)` : '';
    return titles.length ? `${titles.slice(0, 2).join(' · ')}${titles.length > 2 ? ` +${titles.length - 2} more` : ''}${where}` : `${working}${where}`;
  };
  // usage: the AI tokens the step used on the person's own AI account (the owner's Builds & usage page).
  const report = async (stepId: string, outcome: string, detail?: string, later = false, usage?: SessionUsage) => {
    try {
      if (later) throw new Error('deliver later');
      const answer = await call<{ plan?: PlanEntry[] }>(`/v1/builds/${build.buildId}/result`, { stepId, outcome, session, ...(detail ? { detail: detail.slice(0, 400) } : {}), ...(usage ? { usage } : {}) });
      await save(answer.plan);
    } catch {
      // Delivered with the next request instead (the Cloud would otherwise hand this step out again).
      // Meanwhile the local list shows how it ended (and a lost Cloud build can carry it over).
      progress.unacked.push({ id: stepId, outcome, ...(detail ? { detail: detail.slice(0, 200) } : {}), ...(usage ? { usage } : {}) });
      progress.steps = progress.steps.map((entry) => (entry.id !== stepId ? entry : { ...entry, status: outcome === 'done' ? 'done' : outcome === 'killed' ? 'pending' : 'failed' }));
      await save();
    }
  };
  const facts = async () => {
    const [blocked, aborted] = await Promise.all(cloneBlockerSignals(job).map((file) => firstLines(file, 3)));
    const present = async (...parts: string[]) => fileExists(path.join(workspace, ...parts));
    return {
      blocked: blocked || null, aborted: aborted || null,
      files: { inventory: await present('qa', 'state', 'inventory.json'), handles: await present('qa', 'state', 'handles.json'), images: await present('qa', 'state', 'images.json'), theme: await present('qa', 'state', 'theme.json'), bootstrap: await present('qa', 'state', 'bootstrap.json'), final: await present('qa', 'reports', 'final.md') },
    };
  };
  // A step handed out but never started (the build was stopped while the Cloud answered): its
  // "killed" goes with the next request, so the Cloud closes it.
  const notedCaps = new Set<string>();
  const notStarted = (step: CloudStep) => { progress.unacked.push({ id: step.id, outcome: 'killed', detail: 'stopped before it started' }); };
  const start = async (step: CloudStep) => {
    const signal = stepSignalPath(workspace, step.signal);
    if (signal) await clearSignalFiles([signal]);
    if (control.signal.aborted) { notStarted(step); return; }
    const model = effectiveModel(step.model, settings.cloneModel);
    // The user's model setting caps every step; say so once (per model it lowered) in the activity.
    const capNote = notedCaps.has(String(step.model)) || config.hosted ? null : modelCapNote(step.model, settings.cloneModel, step.kind === 'page' && step.model === 'opus' ? 'complex pages' : 'some steps');
    if (capNote) { notedCaps.add(String(step.model)); await noteActivity(workspace, capNote); }
    // Budget from the estimate (phase 3): a page step may use at most 3 × its own estimate (at least $1).
    const capUsd = config.hosted ? await pageStepCap(job, step).catch(() => null) : null;
    const launch = () => spawnStep(job, step, model, settings.secretScrub, { inactivityMs: min(settings.inactivityTimeoutMin), wallClockMs: min(settings.cloneTimeoutMin) }, capUsd);
    // "AI busy" (429 / 529): the step waits 1, 2, then 4 minutes and runs again in its place; the
    // Cloud still sees it running. A stop during the wait ends it as stopped.
    let current = launch();
    const quit = new AbortController();
    const handle: RunHandle = {
      get result() { return current.result; },
      get logPath() { return current.logPath; },
      kill: (reason) => { quit.abort(); return current.kill(reason); },
      sessionId: () => current.sessionId(),
    };
    const ended = (async () => {
      let result = await current.result;
      for (let attempt = 1; result.outcome === 'ai_busy' && attempt <= BUSY_RETRIES; attempt++) {
        const wait = busyWaitMs(attempt);
        await noteActivity(workspace, `The AI engine is busy: “${step.title}” tries again in ${Math.round(wait / 60_000)} min (try ${attempt + 1} of ${BUSY_RETRIES + 1}).`);
        const stopWait = AbortSignal.any([control.signal, quit.signal]);
        await pauseFor(wait, stopWait);
        if (stopWait.aborted) return { id: step.id, result: { ...result, outcome: 'killed' as const } };
        current = launch();
        result = await current.result;
      }
      return { id: step.id, result };
    })();
    running.set(step.id, { step, handle, ended });
    if (!config.hosted) holdPcSlot(job.id, step.id);
    ranSteps += 1;
    await save();
    // Stopped during those awaits: the kill hook already ran — stop this one too, and leave the
    // status the stop set (paused / canceled / queued on quit) alone.
    if (control.signal.aborted) { void handle.kill('killed'); return; }
    await transition(job.id, 'cloning', describe());
  };

  if (control.signal.aborted) await db.updateFactoryJob(job.id, { started_at: startedAt });
  else await transition(job.id, 'cloning', working, { started_at: startedAt });
  const iterationRow = await recordIteration(job, 0, 'clone', path.join('factory', 'logs', 'clone-0.log'));
  const killAll = (reason?: string) => Promise.all([...running.values()].map((entry) => entry.handle.kill(reason))).then(() => {});
  control.registerKill(killAll);
  // Belt and braces: every stop aborts the signal, so steps that start after the kill hook ran
  // (or between two of its calls) are stopped too.
  const onAbort = () => { void killAll('killed'); };
  control.signal.addEventListener('abort', onAbort);

  let stop: { status: 'blocked' | 'aborted' | 'failed'; detail: string; iteration: 'failed' | 'timed_out'; usageLimit?: boolean } | null = null;
  let done = false;
  try {
    for (;;) {
      // 1. Fill the free slots — never while stopping, and never past a step that must run alone.
      let answer: NextAnswer | null = null;
      limit = await slotLimit();
      // G4 + G5 (desktop): the computer's limits over all builds (pc-slots.ts) come before the
      // build's own speed: the most sessions at once, 20 s between starts, enough free memory.
      let pcWait: PcWait | null = null;
      while (!stop && !control.signal.aborted && running.size < limit) {
        pcWait = config.hosted ? null : pcGate();
        if (pcWait) {
          if (pcWait.reason === 'memory' && running.size && !notedMemory) { notedMemory = true; await noteActivity(workspace, `${pcWait.text.replace(/^Waiting for memory: /, 'Memory is low: ')} Pages already running carry on.`); }
          break;
        }
        try {
          build = await syncPages(job, build, call);
          const finished = unackedBatch(progress.unacked);
          answer = await call<NextAnswer>(`/v1/builds/${build.buildId}/next`, { session, running: [...running.keys()], finished, facts: await facts(), heartbeat: true });
          progress.unacked = progress.unacked.slice(finished.length);
          holdsStore = true;
        } catch (error) {
          if (control.signal.aborted) break; // stopped meanwhile: not a Cloud problem
          // Another computer builds this store now (e.g. it started while this app was closed): no
          // new steps; the loop waits once the steps still running here have ended (D2).
          if (storeBusy(error)) { busy = error; holdsStore = false; break; }
          // The Cloud lost this build (e.g. its data was reset): start a new one once, carrying over
          // what is already done here (delivered or not) so those steps don't run again.
          if (error instanceof CloudRequestError && error.status === 404 && !recreated && running.size === 0) {
            recreated = true;
            try {
              build = await createCloudBuild(job, startedAt, true, call);
              progress.buildId = build.buildId;
              const doneIds = new Set([...progress.steps.filter((entry) => entry.status === 'done').map((entry) => entry.id), ...progress.unacked.filter((entry) => entry.outcome === 'done').map((entry) => entry.id)]);
              progress.unacked = [...doneIds].map((id) => ({ id, outcome: 'done' }));
              continue;
            } catch (retryError) { stop = { status: 'blocked', detail: problem(retryError), iteration: 'failed' }; break; }
          }
          stop = { status: 'blocked', detail: problem(error), iteration: 'failed' };
          break;
        }
        progress.recipeVersion = answer.recipeVersion ?? progress.recipeVersion;
        await save(answer.plan);
        if (answer.step) {
          if (control.signal.aborted) { notStarted(answer.step); await save(); break; }
          await start(answer.step);
          if (!answer.step.parallelGroup) break;
          continue;
        }
        if (answer.blocked && running.size === 0) stop = { status: answer.code === 'ABORTED' ? 'aborted' : 'blocked', detail: answer.blocked, iteration: 'failed' };
        break; // wait / done / blocked
      }

      if (busy) {
        const waiting = busy;
        busy = null;
        // Nothing runs here: wait, then ask again (Pause or Stop ends the wait). Steps still running
        // here end first; the next /next asks again.
        if (running.size === 0 && !stop) {
          await save();
          await transition(job.id, 'cloning', storeWaitText(waiting));
          await pauseFor(STORE_WAIT.retryMs, control.signal);
          continue;
        }
      }

      if (pcWait && running.size === 0 && !stop && !control.signal.aborted) {
        // Nothing of this build runs, and the computer is full (other builds) or short of memory:
        // wait until a session ends anywhere, or a short while, then ask again.
        await save();
        if (pcWait.text) await transition(job.id, 'cloning', pcWait.text);
        const wake = pcWake(pcWait.waitMs);
        await Promise.race([wake.promise, pauseFor(pcWait.waitMs, control.signal)]);
        wake.cancel();
        continue;
      }

      if (running.size === 0) {
        if (!stop && !control.signal.aborted) {
          if (answer?.done) done = true;
          else stop = { status: 'blocked', detail: answer?.blocked ?? `${source.local ? 'The build' : 'Manasites Cloud'} had no step to run. Press Resume to try again.`, iteration: 'failed' };
        }
        break;
      }

      // 2. Wait for a running step to end, report it, then go round again. A faster speed (or the end
      // of a busy slow-down) wakes the loop at once, so it can start more pages (desktop).
      const speedUp = config.hosted ? null : speedWake(job.id);
      // A free start on the computer (the 20 s gap passed, memory came back, another build's session
      // ended) also wakes it, when this build waits for one.
      const pcFree = pcWait && running.size < limit ? pcWake(pcWait.waitMs) : null;
      const first = await Promise.race([...[...running.values()].map((entry) => entry.ended), ...(speedUp ? [speedUp.promise.then(() => null)] : []), ...(pcFree ? [pcFree.promise.then(() => null)] : [])]);
      speedUp?.cancel();
      pcFree?.cancel();
      if (!first) continue;
      const ended = first;
      const entry = running.get(ended.id)!;
      running.delete(ended.id);
      releasePcSlot(job.id, ended.id);
      // Transcripts: just this session's while other steps still run in the same folder.
      const sessionId = entry.handle.sessionId();
      await cleanTranscripts(job, running.size ? (sessionId ? [sessionId] : []) : undefined);
      const { result } = ended;
      let outcome = STEP_OUTCOME[result.outcome] ?? 'failed';
      let detail = result.outcome === 'blocked' || result.outcome === 'aborted'
        ? await firstLines(result.signalFile!, 3)
        : result.detail ?? (outcome === 'failed' ? `ended (exit ${result.exitCode ?? 'n/a'}) without writing ${entry.step.signal}` : undefined);
      if (result.outcome === 'timeout' || result.outcome === 'inactivity') {
        // Make sure the stalled session is gone before anything runs in its place.
        await entry.handle.kill(result.outcome);
        // A page (or its check) that ran out of time is one failed try: the Cloud hands it out again
        // and, after its tries, skips just that page — the other pages carry on. Core steps (and the
        // final one) can't be skipped, so for them it still stops the build.
        if (isPageStep(entry.step)) { outcome = 'failed'; detail = `ran out of time: ${result.detail ?? result.outcome}`; }
      }
      // Stopped (pause, cancel, quit): no network on the way out — the result goes with the next run's
      // first request instead.
      await report(entry.step.id, outcome, detail, control.signal.aborted, result.usage);
      if (config.hosted) {
        // The cost estimate (estimate-flow.ts): each step's AI cost feeds "used / to go"; once the plan
        // is ready the estimate is made again, and (budget from the estimate on) a plan above the first
        // "at most" stops the build once with one question.
        await noteStepCost(workspace, entry.step, result.usage?.costUsd);
        if (outcome === 'done' && entry.step.kind === 'inventory' && !control.signal.aborted && !stop) {
          // Never stops a build by failing: a hold that can't be read only means "markup unknown".
          const markup = await holdFor(job.id).then((hold) => hold?.markup ?? 0, () => 0);
          const question = await afterPlanning(job, markup).catch(() => null);
          if (question) stop = { status: 'blocked', detail: question, iteration: 'failed' };
        }
      }
      if (outcome === 'done' || outcome === 'failed') { if (running.size && !control.signal.aborted && !stop) await transition(job.id, 'cloning', describe()); continue; }
      if (outcome === 'killed' || stop) continue; // paused/cancelled, or already stopping: let the rest end
      // Anything else stops the build once the steps still running have ended (no new ones start).
      if (result.outcome === 'aborted') stop = { status: 'aborted', detail: detail || 'Identity mismatch (ABORTED.md)', iteration: 'failed' };
      else if (result.outcome === 'blocked') stop = { status: 'blocked', detail: detail || 'Blocked (BLOCKED.md)', iteration: 'failed' };
      else if (result.outcome === 'usage_limit') stop = { status: 'blocked', detail: limitStopText(result.detail), iteration: 'failed', usageLimit: true };
      else if (result.outcome === 'ai_busy') stop = { status: 'blocked', detail: busyStopText(), iteration: 'failed', usageLimit: true };
      else if (result.outcome === 'budget') stop = { status: 'blocked', detail: result.detail ?? 'Build budget reached', iteration: 'failed' };
      else if (result.outcome === 'spawn_error') stop = { status: 'failed', detail: result.detail ?? 'Could not launch the Claude CLI — check the path in Settings.', iteration: 'failed' };
      else stop = { status: 'blocked', detail: `CLI stalled: ${result.detail ?? result.outcome}`, iteration: 'timed_out' };
    }
  } catch (error) {
    // Something unexpected (e.g. the Cloud sent a step this app can't run): end like any other
    // stop — steps killed, step list saved, status set — instead of leaving "running" behind.
    stop = { status: 'failed', detail: error instanceof Error ? error.message : 'Unexpected error while building', iteration: 'failed' };
  } finally {
    control.signal.removeEventListener('abort', onAbort);
    if (beater) clearInterval(beater);
    // Stopped, paused or blocked: free the store for the account's other computers now, not 10
    // minutes later. Not awaited: a quitting app must not wait for the network.
    if (beater && holdsStore && !done) void beat(true);
    // Never leave a step running behind an unexpected error.
    if (running.size) {
      await killAll('killed');
      await Promise.allSettled([...running.values()].map((entry) => entry.ended));
      running.clear();
    }
    releasePcSlot(job.id);
    control.registerKill(null);
    await cleanTranscripts(job);
  }

  progress.state = done ? 'done' : control.signal.aborted ? 'stopped' : 'blocked';
  progress.detail = stop?.detail ?? null;
  await save();
  if (control.signal.aborted) { await db.finishFactoryIteration(iterationRow.id, 'killed'); return false; } // pause/cancel set the status
  if (done) {
    await db.finishFactoryIteration(iterationRow.id, 'succeeded', { report_path: path.join('qa', 'reports', 'final.md') });
    // A run that built something replaces the theme the earlier checks compared against.
    if (ranSteps > 0) await setAsideEarlierChecks(job);
    return true;
  }
  const reason = stop ?? { status: 'blocked' as const, detail: 'The build stopped.', iteration: 'failed' as const };
  await db.finishFactoryIteration(iterationRow.id, reason.iteration);
  await transition(job.id, reason.status, reason.detail, reason.status === 'blocked' ? {} : { error: reason.status === 'failed' ? reason.detail : null, finished_at: new Date().toISOString() });
  if (reason.usageLimit) control.onUsageLimit?.(reason.detail);
  return false;
}

/** A fix round's prompt from Manasites Cloud (never written to disk). */
export async function fixPromptFromCloud(job: FactoryJobRecord, iteration: number, summaryPath: string, issueCount: number, regressed: boolean): Promise<{ prompt: string; model: string; signal: string }> {
  const ask = (build: LocalBuild) => cloudFetch<{ prompt: string; model: string; signal: string }>(`/v1/builds/${build.buildId}/fix`, {
    iter: iteration, summary: { reportPath: summaryPath.replace(/\\/g, '/'), issueCount, regressed },
  });
  const startedAt = job.started_at ?? new Date().toISOString();
  const build = (await readLocalBuild(job.workspace_path)) ?? await createCloudBuild(job, startedAt, true);
  try { return await ask(build); } catch (error) {
    if (error instanceof CloudRequestError && error.status === 404) return ask(await createCloudBuild(job, startedAt, true));
    throw error;
  }
}

/**
 * One QA pass. With Manasites Cloud this PC only captures the evidence and the Cloud scores it (the
 * scoring scripts don't ship); without it, the local scripts in qa/factory do everything. Same
 * result and the same report files either way. A Cloud capture that got nothing throws
 * QaCaptureError ("QA capture failed — …"), which the loop turns into a blocked check, never a 0%.
 */
export const checkAgainstSite = (job: FactoryJobRecord, iteration: number, settings: FactorySettings, signal?: AbortSignal) =>
  (cloudRequired ? runQaViaCloud : runQa)(job, iteration, settings, signal);

/**
 * The check rounds one run does: from the round after the last finished check (`start`) to `last`.
 * A plain run (Resume) of a build that used all its rounds gets `extra` more (`maxRounds`), and its
 * last round moves with them. Before 2026-12-10 the last round stayed at the old limit, so the run
 * did no round, ended still marked "Building your theme" and blocked deploys (build "Omari`").
 */
export function checkRounds(maxIterations: number, lastDone: number, mode: RunMode | undefined, extra: number) {
  const start = lastDone + 1;
  // Counted from the last finished check: hand-started checks can go past the build's rounds.
  const maxRounds = !mode && start > maxIterations ? Math.max(maxIterations, lastDone) + Math.max(1, extra) : maxIterations;
  const last = mode?.kind === 'check' ? start : mode?.kind === 'fix' ? start + mode.rounds : maxRounds;
  return { start, last, maxRounds };
}

async function runConvergenceLoop(job: FactoryJobRecord, settings: FactorySettings, control: DriveControl) {
  const history = [...job.score_history];
  let regressionStreak = 0;
  // Keep-BEST: track the best-scoring iteration across the loop (seeded from persisted
  // history so resumed jobs keep their earlier best) — restored on a non-converged stop.
  let best: { iteration: number; score: number } | null = null;
  for (const entry of history) if (!best || entry.score > best.score) best = { iteration: entry.iter, score: entry.score };

  const lastDone = await lastCompletedQaIteration(job);
  const mode = control.mode;
  const rounds = checkRounds(job.max_iterations, lastDone, mode, settings.defaultMaxIterations);
  const startIteration = rounds.start;
  // The pass that ends the run: one check → that check; N fix rounds → the check after the Nth fix.
  let limit = rounds.last;
  let fixesDone = 0;
  const fixLabel = (iteration: number) => mode?.kind === 'fix' ? `Fix round ${++fixesDone} of ${mode.rounds}` : `Iteration ${iteration}/${job.max_iterations}`;
  // Fix rounds right after a check: the theme hasn't changed since, so fix from that report
  // instead of paying for (well, waiting on) the same check again.
  if (mode?.kind === 'fix' && lastDone > 0 && job.last_score != null) {
    const summaryPath = path.join('qa', 'reports', 'factory', `qa-summary-${lastDone}.md`);
    const checkedAt = await stat(path.join(job.workspace_path, summaryPath)).then((info) => info.mtimeMs, () => 0);
    if (checkedAt && (await newestThemeChange(job)) <= checkedAt) {
      const lastRow = (await db.listFactoryIterations(job.id)).filter((row) => row.kind === 'qa' && row.iteration === lastDone).at(-1);
      let issues = Number((lastRow?.breakdown as { issues?: number } | null)?.issues ?? 0);
      // The customer may have marked differences "It's fine" since that check: write its summary
      // again without them, so the fixer never pays to "fix" them (local scoring; the Cloud's
      // summary is filtered on its side).
      if (!cloudRequired) {
        const fresh = await summarizeCheck(job, lastDone, settings).catch(() => null);
        if (fresh) issues = fresh.issueCount;
        if (fresh && issues === 0) {
          await transition(job.id, 'checked', NOTHING_TO_FIX(job.last_score), { finished_at: new Date().toISOString() });
          return;
        }
      }
      if (!(await runFixSession(job, lastDone, summaryPath, issues, false, settings, control, fixLabel(lastDone)))) return;
      limit = startIteration + mode.rounds - 1;
    }
  }
  // A Resume of a build that used all its rounds gets more of them (checkRounds), so it runs at
  // least one more check instead of skipping the loop.
  if (rounds.maxRounds !== job.max_iterations) {
    await db.updateFactoryJob(job.id, { max_iterations: rounds.maxRounds });
    job = { ...job, max_iterations: rounds.maxRounds };
  }

  for (let iteration = startIteration; iteration <= limit; iteration++) {
    if (control.signal.aborted) return;

    // a) QA pass
    await transition(job.id, 'qa_running', mode ? 'Checking against your website' : `Iteration ${iteration}/${job.max_iterations} — running QA comparison`, { iteration });
    const qaRow = await recordIteration(job, iteration, 'qa', path.join('factory', 'logs', `qa-${iteration}.log`));
    let qa;
    try {
      const qaStarted = Date.now();
      try { qa = await checkAgainstSite(job, iteration, settings, control.signal); }
      finally { void recordStage({ kind: `check ${iteration}`, jobId: job.id, jobName: job.name, durationMs: Date.now() - qaStarted, score: qa?.score ?? null, ok: qa != null }).catch(() => {}); }
    } catch (error) {
      // A Cloud check that captured nothing still wrote its (capture-failed) summary: link it.
      await db.finishFactoryIteration(qaRow.id, 'failed', error instanceof QaCaptureError ? { report_path: error.summaryPath } : undefined);
      if (control.signal.aborted) return; // user paused/canceled mid-QA — don't overwrite their status
      await transition(job.id, 'blocked', `QA failed: ${error instanceof Error ? error.message : 'unknown error'}`);
      return;
    }
    // QA can run for minutes; a cancel/pause during it must not be overwritten by the
    // transitions below (which would resurrect a canceled job or spawn a new fix CLI).
    if (control.signal.aborted) { await db.finishFactoryIteration(qaRow.id, 'killed'); return; }

    const previousScore = history.at(-1)?.score ?? null;
    const regressed = previousScore != null && qa.score < previousScore - 0.02;
    regressionStreak = regressed ? regressionStreak + 1 : 0;
    history.push({ iter: iteration, score: qa.score, at: new Date().toISOString() });
    await db.finishFactoryIteration(qaRow.id, regressed ? 'regressed' : 'succeeded', { score: qa.score, breakdown: qa.breakdown, report_path: qa.summaryPath });
    const scored = await db.updateFactoryJob(job.id, { last_score: qa.score, score_history: history });
    if (scored) await db.syncCloneProjectFromJob(scored).catch(() => {}); // mirror the fresh score immediately
    // What the fix round before this check changed and cost (fix-rounds.jsonl), before old reports are pruned.
    if (iteration > 1) await recordRoundResult(job, iteration - 1, iteration, previousScore, qa.score).catch(() => null);

    const qaLogPath = path.join(job.workspace_path, 'factory', 'logs', `qa-${iteration}.log`);

    // Keep-BEST bookkeeping: record every improvement. best_iteration/best_score are
    // nullable columns added alongside this feature — a missing column (older DB) must
    // never break the loop, hence the try/catch.
    if (!best || qa.score > best.score) {
      best = { iteration, score: qa.score };
      // Cast via unknown so this compiles whether or not the record type has the new fields yet.
      try { await db.updateFactoryJob(job.id, { best_iteration: iteration, best_score: qa.score } as unknown as Partial<FactoryJobRecord>); } catch { /* column may not exist yet */ }
    }

    // Bound disk growth: drop artifacts for iterations older than the keep window
    // (preserving the best iteration's theme snapshot for a potential restore).
    await pruneIterationArtifacts(job, settings.keepIterations, iteration, best?.iteration ?? null);

    // b) Exit conditions
    if (qa.score >= job.score_threshold) {
      const swap = await autoswapSuffix(job, mode);
      await transition(job.id, 'converged', `Converged at ${(qa.score * 100).toFixed(1)}% after ${iteration} iteration(s)${swap}`, { finished_at: new Date().toISOString() });
      return;
    }
    if (regressionStreak >= 2) {
      const restoreNote = await maybeRestoreBest(job, best, qa.score, iteration, qaLogPath, control.signal);
      if (control.signal.aborted) return; // stopped during the restore: keep the user's status
      await transition(job.id, 'exhausted', `Stopped: two consecutive score regressions (now ${(qa.score * 100).toFixed(1)}%) — manual review needed. Report: ${qa.summaryPath}${restoreNote}`, { finished_at: new Date().toISOString() });
      return;
    }
    if (settings.earlyStopOnNoProgress && history.length >= 3) {
      const [a, b, c] = history.slice(-3).map((entry) => entry.score);
      if (Math.abs(c - b) < settings.noProgressEpsilon && Math.abs(b - a) < settings.noProgressEpsilon) {
        const restoreNote = await maybeRestoreBest(job, best, qa.score, iteration, qaLogPath, control.signal);
        if (control.signal.aborted) return; // stopped during the restore: keep the user's status
        await transition(job.id, 'exhausted', `Stopped: score stalled at ${(qa.score * 100).toFixed(1)}% for two iterations. Report: ${qa.summaryPath}${restoreNote}`, { finished_at: new Date().toISOString() });
        return;
      }
    }
    if (mode && iteration === limit) {
      // A hand-started check / fix run ends here, resting with the fresh score.
      await transition(job.id, 'checked', `${mode.kind === 'check' ? 'Checked' : `Checked after ${mode.rounds} fix round${mode.rounds === 1 ? '' : 's'}`} — ${(qa.score * 100).toFixed(1)}% match, ${qa.issueCount} difference${qa.issueCount === 1 ? '' : 's'} left`, { finished_at: new Date().toISOString() });
      return;
    }
    if (iteration === job.max_iterations) {
      const restoreNote = await maybeRestoreBest(job, best, qa.score, iteration, qaLogPath, control.signal);
      if (control.signal.aborted) return; // stopped during the restore: keep the user's status
      await transition(job.id, 'exhausted', `Iterations exhausted at ${(qa.score * 100).toFixed(1)}% (< ${(job.score_threshold * 100).toFixed(0)}%). Report: ${qa.summaryPath}${restoreNote}`, { finished_at: new Date().toISOString() });
      return;
    }

    // c) Fix session (then the next pass re-checks). Nothing left to fix (every difference left is
    //    marked "It's fine"): a fix round would only cost money, so the run ends here.
    if (qa.issueCount === 0) {
      await transition(job.id, mode ? 'checked' : 'exhausted', NOTHING_TO_FIX(qa.score), { finished_at: new Date().toISOString() });
      return;
    }
    // Stop rules of the automatic loop (web builds; cost plan C4): no round that cannot reach the goal,
    // none after a flat round that already used Opus, none at more than $3 per point far from the goal.
    if (!mode && hostedFixSteps()) {
      const listed = await checkIssues(job, iteration).catch(() => null);
      const why = listed ? await roundStopReason(job, iteration, qa.score, qa.subscores, job.score_threshold, listed, settings.scoreWeights).catch(() => null) : null;
      if (why) {
        const restoreNote = await maybeRestoreBest(job, best, qa.score, iteration, qaLogPath, control.signal);
        if (control.signal.aborted) return; // stopped during the restore: keep the user's status
        await transition(job.id, 'exhausted', `${why}${restoreNote}`, { finished_at: new Date().toISOString() });
        return;
      }
    }
    if (!(await runFixSession(job, iteration, qa.summaryPath, qa.issueCount, regressed, settings, control, fixLabel(iteration)))) return;
  }
}

/** One fix session for `iteration`'s check report. Returns false when the run must stop. */
async function runFixSession(job: FactoryJobRecord, iteration: number, summaryPath: string, issueCount: number, regressed: boolean, settings: FactorySettings, control: DriveControl, label: string): Promise<boolean> {
  const qaLogPath = path.join(job.workspace_path, 'factory', 'logs', `qa-${iteration}.log`);
  // Snapshot the scored dev-theme state BEFORE the fix session mutates it, so a later
  // keep-BEST restore can bring this exact state back. Non-fatal on failure (logged).
  await runSnapshot(job, 'save', iteration, qaLogPath, control.signal);
  // The snapshot can take minutes: a pause/cancel meanwhile set the status — keep it.
  if (control.signal.aborted) return false;
  // Web builds: the round in short steps (null = this build can't, so one session as before).
  if (hostedFixSteps() && !recipeFromCloud()) {
    const stepped = await runFixSteps(job, iteration, regressed, settings, control, label);
    if (stepped !== null) return stepped;
  }
  await transition(job.id, 'fixing', `${label} — fixing ${issueCount} issue(s)`);
  // Manasites Cloud builds get the fix prompt from the Cloud, on stdin; others render the local template.
  let cloudFix: { prompt: string; model: string } | null = null;
  if (recipeFromCloud()) {
    try { cloudFix = await fixPromptFromCloud(job, iteration, summaryPath, issueCount, regressed); }
    catch (error) {
      if (control.signal.aborted) return false;
      await transition(job.id, 'blocked', cloudProblem(error));
      return false;
    }
    if (control.signal.aborted) return false;
  } else {
    await renderFixPrompt(job, iteration, summaryPath, regressed);
  }
  // Clear a prior run's sentinel so this fix session isn't instantly re-settled by it.
  await clearSignalFiles([path.join(job.workspace_path, 'qa', 'reports', `fix-complete-${iteration}.md`)]);
  const fixRow = await recordIteration(job, iteration, 'fix', path.join('factory', 'logs', `fix-${iteration}.log`));
  const fixCap = settings.fixModel ?? settings.cloneModel;
  const fixModel = cloudFix ? effectiveModel(cloudFix.model, fixCap) : fixCap;
  const capNote = cloudFix && !config.hosted ? modelCapNote(cloudFix.model, fixCap, 'fix rounds') : null;
  if (capNote) await noteActivity(job.workspace_path, capNote, `fix-${iteration}`);
  const singleStarted = Date.now();
  await appendFixRecord(job, { v: 1, type: 'round', at: new Date().toISOString(), jobId: job.id, jobName: job.name, iteration, mode: 'single', issues: issueCount });
  const outcome = await awaitRun(spawnFix(job, iteration, settings.secretScrub, { inactivityMs: min(settings.inactivityTimeoutMin), wallClockMs: min(settings.fixTimeoutMin) }, fixModel, cloudFix?.prompt), control);
  await appendFixRecord(job, {
    v: 1, type: 'step', at: new Date().toISOString(), jobId: job.id, jobName: job.name, iteration, stepId: `fix-${iteration}`, kind: 'single', label: 'One session',
    pages: [], model: fixModel, escalated: false, maxTurns: null, issues: issueCount, omitted: 0, issuesByPage: {}, issueKinds: {}, promptChars: cloudFix?.prompt.length ?? null,
    outcome: outcome.outcome, detail: outcome.detail ?? null, startedAt: new Date(singleStarted).toISOString(), durationMs: Date.now() - singleStarted,
    session: outcome.usage?.session ?? null, usage: outcome.usage ?? null, summary: null,
  });
  if (cloudFix) {
    await cleanTranscripts(job);
    const buildId = (await readLocalBuild(job.workspace_path))?.buildId;
    // (Not on the way out of a pause/cancel/quit: no network after a stop.)
    if (buildId && !control.signal.aborted) await cloudFetch(`/v1/builds/${buildId}/result`, { stepId: `fix:${iteration}`, outcome: STEP_OUTCOME[outcome.outcome] ?? 'failed', ...(outcome.usage ? { usage: outcome.usage } : {}) }).catch(() => {});
  }
  if (outcome.outcome === 'killed') { await db.finishFactoryIteration(fixRow.id, 'killed'); return false; }
  if (outcome.outcome === 'spawn_error') {
    await db.finishFactoryIteration(fixRow.id, 'failed');
    await transition(job.id, 'failed', outcome.detail ?? 'Could not launch the AI for the fix session.', { error: outcome.detail ?? null, finished_at: new Date().toISOString() });
    return false;
  }
  if (outcome.outcome === 'usage_limit' || outcome.outcome === 'ai_busy') {
    await db.finishFactoryIteration(fixRow.id, 'failed');
    const detail = outcome.outcome === 'ai_busy' ? busyStopText() : limitStopText(outcome.detail, 'Usage limit reached during fix session — retry later');
    await transition(job.id, 'blocked', detail);
    control.onUsageLimit?.(detail);
    return false;
  }
  if (outcome.outcome === 'budget') {
    await db.finishFactoryIteration(fixRow.id, 'failed');
    await transition(job.id, 'blocked', outcome.detail ?? 'Build budget reached during a fix session');
    return false;
  }
  if (outcome.outcome === 'timeout' || outcome.outcome === 'inactivity') {
    await db.finishFactoryIteration(fixRow.id, 'timed_out');
    await transition(job.id, 'blocked', `Fix session stalled: ${outcome.detail ?? outcome.outcome}`);
    return false;
  }
  // sentinel or exit-without-sentinel: proceed to re-QA either way — QA is the ground truth.
  await db.finishFactoryIteration(fixRow.id, outcome.outcome === 'sentinel' ? 'succeeded' : 'failed', { report_path: path.join('qa', 'reports', `fix-complete-${iteration}.md`) });
  return true;
}

/**
 * A web build's fix round in short steps (fix-steps.ts, planner version 2): a one-session or pattern
 * step alone first, page steps two at a time, the shared step alone last. Each step's cost, findings
 * and outcome go to fix-rounds.jsonl. Returns false when the run must stop, true to check again, and
 * null when this build can't run steps (no check data, or no fixStep in the recipe): the caller then
 * runs one session as before.
 */
async function runFixSteps(job: FactoryJobRecord, iteration: number, regressed: boolean, settings: FactorySettings, control: DriveControl, label: string): Promise<boolean | null> {
  const workspace = job.workspace_path;
  const issues = await checkIssues(job, iteration);
  const recipe = localRecipe();
  if (!issues?.length || !recipe.fixStep({})) return null;
  const pages = await fixPagesOf(workspace);
  const previous = await readFixRecords(workspace);
  const fixCap = settings.fixModel ?? settings.cloneModel;
  const planOptions = { iteration, fixCap, previous };
  const round = planFixRound(issues, pages, planOptions);
  const plan = round.steps;

  // Nothing a step can work on (only notes, or parts Opus could not improve either): no paid round.
  if (!plan.length) {
    const fresh = await db.getFactoryJob(job.id);
    const why = round.skipped.length ? ' The differences left did not improve with the strongest model either, so no more AI time is spent on them.' : '';
    await transition(job.id, control.mode ? 'checked' : 'exhausted', `${NOTHING_TO_FIX(fresh?.last_score ?? job.last_score ?? 0)}${why}`, { finished_at: new Date().toISOString() });
    return false;
  }

  // Stop rule (cost plan C4.2): never start a round the budget cannot finish.
  const capUsd = config.hosted ? await hostedEngineCap(job.id).catch(() => null) : null;
  // SEC-04: never less than the highest total the server has seen for the build (ledger-guard.ts).
  const spentUsd = config.hosted ? await guardedLedgerTotal(job.id, engineLedgerPath(job.id)).then((spent) => spent.total).catch(() => null) : null;
  const budgetLeftUsd = capUsd != null && spentUsd != null ? Math.max(0, capUsd - spentUsd) : null;
  const estimateUsd = Math.round(plan.length * Math.min(meanStepCost(previous), 1.5) * 100) / 100;
  if (budgetLeftUsd != null && budgetLeftUsd < estimateUsd) {
    await appendFixRecord(job, { v: 1, type: 'round', at: new Date().toISOString(), jobId: job.id, jobName: job.name, iteration, mode: 'steps', issues: issues.length, recipeVersion: recipe.version, planner: 2, fixable: round.fixable, notes: round.notes, skipped: round.skipped, estimateUsd, budgetLeftUsd, steps: [] });
    await transition(job.id, 'blocked', `Build budget reached: the next fix round needs about $${estimateUsd.toFixed(2)} of AI and $${budgetLeftUsd.toFixed(2)} is left. Raise "Budget per build" on the AI engine page, then press Resume.`);
    return false;
  }

  const base = jobValues(job, recipe);
  const requestsFile = path.join(workspace, 'qa', 'reports', `fix-${iteration}-shared-requests.md`);
  const completeFile = path.join(workspace, 'qa', 'reports', `fix-complete-${iteration}.md`);
  const signalOf = (step: PlannedFixStep) => path.join(workspace, ...step.signal.split('/'));
  await clearSignalFiles([...plan.map(signalOf), signalOf(sharedFixStep([], planOptions)), requestsFile, completeFile]);

  await appendFixRecord(job, {
    v: 1, type: 'round', at: new Date().toISOString(), jobId: job.id, jobName: job.name, iteration, mode: 'steps', issues: issues.length, recipeVersion: recipe.version,
    planner: 2, fixable: round.fixable, notes: round.notes, skipped: round.skipped, estimateUsd, budgetLeftUsd,
    steps: plan.map((step) => ({ id: step.id, kind: step.kind, pages: step.pages.map((page) => page.route), model: step.model, escalated: step.escalated, issues: step.issues.length, omitted: step.omitted, maxTurns: step.maxTurns, capUsd: step.capUsd })),
  });
  const fixRow = await recordIteration(job, iteration, 'fix', path.join('factory', 'logs', `fix-${iteration}.log`));
  const modelName = (model: string) => model.charAt(0).toUpperCase() + model.slice(1);
  await noteActivity(workspace, `Fixing ${round.fixable} difference(s) in ${plan.length} short step(s)${round.notes ? ` (${round.notes} note(s) not counted)` : ''}: ${plan.map((step) => `${step.label} (${step.issues.length + step.omitted}, ${modelName(step.model)})`).join(' · ')}`, `fix-${iteration}`);

  type Running = { step: PlannedFixStep; handle: RunHandle; startedAt: number; promptChars: number; ended: Promise<{ id: string; result: RunResult }> };
  const running = new Map<string, Running>();
  const finished: Array<{ step: PlannedFixStep; outcome: string; summary: string | null }> = [];
  let stop: { status: 'blocked' | 'failed'; detail: string; usageLimit?: boolean } | null = null;
  let parts = plan.length;
  const describe = () => {
    const titles = [...running.values()].map((entry) => entry.step.label);
    return `${label} — ${titles.length ? `fixing ${titles.slice(0, 2).join(' · ')}` : 'fixing'} (${finished.length} of ${parts} parts done)`;
  };
  const killAll = (reason?: string) => Promise.all([...running.values()].map((entry) => entry.handle.kill(reason))).then(() => {});
  control.registerKill(killAll);
  const onAbort = () => { void killAll('killed'); };
  control.signal.addEventListener('abort', onAbort);

  const start = async (step: PlannedFixStep) => {
    if (control.signal.aborted) return;
    const requests = step.kind === 'shared' ? (await readFile(requestsFile, 'utf8').catch(() => '')).trim() || null : null;
    const sectionFiles = await sectionFilesFor(workspace, step).catch(() => null);
    const prompt = renderFixStepPrompt(recipe, base, step, { iteration, regressed, allIssues: issues, requests, sectionFiles });
    if (!prompt) return;
    await savePromptCopy(workspace, step.id, prompt);
    const handle = spawnFixStep(job, { id: step.id, kind: step.kind, iteration, prompt, signal: step.signal, maxTurns: step.maxTurns, label: step.label, capUsd: step.capUsd, maxContext: step.maxContext }, step.model, settings.secretScrub, { inactivityMs: min(settings.inactivityTimeoutMin), wallClockMs: min(settings.fixTimeoutMin) });
    running.set(step.id, { step, handle, startedAt: Date.now(), promptChars: prompt.length, ended: handle.result.then((result) => ({ id: step.id, result })) });
    if (!config.hosted) holdPcSlot(job.id, step.id);
    if (control.signal.aborted) { void handle.kill('killed'); return; }
    await transition(job.id, 'fixing', describe());
  };
  const settle = async (id: string, result: RunResult) => {
    const entry = running.get(id)!;
    running.delete(id);
    releasePcSlot(job.id, id);
    const { step } = entry;
    const summary = await readFile(signalOf(step), 'utf8').then((text) => text.trim().slice(0, 1500), () => null);
    await appendFixRecord(job, {
      v: 1, type: 'step', at: new Date().toISOString(), jobId: job.id, jobName: job.name, iteration, stepId: step.id, kind: step.kind, label: step.label,
      pages: step.pages.map((page) => page.route), model: step.model, escalated: step.escalated, maxTurns: step.maxTurns, capUsd: step.capUsd, maxContext: step.maxContext,
      issues: step.issues.length, omitted: step.omitted, issuesByPage: step.keyCounts, issueKinds: countBy(step.issues, (issue) => issue.kind), promptChars: entry.promptChars,
      outcome: result.outcome, detail: result.detail ?? null, startedAt: new Date(entry.startedAt).toISOString(), durationMs: Date.now() - entry.startedAt,
      session: result.usage?.session ?? entry.handle.sessionId(), usage: result.usage ?? null, summary,
    });
    finished.push({ step, outcome: result.outcome, summary });
    const cost = result.usage?.costUsd != null ? ` — $${result.usage.costUsd.toFixed(2)}` : '';
    await noteActivity(workspace, `${step.label}: ${result.outcome === 'sentinel' ? 'done' : `ended (${result.detail && /step (?:cost|context) limit/.test(result.detail) ? result.detail : result.outcome})`}${cost}`, `fix-${iteration}`);
    if (result.outcome === 'usage_limit') stop = { status: 'blocked', detail: limitStopText(result.detail, 'Usage limit reached during a fix round — retry later'), usageLimit: true };
    else if (result.outcome === 'ai_busy') stop ??= { status: 'blocked', detail: busyStopText(), usageLimit: true };
    else if (result.outcome === 'budget') stop ??= { status: 'blocked', detail: result.detail ?? 'Build budget reached during a fix round' };
    else if (result.outcome === 'spawn_error') stop ??= { status: 'failed', detail: result.detail ?? 'Could not launch the AI for the fix round.' };
    if (!control.signal.aborted && running.size) await transition(job.id, 'fixing', describe());
  };
  const waitOne = async () => {
    const ended = await Promise.race([...running.values()].map((entry) => entry.ended));
    await settle(ended.id, ended.result);
  };
  // G4 + G5 (desktop): wait while the computer is full or short of memory (only with nothing of this
  // round running: a running step ends first and frees its place).
  const waitForPc = async () => {
    for (let gate = config.hosted ? null : pcGate(); gate && !control.signal.aborted; gate = pcGate()) {
      if (gate.text) await transition(job.id, 'fixing', gate.text);
      const wake = pcWake(gate.waitMs);
      await Promise.race([wake.promise, pauseFor(gate.waitMs, control.signal)]);
      wake.cancel();
    }
  };
  const runAlone = async (step: PlannedFixStep) => {
    if (stop || control.signal.aborted) return;
    await waitForPc();
    if (stop || control.signal.aborted) return;
    await start(step);
    if (running.size) await waitOne();
  };
  // The factory pushes too (plan I6 stage 1, 2026-12-02): a step that ends on a limit before its own
  // push lost all its edits on the theme (T7: the second try pushed nothing). At each quiet point (no
  // step running, so no half-done files of another step) every local file that differs from the
  // draft theme goes up. Steps that pushed themselves leave nothing to send.
  const pushLeftovers = async (where: string) => {
    if (control.signal.aborted || running.size) return;
    try {
      const { uploaded, failed, stopped } = await uploadToDraft(job);
      // SEC-06: a link in a theme folder stops the push; say which file.
      if (stopped) await noteActivity(workspace, `${stopped} (${failed[0]?.error ?? 'a theme file'})`, `fix-${iteration}`);
      else if (uploaded.length || failed.length) await noteActivity(workspace, `Pushed ${uploaded.length} file(s) the ${where} left unpushed${failed.length ? `; ${failed.length} refused by Shopify (${failed[0].key})` : ''}`, `fix-${iteration}`);
    } catch (error) {
      // 2026-12-13 (store safety audit): the build's theme is the LIVE theme now (the owner published
      // it). Stop the run here, before any more of it reaches the live store.
      if (error instanceof DraftThemeError && error.code === 'live') { stop ??= { status: 'blocked', detail: LIVE_THEME_STOP }; return; }
      await noteActivity(workspace, `Could not check for unpushed files after the ${where}: ${error instanceof Error ? error.message : String(error)}`, `fix-${iteration}`);
    }
  };

  try {
    await transition(job.id, 'fixing', describe());
    // 1. A one-session round, or the pattern step: alone (they may change many pages).
    for (const step of plan.filter((entry) => entry.kind === 'all' || entry.kind === 'pattern')) { await runAlone(step); await pushLeftovers(step.kind === 'all' ? 'fix session' : 'pattern step'); }
    // 2. Page steps, two at a time (each one changes only its own pages' files).
    const queue = plan.filter((step) => step.kind === 'pages');
    const limit = Math.min(2, Math.max(1, settings.pageConcurrency ?? 2));
    while (queue.length || running.size) {
      while (!stop && !control.signal.aborted && running.size < limit && queue.length) {
        if (!config.hosted && pcGate()) { if (running.size) break; await waitForPc(); continue; }
        await start(queue.shift()!);
      }
      if (!running.size) break;
      // Waiting for the computer (the 20 s gap, memory) with a free place here: a step that ends or a
      // free start, whichever comes first.
      const gate = !config.hosted && !stop && !control.signal.aborted && queue.length && running.size < limit ? pcGate() : null;
      if (gate) {
        const wake = pcWake(gate.waitMs);
        const ended = await Promise.race([...[...running.values()].map((entry) => entry.ended), wake.promise.then(() => null)]);
        wake.cancel();
        if (ended) await settle(ended.id, ended.result);
        continue;
      }
      await waitOne();
    }
    if (plan.some((step) => step.kind === 'pages')) await pushLeftovers('page steps');
    // 3. The shared step: alone and last, so it also takes the page steps' requests for shared files.
    if (!stop && !control.signal.aborted && !plan.some((step) => step.kind === 'all')) {
      const requested = (await readFile(requestsFile, 'utf8').catch(() => '')).trim();
      let shared = plan.find((step) => step.kind === 'shared') ?? null;
      if (!shared && requested) { shared = sharedFixStep([], planOptions); parts += 1; }
      if (shared) { await runAlone(shared); await pushLeftovers('shared step'); }
    }
  } finally {
    control.signal.removeEventListener('abort', onAbort);
    releasePcSlot(job.id);
  }

  // One completion file for the round (the build page's reports and the next round read it).
  const lines = [`# Fix round ${iteration} (in ${finished.length} steps)`, ''];
  for (const entry of finished) lines.push(`## ${entry.step.label} — ${entry.step.model}, ${entry.outcome === 'sentinel' ? 'done' : entry.outcome}`, '', entry.summary ?? '(no summary)', '');
  if (round.skipped.length) lines.push('## Not worked on', '', ...round.skipped.map((entry) => `- ${entry.key}: ${entry.findings} finding(s) — ${entry.reason}`), '');
  await writeFile(completeFile, lines.join('\n')).catch(() => {});
  await cleanTranscripts(job);

  if (control.signal.aborted) { await db.finishFactoryIteration(fixRow.id, 'killed'); return false; }
  const halted = stop as { status: 'blocked' | 'failed'; detail: string; usageLimit?: boolean } | null;
  if (halted) {
    await db.finishFactoryIteration(fixRow.id, 'failed');
    await transition(job.id, halted.status, halted.detail, halted.status === 'failed' ? { error: halted.detail, finished_at: new Date().toISOString() } : {});
    if (halted.usageLimit) control.onUsageLimit?.(halted.detail);
    return false;
  }
  await db.finishFactoryIteration(fixRow.id, finished.some((entry) => entry.outcome === 'sentinel') ? 'succeeded' : 'failed', { report_path: path.join('qa', 'reports', `fix-complete-${iteration}.md`) });
  return true;
}

/** Newest change to any theme file on disk (ms). */
async function newestThemeChange(job: FactoryJobRecord) {
  let newest = 0;
  for (const dir of ['layout', 'sections', 'blocks', 'snippets', 'templates', 'config', 'locales', 'assets']) {
    let names: string[] = [];
    try { names = await readdir(path.join(job.workspace_path, dir)); } catch { continue; }
    for (const name of names) newest = Math.max(newest, await stat(path.join(job.workspace_path, dir, name)).then((info) => info.mtimeMs, () => 0));
  }
  return newest;
}
