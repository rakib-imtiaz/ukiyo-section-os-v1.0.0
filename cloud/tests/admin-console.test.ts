// Admin console (docs/ADMIN-CONSOLE.md): migration 7, the new admin routes, purchase recording
// from Stripe and Lemon Squeezy, invite codes (create, check, redeem, revoke, expiry, the last-use
// race) and the X-Admin-Email actor.
import { DatabaseSync } from 'node:sqlite';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { CloudDb } from '../src/db';
import { generateCode, INVITE_ALPHABET, maskCode, normalizeCode } from '../src/invites';
import { csvCell } from '../src/purchases';
import { ENV as STRIPE_ENV, FakeStripe, completed, disputeEvent, event, refundEvent, send, type Obj } from './fake-stripe';
import { ADMIN, MINUTE, startTestCloud, type TestCloud } from './helpers';

const SERVICE = 'svc-test-token-0123456789abcdef0123456789';
const OWNER = 'owner@manasites.test';
const DAY = 24 * 60 * MINUTE;
const ENV = { ...STRIPE_ENV, HOSTED_SERVICE_TOKEN: SERVICE, CLOUD_WEB_SIGNUP: 'closed', CLOUD_SIGNUP_CREDITS_USD: '0', LEMONSQUEEZY_VARIANT_CREDITS: '777:25' };

let t: TestCloud;
let stripe: FakeStripe;
beforeEach(async () => { stripe = new FakeStripe(); t = await startTestCloud(ENV, { stripeFetch: stripe.fetch }); });
afterEach(async () => { await t.close(); });

/** An admin call as the owner (X-Admin-Email), or with other headers. */
const admin = (method: string, route: string, body?: unknown, headers: Record<string, string> = { 'X-Admin-Email': OWNER }) =>
  t.call(method, `/v1/admin${route}`, body, { Authorization: `Bearer ${ADMIN}`, ...headers });
/** A call as the hosted web app server, for a browser at `ip`. */
const web = (route: string, body: unknown, ip = '203.0.113.7') =>
  t.call('POST', `/v1/web${route}`, body, { Authorization: `Bearer ${SERVICE}`, 'X-Manasites-Client-IP': ip });
const csv = async (route: string) => {
  const response = await fetch(`${t.base}/v1/admin${route}`, { headers: { Authorization: `Bearer ${ADMIN}` } });
  return { status: response.status, type: response.headers.get('content-type'), text: await response.text() };
};
const auditAll = async () => (await admin('GET', '/audit?limit=500')).body.entries as Obj[];
const purchasesOf = async (query = '') => (await admin('GET', `/purchases?limit=200${query}`)).body as Obj;

async function newInvite(fields: Obj = {}) {
  const created = await admin('POST', '/invites', { label: 'Dana at Acme', plan: 'desktop_studio', seats: 3, days: 14, creditsUsd: 10, maxUses: 1, validDays: 30, note: 'met at the meetup', ...fields });
  expect(created.status, JSON.stringify(created.body)).toBe(201);
  return created.body.invite as Obj;
}

/** Web sign-in with an invite code: start (sends the email code), then verify. */
async function startWithCode(email: string, code: string, ip = '203.0.113.7') {
  const started = await web('/auth/start', { email, inviteCode: code }, ip);
  expect(started.status, JSON.stringify(started.body)).toBe(200);
}
const verifyWithCode = (email: string, code: string, ip = '203.0.113.7') => web('/auth/verify', { email, code: t.lastCode(email), inviteCode: code }, ip);

describe('migration 7', () => {
  it('adds the tables and columns to an existing database and backfills purchases from stripe_checkouts, once', () => {
    const dir = mkdtempSync(path.join(tmpdir(), 'tb-cloud-migrate-'));
    const file = path.join(dir, 'cloud.sqlite');
    try {
      // A database as migration 6 left it: one account with two applied checkouts.
      const fresh = new CloudDb(file);
      const account = fresh.createAccount('old@example.com', { plan: 'desktop_solo', seats: 1 }, 1000);
      const insert = fresh.sql.prepare(`INSERT INTO stripe_checkouts (session_id, account_id, catalog_key, price_id, kind, outcome, livemode, customer_id, subscription_id, payment_intent_id, applied_at, applied_by, reversed_at, reversed_reason)
        VALUES (?, ?, ?, ?, ?, 'created', 1, 'cus_1', ?, ?, ?, 'webhook', ?, ?)`);
      insert.run('cs_live_a', account.id, 'solo-monthly', 'price_SoloM', 'subscription', 'sub_1', null, 2000, null, null);
      insert.run('cs_live_b', account.id, 'starter', 'price_Starter', 'credits', null, 'pi_1', 3000, 4000, 'refunded');
      // Two more accounts: one revoked by an admin, one revoked and restored, one that only expired.
      const revoked = fresh.createAccount('revoked@example.com', { status: 'inactive' }, 1000);
      const restored = fresh.createAccount('restored@example.com', {}, 1000);
      const expired = fresh.createAccount('expired@example.com', { status: 'inactive' }, 1000);
      fresh.audit(5000, 'admin', 'account.revoked', revoked.id);
      fresh.audit(5000, 'admin', 'account.revoked', restored.id);
      fresh.audit(6000, 'admin', 'account.restored', restored.id);
      fresh.close();
      const old = new DatabaseSync(file);
      old.exec(`DROP TABLE purchases; DROP TABLE invite_redemptions; DROP TABLE invite_codes; DROP TABLE account_notes;
        ALTER TABLE accounts DROP COLUMN name; ALTER TABLE accounts DROP COLUMN company; ALTER TABLE accounts DROP COLUMN tags;
        ALTER TABLE accounts DROP COLUMN revoked_at; ALTER TABLE accounts DROP COLUMN revoked_by; PRAGMA user_version = 6;`);
      old.close();

      const db = new CloudDb(file);
      // 7, then 8 (welcome credits once per person, src/signup.ts) on top.
      expect(Number((db.sql.prepare('PRAGMA user_version').get() as { user_version: number }).user_version)).toBe(11); // 9: remembered web sessions; 10: test credits, auto-recharge; 11: build heartbeats (D2)
      const columns = (db.sql.prepare('PRAGMA table_info(accounts)').all() as Array<{ name: string }>).map((column) => column.name);
      expect(columns).toEqual(expect.arrayContaining(['name', 'company', 'tags']));
      const rows = db.sql.prepare('SELECT * FROM purchases ORDER BY at').all() as Obj[];
      expect(rows.map((row) => [row.ref, row.kind, row.item, row.amount_cents, row.status, row.livemode, row.note])).toEqual([
        ['stripe-session:cs_live_a', 'new', 'solo-monthly', null, 'paid', 1, 'from before purchase amounts were recorded'],
        ['stripe-session:cs_live_b', 'credits', 'starter', null, 'refunded', 1, 'from before purchase amounts were recorded'],
      ]);
      expect(rows[0]).toMatchObject({ account_id: account.id, source: 'stripe', stripe_subscription_id: 'sub_1', stripe_customer_id: 'cus_1', by: 'stripe' });
      expect(rows[1].stripe_payment_intent_id).toBe('pi_1');
      expect(db.accountById(account.id)).toMatchObject({ name: null, company: null, tags: null, revoked_at: null });
      // The revoke marker comes from the audit log: only a revoke not followed by a restore counts.
      expect(db.accountByEmail('revoked@example.com')).toMatchObject({ revoked_at: 5000, revoked_by: 'admin' });
      expect(db.accountByEmail('restored@example.com')?.revoked_at).toBeNull();
      expect(db.accountByEmail('expired@example.com')?.revoked_at).toBeNull();
      db.close();
      // Running the step again (as after a crash between steps) adds nothing twice.
      const again = new DatabaseSync(file);
      again.exec('PRAGMA user_version = 6;');
      again.close();
      const reopened = new CloudDb(file);
      expect(Number((reopened.sql.prepare('SELECT COUNT(*) AS n FROM purchases').get() as { n: number }).n)).toBe(2);
      reopened.close();
    } finally { rmSync(dir, { recursive: true, force: true }); }
  });
});

describe('admin console routes', () => {
  it('every new route needs the admin token', async () => {
    const routes: Array<[string, string]> = [
      ['GET', '/overview'], ['GET', '/customers'], ['GET', '/customers/acc_x'], ['POST', '/customers'], ['PATCH', '/customers/acc_x'], ['POST', '/customers/acc_x/extend'],
      ['POST', '/customers/acc_x/notes'], ['DELETE', '/notes/note_x'], ['GET', '/purchases'], ['GET', '/purchases?format=csv'], ['POST', '/purchases'],
      ['GET', '/invites'], ['POST', '/invites'], ['POST', '/invites/inv_x/revoke'], ['PATCH', '/invites/inv_x'], ['DELETE', '/invites/inv_x'], ['GET', '/downloads'], ['PUT', '/downloads'], ['GET', '/activity'],
    ];
    for (const [method, route] of routes) {
      const response = await t.call(method, `/v1/admin${route}`, method === 'GET' || method === 'DELETE' ? undefined : {}, { 'X-Admin-Email': OWNER });
      expect(response.status, `${method} ${route}`).toBe(401);
    }
    expect((await t.call('GET', '/v1/admin/customers', undefined, { Authorization: 'Bearer wrong-token' })).status).toBe(401);
  });

  it('X-Admin-Email is the actor: written as `by`; a bad one is refused; without it the actor is "admin"', async () => {
    const created = await admin('POST', '/customers', { email: 'Ana@Example.com', plan: 'desktop_solo', seats: 1 });
    expect(created.status).toBe(201);
    const id = created.body.customer.id;
    await admin('POST', `/accounts/${id}/revoke`, undefined, {});
    await admin('POST', `/accounts/${id}/restore`, undefined, { 'X-Admin-Email': 'Second@Manasites.test' });
    const entries = await auditAll();
    expect(entries.find((entry) => entry.action === 'customer.created')).toMatchObject({ actor: 'admin', account: id, detail: { plan: 'desktop_solo', seats: 1, by: OWNER } });
    expect(entries.find((entry) => entry.action === 'account.revoked')?.detail).toEqual({ by: 'admin' });
    expect(entries.find((entry) => entry.action === 'account.restored')?.detail).toEqual({ by: 'second@manasites.test' });
    expect((await admin('GET', '/customers', undefined, { 'X-Admin-Email': 'not an email' })).body).toMatchObject({ code: 'BAD_REQUEST' });
    expect((await admin('GET', '/customers', undefined, { 'X-Admin-Email': `${'a'.repeat(196)}@x.io` })).status).toBe(400);
    // Existing routes answer as before (no header needed).
    expect((await admin('GET', '/accounts', undefined, {})).body.accounts).toHaveLength(1);
  });

  it('customers: create (409 on a known email), list with chips, search, sort and paging, detail, patch, extend, notes', async () => {
    const now = t.now();
    const make = async (email: string, fields: Obj) => { t.advance(MINUTE); return (await admin('POST', '/customers', { email, seats: 1, ...fields })).body.customer as Obj; };
    const ana = await make('ana@example.com', { plan: 'desktop_studio', seats: 3, name: 'Ana Silva', company: 'Bakery Co', tags: ['vip', 'Early'], days: 90, creditsUsd: 12.5, note: 'Owner asked for a call' });
    await make('ben@example.com', { plan: 'desktop_solo', days: 3 });
    await make('cara@example.com', { plan: 'desktop_trial', days: 30 });
    await make('dev@example.com', { plan: 'web' });
    const eve = await make('eve@example.com', { plan: 'desktop_solo' });
    await admin('POST', `/accounts/${eve.id}/revoke`);
    expect(ana).toMatchObject({ email: 'ana@example.com', name: 'Ana Silva', company: 'Bakery Co', plan: 'desktop_studio', seats: 3, status: 'active', tags: ['vip', 'early'], creditsUsd: 12.5, totalPaidCents: 0, devicesActive: 0, source: 'admin', expiresAt: new Date(now + MINUTE + 90 * DAY).toISOString() });
    expect((await admin('POST', '/customers', { email: 'ANA@example.com', plan: 'web', seats: 1 })).body).toMatchObject({ code: 'EXISTS', accountId: ana.id });
    expect((await admin('POST', '/customers', { email: 'x@example.com', plan: 'Bad Plan!', seats: 1 })).status).toBe(400);
    expect((await admin('POST', '/customers', { email: 'x@example.com', plan: 'web', seats: 0 })).status).toBe(400);

    const all = (await admin('GET', '/customers')).body;
    expect(all).toMatchObject({ total: 5, offset: 0, limit: 50, counts: { all: 5, active: 4, trial: 1, expiring: 1, inactive: 1, web: 1, desktop: 4 } });
    expect(all.items.map((row: Obj) => row.email)).toEqual(['eve@example.com', 'dev@example.com', 'cara@example.com', 'ben@example.com', 'ana@example.com']);
    expect(Object.fromEntries(all.items.map((row: Obj) => [row.email, row.status]))).toEqual({ 'ana@example.com': 'active', 'ben@example.com': 'expiring', 'cara@example.com': 'trial', 'dev@example.com': 'active', 'eve@example.com': 'inactive' });
    expect((await admin('GET', '/customers?status=expiring')).body.items.map((row: Obj) => row.email)).toEqual(['ben@example.com']);
    expect((await admin('GET', '/customers?status=web')).body).toMatchObject({ total: 1, items: [{ email: 'dev@example.com', desktop: false }] });
    // Search covers email, name, company and tags; the chips count within the search.
    expect((await admin('GET', '/customers?q=bakery')).body).toMatchObject({ total: 1, counts: { all: 1, active: 1, inactive: 0 } });
    expect((await admin('GET', '/customers?q=VIP')).body.items[0].email).toBe('ana@example.com');
    expect((await admin('GET', '/customers?q=100%25')).body.total).toBe(0); // LIKE wildcards are literal
    // Paging and sort.
    const page = (await admin('GET', '/customers?sort=email&limit=2&offset=2')).body;
    expect(page).toMatchObject({ total: 5, offset: 2, limit: 2 });
    expect(page.items.map((row: Obj) => row.email)).toEqual(['cara@example.com', 'dev@example.com']);
    expect((await admin('GET', '/customers?limit=1000')).body.limit).toBe(200);
    expect((await admin('GET', '/customers?limit=0')).status).toBe(400);
    expect((await admin('GET', '/customers?sort=password')).status).toBe(400);
    expect((await admin('GET', '/customers?status=nope')).status).toBe(400);

    // Detail.
    const detail = (await admin('GET', `/customers/${ana.id}`)).body;
    expect(detail.account).toMatchObject({ id: ana.id, email: 'ana@example.com', name: 'Ana Silva', status: 'active', usable: true, revoked: false, tags: ['vip', 'early'] });
    expect(detail.credits.balance).toMatchObject({ balanceUsd: 12.5 });
    expect(detail.credits.ledger).toEqual([expect.objectContaining({ kind: 'grant', amountUsd: 12.5 })]);
    expect(detail.notes).toEqual([expect.objectContaining({ body: 'Owner asked for a call', by: OWNER })]);
    expect(detail).toMatchObject({ devices: [], purchases: [], builds: [], runs: [], invite: null });
    expect(detail.audit.map((entry: Obj) => entry.action)).toEqual(['customer.created']);
    expect((await admin('GET', '/customers/acc_missing')).status).toBe(404);

    // Patch.
    const patched = await admin('PATCH', `/customers/${ana.id}`, { name: 'Ana S.', tags: 'vip, wholesale', seats: 5, expiresAt: null });
    expect(patched.body.customer).toMatchObject({ name: 'Ana S.', tags: ['vip', 'wholesale'], seats: 5, expiresAt: null });
    expect((await admin('PATCH', `/customers/${ana.id}`, {})).status).toBe(400);
    expect((await admin('PATCH', `/customers/${ana.id}`, { status: 'paused' })).status).toBe(400);
    expect((await admin('PATCH', `/customers/${ana.id}`, { status: 'inactive' })).body.customer.status).toBe('inactive');

    // Extend: from the later of now and the end date; a no-end-date customer can't be extended.
    t.advance(10 * DAY); // ben's 3 days have run out
    const extended = await admin('POST', `/customers/${(await admin('GET', '/customers?q=ben')).body.items[0].id}/extend`, { days: 7 });
    expect(extended.body.customer).toMatchObject({ status: 'expiring', expiresAt: new Date(t.now() + 7 * DAY).toISOString() });
    expect((await admin('POST', `/customers/${ana.id}/extend`, { days: 7 })).body.code).toBe('NO_END_DATE');
    expect((await admin('POST', `/customers/${ana.id}/extend`, { days: 0 })).status).toBe(400);

    // Notes.
    const note = await admin('POST', `/customers/${ana.id}/notes`, { body: '  Wants an invoice.  ' });
    expect(note).toMatchObject({ status: 201, body: { note: { body: 'Wants an invoice.', by: OWNER } } });
    expect((await admin('POST', `/customers/${ana.id}/notes`, { body: '' })).status).toBe(400);
    expect((await admin('DELETE', `/notes/${note.body.note.id}`)).body).toEqual({ ok: true });
    expect((await admin('DELETE', `/notes/${note.body.note.id}`)).status).toBe(404);
    expect((await admin('GET', `/customers/${ana.id}`)).body.notes).toHaveLength(1);
    const actions = (await auditAll()).filter((entry) => entry.account === ana.id).map((entry) => entry.action);
    expect(actions).toEqual(expect.arrayContaining(['customer.updated', 'note.added', 'note.deleted']));
  });

  it('purchases: manual records, chips, date range, search and CSV with escaping', async () => {
    const ana = (await admin('POST', '/customers', { email: 'ana@example.com', plan: 'desktop_studio', seats: 3 })).body.customer;
    const paid = await admin('POST', '/purchases', { accountId: ana.id, item: '=SUM(A1:A9)', amountUsd: 149.5, method: 'bank', note: 'Paid, "by wire"\nthanks', at: '2026-09-15T10:00:00Z' });
    expect(paid.status, JSON.stringify(paid.body)).toBe(201);
    expect(paid.body.purchase).toMatchObject({ accountId: ana.id, email: 'ana@example.com', source: 'manual', kind: 'manual', amountCents: 14950, currency: 'usd', method: 'bank', status: 'paid', by: OWNER, at: '2026-09-15T10:00:00.000Z', stripeUrl: null });
    await admin('POST', '/purchases', { accountId: ana.id, item: 'goodwill refund', amountUsd: -20, method: 'other' });
    expect((await admin('POST', '/purchases', { accountId: ana.id, item: 'x', amountUsd: 5, method: 'bitcoin' })).status).toBe(400);
    expect((await admin('POST', '/purchases', { accountId: 'acc_nope', item: 'x', amountUsd: 5, method: 'cash' })).status).toBe(404);
    expect((await admin('POST', '/purchases', { accountId: ana.id, item: 'x', amountUsd: 5, method: 'cash', at: '2030-01-01' })).status).toBe(400);

    const list = await purchasesOf();
    expect(list).toMatchObject({ total: 2, counts: { all: 2, new: 0, renewal: 0, refund: 1, manual: 1 }, sumCents: 12950 });
    expect(list.items.map((row: Obj) => row.amountCents)).toEqual([-2000, 14950]);
    expect((await purchasesOf('&status=refund')).items.map((row: Obj) => row.item)).toEqual(['goodwill refund']);
    expect((await purchasesOf('&from=2026-09-15&to=2026-09-15')).total).toBe(1);
    expect((await purchasesOf('&from=2026-09-16')).total).toBe(1);
    expect((await purchasesOf('&q=wire')).total).toBe(1);
    expect((await admin('GET', '/purchases?from=last-week')).status).toBe(400);
    expect((await purchasesOf(`&account=${ana.id}&sort=amount`)).items.map((row: Obj) => row.amountCents)).toEqual([-2000, 14950]);

    const file = await csv('/purchases?format=csv&sort=at');
    expect(file.status).toBe(200);
    expect(file.type).toMatch(/^text\/csv/);
    const [header, first] = file.text.split('\r\n');
    expect(header).toBe('when,email,source,kind,item,plan,seats,amount,currency,method,status,livemode,ref,stripe_payment_intent,stripe_invoice,note,by');
    // The formula is neutralised, the comma/quote/newline cell is quoted, the amount stays a number.
    expect(first).toContain(`,ana@example.com,manual,manual,'=SUM(A1:A9),desktop_studio,3,149.5,usd,bank,paid,live,manual:`);
    expect(file.text).toContain('"Paid, ""by wire"" thanks",owner@manasites.test'); // notes are kept on one line
    expect(csvCell('two\nlines')).toBe('"two\nlines"');
    expect(file.text).toContain(',-20,usd,other,refunded,');
    expect(csvCell('+1 555')).toBe("'+1 555");
    expect(csvCell(-12.5)).toBe('-12.5');
    expect(csvCell(null)).toBe('');
  });

  it('downloads: stored as one setting, links must be https', async () => {
    expect((await admin('GET', '/downloads')).body).toEqual({ windows: { url: null, version: null }, macArm: { url: null, version: null }, macIntel: { url: null, version: null }, note: null, updatedAt: null });
    const saved = await admin('PUT', '/downloads', { windows: { url: 'https://dl.manasites.com/Manasites-Setup-1.4.0.exe', version: '1.4.0' }, macArm: { url: 'https://dl.manasites.com/Manasites-1.4.0-arm64.dmg', version: '1.4.0' }, note: 'Mac build is a beta.' });
    expect(saved.body).toMatchObject({ windows: { version: '1.4.0' }, macArm: { url: expect.stringMatching(/arm64/) }, macIntel: { url: null, version: null }, note: 'Mac build is a beta.', updatedAt: expect.any(String) });
    expect((await admin('GET', '/downloads')).body.windows.url).toBe('https://dl.manasites.com/Manasites-Setup-1.4.0.exe');
    expect((await admin('PUT', '/downloads', { windows: { url: 'http://evil.example/x.exe' } })).status).toBe(400);
    expect((await admin('PUT', '/downloads', { windows: { url: 'javascript:alert(1)' } })).status).toBe(400);
    expect((await admin('PUT', '/downloads', { windows: 'nope' })).status).toBe(400);
    expect((await auditAll()).find((entry) => entry.action === 'downloads.updated')?.detail).toMatchObject({ windows: '1.4.0', by: OWNER });
  });

  it('activity: paged audit with account, action-prefix and date filters; overview sums it up', async () => {
    const ana = (await admin('POST', '/customers', { email: 'ana@example.com', plan: 'desktop_solo', seats: 1, days: 5 })).body.customer;
    const ben = (await admin('POST', '/customers', { email: 'ben@example.com', plan: 'desktop_solo', seats: 1 })).body.customer;
    await admin('POST', `/customers/${ana.id}/notes`, { body: 'hello' });
    await admin('POST', '/purchases', { accountId: ben.id, item: 'studio-yearly', amountUsd: 300, method: 'invoice' });
    await newInvite();
    const feed = (await admin('GET', '/activity?limit=2')).body;
    expect(feed).toMatchObject({ total: 5, offset: 0, limit: 2, counts: { all: 5 } });
    expect(feed.items.map((row: Obj) => row.action)).toEqual(['invite.created', 'purchase.recorded']);
    expect(feed.items[1]).toMatchObject({ by: OWNER, actor: 'admin', accountId: ben.id, email: 'ben@example.com' });
    expect((await admin('GET', '/activity?offset=4')).body.items.map((row: Obj) => row.action)).toEqual(['customer.created']);
    expect((await admin('GET', `/activity?account=${ana.id}`)).body.items.map((row: Obj) => row.action)).toEqual(['note.added', 'customer.created']);
    expect((await admin('GET', '/activity?action=customer.')).body.total).toBe(2);
    const today = new Date(t.now()).toISOString().slice(0, 10);
    expect((await admin('GET', `/activity?from=${today}&to=${today}`)).body.total).toBe(5);
    expect((await admin('GET', '/activity?to=2020-01-01')).body.total).toBe(0);

    const overview = (await admin('GET', '/overview')).body;
    expect(overview.counts).toEqual({ customers: 2, active: 2, trial: 0, expiringSoon: 1, openInvites: 1 });
    expect(overview.revenue).toEqual({ last30Cents: 30000, mrrCents: 0, currency: 'usd' });
    expect(overview.needsYou.map((row: Obj) => [row.kind, row.email])).toEqual([
      ['expiring_7d', 'ana@example.com'], ['new_signup_today', 'ben@example.com'], ['new_signup_today', 'ana@example.com'],
    ]);
    expect(overview.latest).toHaveLength(5);
  });
});

describe('purchases recorded from payments', () => {
  it('a Stripe credit pack, a subscription and its renewal are recorded with their amounts, once each', async () => {
    const pack = stripe.checkout('starter');
    const payload = completed(pack);
    expect((await send(t, payload)).body.action).toBe('created');
    expect((await send(t, payload)).body.duplicate).toBe(true); // a webhook retry
    expect((await t.call('POST', '/v1/billing/confirm', { sessionId: pack.id })).body.applied).toBe(true); // the thanks page too
    t.advance(MINUTE);
    const session = stripe.checkout('solo-monthly');
    await send(t, completed(session));
    const sub = stripe.subscriptions.get(session.subscription)!;
    const { invoice } = stripe.invoice(sub.id, sub.current_period_end * 1000 + 30 * DAY);
    const renewal = { id: invoice.id, object: 'invoice', subscription: sub.id };
    t.advance(MINUTE);
    expect((await send(t, event('invoice.paid', renewal))).body.action).toBe('updated');
    await send(t, event('invoice.paid', renewal)); // the same invoice in a second event: no second row
    const rows = (await purchasesOf('&sort=at')).items as Obj[];
    expect(rows.map((row) => [row.kind, row.item, row.amountCents, row.currency, row.status, row.livemode])).toEqual([
      ['credits', 'starter', 9900, 'usd', 'paid', false],
      ['new', 'solo-monthly', 2900, 'usd', 'paid', false],
      ['renewal', 'solo-monthly', 7900, 'usd', 'paid', false],
    ]);
    expect(rows[0]).toMatchObject({ source: 'stripe', by: 'stripe', email: 'buyer@example.com', stripe: { sessionId: pack.id, paymentIntentId: pack.payment_intent }, stripeUrl: `https://dashboard.stripe.com/test/payments/${pack.payment_intent}` });
    expect(rows[1]).toMatchObject({ plan: 'desktop_solo', seats: 1, stripe: { sessionId: session.id, subscriptionId: sub.id, customerId: session.customer } });
    expect(rows[2]).toMatchObject({ stripe: { invoiceId: invoice.id, subscriptionId: sub.id } });
    // The first invoice of a subscription is the checkout's own payment: not a renewal.
    const first = stripe.invoice(sub.id, sub.current_period_end * 1000 + 60 * DAY);
    first.invoice.billing_reason = 'subscription_create';
    await send(t, event('invoice.paid', { id: first.invoice.id, object: 'invoice', subscription: sub.id }));
    expect((await purchasesOf()).total).toBe(3);
    // The customer's paid total adds it all up.
    expect((await admin('GET', '/customers')).body.items[0].totalPaidCents).toBe(9900 + 2900 + 7900);
  });

  it('refunds (partial, then the rest) and disputes are negative rows; the original row changes status; retries add nothing', async () => {
    const session = stripe.checkout('starter');
    await send(t, completed(session));
    const charge = stripe.chargeOf(session);
    charge.amount_refunded = 2000;
    t.advance(MINUTE);
    const partial = refundEvent(charge);
    await send(t, partial);
    await send(t, partial); // retry of the same event
    await send(t, refundEvent(charge)); // a second event with the same running total
    let rows = (await purchasesOf('&sort=at')).items as Obj[];
    expect(rows.map((row) => [row.kind, row.amountCents, row.status])).toEqual([['credits', 9900, 'paid'], ['refund', -2000, 'refunded']]);
    Object.assign(charge, { amount_refunded: 9900, refunded: true });
    t.advance(MINUTE);
    await send(t, refundEvent(charge));
    await send(t, refundEvent(charge));
    rows = (await purchasesOf('&sort=at')).items as Obj[];
    expect(rows.map((row) => [row.kind, row.amountCents, row.status])).toEqual([['credits', 9900, 'refunded'], ['refund', -2000, 'refunded'], ['refund', -7900, 'refunded']]);
    // A dispute on money already given back takes nothing more.
    await send(t, disputeEvent(charge));
    expect((await purchasesOf()).total).toBe(3);

    const other = stripe.checkout('growth');
    await send(t, completed(other));
    const dispute = disputeEvent(stripe.chargeOf(other));
    await send(t, dispute);
    await send(t, dispute);
    const disputed = (await purchasesOf('&status=refund')).items as Obj[];
    expect(disputed.filter((row) => row.kind === 'dispute').map((row) => [row.amountCents, row.status])).toEqual([[-9900, 'disputed']]);
    expect(((await purchasesOf('&status=new')).items as Obj[]).find((row) => row.item === 'growth')?.status).toBe('disputed');
    expect((await purchasesOf()).sumCents).toBe(0); // test mode never counts as revenue
  });

  it('Lemon Squeezy: a paid order is recorded with its total, a refund as a negative row, redeliveries add nothing', async () => {
    const order = (attributes: Obj = {}, name = 'order_created') => ({
      meta: { event_name: name },
      data: { type: 'orders', id: 'ord_9', attributes: { store_id: 1, customer_id: 9, user_email: 'Lsbuyer@Example.com', status: 'paid', refunded: false, test_mode: false, total: 4900, currency: 'USD', first_order_item: { product_id: 5, variant_id: 111, product_name: 'ThemeBot Studio', variant_name: 'Monthly' }, ...attributes } },
    });
    expect((await t.webhook(order())).body.action).toBe('created');
    expect((await t.webhook(order())).body.duplicate).toBe(true);
    expect((await t.webhook(order({ updated_at: '2026-10-02T00:00:00Z' }))).status).toBe(200); // same order, new body
    t.advance(MINUTE);
    await t.webhook(order({ refunded: true, status: 'refunded', refunded_amount: 4900 }, 'order_refunded'));
    await t.webhook(order({ refunded: true, status: 'refunded', refunded_amount: 4900, refunded_at: 'x' }, 'order_refunded'));
    const rows = (await purchasesOf('&sort=at')).items as Obj[];
    expect(rows.map((row) => [row.source, row.kind, row.item, row.amountCents, row.currency, row.status, row.livemode])).toEqual([
      ['lemonsqueezy', 'new', 'themebot-studio-monthly', 4900, 'usd', 'refunded', true],
      ['lemonsqueezy', 'refund', 'themebot-studio-monthly', -4900, 'usd', 'refunded', true],
    ]);
    // A credit pack order is kind "credits".
    await t.webhook({ meta: { event_name: 'order_created' }, data: { type: 'orders', id: 'ord_10', attributes: { store_id: 1, user_email: 'lsbuyer@example.com', status: 'paid', total: 2500, currency: 'usd', first_order_item: { variant_id: 777, product_name: 'Credits' } } } });
    expect((await purchasesOf('&q=ls-order:ord_10')).items[0]).toMatchObject({ kind: 'credits', amountCents: 2500, plan: null });
  });
});

describe('invite codes', () => {
  it('codes look like MS-XXXX-XXXX without look-alike characters; normalizeCode accepts sloppy input', () => {
    for (let i = 0; i < 200; i += 1) expect(generateCode()).toMatch(/^MS-[A-HJKMNP-Z2-9]{4}-[A-HJKMNP-Z2-9]{4}$/);
    expect(INVITE_ALPHABET).not.toMatch(/[01OIL]/);
    expect(normalizeCode('ms 7k4p qx9d')).toBe('MS-7K4P-QX9D');
    expect(normalizeCode('7k4p-qx9d')).toBe('MS-7K4P-QX9D');
    expect(normalizeCode('MS7K4PQX9D')).toBe('MS-7K4P-QX9D');
    expect(normalizeCode('MS-7K4P-QX9')).toBeNull();
    expect(normalizeCode('MS-7K4P-QX90')).toBeNull(); // 0 is not in the alphabet
    expect(normalizeCode(42)).toBeNull();
    expect(maskCode('MS-7K4P-QX9D')).toBe('MS-7K4P-••••');
  });

  it('create validates and returns the row and link; the list has computed states and counts; revoke is idempotent', async () => {
    const invite = await newInvite();
    expect(invite).toMatchObject({ label: 'Dana at Acme', note: 'met at the meetup', plan: 'desktop_studio', seats: 3, days: 14, creditsUsd: 10, maxUses: 1, uses: 0, state: 'open', createdBy: OWNER, redemptions: [] });
    expect(invite.code).toMatch(/^MS-[A-Z2-9]{4}-[A-Z2-9]{4}$/);
    expect(invite.link).toBe(`https://app.manasites.com/#signin?code=${invite.code}`);
    for (const bad of [{ label: '' }, { plan: 'platinum' }, { days: 0 }, { days: 366 }, { maxUses: 51 }, { creditsUsd: 501 }, { validDays: 0 }, { seats: 'many' }]) {
      expect((await admin('POST', '/invites', { label: 'x', plan: 'web', seats: 1, days: 7, maxUses: 1, validDays: 7, ...bad })).status, JSON.stringify(bad)).toBe(400);
    }
    const second = await newInvite({ label: 'Second', maxUses: 5 });
    const revoked = await admin('POST', `/invites/${second.id}/revoke`);
    expect(revoked.body.invite).toMatchObject({ state: 'revoked', revokedBy: OWNER });
    expect((await admin('POST', `/invites/${second.id}/revoke`)).body.invite.revokedAt).toBe(revoked.body.invite.revokedAt);
    expect((await admin('POST', '/invites/inv_nope/revoke')).status).toBe(404);
    const list = (await admin('GET', '/invites')).body;
    expect(list).toMatchObject({ total: 2, counts: { all: 2, open: 1, used: 0, expired: 0, revoked: 1 } });
    expect((await admin('GET', '/invites?status=open')).body.items.map((row: Obj) => row.id)).toEqual([invite.id]);
    expect((await admin('GET', `/invites?q=${invite.code.toLowerCase()}`)).body.total).toBe(1);
    expect((await admin('GET', '/invites?q=dana')).body.total).toBe(1);
    // The audit log never holds a full code.
    const audit = JSON.stringify(await auditAll());
    expect(audit).not.toContain(invite.code);
    expect(audit).not.toContain(second.code);
    expect(audit).toContain(maskCode(invite.code));
  });

  it('the public check says what a code gives, never who it is for; expiry and revoke show; 30 checks per hour per address', async () => {
    const invite = await newInvite();
    const check = (code: string, headers: Record<string, string> = {}) => t.call('GET', `/v1/invites/${encodeURIComponent(code)}/check`, undefined, headers);
    const ok = await check(invite.code.toLowerCase().replace(/-/g, ' '));
    expect(ok.body).toEqual({ ok: true, plan: 'desktop_studio', days: 14, seats: 3, creditsUsd: 10 });
    expect(JSON.stringify(ok.body)).not.toMatch(/Dana|meetup|owner/);
    expect((await check('MS-AAAA-AAAA')).body).toEqual({ ok: false, reason: 'unknown' });
    expect((await check('nonsense')).body).toEqual({ ok: false, reason: 'unknown' });
    t.advance(31 * DAY);
    expect((await check(invite.code)).body).toEqual({ ok: false, reason: 'expired' });
    expect((await admin('GET', '/invites?status=expired')).body.total).toBe(1);
    await admin('POST', `/invites/${invite.id}/revoke`);
    expect((await check(invite.code)).body).toEqual({ ok: false, reason: 'revoked' });
    // Rate limit: 30 per hour per address (the 2 since the clock moved count); the web app
    // server's forwarded browser address counts on its own.
    for (let i = 0; i < 28; i += 1) expect((await check(invite.code)).status).toBe(200);
    expect((await check(invite.code)).status).toBe(429);
    expect((await check(invite.code, { Authorization: `Bearer ${SERVICE}`, 'X-Manasites-Client-IP': '198.51.100.20' })).status).toBe(200);
    expect((await check(invite.code, { Authorization: 'Bearer not-the-service', 'X-Manasites-Client-IP': '198.51.100.21' })).status).toBe(429);
  });

  it('sign-up closed + a valid code: the account is created with the plan, seats, end date and credits; a comp purchase and audit entry are written', async () => {
    // Without a code a stranger gets nothing (sign-up is closed).
    expect((await web('/auth/start', { email: 'stranger@example.com' })).status).toBe(200);
    expect(t.sent).toHaveLength(0);
    const invite = await newInvite();
    const bad = await web('/auth/start', { email: 'dana@example.com', inviteCode: 'MS-AAAA-AAAA' });
    expect(bad).toMatchObject({ status: 400, body: { code: 'INVITE_INVALID', reason: 'unknown' } });
    const started = await web('/auth/start', { email: 'Dana@Example.com', inviteCode: invite.code.replace(/-/g, '').toLowerCase() });
    expect(started.body).toMatchObject({ ok: true, invite: { plan: 'desktop_studio', days: 14 } });
    const verified = await verifyWithCode('dana@example.com', invite.code);
    expect(verified.status, JSON.stringify(verified.body)).toBe(200);
    expect(verified.body).toMatchObject({ sessionToken: expect.stringMatching(/^tbw_/), account: { email: 'dana@example.com', plan: 'desktop_studio', usable: true }, credits: { balanceUsd: 10 }, invite: { applied: true, plan: 'desktop_studio', days: 14, accessUntil: new Date(t.now() + 14 * DAY).toISOString() } });
    const accountId = verified.body.account.id;
    const detail = (await admin('GET', `/customers/${accountId}`)).body;
    expect(detail.account).toMatchObject({ plan: 'desktop_studio', seats: 3, source: 'invite', status: 'active', expiresAt: new Date(t.now() + 14 * DAY).toISOString() });
    expect(detail.invite).toMatchObject({ id: invite.id, code: invite.code, label: 'Dana at Acme' });
    expect(detail.purchases).toEqual([expect.objectContaining({ kind: 'comp', method: 'free', amountCents: 0, source: 'manual', item: 'invite', status: 'paid' })]);
    expect(detail.credits.ledger).toEqual([expect.objectContaining({ kind: 'grant', amountUsd: 10 })]);
    const redeemed = (await auditAll()).find((entry) => entry.action === 'invite.redeemed');
    expect(redeemed).toMatchObject({ account: accountId, detail: { inviteId: invite.id, code: maskCode(invite.code), plan: 'desktop_studio', days: 14, created: true } });
    expect(JSON.stringify(await auditAll())).not.toContain(invite.code);
    const row = (await admin('GET', '/invites')).body.items[0];
    expect(row).toMatchObject({ uses: 1, state: 'used', redemptions: [{ accountId, email: 'dana@example.com' }] });
    expect((await admin('GET', '/overview')).body.needsYou).toEqual(expect.arrayContaining([expect.objectContaining({ kind: 'invite_used_today', accountId })]));
    // The new account can sign in to the desktop app (the code gave a desktop plan).
    expect((await t.signIn('dana@example.com', { fingerprint: 'd'.repeat(64) })).status).toBe(200);
    // Signing in again from the same invite link just signs in (the code is used, by this account).
    await web('/auth/start', { email: 'dana@example.com' });
    const again = await verifyWithCode('dana@example.com', invite.code);
    expect(again.body).toMatchObject({ account: { id: accountId }, invite: { applied: false, reason: 'already_redeemed' } });
  });

  it('an existing account redeems a code once: it extends access and keeps more seats; a second try with the same code changes nothing', async () => {
    const existing = (await admin('POST', '/customers', { email: 'ana@example.com', plan: 'desktop_solo', seats: 5, days: 10 })).body.customer;
    const invite = await newInvite({ maxUses: 3, creditsUsd: 0 });
    await startWithCode('ana@example.com', invite.code);
    const first = await verifyWithCode('ana@example.com', invite.code);
    expect(first.body.invite).toMatchObject({ applied: true, accessUntil: new Date(t.now() + 24 * DAY).toISOString() });
    expect((await admin('GET', `/customers/${existing.id}`)).body.account).toMatchObject({ plan: 'desktop_studio', seats: 5 });
    await startWithCode('ana@example.com', invite.code);
    const second = await verifyWithCode('ana@example.com', invite.code);
    expect(second.body.invite).toEqual({ applied: false, reason: 'already_redeemed' });
    expect((await admin('GET', '/invites')).body.items[0]).toMatchObject({ uses: 1, state: 'open' });
    expect((await admin('GET', `/customers/${existing.id}`)).body.account.expiresAt).toBe(new Date(t.now() + 24 * DAY).toISOString());
  });

  it('a lapsed account gets a sign-in code with an invite and comes back; revoked and expired codes are refused at verify', async () => {
    const lapsed = (await admin('POST', '/customers', { email: 'old@example.com', plan: 'desktop_solo', seats: 1, days: 1 })).body.customer;
    t.advance(2 * DAY);
    expect((await web('/auth/start', { email: 'old@example.com' })).status).toBe(200);
    expect(t.sent.filter((mail) => /sign-in code/.test(mail.subject))).toHaveLength(0); // no access, no code
    const invite = await newInvite({ maxUses: 2, validDays: 1 });
    await startWithCode('old@example.com', invite.code);
    expect((await verifyWithCode('old@example.com', invite.code)).body.account).toMatchObject({ id: lapsed.id, usable: true });

    await startWithCode('late@example.com', invite.code);
    t.advance(2 * DAY); // the code expires between start and verify
    await web('/auth/start', { email: 'late@example.com' }); // (a fresh email code; the invite is checked at verify)
    const late = await verifyWithCode('late@example.com', invite.code);
    expect(late.body).toMatchObject({ code: 'INVITE_INVALID', reason: 'expired' });

    const other = await newInvite({ maxUses: 2 });
    await startWithCode('rev@example.com', other.code);
    await admin('POST', `/invites/${other.id}/revoke`);
    expect((await verifyWithCode('rev@example.com', other.code)).body).toMatchObject({ code: 'INVITE_INVALID', reason: 'revoked' });
    // The email code was not spent by the refusal: signing in without the invite still fails only because sign-up is closed.
    expect((await web('/auth/verify', { email: 'rev@example.com', code: t.lastCode('rev@example.com') })).body.code).toBe('INVALID_CODE');
    expect((await admin('GET', '/customers?q=rev@')).body.total).toBe(0);
  });

  it('a code never switches back on an account an admin revoked; it renews one whose access only ran out', async () => {
    const banned = (await admin('POST', '/customers', { email: 'sharer@example.com', plan: 'desktop_solo', seats: 1, days: 30 })).body.customer;
    const expired = (await admin('POST', '/customers', { email: 'lapsed@example.com', plan: 'desktop_solo', seats: 1, days: 1 })).body.customer;
    await admin('POST', `/accounts/${banned.id}/revoke`);
    expect((await admin('GET', `/customers/${banned.id}`)).body.account).toMatchObject({ revoked: true, revokedBy: OWNER, status: 'inactive' });
    t.advance(2 * DAY);
    const invite = await newInvite({ maxUses: 5 });

    await startWithCode('sharer@example.com', invite.code);
    const refused = await verifyWithCode('sharer@example.com', invite.code);
    expect(refused).toMatchObject({ status: 400, body: { code: 'INVITE_INVALID', reason: 'account_revoked', message: "This account can't use invite codes. Contact support." } });
    expect((await admin('GET', `/customers/${banned.id}`)).body.account).toMatchObject({ revoked: true, usable: false });
    expect((await admin('GET', '/invites')).body.items[0]).toMatchObject({ uses: 0, redemptions: [] });
    // Switching off through PATCH counts as a revoke too; restore clears it.
    const patched = (await admin('POST', '/customers', { email: 'patched@example.com', plan: 'web', seats: 1 })).body.customer;
    await admin('PATCH', `/customers/${patched.id}`, { status: 'inactive' });
    await startWithCode('patched@example.com', invite.code);
    expect((await verifyWithCode('patched@example.com', invite.code)).body.reason).toBe('account_revoked');
    await admin('POST', `/accounts/${banned.id}/restore`);
    expect((await admin('GET', `/customers/${banned.id}`)).body.account.revoked).toBe(false);

    await startWithCode('lapsed@example.com', invite.code);
    const renewed = await verifyWithCode('lapsed@example.com', invite.code);
    expect(renewed.status, JSON.stringify(renewed.body)).toBe(200);
    expect(renewed.body).toMatchObject({ account: { id: expired.id, usable: true }, invite: { applied: true, accessUntil: new Date(t.now() + 14 * DAY).toISOString() } });
    expect((await admin('GET', '/invites')).body.items[0].uses).toBe(1);
  });

  it('two people redeeming the last use at the same moment: exactly one wins', async () => {
    const invite = await newInvite({ maxUses: 1 });
    await startWithCode('one@example.com', invite.code, '198.51.100.1');
    await startWithCode('two@example.com', invite.code, '198.51.100.2');
    const results = await Promise.all([
      verifyWithCode('one@example.com', invite.code, '198.51.100.1'),
      verifyWithCode('two@example.com', invite.code, '198.51.100.2'),
    ]);
    const winners = results.filter((result) => result.status === 200);
    const losers = results.filter((result) => result.status !== 200);
    expect(winners).toHaveLength(1);
    expect(losers).toHaveLength(1);
    expect(losers[0].body).toMatchObject({ code: 'INVITE_INVALID', reason: 'used' });
    const row = (await admin('GET', '/invites')).body.items[0];
    expect(row).toMatchObject({ uses: 1, maxUses: 1, state: 'used' });
    expect(row.redemptions).toHaveLength(1);
    expect((await admin('GET', '/customers')).body.total).toBe(1);
    expect((await purchasesOf('&status=manual')).total).toBe(1);
  });
});

describe('settings for the admin console (web sign-up mode, welcome credits, what the page shows)', () => {
  it('GET /settings has everything the Settings page needs, and never a secret value', async () => {
    const secrets = { RESEND_API_KEY: 're_secret_vitest_value_123', MAIL_FROM: 'Manasites <login@manasites.com>', LEMONSQUEEZY_WEBHOOK_SECRET: 'ls_secret_vitest_value_456', CLOUD_PEPPER: 'pepper_secret_vitest_value_789' };
    const own = await startTestCloud({ ...ENV, ...secrets });
    try {
      const answer = await own.call('GET', '/v1/admin/settings', undefined, { Authorization: `Bearer ${ADMIN}` });
      expect(answer.status).toBe(200);
      expect(answer.body).toMatchObject({
        minAppVersion: '0.0.0', minAppVersionSource: 'env', creditMarkup: 3, creditMarkupSource: 'env',
        // CLOUD_WEB_SIGNUP=closed has always let invite codes in: it reads as "invite".
        webSignup: 'invite', webSignupSource: 'env', envWebSignup: 'invite', signupCreditsUsd: 0, signupCreditsSource: 'env',
        stripeStatus: { secretKey: 'test', webhookSecret: 'set', allowTestMode: true },
        mail: { from: 'Manasites <login@manasites.com>', sending: 'email' },
        timings: { heartbeatMinutes: 5, passMinutes: 15, seatReleaseMinutes: 15 },
        downloads: { windows: { url: null, version: null }, note: null },
      });
      expect(answer.body.catalog).toEqual(expect.arrayContaining([
        { key: 'agency-license', kind: 'license', plan: 'desktop_studio', seats: 3, days: 365, creditsUsd: null, priceId: 'price_AgencyLic' },
        { key: 'solo-monthly', kind: 'subscription', plan: 'desktop_solo', seats: 1, days: null, creditsUsd: null, priceId: 'price_SoloM' },
        { key: 'starter', kind: 'credits', plan: null, seats: null, days: null, creditsUsd: 100, priceId: 'price_Starter' },
      ]));
      const text = JSON.stringify(answer.body);
      for (const secret of [STRIPE_ENV.STRIPE_SECRET_KEY, STRIPE_ENV.STRIPE_WEBHOOK_SECRET, SERVICE, ADMIN, secrets.RESEND_API_KEY, secrets.LEMONSQUEEZY_WEBHOOK_SECRET, secrets.CLOUD_PEPPER]) {
        expect(text, secret).not.toContain(secret);
      }
      // No key: "missing" (and still no secret).
      const bare = await startTestCloud({});
      try {
        const empty = (await bare.call('GET', '/v1/admin/settings', undefined, { Authorization: `Bearer ${ADMIN}` })).body;
        expect(empty).toMatchObject({ webSignup: 'open', stripeStatus: { secretKey: 'missing', webhookSecret: 'missing' }, mail: { sending: 'console' }, catalog: [] });
      } finally { await bare.close(); }
    } finally { await own.close(); }
  });

  it('webSignup and signupCreditsUsd are checked, saved over the env values, audited with the admin, and null goes back to the env', async () => {
    for (const body of [{ webSignup: 'maybe' }, { webSignup: 1 }, { signupCreditsUsd: 101 }, { signupCreditsUsd: -1 }, { signupCreditsUsd: 'abc' }, { signupCreditsUsd: '' }, { signupCreditsUsd: true }, { webSignup: 'open', signupCreditsUsd: 500 }]) {
      expect((await admin('POST', '/settings', body)).status, JSON.stringify(body)).toBe(400);
    }
    // A refused request saves nothing, not even its valid half.
    expect((await admin('GET', '/settings')).body).toMatchObject({ webSignup: 'invite', webSignupSource: 'env', signupCreditsUsd: 0, signupCreditsSource: 'env' });
    const saved = await admin('POST', '/settings', { webSignup: 'open', signupCreditsUsd: 7.5 });
    expect(saved.body).toMatchObject({ webSignup: 'open', webSignupSource: 'admin', envWebSignup: 'invite', signupCreditsUsd: 7.5, signupCreditsSource: 'admin', envSignupCreditsUsd: 0 });
    const entry = (await auditAll()).find((row) => row.action === 'settings.updated');
    expect(entry?.detail).toMatchObject({ webSignup: 'open', signupCreditsUsd: 7.5, by: OWNER });
    // The override is used: a stranger now gets an account (sign-up open) with the welcome credits.
    await web('/auth/start', { email: 'newbie@example.com' });
    const verified = await web('/auth/verify', { email: 'newbie@example.com', code: t.lastCode('newbie@example.com') });
    expect(verified.status, JSON.stringify(verified.body)).toBe(200);
    expect(verified.body).toMatchObject({ account: { plan: 'web' }, credits: { balanceUsd: 7.5 } });
    // A string amount is fine; 0 is a real value (no welcome credits), not "unset".
    expect((await admin('POST', '/settings', { signupCreditsUsd: '0' })).body).toMatchObject({ signupCreditsUsd: 0, signupCreditsSource: 'admin' });
    const reset = await admin('POST', '/settings', { webSignup: null, signupCreditsUsd: null });
    expect(reset.body).toMatchObject({ webSignup: 'invite', webSignupSource: 'env', signupCreditsUsd: 0, signupCreditsSource: 'env' });
    expect((await auditAll()).find((row) => row.action === 'settings.updated')?.detail).toMatchObject({ webSignup: 'default', signupCreditsUsd: 'default', by: OWNER });
  });

  it('invite only: a new email needs a valid code; with one it gets an account and the welcome credits', async () => {
    await admin('POST', '/settings', { webSignup: 'invite', signupCreditsUsd: 3 });
    expect((await web('/auth/start', { email: 'stranger@example.com' })).status).toBe(200);
    expect(t.sent).toHaveLength(0);
    expect((await web('/auth/verify', { email: 'stranger@example.com', code: '123456' })).body.code).toBe('INVALID_CODE');
    const invite = await newInvite({ creditsUsd: 0, plan: 'web', seats: 1 });
    await startWithCode('invited@example.com', invite.code);
    const verified = await verifyWithCode('invited@example.com', invite.code);
    expect(verified.status, JSON.stringify(verified.body)).toBe(200);
    expect(verified.body).toMatchObject({ account: { email: 'invited@example.com', plan: 'web' }, credits: { balanceUsd: 3 }, invite: { applied: true } });
  });

  it('closed: no new web accounts, not even with a valid code; existing accounts still sign in', async () => {
    const invite = await newInvite();
    const member = await t.createAccount('member@example.com', { plan: 'web', seats: 1 });
    await admin('POST', '/settings', { webSignup: 'closed' });
    const refused = await web('/auth/start', { email: 'dana@example.com', inviteCode: invite.code });
    expect(refused).toMatchObject({ status: 400, body: { code: 'INVITE_INVALID', reason: 'signup_closed' } });
    // The same answer for a known email (it says nothing about who has an account).
    expect((await web('/auth/start', { email: 'member@example.com', inviteCode: invite.code })).body).toMatchObject({ code: 'INVITE_INVALID', reason: 'signup_closed' });
    expect(t.sent).toHaveLength(0);
    expect((await web('/auth/start', { email: 'dana@example.com' })).status).toBe(200);
    expect(t.sent).toHaveLength(0);
    await web('/auth/start', { email: 'member@example.com' });
    const signedIn = await web('/auth/verify', { email: 'member@example.com', code: t.lastCode('member@example.com') });
    expect(signedIn.body.account?.id).toBe(member.id);
    // Closed between start and verify: the code can't create the account (the email code is not spent).
    await admin('POST', '/settings', { webSignup: 'invite' });
    await startWithCode('late@example.com', invite.code);
    await admin('POST', '/settings', { webSignup: 'closed' });
    expect((await verifyWithCode('late@example.com', invite.code)).body).toMatchObject({ code: 'INVITE_INVALID', reason: 'signup_closed' });
    expect((await admin('GET', '/invites')).body.items[0]).toMatchObject({ uses: 0 });
  });
});

describe('invite codes: edit and delete', () => {
  it('edits the fields, keeps the code, validates, and writes an activity entry with the actor', async () => {
    const invite = await newInvite({ maxUses: 3 });
    const until = new Date(t.now() + 60 * DAY).toISOString();
    const edited = await admin('PATCH', `/invites/${invite.id}`, { label: 'Dana, Acme Inc', note: '', plan: 'web', seats: 2, days: 21, creditsUsd: 5, maxUses: 4, expiresAt: until });
    expect(edited.status, JSON.stringify(edited.body)).toBe(200);
    expect(edited.body.invite).toMatchObject({ code: invite.code, label: 'Dana, Acme Inc', note: null, plan: 'web', seats: 2, days: 21, creditsUsd: 5, maxUses: 4, expiresAt: until, state: 'open' });
    const entry = (await auditAll()).find((row) => row.action === 'invite.updated');
    expect(entry).toBeTruthy();
    expect(JSON.stringify(entry)).toContain(OWNER);
    expect(JSON.stringify(entry)).not.toContain(invite.code);
    for (const bad of [{ label: '' }, { plan: 'gold' }, { seats: 0 }, { days: 400 }, { creditsUsd: 501 }, { maxUses: 51 }, { expiresAt: 'soon' }, { active: 'yes' }]) {
      expect((await admin('PATCH', `/invites/${invite.id}`, bad)).status, JSON.stringify(bad)).toBe(400);
    }
    expect((await admin('PATCH', '/invites/inv_nope', { label: 'x' })).status).toBe(404);
  });

  it('max uses cannot go below the uses already made', async () => {
    const invite = await newInvite({ maxUses: 3 });
    for (const email of ['a@example.com', 'b@example.com']) {
      await startWithCode(email, invite.code);
      expect((await verifyWithCode(email, invite.code)).status).toBe(200);
    }
    const low = await admin('PATCH', `/invites/${invite.id}`, { maxUses: 1 });
    expect(low.status).toBe(400);
    expect((await admin('PATCH', `/invites/${invite.id}`, { maxUses: 2 })).body.invite).toMatchObject({ maxUses: 2, uses: 2, state: 'used' });
  });

  it('deletes an unused code; refuses (409) a used one; turn off and on again with active', async () => {
    const unused = await newInvite({ label: 'Nobody' });
    expect((await admin('DELETE', `/invites/${unused.id}`)).body).toEqual({ ok: true });
    expect((await admin('GET', '/invites?status=all')).body.items.find((row: Obj) => row.id === unused.id)).toBeUndefined();
    expect((await admin('DELETE', `/invites/${unused.id}`)).status).toBe(404);
    expect((await auditAll()).some((row) => row.action === 'invite.deleted')).toBe(true);

    const used = await newInvite({ maxUses: 2 });
    await startWithCode('used@example.com', used.code);
    expect((await verifyWithCode('used@example.com', used.code)).status).toBe(200);
    expect((await admin('DELETE', `/invites/${used.id}`)).status).toBe(409);
    const off = await admin('PATCH', `/invites/${used.id}`, { active: false });
    expect(off.body.invite).toMatchObject({ state: 'revoked', revokedBy: OWNER });
    expect(off.body.invite.redemptions).toHaveLength(1);
    const on = await admin('PATCH', `/invites/${used.id}`, { active: true });
    expect(on.body.invite).toMatchObject({ state: 'open', revokedAt: null, revokedBy: null });
  });

  it('a turned-off code cannot be redeemed', async () => {
    const invite = await newInvite({ maxUses: 2 });
    await admin('PATCH', `/invites/${invite.id}`, { active: false });
    const started = await web('/auth/start', { email: 'late@example.com', inviteCode: invite.code });
    expect(started).toMatchObject({ status: 400, body: { code: 'INVITE_INVALID', reason: 'revoked' } });
  });
});
