// The owner's Admin console (docs/ADMIN-CONSOLE.md): Home, Customers (+ one customer), Purchases,
// Invite codes, Activity, Security, Settings, AI engine, Credit requests. Owner-only: HostedApp shows it only when /me says isOwner, and
// the server answers 404 to anyone else. The page lives in the hash (#admin/…), one history entry each.
import { useEffect, useState } from 'react';
import { ToastProvider } from '../../factory/ui';
import { ConfirmProvider } from './parts';
import { adminRouteFromHash, type AdminRoute } from './route';
import { HomePage } from './HomePage';
import { CustomersPage } from './CustomersPage';
import { CustomerPage } from './CustomerPage';
import { PurchasesPage } from './PurchasesPage';
import { InvitesPage } from './InvitesPage';
import { ActivityPage } from './ActivityPage';
import { AdminSettingsPage } from './SettingsPage';
import { SecurityPage } from './SecurityPage';
import { BuildsPage } from './BuildsPage';
import { BuildStoresPage } from './BuildStoresPage';
import { AiEnginePage } from './AiEnginePage';
import { CreditRequestsPage } from './CreditRequestsPage';
import './admin.css';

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
            {route.page === 'home' && <HomePage />}
            {route.page === 'customers' && (route.customerId ? <CustomerPage key={route.customerId} id={route.customerId} tab={route.tab ?? 'plan'} /> : <CustomersPage />)}
            {route.page === 'builds' && <BuildsPage />}
            {route.page === 'purchases' && <PurchasesPage />}
            {route.page === 'invites' && <InvitesPage />}
            {route.page === 'activity' && <ActivityPage />}
            {route.page === 'security' && <SecurityPage />}
            {route.page === 'build-stores' && <BuildStoresPage />}
            {route.page === 'settings' && <AdminSettingsPage />}
            {route.page === 'ai-engine' && <AiEnginePage />}
            {route.page === 'credit-requests' && <CreditRequestsPage />}
          </div>
        </ConfirmProvider>
      </ToastProvider>
    </div>
  );
}
