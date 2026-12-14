// The web app's menus, as links: every page is its own browser-history entry. Customer pages: the
// side rail on wide screens (WorkspaceRail.tsx) and the bottom tabs on phones. Console pages: the side rail and the phone tabs.
//   customer     Builds, Stores, Settings.
//   admin        + "Back to admin"; in the console only Purchases, Invite codes, Build stores and
//                "Back to workspace". Nothing else of the console is named here.
//   super admin  + Usage; the console menu comes from admin/superNav.tsx (a chunk only super
//                admins load), passed in as `superNav`.
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { ArrowLeft, BarChart3, ChevronsUpDown, Layers, LogOut, Moon, Receipt, Settings, ShieldCheck, Store, Sun, Ticket, UserRound, Warehouse } from 'lucide-react';
import Sidebar, { MobileTabBar, type NavEntry } from '../Sidebar';
import type { HostedView } from './mode';
import { usePresence } from './usePresence';
import { EmailLines, measureGlide } from './EmailLines';
import type { ConsoleNav } from './admin/superNav';
import { staffPageFromHash } from './admin/console';

export type HostedRole = 'super_admin' | 'admin' | null;

/** The admin's console menu: the three pages and the way back. */
export function staffNav(hash: string): ConsoleNav {
  // An address that isn't one of the three shows Purchases (AdminApp.tsx), so its entry is lit.
  const page = staffPageFromHash(hash) ?? 'purchases';
  const link = (id: string, label: string, icon: NavEntry['icon'], href: string, active: boolean): NavEntry => ({ id, label, icon, href, active });
  const purchases = link('a-purchases', 'Purchases', Receipt, '#admin/purchases', page === 'purchases');
  const invites = link('a-invites', 'Invite codes', Ticket, '#admin/invites', page === 'invites');
  const buildStores = link('a-build-stores', 'Build stores', Warehouse, '#admin/build-stores', page === 'build-stores');
  const workspace = link('a-workspace', 'Back to workspace', ArrowLeft, '#builds', false);
  return {
    groups: [{ label: 'Workspace', entries: [workspace] }, { label: 'Admin', entries: [purchases, invites, buildStores] }],
    tabs: [purchases, buildStores, { ...workspace, label: 'Workspace' }],
    more: [],
    newBuild: { href: '#admin/invites', active: page === 'invites', label: 'Invite' },
  };
}

/** Console mode (Admin pages, and the super admin's Usage page): the menu holds only the admin work
 *  (owner 2026-11-28: "an admin is only for doing administrative work"). No builds, stores or credits.
 *  Console pages keep the side rail; customer pages use the top bar (clean look, 2026-12-07). */
export const isConsoleView = (role: HostedRole, view: HostedView) => (role === 'admin' && view === 'admin') || (role === 'super_admin' && (view === 'admin' || view === 'usage'));

/** The customer pages' menu: Builds, Stores, Settings, plus the console links for admins. */
export function customerLinks(view: HostedView, role: HostedRole) {
  const link = (id: HostedView, label: string, icon: NavEntry['icon']): NavEntry => ({ id, label, icon, href: `#${id}`, active: view === id });
  const builds = link('builds', 'Builds', Layers);
  const stores = link('store', 'Stores', Store);
  const usage = link('usage', 'Usage', BarChart3);
  // An admin's console starts at Purchases (the super admin's at Home).
  const admin = { ...link('admin', 'Back to admin', ShieldCheck), href: role === 'admin' ? '#admin/purchases' : '#admin' };
  const settings = link('settings', 'Settings', Settings);
  const consoleLinks = role === 'super_admin' ? [admin, usage] : role === 'admin' ? [admin] : [];
  return { builds, stores, settings, consoleLinks };
}

/** The one account menu (owner notes 2026-12-13: "account menu shows the same things twice"): who is
 *  signed in and the plan, the theme switch, Sign out. Settings lives only in the rail's menu.
 *  The round button at the right of the top bar; with `label` (the side rail) the whole row is the
 *  button: the round initial, the label, an up/down mark.
 *  plan: "Agency plan" (rail/account.ts planName). offline: the account can't be reached now.
 *  onToggleTheme + dark: the "Dark theme" / "White theme" item (the menu stays open, so the change shows).
 *  onSignOut null: no Sign out item. signOutLabel: the desktop app says "Sign out of this computer".
 *  profileHref: a "Profile" item first (the web app's phone top bar, owner 2026-12-15: the initial leads
 *  to the Profile page, as the side bar's Profile row does on wide screens). */
export function AccountMenu({ email, onSignOut, label, plan, offline, dark, onToggleTheme, signOutLabel = 'Sign out', profileHref }: {
  email?: string | null; onSignOut: (() => void) | null; label?: ReactNode; plan?: string | null; offline?: boolean;
  dark?: boolean; onToggleTheme?: () => void; signOutLabel?: string; profileHref?: string;
}) {
  const [open, setOpen] = useState(false);
  const pop = usePresence(open);
  const box = useRef<HTMLDivElement>(null);
  const initial = (email ?? '?').trim().charAt(0) || '?';
  useEffect(() => {
    if (!open) return;
    const onDown = (event: MouseEvent) => { if (box.current && !box.current.contains(event.target as Node)) setOpen(false); };
    const onKey = (event: KeyboardEvent) => { if (event.key === 'Escape') setOpen(false); };
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    return () => { document.removeEventListener('mousedown', onDown); document.removeEventListener('keydown', onKey); };
  }, [open]);
  return (
    <div className="cl-account" ref={box}>
      {label ? (
        <button type="button" className="cl-account__row" aria-haspopup="menu" aria-expanded={open} aria-label={email ? `Account: ${email}` : 'Account'} title={email ?? undefined} onClick={() => setOpen((value) => !value)}
          onPointerEnter={(event) => measureGlide(event.currentTarget)} onFocus={(event) => measureGlide(event.currentTarget)}>
          <span className="cl-avatar" aria-hidden>{initial}</span>{label}<ChevronsUpDown className="cl-account__caret" aria-hidden strokeWidth={1.8} />
        </button>
      ) : (
        <button type="button" className="cl-avatar" aria-haspopup="menu" aria-expanded={open} aria-label="Account" title={email ?? undefined} onClick={() => setOpen((value) => !value)}>
          {initial}
        </button>
      )}
      {pop.mounted && (
        <div className="cl-menu cs-pop" data-state={pop.state} role="menu" aria-label="Account">
          {email && (
            <div className="cl-menu__who">
              <small>Signed in as</small><EmailLines email={email} />
              {(plan || offline) && <span className={`cl-menu__plan${offline ? ' is-off' : ''}`}><i aria-hidden />{[plan, offline ? 'Offline' : null].filter(Boolean).join(' · ')}</span>}
            </div>
          )}
          {profileHref && <a role="menuitem" href={profileHref} onClick={() => setOpen(false)}><UserRound size={16} aria-hidden /> Profile</a>}
          {onToggleTheme && (
            <button type="button" role="menuitem" onClick={onToggleTheme} aria-label={dark ? 'Switch to the white theme' : 'Switch to the dark theme'}>
              {dark ? <Sun size={16} aria-hidden /> : <Moon size={16} aria-hidden />} {dark ? 'White theme' : 'Dark theme'}
            </button>
          )}
          {onSignOut && <button type="button" role="menuitem" className="cl-menu__out" onClick={() => { setOpen(false); onSignOut(); }}><LogOut size={16} aria-hidden /> {signOutLabel}</button>}
        </div>
      )}
    </div>
  );
}

export function HostedNav({ view, hash, role, superNav, email, openRequests = 0, dark, onToggleTheme, onSignOut }: {
  view: HostedView; hash: string; role: HostedRole; superNav?: ((view: string, page: string, openRequests: number) => ConsoleNav) | null;
  email?: string; openRequests?: number; dark: boolean; onToggleTheme: () => void; onSignOut: () => void;
}) {
  // Phones hide the top bar's email pill, so the More sheet says who is signed in, above Sign out.
  const signOutRow = <>{email && <div className="mm-more__who" title={email}><small>Signed in as</small><EmailLines email={email} /></div>}<button type="button" className="mm-nav__item" onClick={onSignOut}><LogOut size={18} strokeWidth={1.7} aria-hidden /><span>Sign out</span></button></>;
  if (isConsoleView(role, view)) {
    const page = hash.replace(/^#\/?/, '').split(/[/?]/)[1] ?? '';
    // Until the super admin's menu chunk arrives, the shared part shows (no flash of a wrong menu).
    const nav = role === 'super_admin' && superNav ? superNav(view, page, openRequests) : staffNav(hash);
    return (
      <>
        <Sidebar groups={nav.groups} dark={dark} onToggleTheme={onToggleTheme} />
        <MobileTabBar tabs={nav.tabs} more={nav.more} moreExtra={signOutRow} dark={dark} onToggleTheme={onToggleTheme} newBuild={nav.newBuild} />
      </>
    );
  }
  // Customer pages: the menu is in the side rail (WorkspaceRail.tsx); phones keep the bottom tabs.
  const { builds, stores, settings, consoleLinks } = customerLinks(view, role);
  return (
    <>
      <MobileTabBar
        tabs={[builds, stores, settings]}
        more={consoleLinks.map((entry) => (entry.id === 'admin' ? { ...entry, label: 'Admin' } : entry))}
        moreExtra={signOutRow}
        dark={dark}
        onToggleTheme={onToggleTheme}
        newBuild={{ href: '#new', active: view === 'new' }}
      />
    </>
  );
}
