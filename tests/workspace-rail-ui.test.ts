// The web app's side rail (src/hosted/WorkspaceRail.tsx), 2026-12-08: Sign out is a visible row (owner:
// "signout button hard to reach"), the edge handle folds the rail, and the folded credits card shows a
// short amount that is never rounded up.
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { shortMoney } from '../src/hosted/CreditsPill';
import { WorkspaceRail } from '../src/hosted/WorkspaceRail';

const noop = () => {};
const rail = () => renderToStaticMarkup(createElement(WorkspaceRail, {
  view: 'builds', role: null, roleLabel: null, email: 'owner@example.com', demo: false, reconnecting: false,
  credits: { balanceUsd: 45, heldUsd: 0, availableUsd: 45 } as never, holds: undefined, request: null, dark: false,
  onToggleTheme: noop, onOpenSettings: noop, onChanged: noop, onSignOut: noop,
}));

describe('side rail', () => {
  it('shows Sign out as its own row, next to the theme switch', () => {
    const html = rail();
    expect(html).toMatch(/<button type="button" class="cs-rail__row cs-rail__out"[^>]*>.*<span>Sign out<\/span><\/button>/);
    expect(html).toContain('aria-label="Switch to the dark theme"');
  });

  it('opens unfolded, with a handle that folds it', () => {
    const html = rail();
    expect(html).toContain('class="cs-rail"');
    expect(html).toMatch(/class="cs-rail__toggle" aria-expanded="true" aria-label="Collapse the menu"/);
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
