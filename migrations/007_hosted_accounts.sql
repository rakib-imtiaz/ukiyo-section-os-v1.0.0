-- 007: hosted mode (THEMEBOT_HOSTED=1) — every build and saved store belongs to one ThemeBot Cloud
-- account. NULL = a desktop/internal install's own rows (unchanged behaviour there).
--
-- Saved stores were unique per shop domain; in hosted mode two customers may each connect the same
-- store with their own keys, so the key becomes (account, shop domain). COALESCE keeps one row per
-- domain for the desktop's NULL account (Postgres treats NULLs as distinct in a plain unique index).
-- Idempotent: every migration file runs on every boot.
ALTER TABLE factory_jobs ADD COLUMN IF NOT EXISTS account_id TEXT;
CREATE INDEX IF NOT EXISTS idx_factory_jobs_account ON factory_jobs(account_id);

ALTER TABLE factory_stores ADD COLUMN IF NOT EXISTS account_id TEXT;
ALTER TABLE factory_stores DROP CONSTRAINT IF EXISTS factory_stores_shop_domain_key;
CREATE UNIQUE INDEX IF NOT EXISTS idx_factory_stores_account_shop ON factory_stores ((COALESCE(account_id, '')), shop_domain);
