// Free test T1 of the cost plan: run the fix-round planner on saved checks, with no AI.
//   npx tsx scripts/hosted/fix-plan-replay.mts <export folder>   (fix-data-export.mjs output, plus
//   <build>/state/handles.json for each build)
// Prints, per build and check: findings, notes (not work), fixable findings, and the planned steps;
// flags two steps of one round that would change the same template.
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fixPagesOf, planFixRound } from '../../server/factory/fix-steps';
import type { QaIssue } from '../../server/factory/qa';

const root = process.argv[2];
if (!root) { console.error('usage: fix-plan-replay.mts <export folder>'); process.exit(2); }
const read = (file: string) => { try { return JSON.parse(readFileSync(file, 'utf8')); } catch { return null; } };

for (const build of readdirSync(root, { withFileTypes: true }).filter((entry) => entry.isDirectory()).map((entry) => entry.name).sort()) {
  const dir = path.join(root, build);
  const checks = path.join(dir, 'checks');
  if (!existsSync(checks)) continue;
  // A throwaway workspace with the two files fixPagesOf reads.
  const ws = mkdtempSync(path.join(tmpdir(), 'replay-'));
  mkdirSync(path.join(ws, 'qa', 'state'), { recursive: true });
  mkdirSync(path.join(ws, 'factory'), { recursive: true });
  if (existsSync(path.join(dir, 'state', 'handles.json'))) copyFileSync(path.join(dir, 'state', 'handles.json'), path.join(ws, 'qa', 'state', 'handles.json'));
  if (existsSync(path.join(dir, 'steps-build.json'))) copyFileSync(path.join(dir, 'steps-build.json'), path.join(ws, 'factory', 'steps-build.json'));
  const pages = await fixPagesOf(ws);
  const iterations = readdirSync(checks).map((file) => /^sections-(\d+)\.json$/.exec(file)?.[1]).filter(Boolean).map(Number).sort((a, b) => a - b);
  for (const n of iterations) {
    const sections = read(path.join(checks, `sections-${n}.json`));
    const clicks = read(path.join(checks, `interactions-${n}.json`));
    const issues: QaIssue[] = [...(sections?.issues ?? []), ...(clicks?.issues ?? [])];
    const round = planFixRound(issues, pages, { iteration: n, fixCap: 'opus', previous: [] });
    console.log(`\n${build} — check ${n}: ${issues.length} findings, ${round.notes} notes (not work), ${round.fixable} fixable → ${round.steps.length} step(s)`);
    const templatesOf = new Map<string, string>();
    for (const step of round.steps) {
      const templates = [...new Set(step.pages.map((page) => page.template).filter(Boolean))];
      const kinds = step.issues.reduce<Record<string, number>>((out, issue) => { out[issue.kind] = (out[issue.kind] ?? 0) + 1; return out; }, {});
      console.log(`  - ${step.kind.padEnd(7)} ${step.label.slice(0, 60).padEnd(60)} ${step.model} · ${step.issues.length}+${step.omitted} findings · ${step.maxTurns} turns · ${JSON.stringify(kinds)}`);
      if (step.kind === 'pages') for (const template of templates) {
        const other = templatesOf.get(template!);
        if (other) console.log(`    ! shares ${template} with step "${other}"`);
        templatesOf.set(template!, step.label);
      }
    }
  }
}
