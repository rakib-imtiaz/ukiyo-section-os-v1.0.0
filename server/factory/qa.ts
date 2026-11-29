import { spawn } from 'node:child_process';
import { access, appendFile, copyFile, mkdir, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { config } from '../config';
import { decrypt } from '../security';
import type { FactoryJobRecord } from '../db';
import { buildSpawnEnv } from './runner';
import { DEFAULT_SCORE_WEIGHTS, type FactorySettings, type QaResult, type QaSubscores } from './types';
import { killTree, ownProcessGroup } from '../platform/proc';
import { resourcePath } from '../runtime-paths';
import { acceptedIssueKeys, issueKey as acceptedKeyOf } from './accepted-issues';

// Global semaphore: at most 2 Playwright QA processes machine-wide regardless of job concurrency.
let qaSlots = 2;
const qaWaiters: Array<() => void> = [];
async function acquireQaSlot() {
  if (qaSlots > 0) { qaSlots--; return; }
  await new Promise<void>((resolve) => qaWaiters.push(resolve));
  qaSlots--;
}
function releaseQaSlot() { qaSlots++; qaWaiters.shift()?.(); }

export interface QaIssue { id: string; kind: string; page: string; title: string; detail?: string; key?: string; pages?: string[] }
interface SectionsReport { presence: number; text: number; pages: Array<{ route: string; status: string }>; issues: QaIssue[]; }
interface InteractionsReport { interaction: number; issues: QaIssue[]; }

// --- Check progress for the build page ----------------------------------------------------------
// While a check runs, section-compare.mjs and interaction-verify.mjs write
// qa/state/check-progress.json after every page. The server reads it every few seconds and keeps
// the latest state per job; GET /jobs/:id carries it as `checkProgress` (routes.ts publicJob).

/** What the build page shows while a check runs ("Comparing sections: 9 of 16 pages · about 6 min left"). */
export interface CheckProgress { stage: 'sections' | 'clicks' | 'scoring'; done: number; total: number; etaMin: number | null }
interface ProgressFile { stage?: unknown; done?: unknown; total?: unknown; startedAt?: unknown; updatedAt?: unknown }

/** Seconds per page before the first page of a stage is done (measured on the 2026-11-29 fixes). */
const FIRST_GUESS_SEC = { sections: 20, clicks: 15 } as const;

/**
 * Minutes left for the whole check: the running stage's pages left × its seconds per page so far
 * (a first guess until one page is done), plus the click test when it is still to come.
 */
export function checkEtaMin(file: { stage: 'sections' | 'clicks'; done: number; total: number; startedAt: number; updatedAt: number }, clicksToCome: boolean): number {
  const perPage = file.done > 0 ? Math.max(1, (file.updatedAt - file.startedAt) / 1000 / file.done) : FIRST_GUESS_SEC[file.stage];
  let seconds = Math.max(0, file.total - file.done) * perPage;
  if (file.stage === 'sections' && clicksToCome) seconds += file.total * FIRST_GUESS_SEC.clicks;
  return Math.max(1, Math.ceil(seconds / 60));
}

const liveProgress = new Map<string, CheckProgress>();
/** The running check's progress for this job, or null when no check runs. */
export function checkProgressOf(jobId: string): CheckProgress | null { return liveProgress.get(jobId) ?? null; }

const progressFile = (job: FactoryJobRecord) => path.join(job.workspace_path, 'qa', 'state', 'check-progress.json');

/** Reads the scripts' progress file into liveProgress until the returned stop() is called. */
function trackProgress(job: FactoryJobRecord, clicksToCome: () => boolean): () => void {
  liveProgress.set(job.id, { stage: 'sections', done: 0, total: 0, etaMin: null });
  const read = async () => {
    try {
      const raw = JSON.parse(await readFile(progressFile(job), 'utf8')) as ProgressFile;
      const stage = raw.stage === 'clicks' ? 'clicks' : raw.stage === 'sections' ? 'sections' : null;
      const done = Number(raw.done); const total = Number(raw.total);
      if (!stage || !Number.isFinite(done) || !Number.isFinite(total) || total < 0 || done < 0) return;
      const startedAt = Number(raw.startedAt) || Date.now(); const updatedAt = Number(raw.updatedAt) || Date.now();
      if (liveProgress.get(job.id)?.stage === 'scoring') return;
      liveProgress.set(job.id, { stage, done: Math.min(done, total), total, etaMin: total ? checkEtaMin({ stage, done: Math.min(done, total), total, startedAt, updatedAt }, clicksToCome()) : null });
    } catch { /* not written yet */ }
  };
  const timer = setInterval(() => { void read(); }, 3000);
  timer.unref?.();
  return () => { clearInterval(timer); liveProgress.delete(job.id); };
}

/** Copies the factory's check scripts into the workspace (qa/factory/), newest version. */
async function refreshQaScripts(job: FactoryJobRecord) {
  const source = resourcePath('templates', 'factory', 'qa');
  const target = path.join(job.workspace_path, 'qa', 'factory');
  await mkdir(target, { recursive: true });
  for (const file of (await readdir(source)).filter((name) => name.endsWith('.mjs'))) await copyFile(path.join(source, file), path.join(target, file));
}

/** Writes qa/state/accepted-keys.json for the scripts (the keys of accepted-issues.ts). */
async function writeAcceptedKeys(job: FactoryJobRecord) {
  const keys = [...await acceptedIssueKeys(job.workspace_path)];
  const file = path.join(job.workspace_path, 'qa', 'state', 'accepted-keys.json');
  if (!keys.length) { await rm(file, { force: true }); return; }
  await mkdir(path.dirname(file), { recursive: true });
  await writeFile(file, JSON.stringify({ keys }, null, 2));
}

/** Kill a QA node process AND its Playwright/Chromium children (child.kill leaves them orphaned on Windows). */
function killQaTree(child: ReturnType<typeof spawn>) {
  killTree(child);
}

function runScript(job: FactoryJobRecord, script: string, iteration: number, storefrontPassword: string | null, logPath: string, timeoutMin: number, signal?: AbortSignal) {
  return new Promise<number>((resolve, reject) => {
    if (signal?.aborted) { reject(new Error('aborted')); return; }
    const child = spawn(process.execPath, [path.join('qa', 'factory', script), String(iteration)], {
      cwd: job.workspace_path, shell: false, windowsHide: true, detached: ownProcessGroup,
      // SECURITY: explicit env, no process.env spread — the QA scripts get exactly the
      // variables they read (see templates/factory/qa/*.mjs) plus the OS basics from the
      // allowlist. App secrets (encryption key, DB URL, Shopify secrets) never leak in.
      env: buildSpawnEnv({
        REACT_BASE: job.react_url,
        SHOPIFY_BASE: `https://${new URL(job.store_url).host}`,
        STORE_PASSWORD: storefrontPassword ?? '',
        ITER: String(iteration),
        PW_ROOT: config.factory.playwrightRoot,
        FACTORY_PW_ROOT: config.factory.playwrightRoot,
        // 'headed' engine launches a visible Chrome window so you can watch the QA click through.
        QA_HEADED: job.qa_engine === 'headed' ? '1' : '',
      }),
    });
    const onAbort = () => { killQaTree(child); reject(new Error('aborted')); };
    signal?.addEventListener('abort', onAbort, { once: true });
    const timer = setTimeout(() => { killQaTree(child); reject(new Error(`${script} exceeded ${timeoutMin}m`)); }, timeoutMin * 60_000);
    const done = () => { clearTimeout(timer); signal?.removeEventListener('abort', onAbort); };
    child.stdout?.on('data', (chunk: Buffer) => void appendFile(logPath, chunk).catch(() => {}));
    child.stderr?.on('data', (chunk: Buffer) => void appendFile(logPath, chunk).catch(() => {}));
    child.on('error', (error) => { done(); reject(error); });
    child.on('exit', (code) => { done(); code === 0 ? resolve(0) : reject(new Error(`${script} exited ${code}`)); });
  });
}

async function runWithRetries(job: FactoryJobRecord, script: string, iteration: number, password: string | null, logPath: string, timeoutMin: number, signal?: AbortSignal) {
  let lastError: unknown;
  for (let attempt = 0; attempt < 3; attempt++) {
    if (signal?.aborted) throw new Error('aborted');
    try { await runScript(job, script, iteration, password, logPath, timeoutMin, signal); return; } catch (error) {
      lastError = error;
      if (signal?.aborted || (error instanceof Error && error.message === 'aborted')) throw error; // don't retry a user cancel
    }
  }
  throw lastError;
}

async function readReport<T>(job: FactoryJobRecord, name: string): Promise<T | null> {
  try { return JSON.parse(await readFile(path.join(job.workspace_path, 'qa', 'reports', 'factory', name), 'utf8')) as T; } catch { return null; }
}

export function compositeScore(subscores: QaSubscores, weights = DEFAULT_SCORE_WEIGHTS) {
  const parts: Array<[number, number]> = [];
  if (subscores.presence != null) parts.push([subscores.presence, weights.presence]);
  if (subscores.text != null) parts.push([subscores.text, weights.text]);
  if (subscores.interaction != null) parts.push([subscores.interaction, weights.interaction]);
  const totalWeight = parts.reduce((sum, [, weight]) => sum + weight, 0);
  if (!totalWeight) return 0;
  return parts.reduce((sum, [score, weight]) => sum + score * weight, 0) / totalWeight;
}

function issueKey(issue: QaIssue) { return `${issue.kind}|${issue.page}|${issue.title}`; }

function renderSummary(job: FactoryJobRecord, iteration: number, score: number, subscores: QaSubscores, issues: QaIssue[], fixedKeys: string[], unreachable: string[], handlesMissing: boolean) {
  const pct = (value: number | null) => value == null ? 'n/a' : `${Math.round(value * 100)}%`;
  const lines = [
    `# QA summary — iteration ${iteration} for ${job.name}`,
    '',
    `**Composite score: ${(score * 100).toFixed(1)}%** (threshold ${(job.score_threshold * 100).toFixed(0)}%)`,
    `Subscores — section presence: ${pct(subscores.presence)} · text match: ${pct(subscores.text)} · interactions: ${pct(subscores.interaction)}`,
    '',
  ];
  if (handlesMissing) {
    lines.push('> **WARNING:** `qa/state/handles.json` missing — falling back to heuristic route mapping; scores may be unreliable.', '');
  }
  if (fixedKeys.length) {
    lines.push(`## Fixed since last iteration (${fixedKeys.length})`, '');
    fixedKeys.forEach((key) => lines.push(`- ~~${key.split('|').slice(1).join(' — ')}~~`));
    lines.push('');
  }
  if (unreachable.length) {
    lines.push('## Unreachable routes (excluded from score)', '');
    unreachable.forEach((route) => lines.push(`- ${route}`));
    lines.push('');
  }
  lines.push(`## FIX THESE (${issues.length}, in priority order)`, '');
  if (!issues.length) lines.push('Nothing — all checks passed.');
  const priority: Record<string, number> = { missing_section: 0, missing_page: 1, structure_drift: 2, text_drift: 3, missing_interaction: 4, interaction_noop: 5, interaction_target: 6, extra_section: 7 };
  [...issues].sort((a, b) => (priority[a.kind] ?? 9) - (priority[b.kind] ?? 9)).forEach((issue, index) => {
    lines.push(`${index + 1}. **[${issue.kind}]** \`${issue.page}\` — ${issue.title}${issue.detail ? `\n   ${issue.detail.replace(/\n/g, '\n   ')}` : ''}`);
  });
  lines.push('', '## Detail reports', '', `- Sections: \`qa/reports/factory/sections-${iteration}.md\``, `- Interactions: \`qa/reports/factory/interactions-${iteration}.md\``, `- Screenshots: \`qa/screenshots/factory/${iteration}/\``, '');
  return lines.join('\n');
}

/** Run the QA workflows for one iteration and render the fixer-facing summary. */
export async function runQa(job: FactoryJobRecord, iteration: number, settings: FactorySettings, signal?: AbortSignal): Promise<QaResult> {
  await acquireQaSlot();
  try {
    const reportsDir = path.join(job.workspace_path, 'qa', 'reports', 'factory');
    await mkdir(reportsDir, { recursive: true });
    const logPath = path.join(job.workspace_path, 'factory', 'logs', `qa-${iteration}.log`);
    const password = job.storefront_password_cipher ? decrypt(job.storefront_password_cipher) : null;
    const timeoutMin = settings.qaTimeoutMin;

    // Route mapping ground truth: without handles.json the QA scripts fall back to heuristic
    // React-route -> Shopify-path guessing, which silently skews scores. Say so, loudly.
    const handlesMissing = !(await access(path.join(job.workspace_path, 'qa', 'state', 'handles.json')).then(() => true, () => false));
    if (handlesMissing) {
      await appendFile(logPath, `[qa] WARNING: handles.json missing — falling back to heuristic route mapping; scores may be unreliable (expected at qa/state/handles.json)\n`).catch(() => {});
    }

    const runSections = job.qa_mode !== 'interactions';
    const runInteractions = job.qa_mode !== 'sections';
    // The scripts are the factory's: bring this workspace's copy up to date (a check or fix round on
    // an older build must not run a check with a fixed bug, like the password one of 2026-11-29).
    await refreshQaScripts(job).catch(() => {});
    // Issues the customer marked "It's fine": the scripts count them as passed and list them apart.
    await writeAcceptedKeys(job).catch(() => {});
    await rm(progressFile(job), { force: true }).catch(() => {});
    let clicksToCome = runInteractions;
    const stopProgress = trackProgress(job, () => clicksToCome);
    try {
      if (runSections) await runWithRetries(job, 'section-compare.mjs', iteration, password, logPath, timeoutMin, signal);
      if (runInteractions) await runWithRetries(job, 'interaction-verify.mjs', iteration, password, logPath, timeoutMin, signal);
      clicksToCome = false;
    } finally { stopProgress(); }
    liveProgress.set(job.id, { stage: 'scoring', done: 0, total: 0, etaMin: 1 });
    return await summarizeCheck(job, iteration, settings, handlesMissing);
  } finally {
    liveProgress.delete(job.id);
    releaseQaSlot();
  }
}

/**
 * Reads a check's reports and writes the fixer-facing summary (qa-summary-<iter>.md). Issues the
 * customer marked "It's fine" are left out of the summary and the issue count. The scripts already
 * leave them out; this also covers a fix round that starts from a check made before the mark.
 */
export async function summarizeCheck(job: FactoryJobRecord, iteration: number, settings: FactorySettings, handlesMissing?: boolean): Promise<QaResult> {
  handlesMissing ??= !(await access(path.join(job.workspace_path, 'qa', 'state', 'handles.json')).then(() => true, () => false));
  const runSections = job.qa_mode !== 'interactions';
  const runInteractions = job.qa_mode !== 'sections';
  const sections = runSections ? await readReport<SectionsReport>(job, `sections-${iteration}.json`) : null;
  const interactions = runInteractions ? await readReport<InteractionsReport>(job, `interactions-${iteration}.json`) : null;
  if (runSections && !sections) throw new Error('section-compare produced no JSON report');
  if (runInteractions && !interactions) throw new Error('interaction-verify produced no JSON report');

  const subscores: QaSubscores = {
    presence: sections?.presence ?? null,
    text: sections?.text ?? null,
    interaction: interactions?.interaction ?? null,
  };
  const score = compositeScore(subscores, settings.scoreWeights);
  const accepted = await acceptedIssueKeys(job.workspace_path).catch(() => new Set<string>());
  const issues = [...(sections?.issues ?? []), ...(interactions?.issues ?? [])].filter((issue) => !accepted.has(acceptedKeyOf(issue)));

  // Delta vs previous iteration: which issue keys disappeared?
  let fixedKeys: string[] = [];
  if (iteration > 1) {
    const previousSections = runSections ? await readReport<SectionsReport>(job, `sections-${iteration - 1}.json`) : null;
    const previousInteractions = runInteractions ? await readReport<InteractionsReport>(job, `interactions-${iteration - 1}.json`) : null;
    const previousKeys = new Set([...(previousSections?.issues ?? []), ...(previousInteractions?.issues ?? [])].map(issueKey));
    const currentKeys = new Set(issues.map(issueKey));
    fixedKeys = [...previousKeys].filter((key) => !currentKeys.has(key));
  }

  const unreachable = (sections?.pages ?? []).filter((page) => page.status === 'unreachable').map((page) => page.route);
  const summaryRelative = path.join('qa', 'reports', 'factory', `qa-summary-${iteration}.md`);
  await writeFile(path.join(job.workspace_path, summaryRelative), renderSummary(job, iteration, score, subscores, issues, fixedKeys, unreachable, handlesMissing));

  return {
    score,
    subscores,
    // subscores ride inside breakdown so they persist per-iteration in factory_iterations
    // and surface through GET /jobs/:id for the UI to chart presence/text/interaction.
    breakdown: { issues: issues.length, fixed: fixedKeys.length, unreachable: unreachable.length, pages: sections?.pages?.length ?? 0, subscores, handlesMissing },
    summaryPath: summaryRelative,
    issueCount: issues.length,
  };
}
