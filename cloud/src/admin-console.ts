// Admin console API (docs/ADMIN-CONSOLE.md): customers, purchases, invite codes, installer links
// and activity, under /v1/admin (Bearer ADMIN_TOKEN, mounted by src/admin.ts).
//
// Lists share one paging contract: ?q=&status=&limit=50&offset=0&sort= → { items, total, offset,
// limit, counts: { <chip>: n } }. limit is 1–200. `status` picks a chip; `counts` has every chip
// for the same q and filters (so the chips show what each would list). `sort` is a field name,
// with a leading "-" for newest/largest first.
//
// The actor: the web app sends X-Admin-Email (the signed-in owner). src/admin.ts checks it and
// every write here records it as `by` in the audit detail (actor 'admin').
import type { Request, Response, Router } from 'express';
import { accountUsable, desktopIncluded, WEB_ONLY_PLANS } from './accounts';
import { adminAccount } from './admin';
import { CloudError, bodyOf, handle, iso, normalizeEmail, type CloudContext } from './context';
import { addCredits, creditLedger, creditSummary, DAY_LENGTH_MS, toUsd, utcDay } from './credits';
import { newId } from './crypto';
import type { AccountPatch, AccountRow } from './db';
import { ACTIVE_WINDOW_MS } from './devices';
import { createInvite, deleteInvite, INVITE_PLANS, inviteById, inviteStateSql, inviteView, maskCode, updateInvite, type InvitePatch, type InviteRow } from './invites';
import { PURCHASE_METHODS, purchaseView, purchasesCsv, recordPurchase, type PurchaseMethod, type PurchaseRow } from './purchases';
import { accountsWithConflicts, openConflicts } from './webhooks';

const DAY = DAY_LENGTH_MS;
const EXPIRING_MS = 7 * DAY;
const PLAN = /^[a-z0-9][a-z0-9_-]{0,59}$/;

/** The admin who made the request (X-Admin-Email, checked in src/admin.ts), else 'admin'. */
export const actorOf = (response: Response): string => (typeof response.locals.adminBy === 'string' ? response.locals.adminBy : 'admin');

// ---- input helpers ---------------------------------------------------------------------------------

const bad = (message: string) => new CloudError(400, 'BAD_REQUEST', message);

export interface Paging { q: string; status: string; limit: number; offset: number; sort: string }

export function paging(request: Request, defaultStatus = 'all'): Paging {
  const query = request.query as Record<string, unknown>;
  const text = (value: unknown) => (typeof value === 'string' ? value.trim() : '');
  const limit = query.limit === undefined ? 50 : Number(query.limit);
  const offset = query.offset === undefined ? 0 : Number(query.offset);
  if (!Number.isInteger(limit) || limit < 1) throw bad('limit must be a whole number from 1 to 200.');
  if (!Number.isInteger(offset) || offset < 0) throw bad('offset must be a whole number, 0 or more.');
  return { q: text(query.q).slice(0, 200), status: text(query.status) || defaultStatus, limit: Math.min(200, limit), offset, sort: text(query.sort) };
}

/** A LIKE pattern for "contains q" (with ESCAPE '\'). */
const contains = (q: string) => `%${q.replace(/[\\%_]/g, (c) => `\\${c}`)}%`;

/** ?sort=field or -field → an ORDER BY from the allowed map (the default when missing). */
function orderBy(sort: string, allowed: Record<string, string>, fallback: string): string {
  if (!sort) return fallback;
  const desc = sort.startsWith('-');
  const column = allowed[desc ? sort.slice(1) : sort];
  if (!column) throw bad(`sort must be one of: ${Object.keys(allowed).map((key) => `${key}, -${key}`).join(', ')}.`);
  return `${column} ${desc ? 'DESC' : 'ASC'}`;
}

/** ?from=YYYY-MM-DD&to=YYYY-MM-DD (UTC days, `to` inclusive), each optional. */
function dateRange(request: Request): { from: number | null; to: number | null } {
  const query = request.query as Record<string, unknown>;
  const from = query.from === undefined || query.from === '' ? null : utcDay(query.from);
  const toDay = query.to === undefined || query.to === '' ? null : utcDay(query.to);
  if ((query.from && from == null) || (query.to && toDay == null)) throw bad('from and to must be dates like 2026-10-20.');
  return { from, to: toDay == null ? null : toDay + DAY };
}

const optionalText = (value: unknown, field: string, max: number): string | null | undefined => {
  if (value === undefined) return undefined;
  if (value === null) return null;
  if (typeof value !== 'string') throw bad(`${field} must be text.`);
  const clean = value.replace(/[\u0000-\u001f\u007f]/g, ' ').trim();
  if (clean.length > max) throw bad(`${field} must be at most ${max} characters.`);
  return clean || null;
};

/** Tags: an array or a comma list → "a,b,c" (lower case, unique, each 1–30 characters, at most 20). */
function parseTags(value: unknown): string | null | undefined {
  if (value === undefined) return undefined;
  if (value === null || value === '') return null;
  const list = Array.isArray(value) ? value : typeof value === 'string' ? value.split(',') : null;
  if (!list || list.some((tag) => typeof tag !== 'string')) throw bad('tags must be a list of words or a comma-separated text.');
  const tags = [...new Set((list as string[]).map((tag) => tag.trim().toLowerCase()).filter(Boolean))];
  if (tags.length > 20 || tags.some((tag) => tag.length > 30 || !/^[\p{L}\p{N} _.-]+$/u.test(tag))) throw bad('tags: at most 20, each up to 30 letters, digits, spaces, _ . or -.');
  return tags.length ? tags.join(',') : null;
}

const tagList = (tags: string | null) => (tags ? tags.split(',').filter(Boolean) : []);

function wholeNumber(value: unknown, field: string, min: number, max: number): number {
  const n = Number(value);
  if (value === undefined || value === null || value === '' || !Number.isInteger(n) || n < min || n > max) throw bad(`${field} must be a whole number from ${min} to ${max}.`);
  return n;
}

function money(value: unknown, field: string, min: number, max: number): number {
  const n = Number(value);
  if (value === undefined || value === null || value === '' || !Number.isFinite(n) || n < min || n > max) throw bad(`${field} must be a number from ${min} to ${max}.`);
  return Math.round(n * 100) / 100;
}

function planOf(value: unknown): string {
  const plan = typeof value === 'string' ? value.trim() : '';
  if (!PLAN.test(plan)) throw bad('plan must be a plan name like desktop_studio or web.');
  return plan;
}

// ---- customers ---------------------------------------------------------------------------------------

/** SQL for the customer chips. `now` is a number, inlined. */
function customerSql(now: number) {
  const usable = `(a.status = 'active' AND (a.expires_at IS NULL OR a.expires_at > ${now}))`;
  const trial = "(a.plan LIKE '%trial%' OR a.stripe_status = 'trialing' OR a.ls_status = 'on_trial')";
  const expiring = `(a.expires_at IS NOT NULL AND a.expires_at <= ${now + EXPIRING_MS})`;
  const web = `(a.plan IN (${[...WEB_ONLY_PLANS].map((plan) => `'${plan.replace(/'/g, "''")}'`).join(', ')}))`;
  const chips: Record<string, string> = {
    all: '1 = 1',
    active: usable,
    trial: `(${usable} AND ${trial})`,
    expiring: `(${usable} AND ${expiring})`,
    inactive: `(NOT ${usable})`,
    web,
    desktop: `(NOT ${web})`,
  };
  return { usable, trial, expiring, chips };
}

type CustomerRow = AccountRow & { devices_active: number; paid_cents: number; credit_micros: number; last_seen: number };

const CUSTOMER_COLUMNS = (now: number) => `a.*,
  (SELECT COUNT(*) FROM devices d WHERE d.account_id = a.id AND d.signed_out_at IS NULL AND d.last_seen_at > ${now - ACTIVE_WINDOW_MS}) AS devices_active,
  (SELECT COALESCE(SUM(p.amount_cents), 0) FROM purchases p WHERE p.account_id = a.id) AS paid_cents,
  (SELECT COALESCE(SUM(l.amount_micros), 0) FROM credit_ledger l WHERE l.account_id = a.id) AS credit_micros,
  MAX(COALESCE((SELECT MAX(d.last_seen_at) FROM devices d WHERE d.account_id = a.id), 0), COALESCE((SELECT MAX(w.last_seen_at) FROM web_sessions w WHERE w.account_id = a.id), 0)) AS last_seen`;

/** One word for the status dot: inactive → expiring → trial → active. */
function customerStatus(row: AccountRow, now: number): 'active' | 'trial' | 'expiring' | 'inactive' {
  if (!accountUsable(row, now)) return 'inactive';
  if (row.expires_at != null && row.expires_at <= now + EXPIRING_MS) return 'expiring';
  if (/trial/.test(row.plan) || row.stripe_status === 'trialing' || row.ls_status === 'on_trial') return 'trial';
  return 'active';
}

function customerView(row: CustomerRow, now: number) {
  return {
    id: row.id, email: row.email, name: row.name, company: row.company, plan: row.plan, seats: row.seats,
    devicesActive: Number(row.devices_active), status: customerStatus(row, now), desktop: desktopIncluded(row), expiresAt: iso(row.expires_at), source: row.source,
    createdAt: iso(row.created_at), lastSeenAt: iso(Number(row.last_seen) || null), totalPaidCents: Number(row.paid_cents), creditsUsd: toUsd(Number(row.credit_micros)),
    tags: tagList(row.tags),
  };
}

function customerById(ctx: CloudContext, id: string, now: number): CustomerRow {
  const row = ctx.db.sql.prepare(`SELECT ${CUSTOMER_COLUMNS(now)} FROM accounts a WHERE a.id = ?`).get(id) as CustomerRow | undefined;
  if (!row) throw new CloudError(404, 'NOT_FOUND', 'No such customer.');
  return row;
}

// ---- activity ----------------------------------------------------------------------------------------

type AuditRow = { id: number; at: number; actor: string; action: string; account_id: string | null; detail: string | null; email?: string | null };

export function activityView(row: AuditRow) {
  let detail: Record<string, unknown> | null = null;
  try { detail = row.detail ? JSON.parse(row.detail) as Record<string, unknown> : null; } catch { detail = null; }
  // A sign-in code sent to an address without an account names that address in its detail.
  const email = row.email ?? (typeof detail?.email === 'string' ? detail.email : null);
  return { id: row.id, at: iso(row.at), actor: row.actor, by: typeof detail?.by === 'string' ? detail.by : row.actor, action: row.action, accountId: row.account_id, email, detail };
}

// ---- downloads -------------------------------------------------------------------------------------

const PLATFORMS = ['windows', 'macArm', 'macIntel'] as const;
type Downloads = Record<typeof PLATFORMS[number], { url: string | null; version: string | null }> & { note: string | null };

export function readDownloads(ctx: CloudContext): Downloads & { updatedAt: string | null } {
  const empty: Downloads = { windows: { url: null, version: null }, macArm: { url: null, version: null }, macIntel: { url: null, version: null }, note: null };
  const row = ctx.db.sql.prepare("SELECT value, updated_at FROM settings WHERE key = 'downloads'").get() as { value: string; updated_at: number } | undefined;
  if (!row) return { ...empty, updatedAt: null };
  try {
    const stored = JSON.parse(row.value) as Partial<Downloads>;
    return { ...empty, ...stored, updatedAt: iso(row.updated_at) };
  } catch { return { ...empty, updatedAt: null }; }
}

function parseDownloads(ctx: CloudContext, body: Record<string, unknown>): Downloads {
  const out = { note: optionalText(body.note, 'note', 1000) ?? null } as Downloads;
  for (const platform of PLATFORMS) {
    const raw = body[platform];
    if (raw !== undefined && raw !== null && (typeof raw !== 'object' || Array.isArray(raw))) throw bad(`${platform} must be { url, version }.`);
    const entry = (raw ?? {}) as Record<string, unknown>;
    const url = optionalText(entry.url, `${platform}.url`, 500) ?? null;
    if (url) {
      let parsed: URL;
      try { parsed = new URL(url); } catch { throw bad(`${platform}.url must be a full link (https://…).`); }
      const local = ['127.0.0.1', 'localhost'].includes(parsed.hostname);
      if (parsed.protocol !== 'https:' && !(parsed.protocol === 'http:' && local && !ctx.config.production)) throw bad(`${platform}.url must start with https://.`);
    }
    const version = optionalText(entry.version, `${platform}.version`, 40) ?? null;
    if (version && !/^[0-9A-Za-z][0-9A-Za-z.+-]*$/.test(version)) throw bad(`${platform}.version must look like 1.2.3.`);
    out[platform] = { url, version };
  }
  return out;
}

// ---- routes ------------------------------------------------------------------------------------------

export function registerConsoleRoutes(router: Router, ctx: CloudContext) {
  const accountOr404 = (id: string) => {
    const account = ctx.db.accountById(id);
    if (!account) throw new CloudError(404, 'NOT_FOUND', 'No such customer.');
    return account;
  };

  /** GET /v1/admin/overview → { needsYou, counts, revenue, latest } */
  router.get('/overview', handle((_request, response) => {
    const now = ctx.now();
    const { usable, trial, expiring } = customerSql(now);
    const sql = ctx.db.sql;
    const needsYou: Array<{ kind: string; accountId: string | null; email: string | null; text: string }> = [];
    for (const account of accountsWithConflicts(ctx)) {
      const n = openConflicts(ctx, account, now).length;
      needsYou.push({ kind: 'billing_conflict', accountId: account.id, email: account.email, text: `${n} purchase${n === 1 ? '' : 's'} held for your decision` });
    }
    const failed = sql.prepare(`SELECT DISTINCT a.id, a.email FROM accounts a WHERE a.stripe_status = 'past_due' OR a.ls_status IN ('past_due', 'unpaid')
      OR EXISTS (SELECT 1 FROM purchases p WHERE p.account_id = a.id AND p.status = 'failed' AND p.at > ?) LIMIT 50`).all(now - 30 * DAY) as Array<{ id: string; email: string }>;
    for (const row of failed) needsYou.push({ kind: 'payment_failed', accountId: row.id, email: row.email, text: 'A payment failed; the card is being retried' });
    const ending = sql.prepare(`SELECT a.id, a.email, a.expires_at FROM accounts a WHERE ${usable} AND ${expiring} ORDER BY a.expires_at LIMIT 50`).all() as Array<{ id: string; email: string; expires_at: number }>;
    for (const row of ending) needsYou.push({ kind: 'expiring_7d', accountId: row.id, email: row.email, text: `Access ends ${new Date(row.expires_at).toISOString().slice(0, 10)}` });
    const invited = sql.prepare(`SELECT r.account_id, r.email, c.label FROM invite_redemptions r JOIN invite_codes c ON c.id = r.code_id WHERE r.at > ? ORDER BY r.at DESC LIMIT 50`).all(now - DAY) as Array<{ account_id: string; email: string; label: string }>;
    const invitedIds = new Set(invited.map((row) => row.account_id));
    for (const row of invited) needsYou.push({ kind: 'invite_used_today', accountId: row.account_id, email: row.email, text: `Joined with the invite for ${row.label}` });
    const joined = sql.prepare('SELECT id, email, source FROM accounts WHERE created_at > ? ORDER BY created_at DESC, rowid DESC LIMIT 50').all(now - DAY) as Array<{ id: string; email: string; source: string }>;
    for (const row of joined) if (!invitedIds.has(row.id)) needsYou.push({ kind: 'new_signup_today', accountId: row.id, email: row.email, text: `New customer (${row.source})` });

    const counts = sql.prepare(`SELECT COUNT(*) AS customers, COALESCE(SUM(${usable}), 0) AS active, COALESCE(SUM(${usable} AND ${trial}), 0) AS trial,
      COALESCE(SUM(${usable} AND ${expiring}), 0) AS expiringSoon FROM accounts a`).get() as Record<string, number>;
    const openInvites = Number((sql.prepare(`SELECT COUNT(*) AS n FROM invite_codes WHERE (${inviteStateSql(now)}) = 'open'`).get() as { n: number }).n);
    const last30 = Number((sql.prepare('SELECT COALESCE(SUM(amount_cents), 0) AS n FROM purchases WHERE livemode = 1 AND amount_cents IS NOT NULL AND at > ?').get(now - 30 * DAY) as { n: number }).n);
    // MRR (estimate): the latest paid amount of each Stripe subscription an active account follows;
    // a yearly item (its key says year/annual) counts a twelfth.
    const subs = sql.prepare(`SELECT p.amount_cents AS cents, p.item AS item FROM purchases p JOIN accounts a ON a.id = p.account_id AND a.stripe_subscription_id = p.stripe_subscription_id
      WHERE p.kind IN ('new', 'renewal') AND p.amount_cents IS NOT NULL AND p.livemode = 1 AND p.status = 'paid' AND a.stripe_status IN ('active', 'past_due') AND ${usable}
      AND p.at = (SELECT MAX(p2.at) FROM purchases p2 WHERE p2.stripe_subscription_id = p.stripe_subscription_id AND p2.kind IN ('new', 'renewal') AND p2.amount_cents IS NOT NULL)`).all() as Array<{ cents: number; item: string | null }>;
    const mrr = subs.reduce((sum, row) => sum + (/year|annual/i.test(row.item ?? '') ? Math.round(row.cents / 12) : row.cents), 0);
    const latest = (sql.prepare('SELECT au.*, a.email AS email FROM audit au LEFT JOIN accounts a ON a.id = au.account_id ORDER BY au.id DESC LIMIT 10').all() as unknown as AuditRow[]).map(activityView);
    response.json({
      needsYou,
      counts: { customers: Number(counts.customers), active: Number(counts.active), trial: Number(counts.trial), expiringSoon: Number(counts.expiringSoon), openInvites },
      revenue: { last30Cents: last30, mrrCents: mrr, currency: 'usd' },
      latest,
    });
  }));

  /** GET /v1/admin/customers (paged; chips all, active, trial, expiring, inactive, web, desktop) */
  router.get('/customers', handle((request, response) => {
    const page = paging(request);
    const now = ctx.now();
    const { chips } = customerSql(now);
    if (!chips[page.status]) throw bad(`status must be one of: ${Object.keys(chips).join(', ')}.`);
    const where: string[] = [];
    const args: Array<string | number> = [];
    if (page.q) {
      where.push("(a.email LIKE ? ESCAPE '\\' OR a.name LIKE ? ESCAPE '\\' OR a.company LIKE ? ESCAPE '\\' OR a.tags LIKE ? ESCAPE '\\' OR a.id = ?)");
      const like = contains(page.q.toLowerCase());
      args.push(like, contains(page.q), contains(page.q), like, page.q);
    }
    const base = where.length ? where.join(' AND ') : '1 = 1';
    const order = orderBy(page.sort, { created: 'a.created_at', email: 'a.email', expires: 'COALESCE(a.expires_at, 9e15)', paid: 'paid_cents', seen: 'last_seen', plan: 'a.plan' }, 'a.created_at DESC');
    const counts = ctx.db.sql.prepare(`SELECT ${Object.entries(chips).map(([chip, sql]) => `COALESCE(SUM(${sql}), 0) AS "${chip}"`).join(', ')} FROM accounts a WHERE ${base}`).get(...args) as Record<string, number>;
    const filter = `${base} AND ${chips[page.status]}`;
    const total = Number((ctx.db.sql.prepare(`SELECT COUNT(*) AS n FROM accounts a WHERE ${filter}`).get(...args) as { n: number }).n);
    const rows = ctx.db.sql.prepare(`SELECT ${CUSTOMER_COLUMNS(now)} FROM accounts a WHERE ${filter} ORDER BY ${order}, a.id LIMIT ? OFFSET ?`).all(...args, page.limit, page.offset) as unknown as CustomerRow[];
    response.json({ items: rows.map((row) => customerView(row, now)), total, offset: page.offset, limit: page.limit, counts: Object.fromEntries(Object.entries(counts).map(([key, n]) => [key, Number(n)])) });
  }));

  /** GET /v1/admin/customers/:id → { account, devices, purchases, credits, builds, runs, notes, invite, audit } */
  router.get('/customers/:id', handle((request, response) => {
    const now = ctx.now();
    const row = customerById(ctx, String(request.params.id), now);
    const sql = ctx.db.sql;
    const full = adminAccount(ctx, row);
    const purchases = (sql.prepare('SELECT p.*, a.email AS email FROM purchases p JOIN accounts a ON a.id = p.account_id WHERE p.account_id = ? ORDER BY p.at DESC LIMIT 200').all(row.id) as unknown as Array<PurchaseRow & { email: string }>).map(purchaseView);
    const builds = sql.prepare('SELECT id, status, detail, recipe_version, steps_issued, created_at, updated_at FROM builds WHERE account_id = ? ORDER BY created_at DESC LIMIT 20').all(row.id) as Array<{ id: string; status: string; detail: string | null; recipe_version: string | null; steps_issued: number; created_at: number; updated_at: number }>;
    const runs = sql.prepare('SELECT ref, note, status, amount_micros, charged_micros, created_at, settled_at FROM credit_holds WHERE account_id = ? ORDER BY created_at DESC LIMIT 20').all(row.id) as Array<{ ref: string; note: string | null; status: string; amount_micros: number; charged_micros: number | null; created_at: number; settled_at: number | null }>;
    const notes = sql.prepare('SELECT id, body, by, at FROM account_notes WHERE account_id = ? ORDER BY at DESC, id').all(row.id) as Array<{ id: string; body: string; by: string; at: number }>;
    const invite = sql.prepare('SELECT r.at AS at, c.id AS id, c.code AS code, c.label AS label, c.plan AS plan, c.days AS days FROM invite_redemptions r JOIN invite_codes c ON c.id = r.code_id WHERE r.account_id = ? ORDER BY r.at LIMIT 1').get(row.id) as { at: number; id: string; code: string; label: string; plan: string; days: number } | undefined;
    const audit = (sql.prepare('SELECT au.*, a.email AS email FROM audit au LEFT JOIN accounts a ON a.id = au.account_id WHERE au.account_id = ? ORDER BY au.id DESC LIMIT 50').all(row.id) as unknown as AuditRow[]).map(activityView);
    const { devices, credits, ...account } = full;
    response.json({
      // status: the computed word (as in the list); revoked: an admin switched it off on purpose (restore turns it on).
      account: { ...account, ...customerView(row, now), usable: full.usable, revoked: row.revoked_at != null, revokedAt: iso(row.revoked_at), revokedBy: row.revoked_by, credits },
      devices,
      purchases,
      credits: { balance: creditSummary(ctx, row.id), ledger: creditLedger(ctx, row.id, 50) },
      builds: builds.map((b) => ({ id: b.id, status: b.status, detail: b.detail, recipeVersion: b.recipe_version, steps: b.steps_issued, createdAt: iso(b.created_at), updatedAt: iso(b.updated_at) })),
      runs: runs.map((r) => ({ ref: r.ref, build: r.note, status: r.status, heldUsd: toUsd(r.amount_micros), chargedUsd: r.charged_micros == null ? null : toUsd(r.charged_micros), startedAt: iso(r.created_at), endedAt: iso(r.settled_at) })),
      notes: notes.map((n) => ({ id: n.id, body: n.body, by: n.by, at: iso(n.at) })),
      invite: invite ? { id: invite.id, code: invite.code, label: invite.label, plan: invite.plan, days: invite.days, redeemedAt: iso(invite.at) } : null,
      audit,
    });
  }));

  /** POST /v1/admin/customers { email, name?, company?, plan, seats, days?, creditsUsd?, tags?, note? } → 201 { customer } (409 if the email exists) */
  router.post('/customers', handle((request, response) => {
    const body = bodyOf(request);
    const by = actorOf(response);
    const email = normalizeEmail(body.email);
    if (!email) throw bad('A valid email is required.');
    const plan = planOf(body.plan);
    const seats = wholeNumber(body.seats, 'seats', 1, 1000);
    const days = body.days === undefined || body.days === null || body.days === '' ? null : wholeNumber(body.days, 'days', 1, 3650);
    const creditsUsd = body.creditsUsd === undefined || body.creditsUsd === null || body.creditsUsd === '' ? 0 : money(body.creditsUsd, 'creditsUsd', 0, 10_000);
    const name = optionalText(body.name, 'name', 120) ?? null;
    const company = optionalText(body.company, 'company', 120) ?? null;
    const tags = parseTags(body.tags) ?? null;
    const note = optionalText(body.note, 'note', 2000) ?? null;
    const now = ctx.now();
    const id = ctx.db.transaction(() => {
      const existing = ctx.db.accountByEmail(email);
      if (existing) throw new CloudError(409, 'EXISTS', 'A customer with that email already exists.', { accountId: existing.id });
      const account = ctx.db.createAccount(email, { plan, seats, status: 'active', source: 'admin', expires_at: days == null ? null : now + days * DAY, name, company, tags }, now);
      if (creditsUsd > 0) addCredits(ctx, account.id, creditsUsd, { kind: 'grant', ref: `admin-create:${account.id}`, note: 'Credits added by Manasites' });
      if (note) ctx.db.sql.prepare('INSERT INTO account_notes (id, account_id, body, by, at) VALUES (?, ?, ?, ?, ?)').run(newId('note'), account.id, note, by, now);
      ctx.db.audit(now, 'admin', 'customer.created', account.id, { plan, seats, days, creditsUsd, expiresAt: iso(account.expires_at), by });
      return account.id;
    });
    response.status(201).json({ customer: customerView(customerById(ctx, id, now), now) });
  }));

  /** PATCH /v1/admin/customers/:id { name?, company?, plan?, seats?, expiresAt?, tags?, status? } → { customer } */
  router.patch('/customers/:id', handle((request, response) => {
    const account = accountOr404(String(request.params.id));
    const body = bodyOf(request);
    const patch: AccountPatch = {};
    const name = optionalText(body.name, 'name', 120);
    if (name !== undefined) patch.name = name;
    const company = optionalText(body.company, 'company', 120);
    if (company !== undefined) patch.company = company;
    if (body.plan !== undefined) patch.plan = planOf(body.plan);
    if (body.seats !== undefined) patch.seats = wholeNumber(body.seats, 'seats', 1, 1000);
    if (body.expiresAt !== undefined) {
      if (body.expiresAt === null || body.expiresAt === '') patch.expires_at = null;
      else {
        const parsed = Date.parse(String(body.expiresAt));
        if (!Number.isFinite(parsed)) throw bad('expiresAt must be an ISO date or null.');
        patch.expires_at = parsed;
      }
    }
    const tags = parseTags(body.tags);
    if (tags !== undefined) patch.tags = tags;
    if (body.status !== undefined) {
      if (body.status !== 'active' && body.status !== 'inactive') throw bad('status must be "active" or "inactive".');
      patch.status = body.status;
      // Switching off by hand is a revoke (invite codes can't undo it); switching on clears it.
      if (body.status === 'inactive') { patch.revoked_at = account.revoked_at ?? ctx.now(); patch.revoked_by = account.revoked_by ?? actorOf(response); } else { patch.revoked_at = null; patch.revoked_by = null; }
    }
    if (!Object.keys(patch).length) throw bad('Nothing to change.');
    const now = ctx.now();
    ctx.db.updateAccount(account.id, patch, now);
    const changed = Object.fromEntries(Object.entries(patch).filter(([key]) => key !== 'revoked_at' && key !== 'revoked_by').map(([key, value]) => [key === 'expires_at' ? 'expiresAt' : key, key === 'expires_at' ? iso(value as number | null) : value]));
    ctx.db.audit(now, 'admin', 'customer.updated', account.id, { ...changed, by: actorOf(response) });
    response.json({ customer: customerView(customerById(ctx, account.id, now), now) });
  }));

  /** POST /v1/admin/customers/:id/extend { days } — from the later of now and the current end date. */
  router.post('/customers/:id/extend', handle((request, response) => {
    const account = accountOr404(String(request.params.id));
    const days = wholeNumber(bodyOf(request).days, 'days', 1, 3650);
    if (account.expires_at == null) throw new CloudError(409, 'NO_END_DATE', 'This customer has no end date, so there is nothing to extend.');
    const now = ctx.now();
    const expiresAt = Math.max(now, account.expires_at) + days * DAY;
    ctx.db.updateAccount(account.id, { expires_at: expiresAt }, now);
    ctx.db.audit(now, 'admin', 'customer.extended', account.id, { days, from: iso(account.expires_at), expiresAt: iso(expiresAt), by: actorOf(response) });
    response.json({ customer: customerView(customerById(ctx, account.id, now), now) });
  }));

  /** POST /v1/admin/customers/:id/notes { body } → 201 { note } */
  router.post('/customers/:id/notes', handle((request, response) => {
    const account = accountOr404(String(request.params.id));
    const raw = bodyOf(request).body;
    const text = typeof raw === 'string' ? raw.replace(/\r\n/g, '\n').trim() : '';
    if (!text || text.length > 2000) throw bad('body must be 1 to 2000 characters.');
    const now = ctx.now();
    const by = actorOf(response);
    const id = newId('note');
    ctx.db.sql.prepare('INSERT INTO account_notes (id, account_id, body, by, at) VALUES (?, ?, ?, ?, ?)').run(id, account.id, text, by, now);
    ctx.db.audit(now, 'admin', 'note.added', account.id, { noteId: id, by });
    response.status(201).json({ note: { id, body: text, by, at: iso(now) } });
  }));

  /** DELETE /v1/admin/notes/:noteId → { ok } */
  router.delete('/notes/:noteId', handle((request, response) => {
    const note = ctx.db.sql.prepare('SELECT id, account_id FROM account_notes WHERE id = ?').get(String(request.params.noteId)) as { id: string; account_id: string } | undefined;
    if (!note) throw new CloudError(404, 'NOT_FOUND', 'No such note.');
    const now = ctx.now();
    ctx.db.sql.prepare('DELETE FROM account_notes WHERE id = ?').run(note.id);
    ctx.db.audit(now, 'admin', 'note.deleted', note.account_id, { noteId: note.id, by: actorOf(response) });
    response.json({ ok: true });
  }));

  // ---- purchases ---------------------------------------------------------------------------------------

  const PURCHASE_CHIPS: Record<string, string> = {
    all: '1 = 1',
    new: "p.kind IN ('new', 'license', 'credits')",
    renewal: "p.kind = 'renewal'",
    refund: "p.kind IN ('refund', 'dispute')",
    manual: "p.kind IN ('manual', 'comp')",
  };

  /** GET /v1/admin/purchases (paged; chips all, new, renewal, refund, manual; from, to, account; format=csv) */
  router.get('/purchases', handle((request, response) => {
    const csv = request.query.format === 'csv';
    const page = paging(request);
    if (!PURCHASE_CHIPS[page.status]) throw bad(`status must be one of: ${Object.keys(PURCHASE_CHIPS).join(', ')}.`);
    const { from, to } = dateRange(request);
    const where: string[] = [];
    const args: Array<string | number> = [];
    if (from != null) { where.push('p.at >= ?'); args.push(from); }
    if (to != null) { where.push('p.at < ?'); args.push(to); }
    if (typeof request.query.account === 'string' && request.query.account) { where.push('p.account_id = ?'); args.push(request.query.account); }
    if (page.q) {
      const like = contains(page.q);
      where.push("(a.email LIKE ? ESCAPE '\\' OR p.item LIKE ? ESCAPE '\\' OR p.note LIKE ? ESCAPE '\\' OR p.ref LIKE ? ESCAPE '\\' OR p.plan LIKE ? ESCAPE '\\' OR p.stripe_payment_intent_id = ? OR p.stripe_invoice_id = ? OR p.stripe_session_id = ?)");
      args.push(contains(page.q.toLowerCase()), like, like, like, like, page.q, page.q, page.q);
    }
    const base = where.length ? where.join(' AND ') : '1 = 1';
    const from_ = 'FROM purchases p JOIN accounts a ON a.id = p.account_id';
    const filter = `${base} AND ${PURCHASE_CHIPS[page.status]}`;
    const order = orderBy(page.sort, { at: 'p.at', amount: 'COALESCE(p.amount_cents, 0)', email: 'a.email' }, 'p.at DESC');
    if (csv) {
      const rows = ctx.db.sql.prepare(`SELECT p.*, a.email AS email ${from_} WHERE ${filter} ORDER BY ${order}, p.id LIMIT 50000`).all(...args) as unknown as Array<PurchaseRow & { email: string }>;
      response.setHeader('Content-Type', 'text/csv; charset=utf-8');
      response.setHeader('Content-Disposition', `attachment; filename="purchases-${new Date(ctx.now()).toISOString().slice(0, 10)}.csv"`);
      response.send(purchasesCsv(rows));
      return;
    }
    const counts = ctx.db.sql.prepare(`SELECT ${Object.entries(PURCHASE_CHIPS).map(([chip, sql]) => `COALESCE(SUM(${sql}), 0) AS "${chip}"`).join(', ')} ${from_} WHERE ${base}`).get(...args) as Record<string, number>;
    const totals = ctx.db.sql.prepare(`SELECT COUNT(*) AS n, COALESCE(SUM(CASE WHEN p.livemode = 1 THEN p.amount_cents END), 0) AS cents ${from_} WHERE ${filter}`).get(...args) as { n: number; cents: number };
    const rows = ctx.db.sql.prepare(`SELECT p.*, a.email AS email ${from_} WHERE ${filter} ORDER BY ${order}, p.id LIMIT ? OFFSET ?`).all(...args, page.limit, page.offset) as unknown as Array<PurchaseRow & { email: string }>;
    response.json({
      items: rows.map(purchaseView), total: Number(totals.n), offset: page.offset, limit: page.limit,
      counts: Object.fromEntries(Object.entries(counts).map(([key, n]) => [key, Number(n)])),
      sumCents: Number(totals.cents),
    });
  }));

  /** POST /v1/admin/purchases { accountId, item, amountUsd, currency?, method, at?, note? } → 201 { purchase } */
  router.post('/purchases', handle((request, response) => {
    const body = bodyOf(request);
    const account = accountOr404(String(body.accountId ?? ''));
    const item = optionalText(body.item, 'item', 120);
    if (!item) throw bad('item is required (what was paid for).');
    const amountUsd = money(body.amountUsd, 'amountUsd', -100_000, 100_000);
    const currency = body.currency === undefined || body.currency === null || body.currency === '' ? 'usd' : String(body.currency).toLowerCase();
    if (!/^[a-z]{3}$/.test(currency)) throw bad('currency must be a 3-letter code like usd.');
    if (!PURCHASE_METHODS.includes(body.method as PurchaseMethod)) throw bad(`method must be one of: ${PURCHASE_METHODS.join(', ')}.`);
    const now = ctx.now();
    let at = now;
    if (body.at !== undefined && body.at !== null && body.at !== '') {
      at = Date.parse(String(body.at));
      if (!Number.isFinite(at) || at > now + DAY) throw bad('at must be a date, not in the future.');
    }
    const note = optionalText(body.note, 'note', 500) ?? null;
    const by = actorOf(response);
    const id = newId('man');
    const refund = amountUsd < 0;
    recordPurchase(ctx, {
      accountId: account.id, at, source: 'manual', kind: refund ? 'refund' : 'manual', ref: `manual:${id}`, item, plan: account.plan, seats: account.seats,
      amountCents: Math.round(amountUsd * 100), currency, method: body.method as PurchaseMethod, status: refund ? 'refunded' : 'paid', livemode: true, note, by,
    });
    const row = ctx.db.sql.prepare('SELECT p.*, a.email AS email FROM purchases p JOIN accounts a ON a.id = p.account_id WHERE p.ref = ?').get(`manual:${id}`) as unknown as PurchaseRow & { email: string };
    ctx.db.audit(now, 'admin', 'purchase.recorded', account.id, { purchaseId: row.id, item, amountCents: row.amount_cents, currency, method: row.method, by });
    response.status(201).json({ purchase: purchaseView(row) });
  }));

  // ---- invites -------------------------------------------------------------------------------------------

  /** GET /v1/admin/invites (paged; chips all, open, used, expired, revoked) */
  router.get('/invites', handle((request, response) => {
    const page = paging(request);
    const now = ctx.now();
    const state = inviteStateSql(now);
    const chips: Record<string, string> = { all: '1 = 1', open: `(${state}) = 'open'`, used: `(${state}) = 'used'`, expired: `(${state}) = 'expired'`, revoked: `(${state}) = 'revoked'` };
    if (!chips[page.status]) throw bad(`status must be one of: ${Object.keys(chips).join(', ')}.`);
    const where: string[] = [];
    const args: string[] = [];
    if (page.q) {
      const like = contains(page.q);
      where.push("(code LIKE ? ESCAPE '\\' OR label LIKE ? ESCAPE '\\' OR note LIKE ? ESCAPE '\\' OR id = ?)");
      args.push(contains(page.q.toUpperCase()), like, like, page.q);
    }
    const base = where.length ? where.join(' AND ') : '1 = 1';
    const filter = `${base} AND ${chips[page.status]}`;
    const order = orderBy(page.sort, { created: 'created_at', expires: 'expires_at', label: 'label', uses: 'uses' }, 'created_at DESC');
    const counts = ctx.db.sql.prepare(`SELECT ${Object.entries(chips).map(([chip, sql]) => `COALESCE(SUM(${sql}), 0) AS "${chip}"`).join(', ')} FROM invite_codes WHERE ${base}`).get(...args) as Record<string, number>;
    const total = Number((ctx.db.sql.prepare(`SELECT COUNT(*) AS n FROM invite_codes WHERE ${filter}`).get(...args) as { n: number }).n);
    const rows = ctx.db.sql.prepare(`SELECT * FROM invite_codes WHERE ${filter} ORDER BY ${order}, id LIMIT ? OFFSET ?`).all(...args, page.limit, page.offset) as unknown as InviteRow[];
    response.json({ items: rows.map((row) => inviteView(ctx, row, now)), total, offset: page.offset, limit: page.limit, counts: Object.fromEntries(Object.entries(counts).map(([key, n]) => [key, Number(n)])) });
  }));

  /** POST /v1/admin/invites { label, note?, plan, seats, days, creditsUsd?, maxUses, validDays } → 201 { invite, link } */
  router.post('/invites', handle((request, response) => {
    const body = bodyOf(request);
    const label = optionalText(body.label, 'label', 120);
    if (!label) throw bad('label is required (who the code is for).');
    if (!INVITE_PLANS.includes(body.plan as typeof INVITE_PLANS[number])) throw bad(`plan must be one of: ${INVITE_PLANS.join(', ')}.`);
    const invite = createInvite(ctx, {
      label, note: optionalText(body.note, 'note', 1000) ?? null, plan: String(body.plan),
      seats: wholeNumber(body.seats, 'seats', 1, 1000), days: wholeNumber(body.days, 'days', 1, 365),
      creditsUsd: body.creditsUsd === undefined || body.creditsUsd === null || body.creditsUsd === '' ? 0 : money(body.creditsUsd, 'creditsUsd', 0, 500),
      maxUses: wholeNumber(body.maxUses, 'maxUses', 1, 50), validDays: wholeNumber(body.validDays, 'validDays', 1, 365),
    }, actorOf(response));
    const view = inviteView(ctx, invite, ctx.now());
    response.status(201).json({ invite: view, link: view.link });
  }));

  /** POST /v1/admin/invites/:id/revoke → { invite } (revoking again changes nothing) */
  router.post('/invites/:id/revoke', handle((request, response) => {
    const invite = inviteById(ctx, String(request.params.id));
    if (!invite) throw new CloudError(404, 'NOT_FOUND', 'No such invite code.');
    const now = ctx.now();
    if (invite.revoked_at == null) {
      const by = actorOf(response);
      ctx.db.sql.prepare('UPDATE invite_codes SET revoked_at = ?, revoked_by = ? WHERE id = ? AND revoked_at IS NULL').run(now, by, invite.id);
      ctx.db.audit(now, 'admin', 'invite.revoked', null, { inviteId: invite.id, code: maskCode(invite.code), label: invite.label, by });
    }
    response.json({ invite: inviteView(ctx, inviteById(ctx, invite.id)!, now) });
  }));

  /** PATCH /v1/admin/invites/:id { label?, note?, plan?, seats?, days?, creditsUsd?, maxUses?, expiresAt?, active? } → { invite } */
  router.patch('/invites/:id', handle((request, response) => {
    const invite = inviteById(ctx, String(request.params.id));
    if (!invite) throw new CloudError(404, 'NOT_FOUND', 'No such invite code.');
    const body = bodyOf(request);
    const patch: InvitePatch = {};
    if (body.label !== undefined) {
      const label = optionalText(body.label, 'label', 120);
      if (!label) throw bad('label cannot be empty.');
      patch.label = label;
    }
    if (body.note !== undefined) patch.note = optionalText(body.note, 'note', 1000) ?? null;
    if (body.plan !== undefined) {
      if (!INVITE_PLANS.includes(body.plan as typeof INVITE_PLANS[number])) throw bad(`plan must be one of: ${INVITE_PLANS.join(', ')}.`);
      patch.plan = String(body.plan);
    }
    if (body.seats !== undefined) patch.seats = wholeNumber(body.seats, 'seats', 1, 1000);
    if (body.days !== undefined) patch.days = wholeNumber(body.days, 'days', 1, 365);
    if (body.creditsUsd !== undefined) patch.creditsUsd = money(body.creditsUsd, 'creditsUsd', 0, 500);
    if (body.maxUses !== undefined) patch.maxUses = wholeNumber(body.maxUses, 'maxUses', 1, 50);
    if (body.expiresAt !== undefined) {
      const at = typeof body.expiresAt === 'string' ? Date.parse(body.expiresAt) : NaN;
      if (!Number.isFinite(at)) throw bad('expiresAt must be a date.');
      patch.expiresAt = at;
    }
    if (body.active !== undefined) {
      if (typeof body.active !== 'boolean') throw bad('active must be true or false.');
      patch.active = body.active;
    }
    updateInvite(ctx, invite, patch, actorOf(response));
    response.json({ invite: inviteView(ctx, inviteById(ctx, invite.id)!, ctx.now()) });
  }));

  /** DELETE /v1/admin/invites/:id → { ok: true } (409 when the code was ever used: turn it off instead) */
  router.delete('/invites/:id', handle((request, response) => {
    const invite = inviteById(ctx, String(request.params.id));
    if (!invite) throw new CloudError(404, 'NOT_FOUND', 'No such invite code.');
    deleteInvite(ctx, invite, actorOf(response));
    response.json({ ok: true });
  }));

  // ---- downloads -----------------------------------------------------------------------------------------

  /** GET /v1/admin/downloads → { windows: {url, version}, macArm, macIntel, note, updatedAt } */
  router.get('/downloads', handle((_request, response) => { response.json(readDownloads(ctx)); }));

  /** PUT /v1/admin/downloads { windows?, macArm?, macIntel?, note? } — replaces the whole setting. */
  router.put('/downloads', handle((request, response) => {
    const downloads = parseDownloads(ctx, bodyOf(request));
    const now = ctx.now();
    ctx.db.setSetting('downloads', JSON.stringify(downloads), now);
    ctx.db.audit(now, 'admin', 'downloads.updated', null, { windows: downloads.windows.version, macArm: downloads.macArm.version, macIntel: downloads.macIntel.version, by: actorOf(response) });
    response.json(readDownloads(ctx));
  }));

  // ---- activity ------------------------------------------------------------------------------------------

  /** GET /v1/admin/activity (paged audit, newest first; filters account, action (prefix), from, to, q) */
  router.get('/activity', handle((request, response) => {
    const page = paging(request);
    const { from, to } = dateRange(request);
    const where: string[] = [];
    const args: Array<string | number> = [];
    const query = request.query as Record<string, unknown>;
    if (typeof query.account === 'string' && query.account) { where.push('au.account_id = ?'); args.push(query.account); }
    if (typeof query.action === 'string' && query.action) { where.push("au.action LIKE ? ESCAPE '\\'"); args.push(`${query.action.replace(/[\\%_]/g, (c) => `\\${c}`)}%`); }
    if (from != null) { where.push('au.at >= ?'); args.push(from); }
    if (to != null) { where.push('au.at < ?'); args.push(to); }
    if (page.q) {
      const like = contains(page.q);
      where.push("(au.action LIKE ? ESCAPE '\\' OR a.email LIKE ? ESCAPE '\\' OR au.detail LIKE ? ESCAPE '\\')");
      args.push(like, contains(page.q.toLowerCase()), like);
    }
    const filter = where.length ? where.join(' AND ') : '1 = 1';
    const from_ = 'FROM audit au LEFT JOIN accounts a ON a.id = au.account_id';
    const order = orderBy(page.sort, { at: 'au.id' }, 'au.id DESC');
    const total = Number((ctx.db.sql.prepare(`SELECT COUNT(*) AS n ${from_} WHERE ${filter}`).get(...args) as { n: number }).n);
    const rows = ctx.db.sql.prepare(`SELECT au.*, a.email AS email ${from_} WHERE ${filter} ORDER BY ${order} LIMIT ? OFFSET ?`).all(...args, page.limit, page.offset) as unknown as AuditRow[];
    response.json({ items: rows.map(activityView), total, offset: page.offset, limit: page.limit, counts: { all: total } });
  }));
}
