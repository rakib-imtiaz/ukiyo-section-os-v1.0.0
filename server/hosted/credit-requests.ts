// Credit requests: a customer asks for credits (amount + note) from the credits button or the
// out-of-credits message; the owner approves (credits are added through the Cloud's admin API, with a
// ledger note) or declines with a note; the customer sees the answer. Kept in one settings row.
//
//   Customer (signed in):  GET  /api/hosted/credit-requests        → { requests, open }  (own, newest first)
//                          POST /api/hosted/credit-requests        { amountUsd, note? } → { request }
//   Owner (Admin):         GET  /api/hosted/admin/credit-requests  ?status=open|all → { requests, openCount }
//                          POST /api/hosted/admin/credit-requests/:id/approve { amountUsd?, note? }
//                          POST /api/hosted/admin/credit-requests/:id/decline { note? }
//
// No Stripe yet: approving grants the credits for free (see the TODO in approve()).
import { randomUUID } from 'node:crypto';
import { Router, type NextFunction, type Request, type Response } from 'express';
import { db } from '../db';
import { hostedConfig } from './config';
import { requireOwner } from './routes';
import { currentAccount, rememberCredits, requireHostedAccount, requireSameOrigin } from './session';
import type { CloudCredits } from './cloud';

export interface CreditRequest {
  id: string; accountId: string; email: string;
  amountUsd: number; note: string | null;
  status: 'open' | 'approved' | 'declined';
  createdAt: string; decidedAt: string | null; decidedBy: string | null;
  /** The owner's note to the customer. */
  reply: string | null;
  /** Credits really added (the owner may approve a different amount). */
  grantedUsd: number | null;
}

const KEY = 'hosted_credit_requests';
export const MAX_REQUEST_USD = 500;
const MAX_KEPT = 2000;
const MAX_PER_DAY = 5;

async function readAll(): Promise<CreditRequest[]> {
  const raw = await db.getSetting(KEY).catch(() => null);
  return Array.isArray(raw) ? raw as CreditRequest[] : [];
}
let chain: Promise<unknown> = Promise.resolve();
function change<T>(work: (list: CreditRequest[]) => T | Promise<T>): Promise<T> {
  const next = chain.then(async () => {
    const list = await readAll();
    const result = await work(list);
    await db.setSetting(KEY, list.slice(0, MAX_KEPT));
    return result;
  });
  chain = next.catch(() => {});
  return next;
}

export async function openRequestCount(): Promise<number> {
  return (await readAll()).filter((entry) => entry.status === 'open').length;
}

/** The customer's newest request (for /me: the credits button shows its answer). */
export async function latestRequest(accountId: string): Promise<CreditRequest | null> {
  return (await readAll()).find((entry) => entry.accountId === accountId) ?? null;
}

const cleanNote = (value: unknown, max = 300) => (typeof value === 'string' && value.trim() ? value.trim().replace(/\s+/g, ' ').slice(0, max) : null);
const amountOf = (value: unknown): number | null => {
  const amount = typeof value === 'number' ? value : typeof value === 'string' && value.trim() ? Number(value) : NaN;
  return Number.isFinite(amount) && amount >= 1 && amount <= MAX_REQUEST_USD ? Math.round(amount * 100) / 100 : null;
};

type AsyncHandler = (request: Request, response: Response, next: NextFunction) => Promise<unknown>;
const handle = (handler: AsyncHandler) => (request: Request, response: Response, next: NextFunction) => handler(request, response, next).catch(next);

/** What a customer sees of a request (no owner email). */
const forCustomer = (entry: CreditRequest) => ({ id: entry.id, amountUsd: entry.amountUsd, note: entry.note, status: entry.status, createdAt: entry.createdAt, decidedAt: entry.decidedAt, reply: entry.reply, grantedUsd: entry.grantedUsd });
export type CustomerCreditRequest = ReturnType<typeof forCustomer>;
export const customerView = forCustomer;

export function createCreditRequestsRouter() {
  const router = Router();
  router.use(requireHostedAccount);
  router.get('/', handle(async (_request, response) => {
    const account = currentAccount(response)!;
    response.setHeader('Cache-Control', 'no-store');
    const mine = (await readAll()).filter((entry) => entry.accountId === account.id);
    response.json({ requests: mine.slice(0, 20).map(forCustomer), open: mine.some((entry) => entry.status === 'open'), maxUsd: MAX_REQUEST_USD });
  }));
  router.post('/', requireSameOrigin, handle(async (request, response) => {
    const account = currentAccount(response)!;
    const amount = amountOf(request.body?.amountUsd);
    if (amount == null) { response.status(422).json({ error: `Ask for between $1 and $${MAX_REQUEST_USD}.`, code: 'BAD_AMOUNT' }); return; }
    const note = cleanNote(request.body?.note);
    const result = await change((list) => {
      const mine = list.filter((entry) => entry.accountId === account.id);
      if (mine.some((entry) => entry.status === 'open')) return { status: 409, body: { error: 'You already have a request waiting. You can ask again once it is answered.', code: 'REQUEST_OPEN' } };
      if (mine.filter((entry) => Date.now() - Date.parse(entry.createdAt) < 86_400_000).length >= MAX_PER_DAY) return { status: 429, body: { error: 'Too many requests today. Try again tomorrow.', code: 'RATE_LIMITED' } };
      const entry: CreditRequest = { id: `cr_${randomUUID().replace(/-/g, '').slice(0, 16)}`, accountId: account.id, email: account.email, amountUsd: amount, note, status: 'open', createdAt: new Date().toISOString(), decidedAt: null, decidedBy: null, reply: null, grantedUsd: null };
      list.unshift(entry);
      return { status: 201, body: { request: forCustomer(entry) } };
    });
    if (result.status === 201) await db.audit(null, 'credits.requested', account.email, { amountUsd: amount }).catch(() => {});
    response.status(result.status).json(result.body);
  }));
  return router;
}

/** Adds credits through the Cloud's admin API (POST /v1/admin/accounts/:id/credits), with a ledger note. */
async function grantCredits(accountId: string, amountUsd: number, note: string, ownerEmail: string | null, ref: string): Promise<{ credits?: CloudCredits; duplicate?: boolean }> {
  const token = hostedConfig.adminToken;
  if (!token || !hostedConfig.cloudUrl) throw Object.assign(new Error('Credits can’t be added from here yet: the admin token is not set on this server (MANASITES_CLOUD_ADMIN_TOKEN).'), { status: 503, code: 'ADMIN_NOT_CONFIGURED' });
  let upstream: globalThis.Response;
  try {
    upstream = await fetch(`${hostedConfig.cloudUrl}/v1/admin/accounts/${encodeURIComponent(accountId)}/credits`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json', Accept: 'application/json', ...(ownerEmail ? { 'X-Admin-Email': ownerEmail } : {}) },
      // The ref makes a retried approve (a timeout after the Cloud wrote the grant) add nothing twice.
      body: JSON.stringify({ amountUsd, note, ref }),
      signal: AbortSignal.timeout(15_000),
    });
  } catch { throw Object.assign(new Error('Manasites can’t reach its account service right now. The request is still waiting; try again.'), { status: 503, code: 'OFFLINE' }); }
  const data = await upstream.json().catch(() => null) as { message?: string; credits?: CloudCredits; duplicate?: boolean } | null;
  if (!upstream.ok) throw Object.assign(new Error(upstream.status === 401 ? 'The admin token is wrong: MANASITES_CLOUD_ADMIN_TOKEN must match the Cloud’s ADMIN_TOKEN.' : data?.message ?? `The account service answered ${upstream.status}.`), { status: upstream.status === 401 ? 503 : upstream.status, code: 'GRANT_FAILED' });
  return data ?? {};
}

const errorStatus = (error: unknown) => (error && typeof error === 'object' && 'status' in error && typeof (error as { status: unknown }).status === 'number' ? (error as { status: number }).status : 500);
const errorCode = (error: unknown) => (error && typeof error === 'object' && 'code' in error ? String((error as { code: unknown }).code) : 'ERROR');

export function createAdminCreditRequestsRouter() {
  const router = Router();
  router.use(requireHostedAccount, requireOwner, requireSameOrigin);
  router.use((_request, response, next) => { response.setHeader('Cache-Control', 'no-store'); next(); });

  router.get('/', handle(async (request, response) => {
    const all = await readAll();
    const status = request.query.status === 'all' ? 'all' : 'open';
    response.json({ requests: (status === 'all' ? all : all.filter((entry) => entry.status === 'open')).slice(0, 200), openCount: all.filter((entry) => entry.status === 'open').length });
  }));

  // One decision at a time per request: a double click can't add the credits twice.
  const deciding = new Set<string>();
  const decide = (kind: 'approve' | 'decline') => handle(async (request, response) => {
    const id = String(request.params.id);
    const owner = currentAccount(response)?.email ?? null;
    const entry = (await readAll()).find((item) => item.id === id);
    if (!entry) { response.status(404).json({ error: 'No such request.', code: 'NOT_FOUND' }); return; }
    if (entry.status !== 'open' || deciding.has(id)) { response.status(409).json({ error: `This request was already ${entry.status === 'open' ? 'being answered' : entry.status}.`, code: 'ALREADY_DECIDED' }); return; }
    const reply = cleanNote(request.body?.note, 300);
    let granted: number | null = null;
    deciding.add(id);
    try {
      if (kind === 'approve') {
        granted = request.body?.amountUsd === undefined ? entry.amountUsd : amountOf(request.body.amountUsd);
        if (granted == null) { response.status(422).json({ error: `Approve between $1 and $${MAX_REQUEST_USD}.`, code: 'BAD_AMOUNT' }); return; }
        // Approving is a free grant from Manasites (goodwill, trials). Customers buy credits themselves
        // with "Add credits" (Stripe top-ups, cloud/src/billing/topups.ts).
        try {
          const answer = await grantCredits(entry.accountId, granted, `Credit request approved${reply ? `: ${reply}` : ''}`.slice(0, 200), owner, `credit-request:${entry.id}`);
          if (answer.credits) rememberCredits(entry.accountId, answer.credits);
        } catch (error) { response.status(errorStatus(error)).json({ error: error instanceof Error ? error.message : 'Credits could not be added.', code: errorCode(error) }); return; }
      }
      const decided = await change((list) => {
        const item = list.find((value) => value.id === id);
        if (!item) return null;
        Object.assign(item, { status: kind === 'approve' ? 'approved' : 'declined', decidedAt: new Date().toISOString(), decidedBy: owner, reply, grantedUsd: granted });
        return { ...item };
      });
      await db.audit(null, `credits.request_${kind === 'approve' ? 'approved' : 'declined'}`, owner ?? 'owner', { requestId: id, accountId: entry.accountId, amountUsd: granted }).catch(() => {});
      response.json({ request: decided, openCount: await openRequestCount() });
    } finally { deciding.delete(id); }
  });
  router.post('/:id/approve', decide('approve'));
  router.post('/:id/decline', decide('decline'));
  return router;
}
