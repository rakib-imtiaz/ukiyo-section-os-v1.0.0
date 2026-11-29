// The part of the Admin console API that admins use too (Purchases, Invite codes): calls to
// /api/hosted/admin/* (server/hosted/admin.ts and roles.ts). Kept apart from api.ts so the admin's
// chunk holds only these calls; api.ts adds the super admin's calls on top.
import { HostedError } from '../api';

export interface Paged<T> { items: T[]; total: number; offset: number; limit: number; counts?: Record<string, number> }
export interface ListParams { q?: string; status?: string; limit?: number; offset?: number; sort?: string; from?: string; to?: string; account?: string; action?: string }

export interface Purchase {
  id: string; accountId?: string; email?: string | null; at: string | number | null; source: string; kind: string; item: string | null; plan?: string | null; seats?: number | null;
  amountCents: number | null; currency: string | null; method: string | null; status: string; livemode?: boolean | number | null;
  stripeSessionId?: string | null; stripeInvoiceId?: string | null; stripePaymentIntentId?: string | null; stripeSubscriptionId?: string | null; stripeCustomerId?: string | null;
  note?: string | null; by?: string | null;
  stripe?: { sessionId?: string | null; invoiceId?: string | null; paymentIntentId?: string | null; subscriptionId?: string | null; customerId?: string | null };
  stripeUrl?: string | null;
}
export interface InviteRow {
  id: string; code: string; label: string; note?: string | null; plan: string; seats: number; days: number; creditsUsd?: number | null;
  maxUses: number; uses: number; expiresAt: string | null; createdBy?: string | null; createdAt: string | null; revokedAt?: string | null; revokedBy?: string | null;
  state: 'open' | 'used' | 'expired' | 'revoked' | string;
  redemptions?: Array<{ accountId?: string; email: string; at: string | null }>;
  link?: string;
}

export const PLANS = [
  { id: 'desktop_solo', label: 'Solo' },
  { id: 'desktop_studio', label: 'Studio' },
  { id: 'desktop_agency', label: 'Agency' },
  { id: 'web', label: 'Web' },
] as const;
export const planLabel = (plan: string | null | undefined) => (plan ? PLANS.find((entry) => entry.id === plan)?.label ?? plan.replace(/_/g, ' ') : '—');

export const query = (params: ListParams = {}) => {
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) if (value !== undefined && value !== '' && value !== null) search.set(key, String(value));
  const text = search.toString();
  return text ? `?${text}` : '';
};

export async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(`/api/hosted/admin${path}`, { headers: init?.body ? { 'Content-Type': 'application/json' } : undefined, ...init });
  if (response.status === 204) return undefined as T;
  const body = await response.json().catch(() => ({})) as { error?: string; code?: string };
  if (!response.ok) throw new HostedError(body.error ?? `HTTP ${response.status}`, response.status, body.code ?? null);
  return body as T;
}
export const send = <T>(method: string, path: string, body?: unknown) => request<T>(path, { method, body: JSON.stringify(body ?? {}) });
export const id = (value: string) => encodeURIComponent(value);

/** A link the browser downloads (the server answers text/csv with Content-Disposition). */
export const csvHref = (path: string, params: ListParams = {}) => `/api/hosted/admin${path}${query({ ...params, limit: undefined, offset: undefined, format: 'csv' } as ListParams)}`;

export const staffApi = {
  purchases: (params: ListParams) => request<Paged<Purchase>>(`/purchases${query(params)}`),
  invites: (params: ListParams) => request<Paged<InviteRow>>(`/invites${query(params)}`),
  createInvite: (body: { label: string; note?: string; plan: string; seats: number; days: number; creditsUsd?: number; maxUses: number; validDays: number }) =>
    send<InviteRow & { invite?: InviteRow; link?: string }>('POST', '/invites', body),
  revokeInvite: (inviteId: string) => send<unknown>('POST', `/invites/${id(inviteId)}/revoke`),
  updateInvite: (inviteId: string, body: Partial<{ label: string; note: string; plan: string; seats: number; days: number; creditsUsd: number; maxUses: number; expiresAt: string; active: boolean }>) =>
    send<{ invite: InviteRow }>('PATCH', `/invites/${id(inviteId)}`, body),
  deleteInvite: (inviteId: string) => request<unknown>(`/invites/${id(inviteId)}`, { method: 'DELETE' }),
};

/** A Cloud reply field in camelCase, or the database's snake_case if that is what came. */
export function field<T = unknown>(row: object, camel: string): T | undefined {
  const record = row as Record<string, unknown>;
  if (record[camel] !== undefined) return record[camel] as T;
  return record[camel.replace(/[A-Z]/g, (letter) => `_${letter.toLowerCase()}`)] as T | undefined;
}
