// What a customer of the web version (hosted mode) reads about a build. The server keeps its own
// wording (desktop app, logs, tests); these turn it into the words the web app shows: "AI engine",
// never a model or vendor name; credits, never engine dollars; Manasites, never an old name; no server
// paths or file names from the build's own notes. Callers apply them only when config.hosted is on.

const BRAND = 'Manasites';

/** The budget stop in credits terms: the engine's own text counts engine dollars against its cap. */
export const HOSTED_BUDGET_STOP = 'This build stopped at its budget: what is left is not enough for its next step. Raise this build’s budget to carry on.';

/** A build stopped by a limit of the AI engine (its account, or its usage). Resume queues it: while
 *  the queue is paused it waits ("Waiting — the AI engine is paused …") and starts by itself. */
export const HOSTED_AI_PAUSED = 'The AI engine is not available right now, so this build paused. If you press Resume, it waits in line and starts when the AI engine is back.';

/** A check that could not read the draft theme on too many pages: it gave no score and started no fix round. */
export const HOSTED_CHECK_FAILED_THEME = 'The check could not read the draft theme on several pages, so it gave no score and no fix round ran. Nothing was charged for it. Press Run check to try again; if it happens again, contact Manasites support.';
/** A check that could not get past the store's own password page (a locked store, no or a wrong
 *  store password on the build). The build page shows a "Store password" field with this text. */
export const HOSTED_CHECK_STORE_PASSWORD = 'The check could not open your store: it asks for a password. Enter the store password below, then press Save and run check. Nothing was charged for the check.';

/** The raw stop text of a check that saw the storefront password page. Two wordings: the server's own
 *  check (templates/factory/qa/section-compare.mjs, via qa.ts): "QA capture failed — the check could not
 *  read the draft theme on 26 of 26 pages (the storefront password page showed instead of the theme)";
 *  the Cloud check (cloud/src/qa/segment.ts, via qa-cloud.ts): "… the storefront password page is still
 *  showing — check the store password". */
const STORE_PASSWORD_STOP = /storefront password page (?:showed instead of the theme|is still showing)/i;

/** 2026-12-13: the same stop from a build step (the AI's BLOCKED.md: "The storefront … is
 *  password-protected, and no password is on disk"), and the server's own refusal to start a build
 *  on a locked store with no password (routes.ts storePasswordMissing). */
const RECIPE_PASSWORD_BLOCK = /^#\s*BLOCKED[\s\S]*(?:password-protected|redirects? to `?\/password|store pass:)/i;
export const STORE_LOCKED_DETAIL = 'Waiting for the store password: your store asks visitors for a password, so the build cannot open its pages. Enter the store password below, then press Save and resume. Everything built so far is kept.';
/** Rebuild on a locked store with no password (routes.ts /jobs/:id/rebuild): saving it starts the rebuild. */
export const STORE_REBUILD_LOCKED_DETAIL = 'Waiting for the store password to rebuild: your store asks visitors for a password, so the rebuild cannot open its pages. Enter the store password below, then press Save and rebuild.';
export const STORE_PASSWORD_RESUME_TEXT = 'The build could not open your store: it asks visitors for a password. Enter the store password below, then press Save and resume. Everything built so far is kept.';

/** True when a build stopped because its check could not get past the store's password page. */
export function needsStorePassword(job: { status_detail?: string | null; error?: string | null; delivery?: string | null }): boolean {
  if (job.delivery === 'download') return false; // a Manasites build store: its password is ours
  if (storePasswordResume(job)) return true;
  return [job.status_detail, job.error].some((text) => Boolean(text) && /QA capture failed/i.test(text!) && STORE_PASSWORD_STOP.test(text!));
}

/** The password stop came from a build step (or the start refusal): saving the password resumes the
 *  build. (A stop of the check alone runs the check again instead.) */
export function storePasswordResume(job: { status_detail?: string | null; delivery?: string | null }): boolean {
  if (job.delivery === 'download') return false;
  const text = job.status_detail ?? '';
  return text.startsWith('Waiting for the store password') || RECIPE_PASSWORD_BLOCK.test(text);
}

/** The password stop came from Rebuild: saving the password starts the rebuild (not a resume). */
export function storePasswordRebuild(job: { status_detail?: string | null; delivery?: string | null }): boolean {
  return job.delivery !== 'download' && (job.status_detail ?? '').startsWith('Waiting for the store password to rebuild');
}

/** A check that could not open most pages of the customer's website. */
/** The capture-health guard stopped a check because most pages of the website showed its home page. */
export const HOSTED_CHECK_FAILED_HOME = 'The check could not find most pages of your website: their addresses open your home page instead. So it gave no score, and no fix round ran. Nothing was charged for it. Your theme\'s pages are built: press Preview draft theme to look at them.';
export const HOSTED_CHECK_FAILED_SITE = 'The check could not open most pages of your website, so it gave no score and no fix round ran. Nothing was charged for it. Make sure your website is online, then press Run check.';
/** A build without the website's source files. */
export const HOSTED_SOURCE_MISSING = 'This build needs your website\'s files: a .zip of its source code. Start a new build and add the .zip in the first step.';

const rebrand = (text: string) => text
  .replace(/\b(?:ThemeBot|Manasites) Engine\b/g, 'the AI engine')
  .replace(/\b(?:ThemeBot|Manasites) Cloud\b/g, BRAND)
  .replace(/\b(?:ThemeBot|Vibeport)\b/g, BRAND);

/** A build's status line (status_detail / error) as the web version shows it. */
export function hostedDetail(text: string | null): string | null {
  if (!text) return text;
  if (/^Build budget reached/i.test(text)) return HOSTED_BUDGET_STOP;
  // A limit of the AI engine's own account (spending limit, no credit) or a usage limit: nothing the
  // customer can fix, and the vendor's words (HTTP 400, "API usage limits") are not for them.
  if (/^(?:AI engine spending limit|AI plan limit|Usage limit reached)|API usage limits?\b|credit balance is too low/i.test(text)) return HOSTED_AI_PAUSED;
  // The engine (or its key) could not start: nothing the customer can fix, and no vendor names.
  if (/Anthropic|API key|Claude CLI|Cannot launch/i.test(text)) return 'The AI engine could not start. Press Retry in a few minutes.';
  // The capture-health guard stopped a check (qa.ts / qa-cloud.ts): no score, no fix round, no charge.
  if (/QA capture failed — the check could not read the React site.*shows its home page/i.test(text)) return HOSTED_CHECK_FAILED_HOME;
  if (/QA capture failed — the check could not read the React site/i.test(text)) return HOSTED_CHECK_FAILED_SITE;
  if (/QA capture failed/i.test(text) && STORE_PASSWORD_STOP.test(text)) return HOSTED_CHECK_STORE_PASSWORD;
  if (text.startsWith('Waiting for the store password')) return text;
  if (RECIPE_PASSWORD_BLOCK.test(text)) return STORE_PASSWORD_RESUME_TEXT;
  if (/QA capture failed/i.test(text)) return HOSTED_CHECK_FAILED_THEME;
  // The build has no React source (a link-only build): the AI's own BLOCKED.md text is not for customers.
  if (/React source missing|react_files\/?` (?:exists but )?is (?:completely )?empty/i.test(text)) return HOSTED_SOURCE_MISSING;
  const pct = (value: string) => `${value.replace(/\.0$/, '')}%`;
  return rebrand(text
    .replace(/^Building with (?:ThemeBot|Manasites) Cloud/, 'Building the theme')
    .replace(/^(?:ThemeBot|Manasites) Engine: /, 'The AI engine stopped: ')
    // "… Report: C:\builds\…\qa-summary-3.md" — a path on the server.
    .replace(/\s*Report: .*?(?= · |$)/, '')
    // A step the Cloud gave up on: "(Manasites Engine: invalid_request_error (HTTP 400): …)" is the
    // engine's raw error, and qa/reports is a folder on the server.
    .replace(/ \((?:(?:ThemeBot|Manasites) Engine|the AI engine): .*\)(?=\. (?:Check|Press) )/, '')
    .replace(/ Check qa\/reports, then press Resume\./, ' Press Resume to try again.')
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
