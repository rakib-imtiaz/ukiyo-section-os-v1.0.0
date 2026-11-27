#!/usr/bin/env node
// What one build cost, step by step: reads the owner's Usage CSV (Usage page → CSV) or the server's
// AI usage log (ai-usage.jsonl) and prints a Markdown report — per phase, per model, tokens, cache
// share, cost per page and what the customer was charged at the markup.
//
//   node scripts/hosted/cost-report.mjs <usage.csv|ai-usage.jsonl> [--build <name or id>] [--markup 2]
//
// Without --build it reports every build in the file, newest first.
import { readFileSync } from 'node:fs';

const args = process.argv.slice(2);
const flag = (name, fallback = null) => { const at = args.indexOf(name); return at >= 0 ? args[at + 1] : fallback; };
const file = args.find((arg, index) => !arg.startsWith('--') && !['--build', '--markup'].includes(args[index - 1]));
if (!file) { console.error('Usage: node scripts/hosted/cost-report.mjs <usage.csv|ai-usage.jsonl> [--build <name or id>] [--markup 2]'); process.exit(1); }
const wanted = flag('--build')?.toLowerCase() ?? null;
const markup = Number(flag('--markup', '2'));

/** RFC 4180-ish: quoted fields may hold commas, quotes ("") and newlines. */
function parseCsv(text) {
  const rows = []; let row = []; let field = ''; let quoted = false;
  for (let i = 0; i < text.length; i += 1) {
    const char = text[i];
    if (quoted) {
      if (char === '"' && text[i + 1] === '"') { field += '"'; i += 1; } else if (char === '"') quoted = false; else field += char;
    } else if (char === '"') quoted = true;
    else if (char === ',') { row.push(field); field = ''; }
    else if (char === '\n' || char === '\r') { if (char === '\r' && text[i + 1] === '\n') i += 1; row.push(field); rows.push(row); row = []; field = ''; }
    else field += char;
  }
  if (field || row.length) { row.push(field); rows.push(row); }
  return rows.filter((cells) => cells.some((cell) => cell.trim()));
}

function readLines(path) {
  const text = readFileSync(path, 'utf8');
  if (path.endsWith('.jsonl')) {
    return text.split('\n').filter((raw) => raw.trim()).flatMap((raw) => {
      try {
        const line = JSON.parse(raw);
        return typeof line.usd === 'number' ? [{ at: line.at, build: line.jobName ?? '', buildId: line.job ?? '', purpose: line.purpose ?? (line.job ? 'build' : 'internal'), model: line.model, input: +line.input || 0, output: +line.output || 0, cacheRead: +line.cacheRead || 0, cacheWrite: +line.cacheWrite || 0, usd: line.usd }] : [];
      } catch { return []; }
    });
  }
  const [header, ...rows] = parseCsv(text);
  const col = (name) => header.indexOf(name);
  return rows.map((cells) => ({
    at: Date.parse(cells[col('when')]), build: cells[col('build')], buildId: cells[col('build_id')], purpose: cells[col('purpose')], model: cells[col('model')],
    input: +cells[col('input_tokens')] || 0, output: +cells[col('output_tokens')] || 0, cacheRead: +cells[col('cache_read_tokens')] || 0, cacheWrite: +cells[col('cache_write_tokens')] || 0, usd: +cells[col('cost_usd')] || 0,
  }));
}

/** The recipe's step titles → the phases worth comparing between builds. */
function phaseOf(purpose) {
  const step = purpose.replace(/^build: /, '');
  if (/^fix \d+$/i.test(purpose) || /^Fix round/i.test(step)) return 'Fix rounds';
  if (/^Building page:/.test(step)) return 'Pages: build';
  if (/^Checking page:/.test(step)) return 'Pages: check';
  return { 'Getting ready': 'Getting ready', 'Planning the pages': 'Planning', 'Setting up the theme': 'Theme setup', 'Setting up the store': 'Store setup', 'Wrapping up': 'Wrap-up', build: 'Whole build (one session)', 'store setup': 'Store setup' }[step] ?? step;
}

const usd = (value) => `$${value.toFixed(value < 1 ? 4 : 2)}`;
const tokens = (value) => value >= 1e6 ? `${(value / 1e6).toFixed(2)}M` : value >= 1e3 ? `${Math.round(value / 1e3)}K` : String(value);
const sum = (list, key) => list.reduce((total, line) => total + line[key], 0);
function table(head, rows) { return [`| ${head.join(' | ')} |`, `|${head.map(() => '---').join('|')}|`, ...rows.map((row) => `| ${row.join(' | ')} |`)].join('\n'); }
function grouped(list, key) {
  const map = new Map();
  for (const line of list) { const name = key(line); map.set(name, [...(map.get(name) ?? []), line]); }
  return [...map.entries()].sort((a, b) => sum(b[1], 'usd') - sum(a[1], 'usd'));
}

const all = readLines(file).filter((line) => line.buildId || line.build);
const builds = grouped(all, (line) => line.buildId || line.build)
  .filter(([id, lines]) => !wanted || id.toLowerCase() === wanted || lines[0].build.toLowerCase().includes(wanted))
  .sort((a, b) => Math.max(...b[1].map((line) => line.at)) - Math.max(...a[1].map((line) => line.at)));
if (!builds.length) { console.error(wanted ? `No build matches "${wanted}".` : 'No build lines in this file.'); process.exit(1); }

for (const [id, lines] of builds) {
  const total = sum(lines, 'usd');
  const prompt = sum(lines, 'input') + sum(lines, 'cacheRead') + sum(lines, 'cacheWrite');
  const pages = new Set(lines.filter((line) => /Building page:/.test(line.purpose)).map((line) => line.purpose)).size;
  const fixes = new Set(lines.filter((line) => phaseOf(line.purpose) === 'Fix rounds').map((line) => line.purpose)).size;
  const start = Math.min(...lines.map((line) => line.at)); const end = Math.max(...lines.map((line) => line.at));
  console.log(`## ${lines[0].build || id} (${id})\n`);
  console.log(`- **AI cost:** ${usd(total)} · **charged at ×${markup}:** ${usd(total * markup)} · ${lines.length} AI calls · ${pages} page(s) · ${fixes} fix round(s)`);
  console.log(`- **Tokens:** ${tokens(prompt)} prompt (${prompt ? Math.round(sum(lines, 'cacheRead') / prompt * 100) : 0}% read from cache) · ${tokens(sum(lines, 'output'))} output`);
  if (pages) console.log(`- **Per page:** ${usd(total / pages)} AI (everything ÷ pages) · page build steps alone ${usd(sum(lines.filter((line) => phaseOf(line.purpose) === 'Pages: build'), 'usd') / pages)}`);
  console.log(`- **Time span:** ${new Date(start).toISOString().slice(0, 16).replace('T', ' ')} → ${new Date(end).toISOString().slice(11, 16)} UTC (${Math.round((end - start) / 60000)} min)\n`);
  console.log(table(['Phase', 'AI cost', 'Share', 'Calls', 'Prompt', 'Cached', 'Output'], grouped(lines, (line) => phaseOf(line.purpose)).map(([phase, group]) => {
    const groupPrompt = sum(group, 'input') + sum(group, 'cacheRead') + sum(group, 'cacheWrite');
    return [phase, usd(sum(group, 'usd')), `${Math.round(sum(group, 'usd') / total * 100)}%`, group.length, tokens(groupPrompt), `${groupPrompt ? Math.round(sum(group, 'cacheRead') / groupPrompt * 100) : 0}%`, tokens(sum(group, 'output'))];
  })));
  console.log('');
  console.log(table(['Model', 'AI cost', 'Calls', 'Input', 'Cache read', 'Cache write', 'Output'], grouped(lines, (line) => line.model).map(([model, group]) => [model, usd(sum(group, 'usd')), group.length, tokens(sum(group, 'input')), tokens(sum(group, 'cacheRead')), tokens(sum(group, 'cacheWrite')), tokens(sum(group, 'output'))])));
  console.log('');
}
