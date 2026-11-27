// The owner's Admin console (docs/ADMIN-CONSOLE.md): Home, Customers (+ one customer), Purchases,
// Invite codes, Activity, Settings. Owner-only: HostedApp shows it only when /me says isOwner, and
// the server answers 404 to anyone else. The page lives in the hash (#admin/…), one history entry each.
import { useEffect, useState } from 'react';
import { History, Home, Receipt, Settings, Ticket, Users } from 'lucide-react';
import { ToastProvider } from '../../factory/ui';
import { ConfirmProvider } from './parts';
import { adminHash, adminRouteFromHash, type AdminPage, type AdminRoute } from './route';
import { HomePage } from './HomePage';
import { CustomersPage } from './CustomersPage';
import { CustomerPage } from './CustomerPage';
import { PurchasesPage } from './PurchasesPage';
import { InvitesPage } from './InvitesPage';
import { ActivityPage } from './ActivityPage';
import { AdminSettingsPage } from './SettingsPage';
import './admin.css';

const SECTIONS: Array<{ page: AdminPage; label: string; icon: typeof Home }> = [
  { page: 'home', label: 'Home', icon: Home },
  { page: 'customers', label: 'Customers', icon: Users },
  { page: 'purchases', label: 'Purchases', icon: Receipt },
  { page: 'invites', label: 'Invite codes', icon: Ticket },
  { page: 'activity', label: 'Activity', icon: History },
  { page: 'settings', label: 'Settings', icon: Settings },
];

export default function AdminApp({ dark }: { dark: boolean }) {
  const [route, setRoute] = useState<AdminRoute>(() => adminRouteFromHash(window.location.hash));
  useEffect(() => {
    const onHash = () => setRoute(adminRouteFromHash(window.location.hash));
    window.addEventListener('hashchange', onHash);
    return () => window.removeEventListener('hashchange', onHash);
  }, []);
  // A new page (not a new tab of the same customer) opens at its top.
  const pageKey = `${route.page}/${route.customerId ?? ''}`;
  useEffect(() => { document.querySelector('.glass-main')?.scrollTo({ top: 0 }); }, [pageKey]);

  return (
    <div className="factory-root" data-theme={dark ? 'dark' : 'light'}>
      <ToastProvider>
        <ConfirmProvider>
          <div className="glass-page">
            <nav className="adm-nav" aria-label="Admin sections">
              {SECTIONS.map(({ page, label, icon: Icon }) => (
                <a key={page} href={adminHash({ page })} aria-current={route.page === page ? 'page' : undefined}><Icon aria-hidden /> {label}</a>
              ))}
            </nav>
            {route.page === 'home' && <HomePage />}
            {route.page === 'customers' && (route.customerId ? <CustomerPage key={route.customerId} id={route.customerId} tab={route.tab ?? 'plan'} /> : <CustomersPage />)}
            {route.page === 'purchases' && <PurchasesPage />}
            {route.page === 'invites' && <InvitesPage />}
            {route.page === 'activity' && <ActivityPage />}
            {route.page === 'settings' && <AdminSettingsPage />}
          </div>
        </ConfirmProvider>
      </ToastProvider>
    </div>
  );
}
