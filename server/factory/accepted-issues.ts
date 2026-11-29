// "It's fine": differences the owner looked at and accepted. The build panel's "What's still
// different" list marks them, and the fixer must skip them, so no AI money goes into "fixing" them.
//
// Stored per build in its workspace: qa/state/accepted-issues.json
//   { "issues": [ { "key": "text_drift|/product/x|you may also like", "kind": "...", "page": "/...", "title": "...", "at": "ISO" } ] }
//
// The key does not use the check's issue id ("s1-23"): ids are numbered again every round. The key is
// kind + page + the title without numbers, so the same difference keeps its key from round to round.
//
// The check and the fixer read these keys (server/factory/qa.ts → qa/state/accepted-keys.json for the
// check scripts; templates/factory/qa/qa-shared.mjs has the same issueKey()). Keep the three in step.
//
// Also here: aiNow(), what the AI engine has spent on one build and which model tier answered last,
// for the build panel's cost meter (GET /jobs/:id adds it as `ai`).
import { mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import path from 'node:path';
import type { Request, Response, Router } from 'express';
import type { FactoryJobRecord } from '../db';

export interface AcceptedIssue { key: string; kind: string; page: string; title: string; at: string }

/** A difference's key that stays the same from one check round to the next. */
export function issueKey(issue: { kind: string; page: string; title: string }): string {
  const title = issue.title.toLowerCase()
    .replace(/\(\d+(?:\.\d+)?% match\)/g, '')   // "(42% match)" changes every round
    .replace(/\(band \d+ of \d+\)/g, '')       // the band number can move
    .replace(/\d+(?:\.\d+)?/g, '#')
    .replace(/\s+/g, ' ')
    .trim();
  return `${issue.kind}|${issue.page}|${title}`.slice(0, 400);
}

const fileOf = (workspace: string) => path.join(workspace, 'qa', 'state', 'accepted-issues.json');

export async function readAcceptedIssues(workspace: string): Promise<AcceptedIssue[]> {
  try {
    const parsed = JSON.parse(await readFile(fileOf(workspace), 'utf8')) as { issues?: unknown };
    return Array.isArray(parsed.issues) ? (parsed.issues as AcceptedIssue[]).filter((entry) => entry && typeof entry.key === 'string') : [];
  } catch { return []; }
}

/** The keys the fixer must skip. */
export async function acceptedIssueKeys(workspace: string): Promise<Set<string>> {
  return new Set((await readAcceptedIssues(workspace)).map((entry) => entry.key));
}

async function writeAccepted(workspace: string, issues: AcceptedIssue[]) {
  const file = fileOf(workspace);
  await mkdir(path.dirname(file), { recursive: true });
  const temp = `${file}.${process.pid}.${Date.now()}.tmp`;
  await writeFile(temp, `${JSON.stringify({ _note: 'Differences the owner marked "It\'s fine" in the build panel. Fix rounds must skip these.', issues }, null, 2)}\n`);
  await rename(temp, file);
}

const text = (value: unknown, max: number) => (typeof value === 'string' ? value.slice(0, max) : '');

/**
 * GET  /jobs/:id/accepted-issues            → { issues: AcceptedIssue[] }
 * POST /jobs/:id/accepted-issues            body { accept?: Issue[], undo?: string[] (keys) } → { issues }
 */
export function registerAcceptedIssues(router: Router, jobFor: (request: Request, response: Response) => Promise<FactoryJobRecord | null>) {
  router.get('/jobs/:id/accepted-issues', async (request, response, next) => {
    try {
      const job = await jobFor(request, response);
      if (!job) return;
      response.json({ issues: await readAcceptedIssues(job.workspace_path) });
    } catch (error) { next(error); }
  });
  router.post('/jobs/:id/accepted-issues', async (request, response, next) => {
    try {
      const job = await jobFor(request, response);
      if (!job) return;
      const body = (request.body ?? {}) as { accept?: unknown; undo?: unknown };
      const accept = Array.isArray(body.accept) ? body.accept.slice(0, 200) : [];
      const undo = new Set(Array.isArray(body.undo) ? body.undo.filter((key): key is string => typeof key === 'string') : []);
      const current = (await readAcceptedIssues(job.workspace_path)).filter((entry) => !undo.has(entry.key));
      const known = new Set(current.map((entry) => entry.key));
      for (const raw of accept) {
        if (!raw || typeof raw !== 'object') continue;
        const issue = { kind: text((raw as Record<string, unknown>).kind, 60), page: text((raw as Record<string, unknown>).page, 300), title: text((raw as Record<string, unknown>).title, 400) };
        if (!issue.kind || !issue.title) continue;
        const key = issueKey(issue);
        if (known.has(key)) continue;
        known.add(key);
        current.push({ key, ...issue, at: new Date().toISOString() });
      }
      if (current.length > 2000) current.splice(0, current.length - 2000);
      await writeAccepted(job.workspace_path, current);
      response.json({ issues: current });
    } catch (error) { next(error); }
  });
}

/** Model id → a plain tier word (the web app never names a model or vendor). */
export function modelTier(model: string | null | undefined): 'light' | 'standard' | 'strongest' | null {
  if (!model) return null;
  if (/haiku|flash|mini/i.test(model)) return 'light';
  if (/opus/i.test(model)) return 'strongest';
  return 'standard';
}

/** What the AI engine has spent on this build (its spend ledger) and which tier answered last. */
export async function aiNow(ledgerFile: string): Promise<{ usd: number; tier: 'light' | 'standard' | 'strongest' | null; lastAt: number | null } | null> {
  let raw = '';
  try { raw = await readFile(ledgerFile, 'utf8'); } catch { return null; }
  let usd = 0; let model: string | null = null; let lastAt: number | null = null;
  for (const line of raw.split('\n')) {
    if (!line.trim()) continue;
    try {
      const entry = JSON.parse(line) as { usd?: number; model?: string; at?: number };
      if (typeof entry.usd === 'number' && Number.isFinite(entry.usd)) usd += entry.usd;
      if (typeof entry.model === 'string') model = entry.model;
      if (typeof entry.at === 'number') lastAt = entry.at;
    } catch { /* half-written line */ }
  }
  return { usd: Math.round(usd * 100) / 100, tier: modelTier(model), lastAt };
}
