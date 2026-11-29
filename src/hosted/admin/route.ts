// Where the Admin console is, from the address bar: #admin, #admin/customers, #admin/customers/<id>,
// #admin/customers/<id>/<tab>, #admin/purchases, #admin/invites, #admin/activity, #admin/security,
// #admin/settings, #admin/ai-engine, #admin/credit-requests.
// Every page and every customer tab is its own browser-history entry.
export const ADMIN_PAGES = ['home', 'customers', 'builds', 'purchases', 'invites', 'activity', 'security', 'build-stores', 'settings', 'ai-engine', 'credit-requests'] as const; // builds = Builds & usage
export type AdminPage = typeof ADMIN_PAGES[number];

export const CUSTOMER_TABS = [
  { id: 'plan', label: 'Plan & access' },
  { id: 'computers', label: 'Computers' },
  { id: 'purchases', label: 'Purchases' },
  { id: 'credits', label: 'Credits' },
  { id: 'builds', label: 'Builds' },
  { id: 'notes', label: 'Notes' },
  { id: 'activity', label: 'Activity' },
] as const;
export type CustomerTab = typeof CUSTOMER_TABS[number]['id'];

export interface AdminRoute { page: AdminPage; customerId?: string; tab?: CustomerTab }

/** "#admin/customers/acc_1/notes" → { page: 'customers', customerId: 'acc_1', tab: 'notes' }. Unknown parts fall back. */
export function adminRouteFromHash(hash: string): AdminRoute {
  const parts = hash.replace(/^#\/?/, '').split('?')[0].split('/').map((part) => { try { return decodeURIComponent(part); } catch { return part; } });
  if (parts[0]?.toLowerCase() !== 'admin') return { page: 'home' };
  const page = (parts[1] ?? '').toLowerCase();
  if (page === 'customers' && parts[2]) {
    const tab = CUSTOMER_TABS.find((entry) => entry.id === (parts[3] ?? '').toLowerCase())?.id ?? 'plan';
    return { page: 'customers', customerId: parts[2], tab };
  }
  return { page: (ADMIN_PAGES as readonly string[]).includes(page) ? page as AdminPage : 'home' };
}

export function adminHash(route: AdminRoute): string {
  if (route.page === 'home') return '#admin';
  if (route.page === 'customers' && route.customerId) return `#admin/customers/${encodeURIComponent(route.customerId)}${route.tab && route.tab !== 'plan' ? `/${route.tab}` : ''}`;
  return `#admin/${route.page}`;
}
