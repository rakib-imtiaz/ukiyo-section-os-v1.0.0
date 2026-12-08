// The Admin console as an admin (Patrick) sees it: the menu, the pages he may open and the parts
// they share with the super admin. None of the super admin's pages, labels or links may be in the
// rendered HTML; a link to a super-admin page lands on Purchases. The super admin still sees all.
import { describe, expect, it, vi } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { createElement, type ReactElement } from 'react';

vi.hoisted(() => {
  const store = new Map<string, string>();
  const g = globalThis as Record<string, unknown>;
  g.window ??= { location: { port: '', protocol: 'http:', hostname: 'localhost', hash: '#admin/ai-engine', origin: 'http://localhost' }, matchMedia: () => ({ matches: false, addEventListener() {}, removeEventListener() {} }) };
  g.localStorage ??= { getItem: (key: string) => store.get(key) ?? null, setItem: (key: string, value: string) => { store.set(key, value); }, removeItem: (key: string) => { store.delete(key); } };
});

import { HostedNav, staffNav } from '../src/hosted/HostedNav';
import { WorkspaceRail } from '../src/hosted/WorkspaceRail';
import { superAdminNav } from '../src/hosted/admin/superNav';
import { StaffAdminApp, staffRoute } from '../src/hosted/admin/AdminApp';
import { ConsoleProvider, staffPageFromHash, type ConsoleInfo } from '../src/hosted/admin/console';
import { PurchaseRows } from '../src/hosted/admin/purchase-rows';
import { InviteTable } from '../src/hosted/admin/InvitesPage';
import { ConfirmProvider } from '../src/hosted/admin/parts';
import { ToastProvider } from '../src/factory/ui';
import { teamEmailProblem } from '../src/hosted/admin/TeamPanel';
import type { InviteRow, Purchase } from '../src/hosted/admin/staff-api';

/** Every super-admin page: its menu label and its address. None may reach an admin's screen. */
const SUPER_LABELS = ['Home', 'Customers', 'Credit requests', 'Builds &amp; usage', 'Activity', 'Security', 'AI usage', 'AI engine', 'Settings', 'Team', 'Usage', 'Super admin'];
const SUPER_HREFS = ['#admin"', '#admin/customers', '#admin/credit-requests', '#admin/builds"', '#admin/activity', '#admin/security', '#usage', '#admin/ai-engine', '#admin/settings'];

/** workspace: the customer's own pages are on screen, so their own Settings link is fine. */
function expectNoSuperAdmin(html: string, { workspace = false } = {}) {
  for (const label of SUPER_LABELS.filter((entry) => !(workspace && entry === 'Settings'))) expect(html, label).not.toMatch(new RegExp(`>\\s*${label.replace(/[&()]/g, '\\$&')}\\b`));
  for (const href of SUPER_HREFS) expect(html, href).not.toContain(`href="${href}`);
  expect(html).not.toMatch(/super/i);
}

const noop = () => {};
const nav = (props: Partial<Parameters<typeof HostedNav>[0]>) => renderToStaticMarkup(createElement(HostedNav, { view: 'admin', hash: '#admin/purchases', role: 'admin', dark: false, onToggleTheme: noop, onSignOut: noop, email: 'patrick@example.com', ...props }));
/** The customer pages' menus (Builds home v2, 2026-12-07): the side rail and the phone tabs. */
const rail = (role: 'admin' | null) => renderToStaticMarkup(createElement(WorkspaceRail, { view: 'builds', role, roleLabel: null, email: 'patrick@example.com', demo: false, reconnecting: false, credits: undefined, holds: undefined, request: null, dark: false, onToggleTheme: noop, onOpenSettings: noop, onChanged: noop, onSignOut: noop }));
const workspaceNav = (role: 'admin' | null) => rail(role) + nav({ view: 'builds', hash: '#builds', role });

describe('the menu as an admin', () => {
  it('shows only Purchases, Invite codes, Build stores and the way back, on every admin address', () => {
    for (const hash of ['#admin', '#admin/purchases', '#admin/invites', '#admin/build-stores', '#admin/ai-engine', '#admin/customers/acc_1/credits', '#admin/settings']) {
      const html = nav({ hash, openRequests: 7 });
      expect(html).toContain('Purchases');
      expect(html).toContain('Invite codes');
      expect(html).toContain('Build stores');
      expect(html).toContain('Back to workspace');
      expect(html).not.toContain('(7)');
      expectNoSuperAdmin(html);
    }
  });

  it('a super-admin menu module passed by mistake is not used for an admin', () => {
    expectNoSuperAdmin(nav({ superNav: superAdminNav, hash: '#admin/purchases' }));
  });

  it('the workspace menu has a way back to the console (Admin) but no Usage', () => {
    const html = workspaceNav('admin');
    expect(html).toContain('href="#admin/purchases"');
    expect(html).toMatch(/>\s*Admin( console)?</);
    expectNoSuperAdmin(html, { workspace: true });
  });

  it('a customer sees no console links at all', () => {
    const html = workspaceNav(null);
    expect(html).not.toContain('href="#admin');
    expect(html).not.toMatch(/>\s*Admin( console)?</);
    expectNoSuperAdmin(html, { workspace: true });
  });

  it('the super admin still gets the whole menu', () => {
    const html = nav({ role: 'super_admin', superNav: superAdminNav, hash: '#admin/ai-engine', openRequests: 2 });
    for (const label of ['Home', 'Customers', 'Credit requests (2)', 'AI engine', 'Settings', 'AI usage', 'Purchases', 'Build stores']) expect(html).toContain(label);
    expect(html).toContain('href="#admin/ai-engine"');
  });

  it('staffNav lights Purchases for an address that is not one of the three', () => {
    expect(staffNav('#admin/ai-engine').groups[1].entries.find((entry) => entry.active)?.label).toBe('Purchases');
    expect(staffNav('#admin/invites').groups[1].entries.find((entry) => entry.active)?.label).toBe('Invite codes');
  });
});

describe('the pages as an admin', () => {
  it('a link to a super-admin page lands on Purchases (address replaced, no error, no page name)', () => {
    for (const hash of ['#admin', '#admin/ai-engine', '#admin/customers', '#admin/customers/acc_1/notes', '#admin/settings', '#admin/credit-requests', '#admin/invites/extra']) {
      expect(staffRoute(hash), hash).toEqual({ page: 'purchases', replaceWith: '#admin/purchases' });
    }
    expect(staffRoute('#admin/invites')).toEqual({ page: 'invites', replaceWith: null });
    expect(staffPageFromHash('#admin/build-stores')).toBe('build-stores');
    const html = renderToStaticMarkup(createElement(StaffAdminApp, { dark: false, initialHash: '#admin/ai-engine' }));
    expect(html).toContain('Purchases');
    expect(html).not.toMatch(/not found|no access|permission|not allowed/i);
    expectNoSuperAdmin(html);
  });

  it('every admin page renders without a super-admin label or link', () => {
    for (const hash of ['#admin/purchases', '#admin/invites', '#admin/build-stores']) {
      expectNoSuperAdmin(renderToStaticMarkup(createElement(StaffAdminApp, { dark: false, initialHash: hash })));
    }
  });
});

const wrap = (info: ConsoleInfo, child: ReactElement) => renderToStaticMarkup(createElement(ConsoleProvider, { value: info }, createElement(ToastProvider, null, createElement(ConfirmProvider, null, child))));
const SUPER: ConsoleInfo = { role: 'super_admin', customerHref: (id) => `#admin/customers/${id}` };
const ADMIN: ConsoleInfo = { role: 'admin' };

describe('the shared parts', () => {
  const purchase: Purchase = { id: 'p1', accountId: 'acc_v', email: 'v@example.com', at: '2026-11-28T10:00:00Z', source: 'manual', kind: 'manual', item: 'studio-monthly', amountCents: 4900, currency: 'usd', method: 'invoice', status: 'paid' };
  const invite: InviteRow = { id: 'inv_1', code: 'MS-AAAA-BBBB', label: 'Vivien', plan: 'desktop_studio', seats: 1, days: 30, maxUses: 1, uses: 1, expiresAt: '2026-12-28T00:00:00Z', createdAt: '2026-11-28T00:00:00Z', createdBy: 'owner@example.com', state: 'used', redemptions: [{ accountId: 'acc_v', email: 'v@example.com', at: '2026-11-28T00:00:00Z' }] };

  it('purchases: the customer is plain text for an admin, a link for the super admin', () => {
    const forAdmin = wrap(ADMIN, createElement(PurchaseRows, { rows: [purchase], showCustomer: true }));
    expect(forAdmin).toContain('v@example.com');
    expectNoSuperAdmin(forAdmin);
    expect(wrap(SUPER, createElement(PurchaseRows, { rows: [purchase], showCustomer: true }))).toContain('href="#admin/customers/acc_v"');
  });

  it('invite codes: no customer link and no "made by" for an admin', () => {
    const forAdmin = wrap(ADMIN, createElement(InviteTable, { rows: [invite], onChanged: noop, openId: 'inv_1' }));
    expect(forAdmin).toContain('v@example.com');
    expect(forAdmin).not.toContain('owner@example.com');
    expectNoSuperAdmin(forAdmin);
    const forSuper = wrap(SUPER, createElement(InviteTable, { rows: [invite], onChanged: noop, openId: 'inv_1' }));
    expect(forSuper).toContain('by owner@example.com');
    expect(forSuper).toContain('href="#admin/customers/acc_v"');
  });

  it('a page without the provider shows the admin view (less, never more)', () => {
    const html = renderToStaticMarkup(createElement(ToastProvider, null, createElement(ConfirmProvider, null, createElement(InviteTable, { rows: [invite], onChanged: noop, openId: 'inv_1' }))));
    expect(html).not.toContain('owner@example.com');
    expect(html).not.toContain('#admin/customers');
  });
});

describe('Team: the add form checks the email first', () => {
  const team = { superAdmins: [{ email: 'owner@example.com' }], admins: [{ email: 'patrick@example.com', addedAt: null, addedBy: null, source: 'team' as const, alsoOnServer: false }] };
  it('refuses a bad email, a super admin and a duplicate', () => {
    expect(teamEmailProblem('nope', team)).toBe('Enter a valid email address.');
    expect(teamEmailProblem('Owner@Example.com', team)).toBe('This email is a super admin already.');
    expect(teamEmailProblem(' patrick@example.com ', team)).toBe('patrick@example.com is an admin already.');
    expect(teamEmailProblem('new@example.com', team)).toBeNull();
  });
});
