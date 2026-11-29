// What a customer of the web version (hosted mode) reads about a build. The server keeps its own
// wording (desktop app, logs, tests); these turn it into the words the web app shows: "AI engine",
// never a model or vendor name; credits, never engine dollars; Manasites, never an old name; no server
// paths or file names from the build's own notes. Callers apply them only when config.hosted is on.

const BRAND = 'Manasites';

/** The budget stop in credits terms: the engine's own text counts engine dollars against its cap. */
export const HOSTED_BUDGET_STOP = 'This build stopped at its budget: what is left is not enough for its next step. Raise "Budget per build" in Settings, then press Resume.';

const rebrand = (text: string) => text
  .replace(/\b(?:ThemeBot|Manasites) Engine\b/g, 'the AI engine')
  .replace(/\b(?:ThemeBot|Manasites) Cloud\b/g, BRAND)
  .replace(/\b(?:ThemeBot|Vibeport)\b/g, BRAND);

/** A build's status line (status_detail / error) as the web version shows it. */
export function hostedDetail(text: string | null): string | null {
  if (!text) return text;
  if (/^Build budget reached/i.test(text)) return HOSTED_BUDGET_STOP;
  // The engine (or its key) could not start: nothing the customer can fix, and no vendor names.
  if (/Anthropic|API key|Claude CLI|Cannot launch/i.test(text)) return 'The AI engine could not start. Press Retry in a few minutes.';
  const pct = (value: string) => `${value.replace(/\.0$/, '')}%`;
  return rebrand(text
    .replace(/^Building with (?:ThemeBot|Manasites) Cloud/, 'Building the theme')
    .replace(/^(?:ThemeBot|Manasites) Engine: /, 'The AI engine stopped: ')
    // "… Report: C:\builds\…\qa-summary-3.md" — a path on the server.
    .replace(/\s*Report: .*?(?= · |$)/, '')
    // How a build ended, in the words the build panel uses (the status toasts show this text as is).
    .replace(/^Clone complete — QA skipped \(auto-QA off\)/, 'Theme built — automatic checking was off')
    .replace(/^Converged at ([\d.]+)% after (\d+) iteration\(s\)/, (_all, score: string, count: string) => `Done — ${pct(score)} match after ${count} round${count === '1' ? '' : 's'}`)
    .replace(/^Iterations exhausted at ([\d.]+)% \(< (\d+)%\)\./, (_all, score: string, goal: string) => `Stopped at ${pct(score)} match (goal ${goal}%): no fix rounds left.`)
    .replace(/^Stopped: two consecutive score regressions \(now ([\d.]+)%\) — manual review needed\./, (_all, score: string) => `Stopped: the match got worse twice in a row (now ${pct(score)}). Have a look at the differences.`)
    .replace(/^Stopped: score stalled at ([\d.]+)% for two iterations\./, (_all, score: string) => `Stopped: the match stayed at ${pct(score)} for two rounds.`)
    .replace(/^(?:CLI|Fix session) stalled:\s*no CLI activity for (\d+)m/i, 'Paused: nothing happened for $1 minutes')
    .replace(/^(?:CLI|Fix session) stalled:\s*wall-clock cap (\d+)m exceeded/i, 'Paused: this step ran longer than $1 minutes')
    .replace(/^Interrupted by server (?:restart|shutdown) — press Retry to resume/i, 'Paused because Manasites restarted')
    .replace(/^Paused by user — press Retry to resume/i, 'Paused by you')
    .replace(/^Canceled by user$/, 'Anything already built on the draft theme is kept.')
    .replace(/\biteration\(s\)/g, 'round(s)')
    .replace(/\biterations?\b/g, (word) => (word === 'iteration' ? 'round' : 'rounds')));
}

/** The build's best-known note files (qa/…, factory/…) in plain words; null for any other file. */
function knownNote(file: string): string | null {
  if (/(^|\/)qa\/state\/inventory\.json$/.test(file)) return 'the page plan';
  if (/(^|\/)qa\/reports\/final\.md$/.test(file)) return 'the final report';
  if (/(^|\/)factory\/steps\/[^/]+\.done$/.test(file)) return 'the step as done';
  return null;
}
/** A note file in a "Writing …" / "Saved …" line: its plain name, else "build notes". */
const noteName = (file: string) => knownNote(file) ?? 'build notes';
const NOTE_PATH = /^(?:qa|factory)\//;

/**
 * One line of a build's live activity as the web version shows it, or null to leave it out. Covers
 * the engine's own notes (helper tiers, budget in engine dollars, model fallbacks, browser setup),
 * the build's note files, and the file events the activity route adds ("Check report written: qa/…").
 */
export function hostedActivityText(text: string): string | null {
  // Concurrent Cloud steps prefix their lines with the page: "[Home] …".
  const match = /^(\[[^\]]*\] )?([\s\S]*)$/.exec(text);
  const prefix = match?.[1] ?? '';
  let body = match?.[2] ?? text;
  if (/^Build budget: /.test(body)) return null;   // engine dollars; the panel shows credits
  // A command ("$ node qa/scratch/files.mjs") keeps its real relative paths: "$ node build notes"
  // told nobody what ran (2026-11-29).
  if (/^\$ /.test(body)) return prefix + rebrand(body.replace(/\bclaude-(?:opus|sonnet|haiku)[\w.-]*/gi, 'AI engine'));
  body = body
    .replace(/^Session started \(.*\)$/, 'Session started (AI engine)')
    .replace(/^(Helper started: .*?) — (?:haiku|sonnet|opus)\b.*$/i, '$1')
    .replace(/^\S+ declined this request; \S+ continued it\.$/, 'The AI engine retried a request.')
    .replace(/^Browser checks: a headless Chromium starts.*$/, 'Browser checks are on for this build.')
    .replace(/^Browser checks are not available:.*$/, 'Browser checks are not available for this build.')
    .replace(/^(Writing|Editing|Reading) (\S+)$/, (all, verb: string, file: string) => (NOTE_PATH.test(file) ? (/\.done$/.test(file) ? 'Step finished' : `${verb} ${noteName(file)}`) : all))
    .replace(/^(Picture taken|Check report written|Created|Updated): (\S+)$/, (all, _what: string, file: string) => (!NOTE_PATH.test(file) ? all
      : /\.png$/i.test(file) ? 'Picture taken'
      : /\.done$/.test(file) ? 'Step finished'
      : `Saved ${noteName(file)}`))
    // Anywhere else in a line (tool errors, the AI's own notes): plain names for the best-known
    // notes, the real relative path for every other file ("grep: build notes: No such file" was
    // unreadable).
    .replace(/(?<![\w/])(?:qa|factory)\/[\w./-]*[\w-]/g, (file) => knownNote(file) ?? file)
    .replace(/\bclaude-(?:opus|sonnet|haiku)[\w.-]*/gi, 'AI engine');
  return prefix + rebrand(body);
}

/**
 * Drops a line that repeats the line before it with the same text in the same second (seven
 * "Saved build notes" in one second, 2026-11-29). Lines must be sorted by time.
 */
export function dedupeActivity<T extends { at: number; text: string }>(events: T[]): T[] {
  const out: T[] = [];
  for (const entry of events) {
    const last = out[out.length - 1];
    if (last && last.text === entry.text && Math.floor(last.at / 1000) === Math.floor(entry.at / 1000)) continue;
    out.push(entry);
  }
  return out;
}
