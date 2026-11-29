// Who may use the Admin console, and which parts of it (owner decision 2026-11-29).
//
//   super_admin  MANASITES_ADMIN_EMAILS (the owner). The whole console and the Usage page. Their
//                builds are owner builds: no credits, owner build slots (owners.ts).
//   admin        the Team list (Admin → Settings → Team, saved in the app settings row
//                'hosted_staff_emails') plus MANASITES_STAFF_EMAILS. Only Purchases, Invite codes and
//                Build stores. Billed like a customer: normal credits, plan build slots.
//
// Deny by default. ADMIN_ROUTES lists every /api/hosted/admin route an admin may call. adminGate
// (mounted in front of every admin router, mount.ts) answers any other admin route exactly like an
// unknown route (notAvailable: 404 { error: 'Not available.' }), so an admin can't tell that the
// route exists. A new admin route is super-admin-only until it is listed here.
import type { NextFunction, Request, Response } from 'express';
import { db } from '../db';
import { hostedConfig } from './config';
import { currentAccount, resolveSession } from './session';

export type AdminRole = 'super_admin' | 'admin';

/** The answer to an unknown /api route (mount.ts). Every route someone may not use answers the same. */
export function notAvailable(response: Response) {
  response.status(404).json({ error: 'Not available.' });
}

const ID = '[A-Za-z0-9_-]{1,80}';
type Method = 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';

/** The admin role's allow list: paths under /api/hosted/admin. Everything else is super admin only. */
export const ADMIN_ROUTES: ReadonlyArray<readonly [Method, string]> = [
  // Purchases (list and its CSV, ?format=csv). Recording a payment is on the customer page: super admin only.
  ['GET', '/purchases'],
  // Invite codes
  ['GET', '/invites'], ['POST', '/invites'], ['POST', `/invites/${ID}/revoke`], ['PATCH', `/invites/${ID}`], ['DELETE', `/invites/${ID}`],
  // Build stores (secrets go in, never come out: build-stores.ts buildStoreSummary)
  ['GET', '/build-stores'], ['POST', '/build-stores'], ['PATCH', `/build-stores/${ID}`], ['POST', `/build-stores/${ID}/reset`], ['DELETE', `/build-stores/${ID}`],
];
const ADMIN_PATTERNS = ADMIN_ROUTES.map(([method, path]) => [method, new RegExp(`^${path}$`)] as const);

/** True when the admin role may call this route (path relative to /api/hosted/admin). */
export function adminMayCall(method: string, path: string): boolean {
  const clean = path.replace(/\/+$/, '') || '/';
  return ADMIN_PATTERNS.some(([allowed, pattern]) => allowed === method.toUpperCase() && pattern.test(clean));
}

/** The request's path under /api/hosted/admin, wherever the router that sees it is mounted. */
export function adminPathOf(request: Request): string {
  return (`${request.baseUrl}${request.path}`.replace(/^\/api\/hosted\/admin/, '').replace(/\/+$/, '')) || '/';
}

// ---- the Team list ------------------------------------------------------------------------------

const TEAM_KEY = 'hosted_staff_emails';
const HISTORY_KEY = 'hosted_staff_history';
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export interface TeamMember { email: string; addedAt: string | null; addedBy: string | null }
export interface TeamLine { at: string; by: string | null; action: 'added' | 'removed'; email: string }

const tidy = (email: unknown) => String(email ?? '').trim().toLowerCase();
export const isSuperAdminEmail = (email: string | null | undefined) => Boolean(email) && hostedConfig.adminEmails.includes(tidy(email));

let team: TeamMember[] | null = null;
let loading: Promise<TeamMember[]> | null = null;

async function readTeam(): Promise<TeamMember[]> {
  if (team) return team;
  loading ??= (async () => {
    const raw = await db.getSetting(TEAM_KEY).catch(() => null);
    const list = Array.isArray(raw) ? raw as Array<Partial<TeamMember>> : [];
    team = list.filter((entry) => entry && EMAIL.test(tidy(entry.email))).map((entry) => ({ email: tidy(entry.email), addedAt: entry.addedAt ?? null, addedBy: entry.addedBy ?? null }));
    loading = null;
    return team;
  })();
  return loading;
}

/** Tests: read the Team list from the database again. */
export function forgetTeamCache() { team = null; loading = null; }

/** The signed-in person's console role, or null for a customer. Checked on every request (no cache
 *  per session), so a Team change counts at once. */
export async function roleOf(email: string | null | undefined): Promise<AdminRole | null> {
  const address = tidy(email);
  if (!address) return null;
  if (isSuperAdminEmail(address)) return 'super_admin';
  if (hostedConfig.staffEmails.includes(address)) return 'admin';
  return (await readTeam()).some((member) => member.email === address) ? 'admin' : null;
}

let chain: Promise<unknown> = Promise.resolve();
function change<T>(run: () => Promise<T>): Promise<T> {
  const next = chain.then(run);
  chain = next.catch(() => {});
  return next;
}

async function history(): Promise<TeamLine[]> {
  const raw = await db.getSetting(HISTORY_KEY).catch(() => null);
  return Array.isArray(raw) ? raw as TeamLine[] : [];
}

async function note(line: TeamLine) {
  await db.setSetting(HISTORY_KEY, [line, ...(await history())].slice(0, 100));
  await db.audit(null, `team.${line.action}`, line.by ?? 'owner', { email: line.email }).catch(() => {});
  console.info(`[audit] team ${line.action} ${line.email} by ${line.by ?? 'owner'}`);
}

/** What Admin → Settings → Team shows (super admins only). */
export async function teamView() {
  const stored = await readTeam();
  const envStaff = hostedConfig.staffEmails.filter((email) => !isSuperAdminEmail(email));
  const admins = [
    ...stored.filter((member) => !isSuperAdminEmail(member.email)).map((member) => ({ ...member, source: 'team' as const, alsoOnServer: envStaff.includes(member.email) })),
    ...envStaff.filter((email) => !stored.some((member) => member.email === email)).map((email) => ({ email, addedAt: null, addedBy: null, source: 'env' as const, alsoOnServer: true })),
  ];
  return {
    superAdmins: hostedConfig.adminEmails.map((email) => ({ email })),
    admins,
    history: (await history()).slice(0, 30),
    pages: ['Purchases', 'Invite codes', 'Build stores'],
  };
}

export class TeamError extends Error {
  constructor(readonly status: number, message: string, readonly code: string) { super(message); }
}

/** Adds an admin. Throws TeamError: 422 not an email / a super admin, 409 already on the list. */
export function addAdmin(rawEmail: unknown, by: string | null) {
  return change(async () => {
    const email = tidy(rawEmail);
    if (!EMAIL.test(email) || email.length > 254) throw new TeamError(422, 'Enter a valid email address.', 'BAD_EMAIL');
    if (isSuperAdminEmail(email)) throw new TeamError(422, 'This email is a super admin already. Super admins are set on the server.', 'SUPER_ADMIN');
    const list = await readTeam();
    if (list.some((member) => member.email === email) || hostedConfig.staffEmails.includes(email)) throw new TeamError(409, `${email} is an admin already.`, 'DUPLICATE');
    const next = [...list, { email, addedAt: new Date().toISOString(), addedBy: by }];
    await db.setSetting(TEAM_KEY, next);
    team = next;
    await note({ at: new Date().toISOString(), by, action: 'added', email });
  });
}

/** Removes an admin from the Team list. Throws TeamError: 404 not on it, 422 set on the server. */
export function removeAdmin(rawEmail: unknown, by: string | null) {
  return change(async () => {
    const email = tidy(rawEmail);
    const list = await readTeam();
    if (!list.some((member) => member.email === email)) {
      if (hostedConfig.staffEmails.includes(email)) throw new TeamError(422, `${email} is set on the server (MANASITES_STAFF_EMAILS). Remove it there.`, 'FROM_SERVER');
      throw new TeamError(404, `${email || 'That email'} is not on the Team list.`, 'NOT_ON_TEAM');
    }
    const next = list.filter((member) => member.email !== email);
    await db.setSetting(TEAM_KEY, next);
    team = next;
    await note({ at: new Date().toISOString(), by, action: 'removed', email });
  });
}

// ---- middleware -----------------------------------------------------------------------------------

/**
 * In front of every /api/hosted/admin router (mount.ts). An admin who calls a route that is not on
 * ADMIN_ROUTES gets the unknown-route answer. Everyone else goes on: super admins to the route,
 * customers and signed-out people to the router's own checks (404 / 401), as before.
 */
export async function adminGate(request: Request, response: Response, next: NextFunction) {
  let email: string | null = null;
  try { email = (await resolveSession(request, false, response))?.account.email ?? null; }
  catch { next(); return; } // the account service is down: the router answers 503
  if (email && (await roleOf(email)) === 'admin' && !adminMayCall(request.method, adminPathOf(request))) { notAvailable(response); return; }
  next();
}

/** Routers the admin role shares (Purchases, Invite codes, Build stores). Goes after
 *  requireHostedAccount: super admins pass; admins pass on listed routes; anyone else gets 404. */
export async function requireConsole(request: Request, response: Response, next: NextFunction) {
  try {
    const role = await roleOf(currentAccount(response)?.email);
    if (role === 'super_admin' || (role === 'admin' && adminMayCall(request.method, adminPathOf(request)))) { response.locals.adminRole = role; next(); return; }
    notAvailable(response);
  } catch (error) { next(error); }
}

/** The console role on this request (after requireConsole). */
export const roleOnRequest = (response: Response): AdminRole | null => (response.locals.adminRole as AdminRole | undefined) ?? null;
