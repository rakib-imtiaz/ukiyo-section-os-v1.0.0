// The super admin's console menu. Its own small chunk: HostedApp loads it only for a super admin,
// so an admin's browser never holds these page names.
import { ArrowLeft, BarChart3, Cpu, HandCoins, History, Home, Layers, Receipt, Settings, ShieldAlert, Ticket, Users, Warehouse } from 'lucide-react';
import type { NavEntry } from '../../Sidebar';

/** The super admin's role label (header pill). */
export const SUPER_ADMIN_LABEL = 'Super admin';

export interface ConsoleNav {
  groups: Array<{ label: string; entries: NavEntry[] }>;
  tabs: [NavEntry, NavEntry, NavEntry];
  more: NavEntry[];
  newBuild: { href: string; active: boolean; label: string };
}

/** The console menu: view is the hosted page ('admin' or 'usage'), page the part after #admin/. */
export function superAdminNav(view: string, page: string, openRequests: number): ConsoleNav {
  const link = (id: string, label: string, icon: NavEntry['icon'], href: string, active: boolean): NavEntry => ({ id, label, icon, href, active });
  const on = (name: string) => view === 'admin' && page === name;
  const home = link('a-home', 'Home', Home, '#admin', on(''));
  const customers = link('a-customers', 'Customers', Users, '#admin/customers', on('customers'));
  const purchases = link('a-purchases', 'Purchases', Receipt, '#admin/purchases', on('purchases'));
  const invites = link('a-invites', 'Invite codes', Ticket, '#admin/invites', on('invites'));
  const activity = link('a-activity', 'Activity', History, '#admin/activity', on('activity'));
  const security = link('a-security', 'Security', ShieldAlert, '#admin/security', on('security'));
  const buildStores = link('a-build-stores', 'Build stores', Warehouse, '#admin/build-stores', on('build-stores'));
  const buildsUsage = link('a-builds', 'Builds & usage', Layers, '#admin/builds', on('builds'));
  const aiUsage = link('a-usage', 'AI usage', BarChart3, '#usage', view === 'usage');
  const adminSettings = link('a-settings', 'Settings', Settings, '#admin/settings', on('settings'));
  const aiEngine = link('a-ai-engine', 'AI engine', Cpu, '#admin/ai-engine', on('ai-engine'));
  const creditRequests = link('a-credit-requests', openRequests > 0 ? `Credit requests (${openRequests})` : 'Credit requests', HandCoins, '#admin/credit-requests', on('credit-requests'));
  // The way back to the owner's own builds, at the top of the admin menu.
  const workspace = link('a-workspace', 'Back to workspace', ArrowLeft, '#builds', false);
  return {
    groups: [
      { label: 'Workspace', entries: [workspace] },
      { label: 'Admin', entries: [home, customers, creditRequests, buildsUsage, buildStores, purchases, invites, activity, security, aiUsage] },
      { label: 'Settings', entries: [aiEngine, adminSettings] },
    ],
    tabs: [home, customers, purchases],
    more: [workspace, creditRequests, buildsUsage, buildStores, activity, security, aiUsage, aiEngine, adminSettings],
    newBuild: { href: '#admin/invites', active: on('invites'), label: 'Invite' },
  };
}
