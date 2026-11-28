-- Store connection optional (docs/STORE-OPTIONAL-PLAN.md, Phase 3).
-- delivery: 'store' = the build runs in the user's own connected store (as before);
--           'download' = web only: the build runs on a Manasites build store, the user downloads the
--           theme zip + setup pack, and the build store is reset for the next build.
ALTER TABLE factory_jobs ADD COLUMN IF NOT EXISTS delivery TEXT NOT NULL DEFAULT 'store';

-- The pool of Manasites-owned build stores (free Shopify dev stores). One build per store at a time:
-- a store's pages, menus and products are shared, so two builds would overwrite each other.
-- leased_job_id is UNIQUE, and a lease is taken with one UPDATE ... FOR UPDATE SKIP LOCKED, so two
-- builds (or two servers) can never get the same store. Secrets are ciphers (AES-256-GCM).
CREATE TABLE IF NOT EXISTS build_stores (
  id TEXT PRIMARY KEY,
  label TEXT NOT NULL,
  shop_domain TEXT NOT NULL UNIQUE,
  client_id TEXT NOT NULL,
  client_secret_cipher TEXT NOT NULL,
  storefront_password_cipher TEXT,
  enabled BOOLEAN NOT NULL DEFAULT TRUE,
  healthy BOOLEAN NOT NULL DEFAULT TRUE,
  health_note TEXT,
  leased_job_id TEXT UNIQUE,
  leased_at TIMESTAMPTZ,
  last_reset_at TIMESTAMPTZ,
  -- Lazy reset: a finished build's pages/products/theme stay until ANOTHER build needs the store, so
  -- a later check or fix of that build can reuse the same store with nothing to rebuild.
  last_job_id TEXT,
  dirty BOOLEAN NOT NULL DEFAULT FALSE,
  builds_count INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
