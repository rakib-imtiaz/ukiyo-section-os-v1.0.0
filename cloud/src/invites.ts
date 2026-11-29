// Invite codes for early users (docs/ADMIN-CONSOLE.md, migration 7).
//
// - A code looks like MS-7K4P-QX9D: 8 random characters from an alphabet without 0/O/1/I/L (no
//   look-alikes to misread), from crypto.randomInt. normalizeCode() accepts lower case, spaces and
//   missing dashes, so "ms 7k4p qx9d" is the same code.
// - State is computed, in this order: revoked → used (uses = max_uses) → expired → open.
// - Claiming a use is one atomic UPDATE (… WHERE uses < max_uses AND revoked_at IS NULL AND
//   expires_at > now), so two people redeeming the last use at once can't both get it.
// - Public check: GET /v1/invites/:code/check (30 per hour per address) → { ok, plan, days, seats,
//   creditsUsd } or { ok: false, reason }. It never says who the code is for.
// - Redeeming happens at web sign-in (src/web.ts): redeemInvite() runs inside its transaction.
// - Codes never go into the audit log in full: entries carry the code id and the code with its
//   last 4 characters masked (MS-7K4P-••••).
import { randomInt } from 'node:crypto';
import { isIP } from 'node:net';
import { Router, type Request } from 'express';
import { accountUsable, WEB_ONLY_PLANS } from './accounts';
import { CloudError, handle, iso, type CloudContext } from './context';
import { addCredits } from './credits';
import { newId, secureEqual } from './crypto';
import type { AccountRow } from './db';
import { recordPurchase } from './purchases';
import { clientKey } from './rate-limit';
import { signupCredits } from './signup';
import { ourHeader } from './our-headers';

export const INVITE_ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
export const INVITE_PLANS = ['desktop_solo', 'desktop_studio', 'desktop_agency', 'web'] as const;
export type InviteState = 'open' | 'used' | 'expired' | 'revoked';
const DAY = 24 * 60 * 60 * 1000;

export interface InviteRow {
  id: string; code: string; label: string; note: string | null; plan: string; seats: number; days: number; credits_usd: number;
  max_uses: number; uses: number; expires_at: number; created_by: string; created_at: number; revoked_at: number | null; revoked_by: string | null;
}

/** A fresh code, MS-XXXX-XXXX. */
export function generateCode(): string {
  let body = '';
  for (let i = 0; i < 8; i += 1) body += INVITE_ALPHABET[randomInt(0, INVITE_ALPHABET.length)];
  return `MS-${body.slice(0, 4)}-${body.slice(4)}`;
}

/** "ms 7k4p qx9d", "7K4PQX9D", "MS-7K4P-QX9D" → "MS-7K4P-QX9D"; anything else → null. */
export function normalizeCode(value: unknown): string | null {
  if (typeof value !== 'string' || value.length > 64) return null;
  let body = value.toUpperCase().replace(/[\s\-_.]/g, '');
  if (body.length === 10 && body.startsWith('MS')) body = body.slice(2);
  if (body.length !== 8 || [...body].some((char) => !INVITE_ALPHABET.includes(char))) return null;
  return `MS-${body.slice(0, 4)}-${body.slice(4)}`;
}

/** For the audit log: MS-7K4P-•••• (never the full code). */
export const maskCode = (code: string) => `${code.slice(0, -4)}••••`;

export function inviteState(row: InviteRow, now: number): InviteState {
  if (row.revoked_at != null) return 'revoked';
  if (row.uses >= row.max_uses) return 'used';
  if (row.expires_at <= now) return 'expired';
  return 'open';
}

/** The same order in SQL (for list filters and counts). `now` is a number, inlined. */
export const inviteStateSql = (now: number) =>
  `CASE WHEN revoked_at IS NOT NULL THEN 'revoked' WHEN uses >= max_uses THEN 'used' WHEN expires_at <= ${Math.floor(now)} THEN 'expired' ELSE 'open' END`;

/** Where a code sends people: the web app's sign-in with the code filled in. */
export const inviteLink = (ctx: CloudContext, code: string) => `${ctx.config.appUrl}/#signin?code=${encodeURIComponent(code)}`;

export const inviteByCode = (ctx: CloudContext, code: string) =>
  (ctx.db.sql.prepare('SELECT * FROM invite_codes WHERE code = ?').get(code) as InviteRow | undefined) ?? null;
export const inviteById = (ctx: CloudContext, id: string) =>
  (ctx.db.sql.prepare('SELECT * FROM invite_codes WHERE id = ?').get(id) as InviteRow | undefined) ?? null;

/** The admin view: everything, with the computed state, the link and who redeemed it. */
export function inviteView(ctx: CloudContext, row: InviteRow, now: number) {
  const redemptions = ctx.db.sql.prepare('SELECT account_id, email, at FROM invite_redemptions WHERE code_id = ? ORDER BY at').all(row.id) as Array<{ account_id: string; email: string; at: number }>;
  return {
    id: row.id, code: row.code, link: inviteLink(ctx, row.code), label: row.label, note: row.note, plan: row.plan, seats: row.seats, days: row.days,
    creditsUsd: row.credits_usd, maxUses: row.max_uses, uses: row.uses, expiresAt: iso(row.expires_at), state: inviteState(row, now),
    createdBy: row.created_by, createdAt: iso(row.created_at), revokedAt: iso(row.revoked_at), revokedBy: row.revoked_by,
    redemptions: redemptions.map((r) => ({ accountId: r.account_id, email: r.email, at: iso(r.at) })),
  };
}

export interface NewInvite { label: string; note: string | null; plan: string; seats: number; days: number; creditsUsd: number; maxUses: number; validDays: number }

/** Creates a code (a fresh one on the rare collision). */
export function createInvite(ctx: CloudContext, input: NewInvite, by: string): InviteRow {
  const now = ctx.now();
  for (let attempt = 0; attempt < 5; attempt += 1) {
    const id = newId('inv');
    const code = generateCode();
    const result = ctx.db.sql.prepare(`INSERT INTO invite_codes (id, code, label, note, plan, seats, days, credits_usd, max_uses, uses, expires_at, created_by, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?, ?) ON CONFLICT (code) DO NOTHING`)
      .run(id, code, input.label, input.note, input.plan, input.seats, input.days, input.creditsUsd, input.maxUses, now + input.validDays * DAY, by, now);
    if (Number(result.changes) > 0) {
      ctx.db.audit(now, 'admin', 'invite.created', null, { inviteId: id, code: maskCode(code), label: input.label, plan: input.plan, seats: input.seats, days: input.days, creditsUsd: input.creditsUsd, maxUses: input.maxUses, validDays: input.validDays, by });
      return inviteById(ctx, id)!;
    }
  }
  throw new CloudError(500, 'INTERNAL', 'Could not make a unique code. Try again.');
}

export interface InvitePatch {
  label?: string; note?: string | null; plan?: string; seats?: number; days?: number; creditsUsd?: number; maxUses?: number; expiresAt?: number; active?: boolean;
}

/** Edits a code (never the code string). Throws 400 when max uses is below the uses already made. Returns the changed field names. */
export function updateInvite(ctx: CloudContext, row: InviteRow, patch: InvitePatch, by: string): string[] {
  if (patch.maxUses !== undefined && patch.maxUses < row.uses) throw new CloudError(400, 'BAD_REQUEST', `maxUses cannot be below the ${row.uses} use${row.uses === 1 ? '' : 's'} already made.`);
  const now = ctx.now();
  const sets: string[] = [];
  const args: Array<string | number | null> = [];
  const changed: string[] = [];
  const put = (field: string, column: string, value: string | number | null, current: string | number | null) => {
    if (value === current) return;
    sets.push(`${column} = ?`); args.push(value); changed.push(field);
  };
  if (patch.label !== undefined) put('label', 'label', patch.label, row.label);
  if (patch.note !== undefined) put('note', 'note', patch.note, row.note);
  if (patch.plan !== undefined) put('plan', 'plan', patch.plan, row.plan);
  if (patch.seats !== undefined) put('seats', 'seats', patch.seats, row.seats);
  if (patch.days !== undefined) put('days', 'days', patch.days, row.days);
  if (patch.creditsUsd !== undefined) put('creditsUsd', 'credits_usd', patch.creditsUsd, row.credits_usd);
  if (patch.maxUses !== undefined) put('maxUses', 'max_uses', patch.maxUses, row.max_uses);
  if (patch.expiresAt !== undefined) put('expiresAt', 'expires_at', patch.expiresAt, row.expires_at);
  if (patch.active === false && row.revoked_at == null) {
    sets.push('revoked_at = ?', 'revoked_by = ?'); args.push(now, by); changed.push('active');
  } else if (patch.active === true && row.revoked_at != null) {
    sets.push('revoked_at = NULL', 'revoked_by = NULL'); changed.push('active');
  }
  if (sets.length === 0) return [];
  ctx.db.sql.prepare(`UPDATE invite_codes SET ${sets.join(', ')} WHERE id = ?`).run(...args, row.id);
  const after = inviteById(ctx, row.id)!;
  ctx.db.audit(now, 'admin', 'invite.updated', null, {
    inviteId: row.id, code: maskCode(row.code), label: after.label, changed, active: after.revoked_at == null,
    plan: after.plan, seats: after.seats, days: after.days, creditsUsd: after.credits_usd, maxUses: after.max_uses, expiresAt: iso(after.expires_at), by,
  });
  return changed;
}

/** Hard-deletes a code nobody redeemed. A code with uses or redemptions throws 409 (turn it off instead). */
export function deleteInvite(ctx: CloudContext, row: InviteRow, by: string): void {
  const redeemed = Number((ctx.db.sql.prepare('SELECT COUNT(*) AS n FROM invite_redemptions WHERE code_id = ?').get(row.id) as { n: number }).n);
  if (row.uses > 0 || redeemed > 0) throw new CloudError(409, 'CONFLICT', 'This code was already used, so it cannot be deleted. Turn it off instead.');
  ctx.db.sql.prepare('DELETE FROM invite_codes WHERE id = ? AND uses = 0').run(row.id);
  ctx.db.audit(ctx.now(), 'admin', 'invite.deleted', null, { inviteId: row.id, code: maskCode(row.code), label: row.label, plan: row.plan, by });
}

export const invalidInvite = (reason: InviteState | 'unknown' | 'account_revoked' | 'signup_closed') => {
  const messages: Record<string, string> = {
    unknown: "That invite code isn't right. Check it and try again.",
    used: 'That invite code has already been used.',
    expired: 'That invite code has expired. Ask for a new one.',
    revoked: 'That invite code is no longer valid. Ask for a new one.',
    account_revoked: "This account can't use invite codes. Contact support.",
    signup_closed: 'Sign-up is closed right now, so invite codes cannot be used.',
  };
  return new CloudError(400, 'INVITE_INVALID', messages[reason], { reason });
};

/** An open invite for this code, or INVITE_INVALID with the reason. */
export function openInvite(ctx: CloudContext, raw: unknown): InviteRow {
  const code = normalizeCode(raw);
  const row = code ? inviteByCode(ctx, code) : null;
  if (!row) throw invalidInvite('unknown');
  const state = inviteState(row, ctx.now());
  if (state !== 'open') throw invalidInvite(state);
  return row;
}

export const alreadyRedeemed = (ctx: CloudContext, codeId: string, accountId: string) =>
  Boolean(ctx.db.sql.prepare('SELECT 1 FROM invite_redemptions WHERE code_id = ? AND account_id = ?').get(codeId, accountId));

/**
 * Uses one redemption of the code for `email` (run INSIDE the sign-in transaction): claims a use
 * atomically, creates the account (or brings an existing one up to the code's plan, seats and end
 * date), grants the credits, writes the redemption, a `comp` purchase of 0 and the audit entry.
 *
 * An existing account: the end date runs `days` from the later of now and its current end (a
 * no-end-date account keeps no end date); seats never go down while it has access; a desktop plan
 * with access is never swapped for the web-only plan. Throws INVITE_INVALID when the code can't
 * be used (another person took the last use, it expired, it was revoked), and with reason
 * `account_revoked` for an account an admin switched off on purpose (revoked_at): a code can bring
 * back access that simply ran out, never access an admin took away.
 */
export function redeemInvite(ctx: CloudContext, invite: InviteRow, email: string, existing: AccountRow | null, now: number): { account: AccountRow; created: boolean } {
  if (existing?.revoked_at != null) throw invalidInvite('account_revoked');
  const claimed = ctx.db.sql.prepare('UPDATE invite_codes SET uses = uses + 1 WHERE id = ? AND uses < max_uses AND revoked_at IS NULL AND expires_at > ?').run(invite.id, now);
  if (Number(claimed.changes) === 0) {
    const fresh = inviteById(ctx, invite.id);
    throw invalidInvite(fresh ? inviteState(fresh, now) : 'unknown');
  }
  const length = invite.days * DAY;
  let account: AccountRow;
  if (!existing) {
    account = ctx.db.createAccount(email, { plan: invite.plan, seats: invite.seats, status: 'active', source: 'invite', expires_at: now + length }, now);
    ctx.db.audit(now, 'user', 'account.created', account.id, { source: 'invite', inviteId: invite.id });
    const welcome = signupCredits(ctx).usd;
    if (welcome > 0) addCredits(ctx, account.id, welcome, { kind: 'signup', ref: `signup:${account.id}`, note: 'Welcome credits' });
  } else {
    const usable = accountUsable(existing, now);
    const keepDesktop = usable && WEB_ONLY_PLANS.has(invite.plan) && !WEB_ONLY_PLANS.has(existing.plan);
    const from = usable && existing.expires_at != null && existing.expires_at > now ? existing.expires_at : now;
    account = ctx.db.updateAccount(existing.id, {
      plan: keepDesktop ? existing.plan : invite.plan,
      seats: usable ? Math.max(existing.seats, invite.seats) : invite.seats,
      status: 'active',
      expires_at: usable && existing.expires_at == null ? null : from + length,
    }, now);
  }
  if (invite.credits_usd > 0) addCredits(ctx, account.id, invite.credits_usd, { kind: 'grant', ref: `invite:${invite.id}:${account.id}`, note: `Invite credits (${maskCode(invite.code)})` });
  ctx.db.sql.prepare('INSERT INTO invite_redemptions (code_id, account_id, email, at) VALUES (?, ?, ?, ?)').run(invite.id, account.id, email, now);
  recordPurchase(ctx, {
    accountId: account.id, at: now, source: 'manual', kind: 'comp', ref: `invite:${invite.id}:${account.id}`, item: 'invite', plan: invite.plan, seats: invite.seats,
    amountCents: 0, currency: 'usd', method: 'free', status: 'paid', note: `invite ${maskCode(invite.code)} (${invite.days} days)`, by: 'invite',
  });
  ctx.db.audit(now, 'user', 'invite.redeemed', account.id, { inviteId: invite.id, code: maskCode(invite.code), plan: account.plan, seats: account.seats, days: invite.days, creditsUsd: invite.credits_usd, created: !existing, expiresAt: iso(account.expires_at) });
  return { account, created: !existing };
}

/**
 * The address a check counts against: the browser's (X-Manasites-Client-IP) when our web app server
 * forwards it with its service token, else the caller's own.
 */
function checkClient(ctx: CloudContext, request: Request): string {
  const expected = ctx.config.hosted.serviceToken;
  const header = request.header('authorization') ?? '';
  const token = header.startsWith('Bearer ') ? header.slice(7).trim() : '';
  const forwarded = ourHeader(request, 'client-ip');
  if (expected && token && secureEqual(token, expected) && isIP(forwarded)) return forwarded;
  return request.ip ?? 'unknown';
}

/** GET /v1/invites/:code/check — public, 30 per hour per address. */
export function invitesRouter(ctx: CloudContext) {
  const router = Router();
  router.get('/:code/check', handle((request, response) => {
    ctx.limiter.enforce(`ip:invite-check:${clientKey(checkClient(ctx, request))}`, 30, 60 * 60_000);
    const code = normalizeCode(String(request.params.code ?? ''));
    const row = code ? inviteByCode(ctx, code) : null;
    if (!row) { response.json({ ok: false, reason: 'unknown' }); return; }
    const state = inviteState(row, ctx.now());
    if (state !== 'open') { response.json({ ok: false, reason: state }); return; }
    response.json({ ok: true, plan: row.plan, days: row.days, seats: row.seats, creditsUsd: row.credits_usd });
  }));
  return router;
}
