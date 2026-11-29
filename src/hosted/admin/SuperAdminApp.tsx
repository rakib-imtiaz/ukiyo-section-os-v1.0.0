// The super admin's Admin console (docs/ADMIN-CONSOLE.md): Home, Customers (+ one customer), Builds &
// usage, Purchases, Invite codes, Activity, Security, Build stores, Settings (with Team), AI engine,
// Credit requests. Its own chunk: AdminApp.tsx loads it only for a super admin, so an admin's browser
// never downloads these pages. The server answers the unknown-route 404 to anyone else.
// The page lives in the hash (#admin/…), one history entry each.
import { useEffect, useState } from 'react';
import { ToastProvider } from '../../factory/ui';
import { ConfirmProvider } from './parts';
import { ConsoleProvider, type ConsoleInfo } from './console';
import { adminRouteFromHash, type AdminRoute, type CustomerTab } from './route';
import { customerHref } from './words';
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

const SUPER: ConsoleInfo = { role: 'super_admin', customerHref: (id, tab) => customerHref(id, tab as CustomerTab | undefined) };

export default function SuperAdminApp({ dark }: { dark: boolean }) {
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
      <ConsoleProvider value={SUPER}>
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
      </ConsoleProvider>
    </div>
  );
}
