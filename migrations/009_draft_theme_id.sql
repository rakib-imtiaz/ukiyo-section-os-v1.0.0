-- SEC-07 (security plan, Group B, 2026-12-06): the build's draft theme, as the server confirmed it.
-- The server writes these two columns the first time it confirms the draft theme on the store
-- (server/factory/theme-sync.ts draftTheme). After that, every push and every publish uses this id.
-- A different id in the workspace file qa/state/theme.json stops the push. The shop is kept with the
-- id, because a download build that moves to another build store gets a new draft theme there.
-- Additive and nullable: builds from before have no value until their next confirmed theme.
ALTER TABLE factory_jobs ADD COLUMN IF NOT EXISTS draft_theme_id BIGINT;
ALTER TABLE factory_jobs ADD COLUMN IF NOT EXISTS draft_theme_shop TEXT;
