// The owner's Admin console: calls to /api/hosted/admin/* (server/hosted/admin.ts), which passes
// them to the Cloud's /v1/admin/* (contract: docs/ADMIN-CONSOLE.md). Shapes follow that contract;
// fields the Cloud may not send yet are optional, and the screens show "—" for them.
import { HostedError } from '../api';

export interface Paged<T> { items: T[]; total: number; offset: number; limit: number; counts?: Record<string, number> }
export interface ListParams { q?: string; status?: string; limit?: number; offset?: number; sort?: string; from?: string; to?: string; account?: string; action?: string }

export interface AuditRow { id: number | string; at: string | null; actor?: string | null; by?: string | null; action: string; account?: string | null; accountId?: string | null; email?: string | null; detail?: Record<string, unknown> | null }
export interface NeedsYou { kind: string; accountId?: string | null; email?: string | null; text: string }
export interface Overview {
  needsYou: NeedsYou[];
  counts: { customers: number; active: number; trial: number; expiringSoon: number; openInvites: number };
  revenue: { last30Cents: number | null; mrrCents: number | null; currency: string };
  latest: AuditRow[];
}

export interface CustomerRow {
  id: string; email: string; name?: string | null; company?: string | null; plan: string; seats: number; devicesActive?: number | null;
  status: string; expiresAt: string | null; source?: string | null; createdAt: string | null; lastSeenAt?: string | null;
  totalPaidCents?: number | null; creditsUsd?: number | null; tags?: string | string[] | null;
}
export interface Device { id: string; name: string | null; platform: string | null; appVersion: string | null; active: boolean; signedOut?: boolean; lastSeen: string | null; createdAt: string | null }
export interface Purchase {
  id: string; accountId?: string; email?: string | null; at: string | number | null; source: string; kind: string; item: string | null; plan?: string | null; seats?: number | null;
  amountCents: number | null; currency: string | null; method: string | null; status: string; livemode?: boolean | number | null;
  stripeSessionId?: string | null; stripeInvoiceId?: string | null; stripePaymentIntentId?: string | null; stripeSubscriptionId?: string | null; stripeCustomerId?: string | null;
  note?: string | null; by?: string | null;
  stripe?: { sessionId?: string | null; invoiceId?: string | null; paymentIntentId?: string | null; subscriptionId?: string | null; customerId?: string | null };
  stripeUrl?: string | null;
}
export interface LedgerRow { id: number | string; amountUsd: number; kind: string; note: string | null; at: string | null }
export interface Note { id: string; body: string; by: string | null; at: string | null }
export interface CustomerDetail {
  account: CustomerRow & { usable?: boolean; desktop?: boolean; revoked?: boolean; credits?: { balanceUsd: number; heldUsd: number; availableUsd: number } };
  devices: Device[];
  purchases: Purchase[];
  credits: { balance: number | { balanceUsd: number; heldUsd?: number; availableUsd?: number }; ledger: LedgerRow[] };
  /** Desktop builds (the recipe the app ran). */
  builds: Array<Record<string, unknown>>;
  /** Web build runs: what each one held and charged in credits. */
  runs?: Array<{ ref: string; build: string | null; status: string; heldUsd: number; chargedUsd: number | null; startedAt: string | null; endedAt: string | null }>;
  notes: Note[];
  invite?: { id?: string; code: string; label?: string | null; plan?: string; days?: number; redeemedAt?: string | null } | null;
  audit: AuditRow[];
}
export interface InviteRow {
  id: string; code: string; label: string; note?: string | null; plan: string; seats: number; days: number; creditsUsd?: number | null;
  maxUses: number; uses: number; expiresAt: string | null; createdBy?: string | null; createdAt: string | null; revokedAt?: string | null; revokedBy?: string | null;
  state: 'open' | 'used' | 'expired' | 'revoked' | string;
  redemptions?: Array<{ accountId?: string; email: string; at: string | null }>;
  link?: string;
}
export interface DownloadLink { url: string; version: string }
export interface Downloads { windows: DownloadLink; macArm: DownloadLink; macIntel: DownloadLink; note: string }
export type SignupMode = 'open' | 'invite' | 'closed';
export type SettingSource = 'env' | 'admin';
/** One Stripe catalog row (price ids are not secret). */
export interface CatalogEntry { key: string; kind: 'subscription' | 'license' | 'credits' | string; plan: string | null; seats: number | null; days: number | null; creditsUsd: number | null; priceId: string }
/** GET /settings (the Cloud): everything the Settings page shows. Fields an older Cloud doesn't send are optional. */
export interface AdminSettings {
  minAppVersion?: string | null; minAppVersionSource?: SettingSource; envMinAppVersion?: string;
  creditMarkup?: number | null; creditMarkupSource?: SettingSource; envCreditMarkup?: number;
  webSignup?: SignupMode | string | null; webSignupSource?: SettingSource; envWebSignup?: SignupMode;
  signupCreditsUsd?: number; signupCreditsSource?: SettingSource; envSignupCreditsUsd?: number;
  catalog?: CatalogEntry[];
  stripeStatus?: { secretKey: 'test' | 'live' | 'missing' | 'invalid'; webhookSecret: 'set' | 'missing'; allowTestMode: boolean };
  mail?: { from: string; sending: 'email' | 'console' };
  timings?: { heartbeatMinutes: number; passMinutes: number; seatReleaseMinutes: number };
  [key: string]: unknown;
}
export interface SettingsChange { minAppVersion?: string; creditMarkup?: number; webSignup?: SignupMode; signupCreditsUsd?: number }
/** GET /app-settings (this web app server): AI caps, the default budget per build, builds at the same time. */
export interface AppSettings {
  limits: { dailyUsd: number | null; monthlyUsd: number | null; source: SettingSource; env: { dailyUsd: number | null; monthlyUsd: number | null } };
  defaultBudgetUsd: number; defaultBudgetSource: SettingSource; envDefaultBudgetUsd: number; maxBudgetUsd: number;
  concurrency: number; concurrencyFromEnv: boolean;
}
/** GET /ai (server/hosted/admin-ai.ts): keys only masked. */
export type AiProvider = 'anthropic' | 'openrouter';
export type Tier = 'opus' | 'sonnet' | 'haiku';
export type Effort = 'low' | 'medium' | 'high' | 'xhigh' | 'max';
export interface Rates { input: number; output: number; cacheRead: number; cacheWrite5m: number; cacheWrite1h: number }
export interface AiKeyRow {
  provider: AiProvider; name: string; prefix: string; envName: string;
  saved: { masked: string; savedAt: string | null; savedBy: string | null } | null;
  unreadable: boolean; server: { masked: string } | null; inUse: 'admin' | 'env' | null;
}
export interface AiRole { id: string; label: string; what: string; tier: Tier | null; settable: boolean; source: 'admin' | 'env' | 'default' | 'fixed'; envName: string | null; runsOn: string; note: string | null; escalation: string | null }
export interface AiTierSlot { tier: Tier; model: string; modelId: string; name: string; effort: Effort | null; defaultEffort: Effort | null; source: 'admin' | 'env' | 'default' }
export interface AiKeyCheck { ok: boolean | null; message: string; limitUsd?: number | null; usageUsd?: number | null; remainingUsd?: number | null }
export interface AiEnginePageData {
  keys: AiKeyRow[]; roles: AiRole[]; tiers: Record<Tier, AiTierSlot>;
  models: { claude: Array<{ tier: Tier; id: string; name: string; rates: Rates; defaultEffort: Effort | null }>; openRouter: Array<{ id: string; name: string; rates: Rates }>; efforts: Effort[] };
  routing: { providers: string[]; source: 'admin' | 'env' | 'default'; defaults: string[]; zdrHosts: string[]; envName: string };
  warnings: string[];
  history: Array<{ at: string; by: string | null; action: string; detail: string }>;
  money: { defaultBudgetUsd: number; defaultBudgetSource: SettingSource; today: { anthropicUsd: number; openRouterUsd: number; calls: number } };
  concurrency: { value: number; fromEnv: boolean };
}
export interface AiRolesChange {
  orchestrator?: Tier | null; fixes?: Tier | null;
  tiers?: Partial<Record<Tier, { model: string; effort?: Effort | null } | null>>;
  providers?: string[] | null;
}
/** GET /credit-requests (server/hosted/credit-requests.ts). */
export interface AdminCreditRequest {
  id: string; accountId: string; email: string; amountUsd: number; note: string | null; status: 'open' | 'approved' | 'declined';
  createdAt: string; decidedAt: string | null; decidedBy: string | null; reply: string | null; grantedUsd: number | null;
}
export type FlagSeverity = 'low' | 'medium' | 'high';
/** GET /security/flags: accounts whose use doesn't look like one team on its own computers. */
export interface SecurityFlags {
  generatedAt: string; windowHours: number;
  accounts: Array<{
    account: { id: string; email: string | null; plan: string | null; seats: number; status: string | null };
    score: number;
    flags: Array<{ rule: string; severity: FlagSeverity; value: number; limit: number; message: string }>;
  }>;
}

export const PLANS = [
  { id: 'desktop_solo', label: 'Solo' },
  { id: 'desktop_studio', label: 'Studio' },
  { id: 'desktop_agency', label: 'Agency' },
  { id: 'web', label: 'Web' },
] as const;
export const planLabel = (plan: string | null | undefined) => (plan ? PLANS.find((entry) => entry.id === plan)?.label ?? plan.replace(/_/g, ' ') : '—');

const query = (params: ListParams = {}) => {
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) if (value !== undefined && value !== '' && value !== null) search.set(key, String(value));
  const text = search.toString();
  return text ? `?${text}` : '';
};

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(`/api/hosted/admin${path}`, { headers: init?.body ? { 'Content-Type': 'application/json' } : undefined, ...init });
  if (response.status === 204) return undefined as T;
  const body = await response.json().catch(() => ({})) as { error?: string; code?: string };
  if (!response.ok) throw new HostedError(body.error ?? `HTTP ${response.status}`, response.status, body.code ?? null);
  return body as T;
}
const send = <T>(method: string, path: string, body?: unknown) => request<T>(path, { method, body: JSON.stringify(body ?? {}) });
const id = (value: string) => encodeURIComponent(value);

/** A link the browser downloads (the server answers text/csv with Content-Disposition). */
export const csvHref = (path: string, params: ListParams = {}) => `/api/hosted/admin${path}${query({ ...params, limit: undefined, offset: undefined, format: 'csv' } as ListParams)}`;

export const adminApi = {
  overview: () => request<Overview>('/overview'),
  customers: (params: ListParams) => request<Paged<CustomerRow>>(`/customers${query(params)}`),
  customer: (accountId: string) => request<CustomerDetail>(`/customers/${id(accountId)}`),
  createCustomer: (body: { email: string; name?: string; company?: string; plan: string; seats: number; days?: number; creditsUsd?: number; tags?: string; note?: string }) =>
    send<{ account?: CustomerRow; customer?: CustomerRow; id?: string }>('POST', '/customers', body),
  updateCustomer: (accountId: string, body: Partial<{ name: string; company: string; plan: string; seats: number; expiresAt: string | null; tags: string; status: string }>) =>
    send<unknown>('PATCH', `/customers/${id(accountId)}`, body),
  extend: (accountId: string, days: number) => send<unknown>('POST', `/customers/${id(accountId)}/extend`, { days }),
  revoke: (accountId: string) => send<unknown>('POST', `/accounts/${id(accountId)}/revoke`),
  restore: (accountId: string) => send<unknown>('POST', `/accounts/${id(accountId)}/restore`),
  addCredits: (accountId: string, amountUsd: number, note: string) => send<unknown>('POST', `/accounts/${id(accountId)}/credits`, { amountUsd, note }),
  releaseDevice: (deviceId: string) => send<unknown>('POST', `/devices/${id(deviceId)}/release`),
  addNote: (accountId: string, body: string) => send<unknown>('POST', `/customers/${id(accountId)}/notes`, { body }),
  deleteNote: (noteId: string) => request<unknown>(`/notes/${id(noteId)}`, { method: 'DELETE' }),
  purchases: (params: ListParams) => request<Paged<Purchase>>(`/purchases${query(params)}`),
  recordPayment: (body: { accountId: string; item: string; amountUsd: number; currency?: string; method: string; at?: string; note?: string }) => send<unknown>('POST', '/purchases', body),
  invites: (params: ListParams) => request<Paged<InviteRow>>(`/invites${query(params)}`),
  createInvite: (body: { label: string; note?: string; plan: string; seats: number; days: number; creditsUsd?: number; maxUses: number; validDays: number }) =>
    send<InviteRow & { invite?: InviteRow; link?: string }>('POST', '/invites', body),
  revokeInvite: (inviteId: string) => send<unknown>('POST', `/invites/${id(inviteId)}/revoke`),
  updateInvite: (inviteId: string, body: Partial<{ label: string; note: string; plan: string; seats: number; days: number; creditsUsd: number; maxUses: number; expiresAt: string; active: boolean }>) =>
    send<{ invite: InviteRow }>('PATCH', `/invites/${id(inviteId)}`, body),
  deleteInvite: (inviteId: string) => request<unknown>(`/invites/${id(inviteId)}`, { method: 'DELETE' }),
  downloads: () => request<Downloads | { downloads: Downloads }>('/downloads'),
  saveDownloads: (body: Downloads) => send<unknown>('PUT', '/downloads', body),
  activity: (params: ListParams) => request<Paged<AuditRow>>(`/activity${query(params)}`),
  settings: () => request<AdminSettings>('/settings'),
  saveSettings: (body: SettingsChange) => send<AdminSettings>('POST', '/settings', body),
  appSettings: () => request<AppSettings>('/app-settings'),
  saveAppSettings: (body: { defaultBudgetUsd: number }) => send<AppSettings>('PUT', '/app-settings', body),
  /** Replaces both AI caps (null = no cap). */
  saveLimits: (body: { dailyUsd: number | null; monthlyUsd: number | null }) => send<{ limits: { dailyUsd: number | null; monthlyUsd: number | null } }>('PUT', '/limits', body),
  ai: () => request<AiEnginePageData>('/ai'),
  saveAiKey: (provider: AiProvider, key: string) => send<{ check: AiKeyCheck; page: AiEnginePageData }>('PUT', `/ai/keys/${provider}`, { key }),
  testAiKey: (provider: AiProvider) => send<{ check: AiKeyCheck; page: AiEnginePageData }>('POST', `/ai/keys/${provider}/test`),
  removeAiKey: (provider: AiProvider) => request<{ page: AiEnginePageData }>(`/ai/keys/${provider}`, { method: 'DELETE' }),
  saveAiRoles: (change: AiRolesChange) => send<{ page: AiEnginePageData }>('PUT', '/ai/roles', change),
  creditRequests: (status: 'open' | 'all') => request<{ requests: AdminCreditRequest[]; openCount: number }>(`/credit-requests?status=${status}`),
  approveCreditRequest: (requestId: string, amountUsd: number, note: string) => send<{ request: AdminCreditRequest; openCount: number }>('POST', `/credit-requests/${id(requestId)}/approve`, { amountUsd, note }),
  declineCreditRequest: (requestId: string, note: string) => send<{ request: AdminCreditRequest; openCount: number }>('POST', `/credit-requests/${id(requestId)}/decline`, { note }),
  securityFlags: (hours = 24) => request<SecurityFlags>(`/security/flags?hours=${hours}`),
};

/** GET /downloads may answer the setting itself or { downloads }; missing parts are empty. */
export function downloadsOf(answer: unknown): Downloads {
  const raw = (answer && typeof answer === 'object' && 'downloads' in answer ? (answer as { downloads: unknown }).downloads : answer) as Partial<Downloads> | null;
  const link = (value: Partial<DownloadLink> | undefined): DownloadLink => ({ url: value?.url ?? '', version: value?.version ?? '' });
  return { windows: link(raw?.windows), macArm: link(raw?.macArm), macIntel: link(raw?.macIntel), note: raw?.note ?? '' };
}

/** A Cloud reply field in camelCase, or the database's snake_case if that is what came. */
export function field<T = unknown>(row: object, camel: string): T | undefined {
  const record = row as Record<string, unknown>;
  if (record[camel] !== undefined) return record[camel] as T;
  return record[camel.replace(/[A-Z]/g, (letter) => `_${letter.toLowerCase()}`)] as T | undefined;
}
