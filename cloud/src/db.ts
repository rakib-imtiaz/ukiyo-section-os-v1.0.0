// Manasites Cloud storage: one SQLite file (node:sqlite, built into Node 24 — no native addon).
//
// Schema changes are append-only migrations tracked with PRAGMA user_version. Every timestamp is
// Unix milliseconds. Modules keep their own queries next to their routes and use `db.sql`
// directly; only the rows several modules share (accounts, devices, settings, audit) have helpers
// here. Tables for later phases (builds, recipe_versions, watermarks) exist already; migration 2
// gives builds their step history (build_steps), used by cloud/src/steps; migration 3 lets refresh
// tokens rotate (cloud/src/tokens.ts).
import { DatabaseSync } from 'node:sqlite';
import { newId } from './crypto';
import { emailKey } from './email-key';

export type AccountStatus = 'active' | 'inactive';

export interface AccountRow {
  id: string;
  email: string;
  plan: string;
  seats: number;
  status: AccountStatus;
  expires_at: number | null;
  source: string;
  ls_customer_id: string | null;
  ls_subscription_id: string | null;
  ls_order_id: string | null;
  ls_variant_id: string | null;
  ls_status: string | null;
  ls_updated_at: number | null;
  /** Stripe (src/billing, migration 6): the customer and subscription the account follows, or the
   *  checkout session of a one-time license; the price, Stripe's status and the paid-through date. */
  stripe_customer_id: string | null;
  stripe_subscription_id: string | null;
  stripe_session_id: string | null;
  stripe_price_id: string | null;
  stripe_status: string | null;
  stripe_period_end: number | null;
  /** Admin console (migration 7): who the customer is, and the team's comma-separated tags. */
  name: string | null;
  company: string | null;
  tags: string | null;
  /** Switched off by an admin on purpose (not just expired): set by revoke, cleared by restore. */
  revoked_at: number | null;
  revoked_by: string | null;
  created_at: number;
  updated_at: number;
}

export interface DeviceRow {
  id: string;
  account_id: string;
  fingerprint_hash: string;
  name: string;
  platform: string;
  app_version: string;
  created_at: number;
  /** Start of the device's current hold on a seat: when seats run short, the oldest holds win. */
  activated_at: number;
  /** Last sign-in or heartbeat. 0 = seat handed back (app closed) while staying signed in. */
  last_seen_at: number;
  /** Set when signed out (by the user or an admin) — the device must sign in again. */
  signed_out_at: number | null;
  passes_issued: number;
}

/**
 * One refresh token (only its hash is stored). Heartbeats from a current app rotate it (see
 * cloud/src/tokens.ts): the presented token is then superseded and points to its successor.
 */
export interface RefreshTokenRow {
  id: string;
  token_hash: string;
  account_id: string;
  device_id: string;
  created_at: number;
  /** Last time the token was presented (heartbeat, release). Null = never used yet. */
  last_used_at: number | null;
  revoked_at: number | null;
  /** The token that replaced this one at a heartbeat (null = still the current token). */
  successor_id: string | null;
  superseded_at: number | null;
  /** Peppered hash of the app's rotation key used when this token was rotated (identifies a retry). */
  rotation_key_hash: string | null;
  /** 'token_reuse' when revoked because a copy of the sign-in was caught (else null). */
  revoked_reason: string | null;
}

/** Days a rotated refresh token is kept after its successor was used (reuse detection looks there). */
export const SUPERSEDED_TOKEN_DAYS = 7;

/** A schema step: SQL, or a function for steps that must look before they change (idempotent). */
type Migration = string | ((sql: DatabaseSync) => void);

const MIGRATIONS: Migration[] = [
  `
  CREATE TABLE accounts (
    id TEXT PRIMARY KEY,
    email TEXT NOT NULL UNIQUE,
    plan TEXT NOT NULL DEFAULT 'standard',
    seats INTEGER NOT NULL DEFAULT 3 CHECK (seats >= 1),
    status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'inactive')),
    expires_at INTEGER,
    source TEXT NOT NULL DEFAULT 'admin',
    ls_customer_id TEXT,
    ls_subscription_id TEXT,
    ls_order_id TEXT,
    ls_variant_id TEXT,
    ls_status TEXT,
    ls_updated_at INTEGER,
    created_at INTEGER NOT NULL,
    updated_at INTEGER NOT NULL
  );
  CREATE INDEX accounts_ls_subscription ON accounts (ls_subscription_id);

  CREATE TABLE devices (
    id TEXT PRIMARY KEY,
    account_id TEXT NOT NULL REFERENCES accounts (id) ON DELETE CASCADE,
    fingerprint_hash TEXT NOT NULL,
    name TEXT NOT NULL,
    platform TEXT NOT NULL,
    app_version TEXT NOT NULL,
    created_at INTEGER NOT NULL,
    activated_at INTEGER NOT NULL,
    last_seen_at INTEGER NOT NULL,
    signed_out_at INTEGER,
    passes_issued INTEGER NOT NULL DEFAULT 0,
    UNIQUE (account_id, fingerprint_hash)
  );

  CREATE TABLE login_codes (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    email TEXT NOT NULL,
    code_hash TEXT NOT NULL,
    created_at INTEGER NOT NULL,
    expires_at INTEGER NOT NULL,
    attempts INTEGER NOT NULL DEFAULT 0,
    used_at INTEGER,
    ip TEXT
  );
  CREATE INDEX login_codes_email ON login_codes (email, created_at);

  CREATE TABLE refresh_tokens (
    id TEXT PRIMARY KEY,
    token_hash TEXT NOT NULL UNIQUE,
    account_id TEXT NOT NULL REFERENCES accounts (id) ON DELETE CASCADE,
    device_id TEXT NOT NULL REFERENCES devices (id) ON DELETE CASCADE,
    created_at INTEGER NOT NULL,
    last_used_at INTEGER,
    revoked_at INTEGER
  );
  CREATE INDEX refresh_tokens_device ON refresh_tokens (device_id);

  -- Minimal record of issued passes (kept 7 days): which device, which version, when.
  CREATE TABLE pass_log (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    account_id TEXT NOT NULL,
    device_id TEXT NOT NULL,
    app_version TEXT NOT NULL,
    issued_at INTEGER NOT NULL,
    expires_at INTEGER NOT NULL
  );
  CREATE INDEX pass_log_issued ON pass_log (issued_at);

  CREATE TABLE settings (
    key TEXT PRIMARY KEY,
    value TEXT NOT NULL,
    updated_at INTEGER NOT NULL
  );

  CREATE TABLE audit (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    at INTEGER NOT NULL,
    actor TEXT NOT NULL,
    action TEXT NOT NULL,
    account_id TEXT,
    detail TEXT
  );
  CREATE INDEX audit_account ON audit (account_id, at);

  -- Webhook deliveries already applied (idempotency: a redelivery is acknowledged, not re-applied).
  CREATE TABLE webhook_events (
    id TEXT PRIMARY KEY,
    source TEXT NOT NULL,
    event TEXT NOT NULL,
    received_at INTEGER NOT NULL
  );

  -- Reserved for later phases: builds run against the Cloud recipe, recipe versions, watermarks.
  CREATE TABLE builds (
    id TEXT PRIMARY KEY,
    account_id TEXT NOT NULL REFERENCES accounts (id) ON DELETE CASCADE,
    device_id TEXT,
    status TEXT NOT NULL,
    detail TEXT,
    created_at INTEGER NOT NULL,
    updated_at INTEGER NOT NULL
  );
  CREATE TABLE recipe_versions (
    id TEXT PRIMARY KEY,
    version TEXT NOT NULL UNIQUE,
    notes TEXT,
    created_at INTEGER NOT NULL
  );
  CREATE TABLE watermarks (
    id TEXT PRIMARY KEY,
    account_id TEXT NOT NULL REFERENCES accounts (id) ON DELETE CASCADE,
    build_id TEXT,
    mark TEXT NOT NULL UNIQUE,
    created_at INTEGER NOT NULL
  );
  `,
  // 2 — Phase 2 step engine (cloud/src/steps): a build carries its job details, its page plan and
  // the recipe version it runs; every step handed out (and how it ended) is a build_steps row.
  `
  ALTER TABLE builds ADD COLUMN recipe_version TEXT;
  ALTER TABLE builds ADD COLUMN meta TEXT;
  ALTER TABLE builds ADD COLUMN pages TEXT;
  ALTER TABLE builds ADD COLUMN steps_issued INTEGER NOT NULL DEFAULT 0;
  CREATE INDEX builds_account ON builds (account_id, created_at);

  CREATE TABLE build_steps (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    build_id TEXT NOT NULL REFERENCES builds (id) ON DELETE CASCADE,
    step_id TEXT NOT NULL,
    kind TEXT NOT NULL,
    attempt INTEGER NOT NULL,
    session TEXT,
    device_id TEXT,
    status TEXT NOT NULL,
    detail TEXT,
    issued_at INTEGER NOT NULL,
    finished_at INTEGER
  );
  CREATE INDEX build_steps_build ON build_steps (build_id, step_id, id);
  `,
  // 3 — refresh-token rotation (cloud/src/tokens.ts): a rotated token points to its successor and
  // keeps the hash of the rotation key the app sent, so a heartbeat whose answer was lost can fetch
  // the same successor again; revoked_reason says when tokens were revoked for reuse. Existing
  // tokens get NULLs (= current) and keep working; they start rotating at their first heartbeat
  // from an app that asks for it. Adds only what is missing.
  (sql) => {
    const columns = new Set((sql.prepare('PRAGMA table_info(refresh_tokens)').all() as Array<{ name: string }>).map((column) => column.name));
    for (const [name, type] of [['successor_id', 'TEXT'], ['superseded_at', 'INTEGER'], ['rotation_key_hash', 'TEXT'], ['revoked_reason', 'TEXT']] as const) {
      if (!columns.has(name)) sql.exec(`ALTER TABLE refresh_tokens ADD COLUMN ${name} ${type}`);
    }
    sql.exec('CREATE INDEX IF NOT EXISTS refresh_tokens_superseded ON refresh_tokens (superseded_at)');
  },
  // 4 — hosted mode (src/web.ts, src/credits.ts): browser sessions for the Manasites web app, and
  // a per-account credit balance. credit_ledger is append-only (balance = SUM), amounts are signed
  // micro-dollars; `ref` makes grants and purchases idempotent. credit_holds reserve a build run's
  // budget while it runs (available = balance − open holds) and are settled with what it cost.
  `
  CREATE TABLE IF NOT EXISTS web_sessions (
    id TEXT PRIMARY KEY,
    token_hash TEXT NOT NULL UNIQUE,
    account_id TEXT NOT NULL REFERENCES accounts (id) ON DELETE CASCADE,
    created_at INTEGER NOT NULL,
    expires_at INTEGER NOT NULL,
    last_seen_at INTEGER NOT NULL,
    revoked_at INTEGER,
    user_agent TEXT
  );
  CREATE INDEX IF NOT EXISTS web_sessions_account ON web_sessions (account_id);

  CREATE TABLE IF NOT EXISTS credit_ledger (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    account_id TEXT NOT NULL REFERENCES accounts (id) ON DELETE CASCADE,
    amount_micros INTEGER NOT NULL,
    kind TEXT NOT NULL,
    ref TEXT UNIQUE,
    note TEXT,
    created_at INTEGER NOT NULL
  );
  CREATE INDEX IF NOT EXISTS credit_ledger_account ON credit_ledger (account_id, id);

  CREATE TABLE IF NOT EXISTS credit_holds (
    account_id TEXT NOT NULL REFERENCES accounts (id) ON DELETE CASCADE,
    ref TEXT NOT NULL,
    amount_micros INTEGER NOT NULL,
    status TEXT NOT NULL CHECK (status IN ('open', 'settled', 'released', 'expired')),
    charged_micros INTEGER,
    note TEXT,
    created_at INTEGER NOT NULL,
    settled_at INTEGER,
    PRIMARY KEY (account_id, ref)
  );
  CREATE INDEX IF NOT EXISTS credit_holds_open ON credit_holds (status, created_at);
  `,
  // 5 — cost tracking (GET /v1/admin/usage): the real AI cost of each settled build run, kept next
  // to what it charged, so every run's margin can be reported.
  // Idempotent, like migration 3: a database that already has the column is left as it is.
  (sql) => {
    const columns = new Set((sql.prepare('PRAGMA table_info(credit_holds)').all() as Array<{ name: string }>).map((column) => column.name));
    if (!columns.has('engine_micros')) sql.exec('ALTER TABLE credit_holds ADD COLUMN engine_micros INTEGER');
    sql.exec('CREATE INDEX IF NOT EXISTS credit_holds_settled ON credit_holds (settled_at)');
  },
  // 6 — Stripe billing (src/billing): the Stripe ids an account follows, and one row per paid
  // Checkout Session that was applied (the webhook and the confirm route share it, so one session
  // never grants twice; refunds find their purchase by payment intent or subscription).
  // Idempotent, like migrations 3 and 5.
  (sql) => {
    const columns = new Set((sql.prepare('PRAGMA table_info(accounts)').all() as Array<{ name: string }>).map((column) => column.name));
    for (const [name, type] of [['stripe_customer_id', 'TEXT'], ['stripe_subscription_id', 'TEXT'], ['stripe_session_id', 'TEXT'], ['stripe_price_id', 'TEXT'], ['stripe_status', 'TEXT'], ['stripe_period_end', 'INTEGER']] as const) {
      if (!columns.has(name)) sql.exec(`ALTER TABLE accounts ADD COLUMN ${name} ${type}`);
    }
    sql.exec(`
      CREATE INDEX IF NOT EXISTS accounts_stripe_subscription ON accounts (stripe_subscription_id);
      CREATE INDEX IF NOT EXISTS accounts_stripe_customer ON accounts (stripe_customer_id);
      CREATE TABLE IF NOT EXISTS stripe_checkouts (
        session_id TEXT PRIMARY KEY,
        account_id TEXT NOT NULL REFERENCES accounts (id) ON DELETE CASCADE,
        catalog_key TEXT NOT NULL,
        price_id TEXT NOT NULL,
        kind TEXT NOT NULL CHECK (kind IN ('subscription', 'license', 'credits')),
        outcome TEXT NOT NULL,
        livemode INTEGER NOT NULL,
        customer_id TEXT,
        subscription_id TEXT,
        payment_intent_id TEXT,
        credits_micros INTEGER,
        days INTEGER,
        applied_at INTEGER NOT NULL,
        applied_by TEXT NOT NULL,
        reversed_at INTEGER,
        reversed_reason TEXT
      );
      CREATE INDEX IF NOT EXISTS stripe_checkouts_payment_intent ON stripe_checkouts (payment_intent_id);
      CREATE INDEX IF NOT EXISTS stripe_checkouts_subscription ON stripe_checkouts (subscription_id);
      CREATE INDEX IF NOT EXISTS stripe_checkouts_customer ON stripe_checkouts (customer_id);
    `);
  },
  // 7 — admin console (docs/ADMIN-CONSOLE.md): one row per money event (purchases; src/purchases.ts),
  // invite codes and who redeemed them (src/invites.ts), team notes on a customer, and the
  // customer's name, company and tags. Purchases are backfilled from stripe_checkouts; Stripe never
  // told us those amounts, so they stay NULL (unknown). Idempotent, like migrations 3, 5 and 6.
  (sql) => {
    const columns = new Set((sql.prepare('PRAGMA table_info(accounts)').all() as Array<{ name: string }>).map((column) => column.name));
    for (const name of ['name', 'company', 'tags', 'revoked_by']) if (!columns.has(name)) sql.exec(`ALTER TABLE accounts ADD COLUMN ${name} TEXT`);
    if (!columns.has('revoked_at')) sql.exec('ALTER TABLE accounts ADD COLUMN revoked_at INTEGER');
    sql.exec(`
      -- Switched off by an admin on purpose (revoke route, PATCH status=inactive): the latest
      -- account.revoked audit entry is newer than the latest account.restored one.
      UPDATE accounts SET revoked_at = (SELECT MAX(at) FROM audit WHERE audit.account_id = accounts.id AND action = 'account.revoked'), revoked_by = 'admin'
      WHERE revoked_at IS NULL AND status = 'inactive'
        AND COALESCE((SELECT MAX(id) FROM audit WHERE audit.account_id = accounts.id AND action = 'account.revoked'), 0)
          > COALESCE((SELECT MAX(id) FROM audit WHERE audit.account_id = accounts.id AND action = 'account.restored'), 0);

      CREATE INDEX IF NOT EXISTS accounts_created ON accounts (created_at);
      CREATE INDEX IF NOT EXISTS accounts_expires ON accounts (expires_at);
      CREATE INDEX IF NOT EXISTS audit_at ON audit (at);
      CREATE INDEX IF NOT EXISTS audit_action ON audit (action, at);

      CREATE TABLE IF NOT EXISTS purchases (
        id TEXT PRIMARY KEY,
        account_id TEXT NOT NULL REFERENCES accounts (id) ON DELETE CASCADE,
        at INTEGER NOT NULL,
        source TEXT NOT NULL CHECK (source IN ('stripe', 'lemonsqueezy', 'manual')),
        kind TEXT NOT NULL CHECK (kind IN ('new', 'renewal', 'license', 'credits', 'refund', 'dispute', 'manual', 'comp')),
        item TEXT,
        plan TEXT,
        seats INTEGER,
        amount_cents INTEGER,
        currency TEXT,
        method TEXT NOT NULL DEFAULT 'card' CHECK (method IN ('card', 'invoice', 'bank', 'cash', 'free', 'other')),
        status TEXT NOT NULL DEFAULT 'paid' CHECK (status IN ('paid', 'refunded', 'disputed', 'pending', 'failed')),
        livemode INTEGER NOT NULL DEFAULT 1,
        stripe_session_id TEXT,
        stripe_invoice_id TEXT,
        stripe_payment_intent_id TEXT,
        stripe_subscription_id TEXT,
        stripe_customer_id TEXT,
        ref TEXT NOT NULL UNIQUE,
        note TEXT,
        by TEXT
      );
      CREATE INDEX IF NOT EXISTS purchases_at ON purchases (at);
      CREATE INDEX IF NOT EXISTS purchases_account ON purchases (account_id, at);
      CREATE INDEX IF NOT EXISTS purchases_kind ON purchases (kind, at);
      CREATE INDEX IF NOT EXISTS purchases_payment_intent ON purchases (stripe_payment_intent_id);
      CREATE INDEX IF NOT EXISTS purchases_invoice ON purchases (stripe_invoice_id);
      CREATE INDEX IF NOT EXISTS purchases_subscription ON purchases (stripe_subscription_id);

      CREATE TABLE IF NOT EXISTS invite_codes (
        id TEXT PRIMARY KEY,
        code TEXT NOT NULL UNIQUE,
        label TEXT NOT NULL,
        note TEXT,
        plan TEXT NOT NULL,
        seats INTEGER NOT NULL CHECK (seats >= 1),
        days INTEGER NOT NULL CHECK (days BETWEEN 1 AND 365),
        credits_usd REAL NOT NULL DEFAULT 0 CHECK (credits_usd BETWEEN 0 AND 500),
        max_uses INTEGER NOT NULL CHECK (max_uses BETWEEN 1 AND 50),
        uses INTEGER NOT NULL DEFAULT 0,
        expires_at INTEGER NOT NULL,
        created_by TEXT NOT NULL,
        created_at INTEGER NOT NULL,
        revoked_at INTEGER,
        revoked_by TEXT,
        CHECK (uses <= max_uses)
      );
      CREATE INDEX IF NOT EXISTS invite_codes_created ON invite_codes (created_at);

      CREATE TABLE IF NOT EXISTS invite_redemptions (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        code_id TEXT NOT NULL REFERENCES invite_codes (id) ON DELETE CASCADE,
        account_id TEXT NOT NULL REFERENCES accounts (id) ON DELETE CASCADE,
        email TEXT NOT NULL,
        at INTEGER NOT NULL,
        UNIQUE (code_id, account_id)
      );
      CREATE INDEX IF NOT EXISTS invite_redemptions_account ON invite_redemptions (account_id, at);
      CREATE INDEX IF NOT EXISTS invite_redemptions_at ON invite_redemptions (at);

      CREATE TABLE IF NOT EXISTS account_notes (
        id TEXT PRIMARY KEY,
        account_id TEXT NOT NULL REFERENCES accounts (id) ON DELETE CASCADE,
        body TEXT NOT NULL,
        by TEXT NOT NULL,
        at INTEGER NOT NULL
      );
      CREATE INDEX IF NOT EXISTS account_notes_account ON account_notes (account_id, at);

      INSERT OR IGNORE INTO purchases (id, account_id, at, source, kind, item, plan, seats, amount_cents, currency, method, status, livemode,
        stripe_session_id, stripe_payment_intent_id, stripe_subscription_id, stripe_customer_id, ref, note, by)
      SELECT 'pur_' || lower(hex(randomblob(12))), c.account_id, c.applied_at, 'stripe',
        CASE c.kind WHEN 'subscription' THEN 'new' WHEN 'license' THEN 'license' ELSE 'credits' END,
        c.catalog_key, NULL, NULL, NULL, NULL, 'card',
        CASE c.reversed_reason WHEN 'refunded' THEN 'refunded' WHEN 'disputed' THEN 'disputed' ELSE 'paid' END,
        c.livemode, c.session_id, c.payment_intent_id, c.subscription_id, c.customer_id,
        'stripe-session:' || c.session_id, 'from before purchase amounts were recorded', 'stripe'
      FROM stripe_checkouts c;
    `);
  },
  // 8 — welcome credits once per person (src/signup.ts): one row per email key (src/email-key.ts)
  // that has had them. No foreign key: the row outlives its account, so deleting an account and
  // signing up again with the same address (or a Gmail dot/plus variant) gets nothing new.
  // Accounts that already had welcome credits are written in.
  (sql) => {
    sql.exec(`
      CREATE TABLE IF NOT EXISTS signup_grants (
        email_key TEXT PRIMARY KEY,
        account_id TEXT NOT NULL,
        at INTEGER NOT NULL
      );
    `);
    const rows = sql.prepare("SELECT a.id, a.email, MIN(l.created_at) AS at FROM credit_ledger l JOIN accounts a ON a.id = l.account_id WHERE l.kind = 'signup' GROUP BY a.id").all() as Array<{ id: string; email: string; at: number }>;
    const insert = sql.prepare('INSERT OR IGNORE INTO signup_grants (email_key, account_id, at) VALUES (?, ?, ?)');
    for (const row of rows) insert.run(emailKey(row.email), row.id, row.at);
  },
  // 9 — "Keep me signed in on this device" (src/web.ts): remember = 1 marks a long web session that
  // is renewed while it is used (sliding renewal, at most once a day: renewed_at). Old sessions
  // stay 0 (their fixed 30 days). Additive and idempotent.
  (sql) => {
    const columns = new Set((sql.prepare('PRAGMA table_info(web_sessions)').all() as Array<{ name: string }>).map((column) => column.name));
    if (!columns.has('remember')) sql.exec('ALTER TABLE web_sessions ADD COLUMN remember INTEGER NOT NULL DEFAULT 0');
    if (!columns.has('renewed_at')) sql.exec('ALTER TABLE web_sessions ADD COLUMN renewed_at INTEGER');
  },
  // 10 — Stripe test pilot and auto-recharge (docs/launch-setup/11-stripe-test-pilot.md):
  // credit_ledger.test = 1 marks credits from a test-mode payment (and their reversals), so the
  // credit history and the Admin console say "test", the per-account test limit (D1) can count them
  // and the go-live clean-up (D3) can remove them. Rows of test sessions already applied are marked.
  // auto_recharge: one row per account (on/off, low mark, refill target, the saved card and the
  // consent record); auto_recharge_attempts: one row per off-session payment (billing/auto-recharge.ts).
  // Additive and idempotent.
  (sql) => {
    const columns = new Set((sql.prepare('PRAGMA table_info(credit_ledger)').all() as Array<{ name: string }>).map((column) => column.name));
    if (!columns.has('test')) sql.exec('ALTER TABLE credit_ledger ADD COLUMN test INTEGER NOT NULL DEFAULT 0');
    sql.exec(`
      UPDATE credit_ledger SET test = 1 WHERE test = 0 AND (
        ref IN (SELECT 'stripe-session:' || session_id FROM stripe_checkouts WHERE livemode = 0)
        OR ref LIKE 'stripe-reversal:cs\\_test\\_%' ESCAPE '\\'
        OR ref LIKE 'stripe-reinstate:cs\\_test\\_%' ESCAPE '\\'
      );
      CREATE TABLE IF NOT EXISTS auto_recharge (
        account_id TEXT PRIMARY KEY REFERENCES accounts (id) ON DELETE CASCADE,
        enabled INTEGER NOT NULL DEFAULT 0,
        low_usd INTEGER NOT NULL,
        target_usd INTEGER NOT NULL,
        payment_method_id TEXT,
        card_brand TEXT,
        card_last4 TEXT,
        card_country TEXT,
        livemode INTEGER NOT NULL DEFAULT 0,
        consent_version TEXT,
        consent_at INTEGER,
        off_reason TEXT,
        updated_at INTEGER NOT NULL
      );
      CREATE TABLE IF NOT EXISTS auto_recharge_attempts (
        id TEXT PRIMARY KEY,
        account_id TEXT NOT NULL REFERENCES accounts (id) ON DELETE CASCADE,
        amount_cents INTEGER NOT NULL,
        status TEXT NOT NULL CHECK (status IN ('pending', 'succeeded', 'failed')),
        payment_intent_id TEXT,
        error TEXT,
        livemode INTEGER NOT NULL DEFAULT 0,
        created_at INTEGER NOT NULL,
        finished_at INTEGER
      );
      CREATE INDEX IF NOT EXISTS auto_recharge_attempts_account ON auto_recharge_attempts (account_id, created_at);
      CREATE INDEX IF NOT EXISTS auto_recharge_attempts_intent ON auto_recharge_attempts (payment_intent_id);
    `);
  },
  // 11 — one running build per store (decision D2, 2026-12-14; cloud/src/steps/store.ts storeHolder):
  // newer apps stamp alive_at while their build runs (a heartbeat every 2 minutes). NULL = an older
  // app that sends no heartbeat. Idempotent, like migrations 3, 5 and 6.
  (sql) => {
    const columns = new Set((sql.prepare('PRAGMA table_info(builds)').all() as Array<{ name: string }>).map((column) => column.name));
    if (!columns.has('alive_at')) sql.exec('ALTER TABLE builds ADD COLUMN alive_at INTEGER');
    sql.exec('CREATE INDEX IF NOT EXISTS builds_account_status ON builds (account_id, status)');
  },
];

/** Columns an account update may touch (everything else is fixed or managed here). */
const ACCOUNT_FIELDS = ['plan', 'seats', 'status', 'expires_at', 'source', 'ls_customer_id', 'ls_subscription_id', 'ls_order_id', 'ls_variant_id', 'ls_status', 'ls_updated_at',
  'stripe_customer_id', 'stripe_subscription_id', 'stripe_session_id', 'stripe_price_id', 'stripe_status', 'stripe_period_end', 'name', 'company', 'tags', 'revoked_at', 'revoked_by'] as const;
export type AccountPatch = Partial<Pick<AccountRow, typeof ACCOUNT_FIELDS[number]>>;

export class CloudDb {
  readonly sql: DatabaseSync;

  constructor(file: string) {
    this.sql = new DatabaseSync(file);
    this.sql.exec('PRAGMA foreign_keys = ON; PRAGMA busy_timeout = 5000;');
    if (file !== ':memory:') this.sql.exec('PRAGMA journal_mode = WAL;');
    this.migrate();
  }

  private migrate() {
    const current = Number((this.sql.prepare('PRAGMA user_version').get() as { user_version: number }).user_version);
    for (let version = current; version < MIGRATIONS.length; version += 1) {
      this.transaction(() => {
        const step = MIGRATIONS[version];
        if (typeof step === 'string') this.sql.exec(step); else step(this.sql);
        this.sql.exec(`PRAGMA user_version = ${version + 1}`);
      });
    }
  }

  /** Runs fn atomically (BEGIN IMMEDIATE: one writer at a time). Not re-entrant. */
  transaction<T>(fn: () => T): T {
    this.sql.exec('BEGIN IMMEDIATE');
    try {
      const result = fn();
      this.sql.exec('COMMIT');
      return result;
    } catch (error) {
      this.sql.exec('ROLLBACK');
      throw error;
    }
  }

  close() { if (this.sql.isOpen) this.sql.close(); }

  // ---- accounts -------------------------------------------------------------------------------
  accountById(id: string): AccountRow | null {
    return (this.sql.prepare('SELECT * FROM accounts WHERE id = ?').get(id) as AccountRow | undefined) ?? null;
  }

  accountByEmail(email: string): AccountRow | null {
    return (this.sql.prepare('SELECT * FROM accounts WHERE email = ?').get(email.trim().toLowerCase()) as AccountRow | undefined) ?? null;
  }

  accountBySubscription(subscriptionId: string): AccountRow | null {
    return (this.sql.prepare('SELECT * FROM accounts WHERE ls_subscription_id = ?').get(subscriptionId) as AccountRow | undefined) ?? null;
  }

  listAccounts(): AccountRow[] {
    return this.sql.prepare('SELECT * FROM accounts ORDER BY created_at DESC').all() as unknown as AccountRow[];
  }

  createAccount(email: string, fields: AccountPatch, now: number): AccountRow {
    const id = newId('acc');
    this.sql.prepare('INSERT INTO accounts (id, email, created_at, updated_at) VALUES (?, ?, ?, ?)').run(id, email.trim().toLowerCase(), now, now);
    return this.updateAccount(id, fields, now);
  }

  updateAccount(id: string, patch: AccountPatch, now: number): AccountRow {
    const entries = Object.entries(patch).filter(([key, value]) => (ACCOUNT_FIELDS as readonly string[]).includes(key) && value !== undefined);
    if (entries.length) {
      const assignments = entries.map(([key]) => `${key} = ?`).join(', ');
      this.sql.prepare(`UPDATE accounts SET ${assignments}, updated_at = ? WHERE id = ?`).run(...entries.map(([, value]) => value as string | number | null), now, id);
    }
    const row = this.accountById(id);
    if (!row) throw new Error(`Account ${id} not found.`);
    return row;
  }

  // ---- devices --------------------------------------------------------------------------------
  deviceById(id: string): DeviceRow | null {
    return (this.sql.prepare('SELECT * FROM devices WHERE id = ?').get(id) as DeviceRow | undefined) ?? null;
  }

  devicesForAccount(accountId: string): DeviceRow[] {
    return this.sql.prepare('SELECT * FROM devices WHERE account_id = ? ORDER BY created_at').all(accountId) as unknown as DeviceRow[];
  }

  // ---- settings -------------------------------------------------------------------------------
  getSetting(key: string): string | null {
    return (this.sql.prepare('SELECT value FROM settings WHERE key = ?').get(key) as { value: string } | undefined)?.value ?? null;
  }

  setSetting(key: string, value: string, now: number) {
    this.sql.prepare('INSERT INTO settings (key, value, updated_at) VALUES (?, ?, ?) ON CONFLICT (key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at').run(key, value, now);
  }

  // ---- audit ----------------------------------------------------------------------------------
  /** Who did what. Never put codes, tokens or passes in `detail`. */
  audit(now: number, actor: string, action: string, accountId: string | null, detail: Record<string, unknown> = {}) {
    this.sql.prepare('INSERT INTO audit (at, actor, action, account_id, detail) VALUES (?, ?, ?, ?, ?)').run(now, actor, action, accountId, JSON.stringify(detail));
  }

  /**
   * Housekeeping: old login codes, pass log rows, dead refresh tokens and audit entries.
   * Rotated (superseded) tokens go after SUPERSEDED_TOKEN_DAYS once their successor has been used —
   * one row per heartbeat, like the pass log. A superseded token whose successor was never used is
   * that computer's way back in (its answer was lost), so it stays as long as a current token does.
   */
  prune(now: number) {
    const day = 24 * 60 * 60 * 1000;
    this.sql.prepare('DELETE FROM login_codes WHERE created_at < ?').run(now - day);
    this.sql.prepare('DELETE FROM pass_log WHERE issued_at < ?').run(now - 7 * day);
    this.sql.prepare('DELETE FROM refresh_tokens WHERE revoked_at IS NOT NULL AND revoked_at < ?').run(now - 90 * day);
    this.sql.prepare(`DELETE FROM refresh_tokens WHERE revoked_at IS NULL AND superseded_at IS NOT NULL AND superseded_at < ?
      AND NOT EXISTS (SELECT 1 FROM refresh_tokens AS next WHERE next.id = refresh_tokens.successor_id AND next.last_used_at IS NULL AND next.superseded_at IS NULL AND next.revoked_at IS NULL)`)
      .run(now - SUPERSEDED_TOKEN_DAYS * day);
    this.sql.prepare('DELETE FROM webhook_events WHERE received_at < ?').run(now - 90 * day);
    // Web sessions: expired or signed out for a month. Holds a build never settled stop counting
    // after HOLD_TTL (credits.ts) and are marked expired here (kept as a record).
    this.sql.prepare('DELETE FROM web_sessions WHERE expires_at < ? OR (revoked_at IS NOT NULL AND revoked_at < ?)').run(now - 30 * day, now - 30 * day);
    this.sql.prepare("UPDATE credit_holds SET status = 'expired', settled_at = ? WHERE status = 'open' AND created_at < ?").run(now, now - 2 * day);
    this.sql.prepare('DELETE FROM audit WHERE at < ?').run(now - 365 * day);
  }
}
