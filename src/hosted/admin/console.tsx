// Who is using the Admin console, for the pages both roles share (Purchases, Invite codes, Build
// stores). An admin sees only those pages: no link to a customer's page, no "who in the team did
// it". The super admin's app (SuperAdminApp.tsx) gives the customer link; the default is the admin's
// view, so a page that forgets the provider shows less, never more.
import { createContext, useContext, type ReactNode } from 'react';

export type ConsoleRole = 'super_admin' | 'admin';
export interface ConsoleInfo {
  role: ConsoleRole;
  /** The address of a customer's page. Super admins only. */
  customerHref?: (accountId: string, tab?: string) => string;
}

const ConsoleContext = createContext<ConsoleInfo>({ role: 'admin' });
export const ConsoleProvider = ConsoleContext.Provider;
export const useConsole = () => useContext(ConsoleContext);

/** A customer's name: a link to their page for the super admin, plain text for an admin. */
export function CustomerName({ id, children, tab, className }: { id?: string | null; children: ReactNode; tab?: string; className?: string }) {
  const { customerHref } = useConsole();
  if (id && customerHref) return <a className={className ? `adm-row-link ${className}` : 'adm-row-link'} href={customerHref(id, tab)}>{children}</a>;
  return <span className={className}>{children}</span>;
}

/** The pages an admin may open, in menu order. */
export const STAFF_PAGES = ['purchases', 'invites', 'build-stores'] as const;
export type StaffPage = typeof STAFF_PAGES[number];

/** "#admin/invites" → 'invites'; any other admin address → null (an admin lands on Purchases). */
export function staffPageFromHash(hash: string): StaffPage | null {
  const parts = hash.replace(/^#\/?/, '').split('?')[0].split('/');
  if (parts[0]?.toLowerCase() !== 'admin') return null;
  const page = (parts[1] ?? '').toLowerCase();
  return (STAFF_PAGES as readonly string[]).includes(page) && parts.length <= 2 ? page as StaffPage : null;
}
