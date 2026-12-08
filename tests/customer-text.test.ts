// What customers of the web version read about a build (server/factory/customer-text.ts), and the
// session's last activity line (runner.ts): plain words, "AI engine", credits, Manasites — and a
// finished build never ends its log with an error.
import { describe, expect, it } from 'vitest';
import { HOSTED_AI_PAUSED, HOSTED_BUDGET_STOP, hostedActivityText, hostedDetail } from '../server/factory/customer-text';
import { limitDetail } from '../server/factory/runner';
import { HOSTED_LIMIT_PAUSE_MS, limitOpensAt } from '../server/factory/scheduler';
import { limitStopText } from '../server/factory/convergence';

describe('a limit of the AI engine\'s own account (spending limit / no credit)', () => {
  const said = 'invalid_request_error (HTTP 400): You have reached your specified API usage limits. You will regain access on 2026-12-01 at 00:00 UTC.';
  it('gets its own stop line with the date it opens again, and the queue knows that date', () => {
    const detail = limitDetail(said, null);
    expect(detail).toBe('AI engine spending limit reached — it opens again on 2026-12-01 at 00:00 UTC. Raise the limit or add credit with the AI provider, then press Resume.');
    expect(limitStopText(detail)).toBe(detail);
    expect(limitOpensAt(detail)).toBe(Date.parse('2026-12-01T00:00:00Z'));
    expect(limitDetail('billing_error (HTTP 402): Insufficient credits', null)).toMatch(/^AI engine spending limit reached\. Raise/);
  });
  it('keeps the plan window and the general line as before', () => {
    expect(limitDetail('anything', Date.parse('2026-11-30T05:00:00Z'))).toBe('AI plan limit reached — resets at 2026-11-30T05:00:00.000Z');
    expect(limitOpensAt('AI plan limit reached — resets at 2026-11-30T05:00:00.000Z')).toBe(Date.parse('2026-11-30T05:00:00Z'));
    expect(limitDetail('rate_limit_error (HTTP 429): slow down', null)).toBe('CLI output mentioned a usage/rate limit');
    expect(limitStopText('CLI output mentioned a usage/rate limit')).toBe('Usage limit reached — retry later');
    expect(limitOpensAt('Usage limit reached — retry later')).toBeNull();
    expect(HOSTED_LIMIT_PAUSE_MS).toBeLessThanOrEqual(10 * 60_000);
  });
});

describe('hostedDetail (the status line online)', () => {
  it('turns the engine budget stop into credits words that do not claim the whole budget is gone', () => {
    const text = hostedDetail('Build budget reached: $1.68 spent of the $2.50 cap (the next request could cost up to $0.90). Raise "Budget per build" in Settings, then press Resume.');
    expect(text).toBe(HOSTED_BUDGET_STOP);
    expect(text).not.toMatch(/\$|whole budget/);
  });

  it('drops server paths, and says Manasites and "AI engine"', () => {
    expect(hostedDetail('Iterations exhausted at 85.0% (< 92%). Report: C:\\builds\\acc 1\\shop\\qa\\reports\\factory\\qa-summary-3.md · restored best iteration 2 (score 88.0%) over final (score 85.0%)'))
      .toBe('Stopped at 85% match (goal 92%): no fix rounds left. · restored best round 2 (score 88.0%) over final (score 85.0%)');
    expect(hostedDetail('Stopped: score stalled at 80.0% for two iterations. Report: /var/lib/builds/x/qa-summary.md')).toBe('Stopped: the match stayed at 80% for two rounds.');
    expect(hostedDetail('Building with Manasites Cloud (2 of 9 steps done)')).toBe('Building the theme (2 of 9 steps done)');
    expect(hostedDetail('Interrupted by several server restarts — press Resume when Manasites is stable')).toBe('Interrupted by several server restarts — press Resume when Manasites is stable');
    expect(hostedDetail('Manasites Cloud asked the app to slow down. Press Resume in a few minutes.')).toBe('Manasites asked the app to slow down. Press Resume in a few minutes.');
  });

  it('never names the AI vendor or its key', () => {
    for (const raw of ['Manasites Engine needs an Anthropic API key: add one in Settings → AI engines (Anthropic), or set MANASITES_ENGINE_API_KEY.', 'Could not launch the Claude CLI — check the path in Settings.']) {
      const text = hostedDetail(raw)!;
      expect(text).toBe('The AI engine could not start. Press Retry in a few minutes.');
    }
    expect(hostedDetail('Manasites Engine: overloaded_error')).toBe('The AI engine stopped: overloaded_error');
    expect(hostedDetail(null)).toBeNull();
  });

  it('a limit of the AI engine (its account or its usage) reads as a plain pause, without the vendor\'s error (2026-11-29)', () => {
    const seen = '"Getting ready" did not finish after 2 tries (Manasites Engine: invalid_request_error (HTTP 400): You have reached your specified API usage limits. You will regain access on 2026-12-01 at 00:00 UTC.). Check qa/reports, then press Resume.';
    for (const raw of [seen, 'AI engine spending limit reached — it opens again on 2026-12-01 at 00:00 UTC. Raise the limit or add credit with the AI provider, then press Resume.', 'AI plan limit reached — resets at 2026-12-01T00:00:00.000Z', 'Usage limit reached — retry later']) {
      expect(hostedDetail(raw)).toBe(HOSTED_AI_PAUSED);
    }
    // Any other step the Cloud gave up on: no raw engine error, no server folder.
    expect(hostedDetail('"Planning the pages" did not finish after 2 tries (Manasites Engine: api_error (HTTP 500): Internal server error). Check qa/reports, then press Resume.'))
      .toBe('"Planning the pages" did not finish after 2 tries. Press Resume to try again.');
  });

  it('says how a build ended in plain words (the status toasts show this text as is)', () => {
    expect(hostedDetail('Clone complete — QA skipped (auto-QA off)')).toBe('Theme built — automatic checking was off');
    expect(hostedDetail('Converged at 92.5% after 1 iteration(s)')).toBe('Done — 92.5% match after 1 round');
    expect(hostedDetail('CLI stalled: no CLI activity for 20m')).toBe('Paused: nothing happened for 20 minutes');
    expect(hostedDetail('Canceled by user')).toBe('Anything already built on the draft theme is kept.');
    expect(hostedDetail('Waiting for a free slot')).toBe('Waiting for a free slot');
  });
});

describe('hostedActivityText (the live activity online)', () => {
  it('hides engine dollars and model tiers', () => {
    expect(hostedActivityText('Build budget: $0.00 of $2.50 used so far.')).toBeNull();
    expect(hostedActivityText('Helper started: Check the About page — haiku')).toBe('Helper started: Check the About page');
    expect(hostedActivityText('[About] Helper started: Compare the footer — sonnet (asked for opus; sub-agents never run above this session\'s sonnet tier)')).toBe('[About] Helper started: Compare the footer');
    expect(hostedActivityText('claude-opus-5-5 declined this request; claude-sonnet-5-5 continued it.')).toBe('The AI engine retried a request.');
    expect(hostedActivityText('Session started (Manasites Engine · claude-opus-5-5)')).toBe('Session started (AI engine)');
    expect(hostedActivityText('Browser checks: a headless Chromium starts on the first browser tool call (React site, store and localhost only).')).toBe('Browser checks are on for this build.');
  });

  it('names the build\'s own notes in plain words, and leaves theme files alone', () => {
    expect(hostedActivityText('Writing qa/state/inventory.json')).toBe('Writing the page plan');
    expect(hostedActivityText('Writing qa/reports/final.md')).toBe('Writing the final report');
    expect(hostedActivityText('[Home] Writing factory/steps/page-home.done')).toBe('[Home] Step finished');
    expect(hostedActivityText('Editing qa/state/handles.json')).toBe('Editing build notes');
    expect(hostedActivityText('Check report written: qa/state/inventory.json')).toBe('Saved the page plan');
    expect(hostedActivityText('Picture taken: qa/screens/home-desktop.png')).toBe('Picture taken');
    expect(hostedActivityText('Read qa/state/inventory.json before changing it (it already exists).')).toBe('Read the page plan before changing it (it already exists).');
    expect(hostedActivityText('Writing sections/demo-hero.liquid')).toBe('Writing sections/demo-hero.liquid');
    expect(hostedActivityText('Created: templates/index.json')).toBe('Created: templates/index.json');
    expect(hostedActivityText('Reading your website and planning the pages: Home and About.')).toBe('Reading your website and planning the pages: Home and About.');
  });
});

describe('the session\'s last activity line', () => {
  it('reads "Session finished" when the session wrote its completion file, even after a budget stop', async () => {
    const { describeStreamEvent, finalSessionLine } = await import('../server/factory/runner');
    const [budgetLine] = describeStreamEvent({ type: 'result', is_error: true, manasites: { status: 'budget' } }, '/w');
    expect(budgetLine).toEqual({ kind: 'err', text: 'Session stopped at the build budget' });
    // A log written before 2026-12-06 has the old field name.
    expect(describeStreamEvent({ type: 'result', is_error: true, themebot: { status: 'budget' } }, '/w')).toEqual([budgetLine]);
    expect(finalSessionLine(budgetLine, 'final')).toEqual({ kind: 'ok', text: 'Session finished' });
    expect(finalSessionLine(budgetLine, 'sentinel')).toEqual({ kind: 'ok', text: 'Session finished' });
    // Without its completion file the run really stopped: the line stays.
    expect(finalSessionLine(budgetLine, 'budget')).toEqual(budgetLine);
    const [errorLine] = describeStreamEvent({ type: 'result', is_error: true }, '/w');
    expect(finalSessionLine(errorLine, 'exit')).toEqual({ kind: 'err', text: 'Session ended with an error' });
    expect(describeStreamEvent({ type: 'result', is_error: false }, '/w')).toEqual([{ kind: 'ok', text: 'Session finished' }]);
  });
});

describe('a command the build may not run', () => {
  const refused = (text: string) => ({ type: 'user', message: { content: [{ type: 'tool_result', tool_use_id: 't1', is_error: true, content: text }] } });
  const plain = { kind: 'err', text: 'A command was outside the build\'s allowed list, so it was skipped. The AI engine carries on another way.' };

  it('reads as a plain skipped-command line, not the CLI\'s permission text (wordings seen in real build logs)', async () => {
    const { describeStreamEvent } = await import('../server/factory/runner');
    for (const text of [
      'Permission to use Bash has been denied. IMPORTANT: You *may* attempt to accomplish this action using other tools.',
      'This Bash command contains multiple operations. The following part requires approval: cd "C:/x" && ls y',
      'Commands that change directories and perform write operations require explicit approval to ensure paths are evaluated correctly.',
      'This command requires approval',
      'Claude requested permissions to edit C:\\Users\\u\\.claude\\x.mjs which is a sensitive file.',
    ]) expect(describeStreamEvent(refused(text), '/w')).toEqual([plain]);
  });

  it('leaves real tool errors as they are', async () => {
    const { describeStreamEvent } = await import('../server/factory/runner');
    expect(describeStreamEvent(refused('Error: ENOENT: no such file or directory'), '/w')).toEqual([{ kind: 'err', text: 'Error: ENOENT: no such file or directory' }]);
  });

  it('the workspace allow-list covers the read-only commands the build instructions name', async () => {
    const { readFile } = await import('node:fs/promises');
    const settings = JSON.parse(await readFile('templates/factory/workspace/.claude/settings.json.tpl', 'utf8')) as { permissions: { allow: string[]; deny: string[] } };
    for (const rule of ['Bash(grep:*)', 'Bash(find:*)', 'Bash(diff:*)', 'Bash(echo:*)', 'Bash(sed -n:*)', 'Bash(node:*)']) expect(settings.permissions.allow).toContain(rule);
    expect(settings.permissions.deny).toContain('Bash(rm -rf:*)');
    for (const file of ['cloud/recipe/common/header.md', 'templates/factory/commands/clone-theme.md', 'templates/factory/prompts/fix-session.md']) {
      expect(await readFile(file, 'utf8')).toContain('Shell commands: the permission list is strict');
    }
  });
});
