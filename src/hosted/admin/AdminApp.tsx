// The Admin console's entry (its own chunk; HostedApp loads it only for console users).
//   super admin → SuperAdminApp.tsx, a second chunk with every page.
//   admin       → only Purchases, Invite codes and Build stores (console.tsx STAFF_PAGES). Any other
//                 admin address (#admin, #admin/ai-engine, a customer's page, …) goes to Purchases,
//                 as if it didn't exist: no error and no page name. The server enforces the same
//                 (server/hosted/roles.ts).
import { lazy, Suspense, useEffect, useState } from 'react';
import { LoaderCircle } from 'lucide-react';
import { ToastProvider } from '../../factory/ui';
import { ConfirmProvider } from './parts';
import { ConsoleProvider, staffPageFromHash, type ConsoleRole, type StaffPage } from './console';
import { PurchasesPage } from './PurchasesPage';
import { InvitesPage } from './InvitesPage';
import { BuildStoresPage } from './BuildStoresPage';
import './admin.css';

const SuperAdminApp = lazy(() => import('./SuperAdminApp'));

/** The admin's page for this address, and the address to show (null = keep it). */
export function staffRoute(hash: string): { page: StaffPage; replaceWith: string | null } {
  const page = staffPageFromHash(hash);
  return page ? { page, replaceWith: null } : { page: 'purchases', replaceWith: '#admin/purchases' };
}

export function StaffAdminApp({ dark, initialHash }: { dark: boolean; initialHash?: string }) {
  const [page, setPage] = useState<StaffPage>(() => staffRoute(initialHash ?? window.location.hash).page);
  useEffect(() => {
    const sync = () => {
      const next = staffRoute(window.location.hash);
      if (next.replaceWith) window.history.replaceState(null, '', next.replaceWith);
      setPage(next.page);
    };
    sync();
    window.addEventListener('hashchange', sync);
    return () => window.removeEventListener('hashchange', sync);
  }, []);
  useEffect(() => { document.querySelector('.glass-main')?.scrollTo({ top: 0 }); }, [page]);
  return (
    <div className="factory-root" data-theme={dark ? 'dark' : 'light'}>
      <ConsoleProvider value={{ role: 'admin' }}>
        <ToastProvider>
          <ConfirmProvider>
            <div className="glass-page">
              {page === 'purchases' && <PurchasesPage />}
              {page === 'invites' && <InvitesPage />}
              {page === 'build-stores' && <BuildStoresPage />}
            </div>
          </ConfirmProvider>
        </ToastProvider>
      </ConsoleProvider>
    </div>
  );
}

export default function AdminApp({ dark, role }: { dark: boolean; role: ConsoleRole }) {
  if (role === 'super_admin') return <Suspense fallback={<div className="app-boot"><LoaderCircle className="spin" size={26} /></div>}><SuperAdminApp dark={dark} /></Suspense>;
  return <StaffAdminApp dark={dark} />;
}
