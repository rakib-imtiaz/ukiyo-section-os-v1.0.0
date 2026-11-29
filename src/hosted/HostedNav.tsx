// The web app's rail and phone tabs, as links: every page is its own browser-history entry.
//   customer     Builds, Stores, Settings.
//   admin        + "Back to admin"; in the console only Purchases, Invite codes, Build stores and
//                "Back to workspace". Nothing else of the console is named here.
//   super admin  + Usage; the console menu comes from admin/superNav.tsx (a chunk only super
//                admins load), passed in as `superNav`.
import { ArrowLeft, BarChart3, Layers, LogOut, Receipt, Settings, ShieldCheck, Store, Ticket, Warehouse } from 'lucide-react';
import Sidebar, { MobileTabBar, type NavEntry } from '../Sidebar';
import type { HostedView } from './mode';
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

export function HostedNav({ view, hash, role, superNav, email, openRequests = 0, dark, onToggleTheme, onSignOut }: {
  view: HostedView; hash: string; role: HostedRole; superNav?: ((view: string, page: string, openRequests: number) => ConsoleNav) | null;
  email?: string; openRequests?: number; dark: boolean; onToggleTheme: () => void; onSignOut: () => void;
}) {
  // Phones hide the top bar's email pill, so the More sheet says who is signed in, above Sign out.
  const signOutRow = <>{email && <div className="mm-more__who" title={email}>Signed in as <b>{email}</b></div>}<button type="button" className="mm-nav__item" onClick={onSignOut}><LogOut size={18} strokeWidth={1.7} aria-hidden /><span>Sign out</span></button></>;
  const link = (id: HostedView, label: string, icon: NavEntry['icon']): NavEntry => ({ id, label, icon, href: `#${id}`, active: view === id });
  // Console mode (Admin pages, and the super admin's Usage page): the menu holds only the admin work
  // (owner 2026-11-28: "an admin is only for doing administrative work"). No builds, stores or credits.
  const consoleView = (role === 'admin' && view === 'admin') || (role === 'super_admin' && (view === 'admin' || view === 'usage'));
  if (consoleView) {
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
  const builds = link('builds', 'Builds', Layers);
  const stores = link('store', 'Stores', Store);
  const usage = link('usage', 'Usage', BarChart3);
  // An admin's console starts at Purchases (the super admin's at Home).
  const admin = { ...link('admin', 'Back to admin', ShieldCheck), href: role === 'admin' ? '#admin/purchases' : '#admin' };
  const settings = link('settings', 'Settings', Settings);
  const consoleLinks = role === 'super_admin' ? [admin, usage] : role === 'admin' ? [admin] : [];
  return (
    <>
      <Sidebar
        groups={[
          { label: 'Workspace', entries: [builds, stores] },
          ...(consoleLinks.length ? [{ label: 'Admin', entries: consoleLinks }] : []),
          { label: 'Settings', entries: [settings] },
        ]}
        dark={dark}
        onToggleTheme={onToggleTheme}
      />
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
