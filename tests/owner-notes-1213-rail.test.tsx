// Owner's notes of 2026-12-13 (night): "account menu shows the same things twice" and "put what is on
// Connections into the side rail" ("the rail's fold button is cut in half"). One account menu in both
// apps, Settings only in the rail, Stores as its own rail item with the count, the fold button inside
// the rail, the version line at the desktop rail's bottom, and the old Connections address opens Stores.
// Server render and source checks, no browser.
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { existsSync, readFileSync } from 'node:fs';
import { Layers, Settings, Store } from 'lucide-react';
import { describe, expect, it, vi } from 'vitest';
import { DesktopRail } from '../src/DesktopRail';
import { BuildFolderCard } from '../src/BuildFolderCard';
import { WorkspaceRail } from '../src/hosted/WorkspaceRail';
import { planName, storeCountText } from '../src/rail/account';
import { versionLine } from '../src/rail/VersionLine';

const read = (file: string) => readFileSync(file, 'utf8');
const text = (html: string) => html.replace(/<!-- -->/g, '');
const count = (html: string, needle: string) => html.split(needle).length - 1;
const noop = () => {};

const webRail = () => text(renderToStaticMarkup(createElement(WorkspaceRail, {
  view: 'builds', role: null, roleLabel: null, email: 'very.long.name.for.testing@some-agency-domain.example', demo: false, reconnecting: false,
  credits: { balanceUsd: 22, heldUsd: 0, availableUsd: 22 } as never, holds: undefined, request: null, dark: false,
  onOpenSettings: noop, onChanged: noop,
})));

const entry = (id: string, label: string, icon: typeof Layers) => ({ id, label, icon, active: id === 'builds', onSelect: noop });
const desktopRail = (account: { email: string; plan: string | null; offline: boolean } | null, collapsed = false) => {
  if (collapsed) vi.stubGlobal('localStorage', { getItem: () => 'collapsed', setItem: noop });
  try {
    return text(renderToStaticMarkup(createElement(DesktopRail, {
      groups: [
        { label: 'Workspace', entries: [entry('builds', 'Builds', Layers), entry('stores', 'Stores', Store)] },
        { label: 'Settings', entries: ['engine', entry('preferences', 'Settings', Settings)] },
      ],
      openPage: 'builds', dark: false, onToggleTheme: noop, newBuild: { onSelect: noop, active: false }, account,
    })));
  } finally {
    vi.unstubAllGlobals();
  }
};

describe('one account menu', () => {
  it('web rail: the same Profile row as the desktop rail; it links to #profile (owner 2026-12-15)', () => {
    const html = webRail();
    expect(count(html, 'cs-rail__row')).toBe(1);
    expect(html).toContain('<a class="cs-rail__row cs-rail__profile" href="#profile"');
    expect(html).toMatch(/<i class="cs-rail__face" aria-hidden="true">V<\/i><span>Profile<\/span>/);
    expect(html).not.toContain('Sign out');
    expect(html).not.toContain('cl-account');
    expect(html).not.toContain('cs-email');
  });
  it('desktop rail: one Profile row with the initial, no name or e-mail; it opens the Profile page (owner 2026-12-15)', () => {
    const html = desktopRail({ email: 'owner@manasites.test', plan: 'desktop_agency', offline: false });
    expect(count(html, 'cs-rail__row')).toBe(1);               // the Profile row only
    expect(html).toContain('class="cs-rail__row cs-rail__profile"');
    expect(html).not.toContain('cs-rail__update');
    expect(html).not.toContain('Sign out');
    expect(html).not.toContain('cl-account');                  // no menu, no e-mail lines beside the initial
    expect(html).not.toContain('cs-email');
    expect(html).toContain('data-testid="rail-profile"');
    expect(html).toContain('aria-label="Profile: owner@manasites.test"');
    expect(html).toMatch(/<i class="cs-rail__face" aria-hidden="true">O<\/i><span>Profile<\/span>/);
    // Offline: an amber dot on the initial, and the label says so.
    const offline = desktopRail({ email: 'owner@manasites.test', plan: null, offline: true });
    expect(offline).toContain('aria-label="Profile: owner@manasites.test (offline)"');
    expect(offline).toMatch(/<i class="cs-rail__face" aria-hidden="true">O<b><\/b><\/i>/);
  });
  it('desktop copies without an account keep a single theme row (there is no menu to hold it)', () => {
    const html = desktopRail(null);
    expect(count(html, 'class="cs-rail__row"')).toBe(1);
    expect(html).toContain('<span>Dark theme</span>');
    expect(html).not.toContain('cl-account');
  });
  it('the menu holds the e-mail, the plan, the theme and one Sign out; no Settings item', () => {
    const nav = read('src/hosted/HostedNav.tsx');
    const menu = nav.slice(nav.indexOf('export function AccountMenu'), nav.indexOf('export function', nav.indexOf('export function AccountMenu') + 10));
    expect(menu).toContain('<small>Signed in as</small><EmailLines email={email} />');
    expect(menu).toContain('cl-menu__plan');
    expect(menu).toContain("{dark ? 'White theme' : 'Dark theme'}");
    expect(count(menu, 'onSignOut()')).toBe(1);
    expect(menu).not.toContain('onOpenSettings');
    expect(menu).not.toMatch(/<Settings\b/);
    // Desktop (owner 2026-12-15): no menu; "Sign out of this computer" is on the Profile page.
    expect(read('src/DesktopRail.tsx')).not.toContain('AccountMenu');
    expect(read('src/profile/ProfilePage.tsx')).toContain('Sign out of this computer');
  });
  it('plans read as names', () => {
    expect(planName('desktop_agency')).toBe('Agency plan');
    expect(planName('desktop_solo')).toBe('Solo plan');
    expect(planName('web')).toBe('Web plan');
    expect(planName('team_pro')).toBe('Team pro plan');
    expect(planName(null)).toBeNull();
    expect(planName('  ')).toBeNull();
  });
});

describe('Settings once, Stores as its own item', () => {
  it('web rail: one Settings item, Stores under Workspace', () => {
    const html = webRail();
    expect(count(html, '<span>Settings</span>')).toBe(1);
    expect(html).toMatch(/<p>Workspace<\/p>.*href="#builds".*href="#store"[^>]*>.*<span>Stores<\/span>.*<p>Settings<\/p>/);
  });
  it('desktop rail: one Settings item, Stores, and no Connections', () => {
    const html = desktopRail({ email: 'owner@manasites.test', plan: null, offline: false });
    expect(count(html, '<span>Settings</span>')).toBe(1);
    expect(html).toContain('<span>Stores</span>');
    expect(html).not.toContain('Connections');
    const app = read('src/App.tsx');
    expect(app).toContain("{ id: 'stores', label: 'Stores', icon: Store },");
    expect(app).toContain("{ label: 'Settings', entries: ['engine', preferences] },");
    expect(app).not.toContain('Connections\', KeyRound');
  });
  it('the count: none for 0, the number up to 99, then "99+"', () => {
    expect(storeCountText(0)).toBeNull();
    expect(storeCountText(null)).toBeNull();
    expect(storeCountText(3)).toBe('3');
    expect(storeCountText(12)).toBe('12');
    expect(storeCountText(99)).toBe('99');
    expect(storeCountText(999)).toBe('99+');
  });
  it('both Stores pages tell the rail their count at once', () => {
    expect(read('src/StoresPage.tsx')).toContain('announceStoreCount(list.length)');
    expect(read('src/hosted/StorePage.tsx')).toContain('announceStoreCount(answer.stores.length)');
  });
});

describe('the fold button sits inside the rail', () => {
  it('is in the logo row, after the logo, in both apps', () => {
    expect(webRail()).toMatch(/<div class="cs-rail__head"><a class="cs-rail__brand"[^>]*>.*?<\/a><button type="button" class="cs-rail__toggle" aria-expanded="true" aria-label="Collapse the menu"/);
    expect(desktopRail(null)).toMatch(/<div class="cs-rail__head"><span class="cs-rail__brand">.*?<\/span><button type="button" class="cs-rail__toggle" aria-expanded="true" aria-label="Collapse the menu"/);
  });
  it('folded: the same button sits under the logo, always visible, named "Expand the menu" (owner 2026-12-15)', () => {
    const html = desktopRail(null, true);
    expect(html).toContain('class="cs-rail is-collapsed"');
    expect(html).toMatch(/class="cs-rail__toggle" aria-expanded="false" aria-label="Expand the menu" data-tip="Expand menu"><svg[^>]*lucide-panel-left-open/);
    expect(desktopRail(null)).toMatch(/aria-label="Collapse the menu"[^>]*><svg[^>]*lucide-panel-left-close/);
    const css = read('src/hosted/clean.css');
    // Never hidden until hovered, and never laid over the logo any more.
    expect(css).not.toMatch(/is-collapsed \.cs-rail__toggle svg \{ opacity: 0/);
    expect(css).not.toMatch(/:has\(\.cs-rail__toggle:is\(:hover/);
    expect(css).toMatch(/\.cs-rail\.is-collapsed \.cs-rail__head \{ height: 68px; \}/);
    expect(css).toMatch(/\.cs-rail\.is-collapsed \.cs-rail__toggle \{ top: calc\(100% - 16px\); width: 100%; height: 32px; \}/);
  });
  it('no rule moves it past the rail\'s edge any more', () => {
    const css = read('src/hosted/clean.css');
    const rules = css.match(/[^{}]*cs-rail__toggle[^{}]*\{[^}]*\}/g) ?? [];
    expect(rules.length).toBeGreaterThan(0);
    for (const rule of rules) expect(rule, rule).not.toMatch(/right:\s*-/);
    // The rail is drawn above the desktop top bar, so its tips are never hidden under it.
    expect(css).toMatch(/\.cs-rail \{ position: relative; z-index: 6;/);
  });
});

describe('version line (desktop rail bottom)', () => {
  it('says the version and that it is up to date; a click checks', () => {
    expect(versionLine({ kind: 'latest', checkedAt: '' }, '1.0.12')).toMatchObject({ text: 'Version 1.0.12 · Up to date', action: 'check', fresh: false });
    expect(versionLine({ kind: 'idle' }, '1.0.12')).toMatchObject({ text: 'Version 1.0.12 · Check now', action: 'check', label: 'Version 1.0.12, check now. Check for updates.' });
    expect(versionLine({ kind: 'checking' }, '1.0.12')).toMatchObject({ text: 'Version 1.0.12 · Checking', action: null });
    expect(versionLine({ kind: 'latest', checkedAt: '' }, '1.0.12').label).toBe('Version 1.0.12, up to date. Check for updates.');
  });
  it('turns lime with "Update to 1.0.13" when a new version is found, and keeps the same actions as before', () => {
    expect(versionLine({ kind: 'available', version: '1.0.13' }, '1.0.12')).toMatchObject({ text: 'Update to 1.0.13', action: 'check', fresh: true });
    expect(versionLine({ kind: 'downloading', version: '1.0.13', percent: 42 }, '1.0.12')).toMatchObject({ text: 'Downloading 42%', action: null, fresh: true });
    expect(versionLine({ kind: 'ready', version: '1.0.13' }, '1.0.12')).toMatchObject({ text: 'Restart to update', action: 'install', fresh: true });
    expect(versionLine({ kind: 'failed', message: 'offline' }, '1.0.12')).toMatchObject({ text: 'Version 1.0.12 · Check failed', action: 'check', title: 'offline' });
  });
  it('works before the version is known', () => {
    expect(versionLine({ kind: 'latest', checkedAt: '' }, null).text).toBe('Manasites app · Up to date');
  });
  it('is only in the desktop rail; outside the desktop app it shows nothing', () => {
    expect(read('src/DesktopRail.tsx')).toContain('<VersionLine tip={tip} />');
    expect(read('src/hosted/WorkspaceRail.tsx')).not.toContain('VersionLine');
    expect(desktopRail({ email: 'owner@manasites.test', plan: null, offline: false })).not.toContain('cs-rail__ver');
  });
});

describe('the Connections page is gone; its address still works', () => {
  it('has no page file and no import', () => {
    expect(existsSync('src/ConnectionsPage.tsx')).toBe(false);
    expect(read('src/App.tsx')).not.toContain('ConnectionsPage');
  });
  it('#settings (and #connections) open Stores, the place its links were about', () => {
    const app = read('src/App.tsx');
    expect(app).toContain("if (hash === 'settings' || hash === 'connections') return 'stores';");
    expect(app).toContain("{view === 'stores' && <StoresPage");
  });
  it('the budget link goes to the AI engine page’s Budget part (owner notes 2026-12-13), not to the old address', () => {
    expect(read('src/factory/CostMeter.tsx')).toContain("window.location.hash = isHosted() ? '#settings' : '#engine/budget';");
  });
  it('Build folder is in the first Settings topic (General)', () => {
    const panel = read('src/factory/SettingsPanel.tsx');
    expect(panel).toMatch(/\{meta\.id === 'general' && \(<>[\s\S]*?<AnimationsRow \/>[\s\S]*?\{general\}/);
    expect(read('src/App.tsx')).toContain('settingsTop={<BuildFolderCard folder={session?.workspace?.name ?? null}');
    const card = text(renderToStaticMarkup(createElement(BuildFolderCard, { folder: 'Manasites Builds', onChangeFolder: noop })));
    expect(card).toContain('Build folder');
    expect(card).toContain('title="Manasites Builds">Manasites Builds</p>');
    expect(card).toContain('>Change</button>');
    expect(card).not.toContain('Developer tools');
    const internal = text(renderToStaticMarkup(createElement(BuildFolderCard, { folder: null, onChangeFolder: noop, developer: { on: false, onChange: noop } })));
    expect(internal).toContain('No folder chosen');
    expect(internal).toContain('aria-label="Show developer tools"');
  });
});

describe('web top bar on a 390 px phone', () => {
  it('keeps "manasites." on one line and the credits amount whole', () => {
    const css = read('src/hosted/clean.css');
    expect(css).toContain(":root[data-ui='clean'] .mm-topbar-brand .mm-lockup__word { white-space: nowrap; }");
    expect(css).toMatch(/@media \(max-width: 480px\) \{[^}]*\.hosted-topbar :is\(\.hosted-demo, \.hosted-role\) \{ display: none; \}\s*:root\[data-ui='clean'\] \.hosted-topbar \.hosted-credits :is\(\.hosted-credits__word, \.hosted-held\) \{ display: none; \}/);
    expect(read('src/hosted/CreditsPill.tsx')).toContain('<span className="hosted-credits__word"> credits</span>');
  });
});
