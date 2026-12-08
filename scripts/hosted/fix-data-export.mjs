#!/usr/bin/env node
// Collects the data of fix rounds (and the build steps before them) into one folder, for analysis
// by a person or an AI agent. Runs on the server, reads files only (no database, no AI, no network).
//
//   node fix-data-export.mjs --usage <ai-usage.jsonl> --fix-log <fix-rounds.jsonl> \
//        --job "3d furniture=/var/lib/.../3d_furniture" [--job "name=workspace" ...] --out <folder>
//
// Writes into <folder>:
//   README.md            what each file holds, every column, and questions worth asking
//   rounds.csv           one row per fix round: mode, models, tokens, cost, findings before/after, score
//   steps.csv            one row per fix step (new stepped rounds) and per single fix session
//   stages.csv           AI cost per build stage (purpose) per build, for context
//   usage-calls.jsonl    every AI call of these builds (the usage log lines, unchanged)
//   fix-rounds.jsonl     the factory's own round/step/round-result records for these builds
//   <build>/...          per build: check summaries + JSON, fix logs, fix prompts, step history
import { copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const args = process.argv.slice(2);
const opt = (name) => { const i = args.indexOf(name); return i >= 0 ? args[i + 1] : null; };
const jobs = args.flatMap((arg, i) => (arg === '--job' ? [args[i + 1]] : [])).map((spec) => {
  const at = spec.indexOf('=');
  return { name: spec.slice(0, at), workspace: spec.slice(at + 1) };
});
const out = opt('--out');
if (!out || !jobs.length) { console.error('usage: --usage <file> --fix-log <file> --job "name=workspace" [...] --out <folder>'); process.exit(2); }
mkdirSync(out, { recursive: true });

const readLines = (file) => { try { return readFileSync(file, 'utf8').split('\n').filter(Boolean).flatMap((line) => { try { return [JSON.parse(line)]; } catch { return []; } }); } catch { return []; } };
const names = new Set(jobs.map((job) => job.name));
const usage = readLines(opt('--usage')).filter((line) => names.has(line.jobName));
const records = readLines(opt('--fix-log')).filter((record) => names.has(record.jobName));
const round = (n, d = 4) => (n == null || Number.isNaN(n) ? '' : Math.round(n * 10 ** d) / 10 ** d);
const csv = (rows, columns) => [columns.join(','), ...rows.map((row) => columns.map((col) => {
  const value = row[col] ?? '';
  const text = typeof value === 'string' ? value : JSON.stringify(value);
  return /[",\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}).join(','))].join('\n') + '\n';

/** Totals of a set of usage lines. */
function sum(lines) {
  const total = { calls: lines.length, sessions: new Set(lines.map((l) => l.session)).size, input: 0, output: 0, cacheRead: 0, cacheWrite: 0, usd: 0, first: Infinity, last: 0, models: new Set() };
  for (const l of lines) {
    total.input += l.input || 0; total.output += l.output || 0; total.cacheRead += l.cacheRead || 0; total.cacheWrite += l.cacheWrite || 0; total.usd += l.usd || 0;
    total.first = Math.min(total.first, l.at); total.last = Math.max(total.last, l.at); total.models.add(String(l.model).replace(/^claude-/, ''));
  }
  total.contextPerCall = total.calls ? (total.input + total.cacheRead + total.cacheWrite) / total.calls : 0;
  total.minutes = total.calls ? (total.last - total.first) / 60000 : 0;
  return total;
}

/** A check's findings (sections + clicks JSON) and score (from its summary). */
function check(workspace, n) {
  const dir = path.join(workspace, 'qa', 'reports', 'factory');
  const read = (file) => { try { return JSON.parse(readFileSync(path.join(dir, file), 'utf8')); } catch { return null; } };
  const sections = read(`sections-${n}.json`); const clicks = read(`interactions-${n}.json`);
  if (!sections && !clicks) return null;
  const issues = [...(sections?.issues ?? []), ...(clicks?.issues ?? [])];
  let score = null;
  try { const m = /Composite score: ([\d.]+)%/.exec(readFileSync(path.join(dir, `qa-summary-${n}.md`), 'utf8')); if (m) score = Number(m[1]) / 100; } catch { /* no summary */ }
  return { issues, keys: new Set(issues.map((i) => `${i.kind}|${i.page}|${i.title}`)), score, subscores: { presence: sections?.presence ?? null, text: sections?.text ?? null, clicks: clicks?.interaction ?? null } };
}

const roundRows = []; const stepRows = []; const stageRows = [];
for (const job of jobs) {
  const lines = usage.filter((l) => l.jobName === job.name);
  // Stages (build steps, fix rounds) by purpose.
  const byPurpose = new Map();
  for (const l of lines) { const key = `${l.purpose ?? 'build'}|${l.model}`; (byPurpose.get(key) ?? byPurpose.set(key, []).get(key)).push(l); }
  for (const [key, group] of [...byPurpose].sort()) {
    const [purpose, model] = key.split('|'); const t = sum(group);
    stageRows.push({ build: job.name, purpose, model: model.replace(/^claude-/, ''), calls: t.calls, sessions: t.sessions, input: t.input, output: t.output, cache_read: t.cacheRead, cache_write: t.cacheWrite, cost_usd: round(t.usd), context_per_call: Math.round(t.contextPerCall), minutes: round(t.minutes, 1) });
  }
  // Fix rounds: old single sessions are tagged "fix N"; stepped rounds "fix:pages"/"fix:shared" + round N.
  const rounds = new Map();
  for (const l of lines) {
    const single = /^fix (\d+)$/.exec(l.purpose ?? '');
    const stepped = /^fix:(pages|shared|all|pattern)$/.test(l.purpose ?? '') ? Number(l.round) : null;
    const n = single ? Number(single[1]) : stepped;
    if (n == null || Number.isNaN(n)) continue;
    const entry = rounds.get(n) ?? { mode: single ? 'single' : 'steps', lines: [] };
    entry.lines.push(l); rounds.set(n, entry);
  }
  for (const [n, entry] of [...rounds].sort((a, b) => a[0] - b[0])) {
    const t = sum(entry.lines);
    const before = check(job.workspace, n); const after = check(job.workspace, n + 1);
    const fixed = before && after ? [...before.keys].filter((k) => !after.keys.has(k)).length : null;
    const added = before && after ? [...after.keys].filter((k) => !before.keys.has(k)).length : null;
    roundRows.push({
      build: job.name, round: n, mode: entry.mode, models: [...t.models].join(' + '), steps: t.sessions, calls: t.calls,
      input: t.input, output: t.output, cache_read: t.cacheRead, cache_write: t.cacheWrite, cost_usd: round(t.usd), context_per_call: Math.round(t.contextPerCall), minutes: round(t.minutes, 1),
      findings_before: before?.issues.length ?? '', findings_after: after?.issues.length ?? '', fixed: fixed ?? '', added: added ?? '',
      score_before: before?.score ?? '', score_after: after?.score ?? '', clicks_before: before?.subscores.clicks ?? '', clicks_after: after?.subscores.clicks ?? '',
      text_before: before?.subscores.text ?? '', text_after: after?.subscores.text ?? '',
      usd_per_fixed: fixed ? round(t.usd / fixed) : '', usd_per_score_point: before?.score != null && after?.score != null && after.score > before.score ? round(t.usd / ((after.score - before.score) * 100)) : '',
      checked_after: after ? 'yes' : 'no (round ended without a check after it)',
    });
  }
  // Steps: the factory's step records, joined with the usage lines of that step.
  const results = records.filter((r) => r.type === 'round-result' && r.jobName === job.name);
  for (const r of records.filter((r) => r.type === 'step' && r.jobName === job.name)) {
    const own = lines.filter((l) => (r.kind === 'single' ? l.purpose === `fix ${r.iteration}` : l.step === r.stepId));
    const t = sum(own);
    const res = results.find((x) => x.fixIteration === r.iteration);
    const pagesBefore = r.pages.reduce((s, p) => s + (res?.byPage?.[p]?.[0] ?? 0), 0);
    const pagesAfter = r.pages.reduce((s, p) => s + (res?.byPage?.[p]?.[1] ?? 0), 0);
    stepRows.push({
      build: job.name, round: r.iteration, step: r.stepId, kind: r.kind, label: r.label, pages: r.pages.join(' '), model: r.model, escalated: r.escalated, max_turns: r.maxTurns ?? '',
      findings_listed: r.issues, findings_omitted: r.omitted, finding_kinds: r.issueKinds, prompt_chars: r.promptChars ?? '', outcome: r.outcome, detail: r.detail ?? '',
      minutes: round(r.durationMs / 60000, 1), calls: t.calls, input: t.input, output: t.output, cache_read: t.cacheRead, cache_write: t.cacheWrite,
      cost_usd: round(t.calls ? t.usd : r.usage?.costUsd ?? null), context_per_call: Math.round(t.contextPerCall),
      page_findings_before: res && r.kind === 'pages' ? pagesBefore : '', page_findings_after: res && r.kind === 'pages' ? pagesAfter : '',
      summary: r.summary ?? '',
    });
  }
  // Raw files per build.
  const dest = path.join(out, job.name.replace(/[^\w.-]+/g, '_'));
  const copy = (from, to) => { try { if (existsSync(from) && statSync(from).isFile()) { mkdirSync(path.dirname(to), { recursive: true }); copyFileSync(from, to); } } catch { /* skip */ } };
  const copyDir = (from, to, keep = () => true) => { try { for (const name of readdirSync(from)) if (keep(name)) copy(path.join(from, name), path.join(to, name)); } catch { /* missing */ } };
  copyDir(path.join(job.workspace, 'qa', 'reports', 'factory'), path.join(dest, 'checks'), (n) => /\.(json|md)$/.test(n));
  copyDir(path.join(job.workspace, 'qa', 'reports'), path.join(dest, 'fix-results'), (n) => /^fix-(complete-)?\d+.*\.md$/.test(n));
  copyDir(path.join(job.workspace, 'factory', 'logs'), path.join(dest, 'logs'), (n) => /^(fix-\d+|qa-\d+|clone-0)\.(events\.jsonl|log)$/.test(n));
  copyDir(path.join(job.workspace, 'factory', 'logs', 'fix-prompts'), path.join(dest, 'fix-prompts'));
  copyDir(path.join(job.workspace, 'factory'), path.join(dest, 'fix-prompts-single-session'), (n) => /^fix-prompt-\d+\.md$/.test(n));
  copy(path.join(job.workspace, 'factory', 'steps-build.json'), path.join(dest, 'steps-build.json'));
  copy(path.join(job.workspace, 'factory', 'fix-rounds.jsonl'), path.join(dest, 'fix-rounds.jsonl'));
}

writeFileSync(path.join(out, 'usage-calls.jsonl'), usage.map((l) => JSON.stringify(l)).join('\n') + '\n');
writeFileSync(path.join(out, 'fix-rounds.jsonl'), records.map((r) => JSON.stringify(r)).join('\n') + (records.length ? '\n' : ''));
writeFileSync(path.join(out, 'rounds.csv'), csv(roundRows, ['build', 'round', 'mode', 'models', 'steps', 'calls', 'input', 'output', 'cache_read', 'cache_write', 'cost_usd', 'context_per_call', 'minutes', 'findings_before', 'findings_after', 'fixed', 'added', 'score_before', 'score_after', 'clicks_before', 'clicks_after', 'text_before', 'text_after', 'usd_per_fixed', 'usd_per_score_point', 'checked_after']));
writeFileSync(path.join(out, 'steps.csv'), csv(stepRows, ['build', 'round', 'step', 'kind', 'label', 'pages', 'model', 'escalated', 'max_turns', 'findings_listed', 'findings_omitted', 'finding_kinds', 'prompt_chars', 'outcome', 'detail', 'minutes', 'calls', 'input', 'output', 'cache_read', 'cache_write', 'cost_usd', 'context_per_call', 'page_findings_before', 'page_findings_after', 'summary']));
writeFileSync(path.join(out, 'stages.csv'), csv(stageRows, ['build', 'purpose', 'model', 'calls', 'sessions', 'input', 'output', 'cache_read', 'cache_write', 'cost_usd', 'context_per_call', 'minutes']));
// The data dictionary (fix-data-README.md next to this script), when it is there.
try { copyFileSync(path.join(path.dirname(fileURLToPath(import.meta.url)), 'fix-data-README.md'), path.join(out, 'README.md')); } catch { /* not copied */ }
console.log(JSON.stringify({ out, builds: jobs.length, usageLines: usage.length, records: records.length, rounds: roundRows.length, steps: stepRows.length }));
