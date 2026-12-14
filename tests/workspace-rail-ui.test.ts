// The web app's side rail (src/hosted/WorkspaceRail.tsx), 2026-12-08: the fold button folds the rail,
// and the folded credits card shows a short amount that is never rounded up. Since 2026-12-13 (owner
// notes: "account menu shows the same things twice") the theme and Sign out are only in the account
// menu, and the fold button sits inside the rail, in the logo row (tests/owner-notes-1213-rail.test.tsx).
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { shortMoney } from '../src/hosted/CreditsPill';
import { WorkspaceRail } from '../src/hosted/WorkspaceRail';

const noop = () => {};
const rail = () => renderToStaticMarkup(createElement(WorkspaceRail, {
  view: 'builds', role: null, roleLabel: null, email: 'owner@example.com', demo: false, reconnecting: false,
  credits: { balanceUsd: 45, heldUsd: 0, availableUsd: 45 } as never, holds: undefined, request: null, dark: false,
  onOpenSettings: noop, onChanged: noop,
}));

describe('side rail', () => {
  it('ends with one Profile row (owner 2026-12-15): Sign out is on the Profile page, the theme in Settings', () => {
    const html = rail();
    expect(html.split('cs-rail__row').length - 1).toBe(1);
    expect(html).toMatch(/<a class="cs-rail__row cs-rail__profile" href="#profile" aria-label="Profile: owner@example.com" data-testid="rail-profile"><i class="cs-rail__face" aria-hidden="true">O<\/i><span>Profile<\/span><\/a>/);
    expect(html).not.toContain('Sign out');
    expect(html).not.toContain('cl-account');
  });

  it('opens unfolded, with a button in the logo row that folds it', () => {
    const html = rail();
    expect(html).toContain('class="cs-rail"');
    expect(html).toMatch(/<div class="cs-rail__head"><a class="cs-rail__brand"[^>]*>.*?<\/a><button type="button" class="cs-rail__toggle" aria-expanded="true" aria-label="Collapse the menu"/);
    // Unfolded, the links have no tooltips (their words show).
    expect(html).not.toMatch(/<a [^>]*(?:title|data-tip)="Builds"/);
  });

  it('the credits card carries both forms', () => {
    const html = rail();
    expect(html).toContain('cs-wallet__full');
    expect(html).toContain('<b>$45</b>');
  });

  it('short amounts are never rounded up', () => {
    expect(shortMoney(undefined)).toBe('—');
    expect(shortMoney(7.669)).toBe('$7.66');
    expect(shortMoney(45)).toBe('$45');
    expect(shortMoney(999.99)).toBe('$999');
    expect(shortMoney(1299)).toBe('$1.2k');
    expect(shortMoney(15_999)).toBe('$15k');
  });
});
