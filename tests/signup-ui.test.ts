// The sign-in page's "Create an account" path (src/hosted/signup.ts) and the build form's credit line
// (NewJobWizard HostedBudgetLine): direct links, the copy per sign-up mode (starting credit from the
// server, never hard-coded), Google failure messages, and the budget limited to the free credits.
import { describe, expect, it, vi } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { createElement } from 'react';

// The wizard's modules read window.location when they load (the setup-video address).
vi.hoisted(() => { (globalThis as { window?: unknown }).window ??= { location: { port: '', protocol: 'http:', hostname: 'localhost' } }; });

import { googleFailureFromHash, googleFailureIsSignup, googleFailureText, googleStartUrl, signupCopy, wantsSignup } from '../src/hosted/signup';
import { HostedBudgetLine } from '../src/factory/NewJobWizard';

describe('Create an account: direct links', () => {
  it('?signup=1, ?signup and #signup open it; other addresses do not', () => {
    expect(wantsSignup('?signup=1', '')).toBe(true);
    expect(wantsSignup('?signup', '#builds')).toBe(true);
    expect(wantsSignup('?utm_source=site&signup=1', '')).toBe(true);
    expect(wantsSignup('', '#signup')).toBe(true);
    expect(wantsSignup('', '#/signup')).toBe(true);
    expect(wantsSignup('', '#signup?google=invite')).toBe(true);
    expect(wantsSignup('?signup=0', '')).toBe(false);
    expect(wantsSignup('', '#signin')).toBe(false);
    expect(wantsSignup('', '#signups-report')).toBe(false);
    expect(wantsSignup('', '')).toBe(false);
  });
});

describe('Create an account: copy per sign-up mode', () => {
  it('open: names the starting credit the server gave', () => {
    expect(signupCopy({ mode: 'open', creditsUsd: 5, google: false, supportEmail: null }).line).toContain('Get $5.00 free credit to try a build.');
    expect(signupCopy({ mode: 'open', creditsUsd: 12.5, google: false, supportEmail: null }).line).toContain('$12.50');
    expect(signupCopy({ mode: 'open', creditsUsd: 0, google: false, supportEmail: null }).line).not.toContain('$');
  });
  it('invite: says a code is needed; closed: says ask for an invite; unknown: neutral, no amount', () => {
    expect(signupCopy({ mode: 'invite', creditsUsd: 5, google: false, supportEmail: null }).line).toMatch(/^New accounts need an invite code right now\. With a valid code you get \$5\.00 free credit/);
    const closed = signupCopy({ mode: 'closed', creditsUsd: 5, google: false, supportEmail: null });
    expect(closed.title).toBe('Sign-ups are closed');
    expect(closed.line).toContain('Ask for an invite');
    expect(closed.line).not.toContain('$');
    expect(signupCopy(null).line).not.toContain('$');
    expect(signupCopy({ mode: null, creditsUsd: null, google: true, supportEmail: null }).title).toBe('Create your account');
  });
  it('never names the AI vendor', () => {
    for (const mode of ['open', 'invite', 'closed', null] as const) expect(JSON.stringify(signupCopy({ mode, creditsUsd: 5, google: true, supportEmail: null }))).not.toMatch(/claude|anthropic/i);
  });
});

describe('Continue with Google', () => {
  it('reads why Google came back without signing in, and which path to show', () => {
    expect(googleFailureFromHash('#signin?google=invite')).toBe('invite');
    expect(googleFailureFromHash('#signin')).toBeNull();
    expect(googleFailureFromHash('#builds?google=failed')).toBeNull();
    expect(googleFailureText('closed')).toBe('Sign-ups are closed right now. Ask for an invite.');
    expect(googleFailureText('something-new')).toBe(googleFailureText('failed'));
    expect(googleFailureIsSignup('invite')).toBe(true);
    expect(googleFailureIsSignup('cancelled')).toBe(false);
  });
  it('starts on the server, carrying the invite code', () => {
    expect(googleStartUrl(null)).toBe('/api/hosted/auth/google/start');
    expect(googleStartUrl('MS-ABCD-EFGH')).toBe('/api/hosted/auth/google/start?invite=MS-ABCD-EFGH');
  });
});

describe('build form: budget limited to the free credits', () => {
  const line = (settings: Parameters<typeof HostedBudgetLine>[0]['settings']) => renderToStaticMarkup(createElement(HostedBudgetLine, { settings })).replace(/<[^>]+>/g, '');
  it('$5 free with a $10 budget: the build may use $5 and the form says why', () => {
    const text = line({ budgetUsd: 10, maxBudgetUsd: 500, markup: 2, engine: 'themebot', availableUsd: 5, buildBudgetUsd: 5, budgetLimitedByCredits: true, minRunUsd: 1 });
    expect(text).toContain('It can use up to $5.00 of credits: all your free credit.');
    expect(text).toContain('Your “Budget per build” is $10.00, so this build is limited to what you have.');
  });
  it('enough credit: the plain budget line; under $1 free: says a build needs at least $1.00', () => {
    expect(line({ budgetUsd: 10, maxBudgetUsd: 500, markup: 2, engine: 'themebot', availableUsd: 20, buildBudgetUsd: 10, budgetLimitedByCredits: false, minRunUsd: 1 })).toContain('It can use up to $10.00 of credits (your “Budget per build”).');
    expect(line({ budgetUsd: 10, maxBudgetUsd: 500, markup: 2, engine: 'themebot', availableUsd: 0.5, buildBudgetUsd: 0.5, budgetLimitedByCredits: true, minRunUsd: 1 })).toContain('A build needs at least $1.00 to start.');
  });
});
