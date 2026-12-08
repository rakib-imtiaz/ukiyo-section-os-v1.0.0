# Manasites (formerly ThemeBot, then Vibeport) — working notes for Claude

The product turns AI-built ("vibe-coded") React sites into editable Shopify themes. WordPress and
Squarespace come later. Since 2026-11-26 the product is **Manasites** (manasites.com); it was **ThemeBot**, then
**Vibeport** (getvibeport.com). This folder is the desktop app, the web version (hosted mode), the
Cloud, the AI engine and the landing page. Branch: `desktop-electron`.

**Names in code (since 2026-11-29, finished 2026-12-06):** settings are `MANASITES_*` (the old
`THEMEBOT_*`/`VIBEPORT_*` names still work; read them only through `envAny` in `engine/src/env-names.ts`),
headers `X-Manasites-*` (the Cloud also accepts `X-ThemeBot-*`), browser storage keys `manasites-*` (old
keys move over on load). Since 2026-12-06 the stored and sent ids are new too, and the old values are
still read:
- Stripe `metadata.product = "manasites"` (old `"vibeport"` still counts as ours; any other mark is
  Manahouse's or foreign: `cloud/src/billing/stripe.ts`).
- Engine id `manasites`, log fields `manasites_*`, result block `manasites` (old `themebot` /
  `themebot_*`): read them only through `engine/src/engine-names.ts`.
- Extension port `manasites-connect` (old `vibeport-connect`: the extension answers both).
- Desktop `appId` `com.manasites.desktop`, data folder `Manasites` (the first start copies the old
  `ThemeBot` folder: `desktop/data-folder.ts`), Windows update feed `…/windows/` (`win/` is frozen for
  old apps: `docs/DESKTOP.md`, "App id change").
- Repo-run folders `~/.manasites`, `~/Manasites Builds`, `.manasites-thumbs` (old folders kept when present).

Kept on purpose: Lemon Squeezy variant slugs, the repo folder `themebot-desktop`, the watermark hash
domain `themebot-wm1` (changing it breaks tracing of prompts already sent), the getvibeport.com
addresses (domain still live; own TODO item), and the old server names until the server move.

**Server:** until the server move (`deploy/RENAME-SERVER.md`) it still uses the old layout
(`vibeport-app`, `themebot-cloud`, database `vibeport`); after it, `manasites-app`, `manasites-cloud`,
database `manasites`. The deploy scripts pick the layout with `SERVER_LAYOUT=old|new` (default `old`;
use `new` only after the move; see `deploy/README.md`).

## Shared checklist: TODO.md (always)

`TODO.md` in this folder is the one checklist the owner and Claude work from.

- **Start of a session:** read `TODO.md` before starting work, so you know what's open and who owns it.
- **When a task is finished:** tick it in `TODO.md` straight away, with the date (`- [x] … (YYYY-MM-DD)`),
  and move it to **Done** once the section gets long. Update **Last updated**.
- **When new work appears** (the owner asks for something, or a task turns up a follow-up): add it to
  the right section with an owner, **You** or **Claude**. Don't keep a separate list anywhere else.
- **"Where are we?" / status questions:** answer from `TODO.md` (done, in progress, next, waiting on
  the owner), then update it if anything changed.
- Don't tick something as done that wasn't verified (tests run, page checked, or deploy confirmed).

## Records

- `docs/PROJECT-LOG.md`: plain-language dated entries (newest first) for decisions, infrastructure,
  costs and deploys. Add one whenever any of these change.
- `docs/launch-setup/`: launch records (domain, DNS, email, server, deploys, cost tracking). Keep them
  current; the owner uses them for reports.
- `docs/HOSTED.md`: how the web version works; settings table.
- `docs/UI_CONTEXT.md`: every page and option of the web app, for redesigns.

## Hard rules

- **Deploys:** the landing page (`--site`) and the web app (`--app`) have the owner's standing permission (2026-11-27): deploy finished, tested changes without asking; back up the database (`pg_dump vibeport`; `pg_dump manasites` after the server move) before every web-app deploy. **Still ask** for the Cloud (`deploy/deploy.sh`), Caddy/server settings, database migrations, DNS and anything with real money. Build and test
  locally first. Deploy commands (from this folder):
  `HOST=179.197.243.215 SSH_KEY=~/.ssh/themebot_vps_ed25519 ./deploy/deploy.sh` (Cloud) and
  `… ./deploy/app/deploy-app.sh [--site|--app|--status|--logs]` (landing page / web app). Record each
  deploy in `docs/launch-setup/06-deploy.md` and the project log.
- **No secrets in the repo or the docs.** Server secrets: `/etc/themebot-cloud/cloud.env`,
  `/etc/vibeport-app/app.env` (after the server move: `/etc/manasites-cloud/cloud.env`, `/etc/manasites-app/app.env`). The owner's local copy of the AI key is in
  `%USERPROFILE%\.vibeport\secrets.env`, outside every project folder.
- **Every AI call must be visible on the Usage page.** App calls are logged automatically. If you call
  the AI by hand with the product's key (tests, checks), add an "internal" line to
  `/var/lib/vibeport-app/builds/.factory/ai-usage.jsonl` on the server (`/var/lib/manasites-app/…` after the server move) (format: see
  `docs/launch-setup/07-cost-tracking.md`).
- **No real paid builds and no real Shopify stores** without the owner's go-ahead. Never use the
  client stores in `shopify_works/_shopctl`. Test builds use a development store the owner provides.
- **Commits:** the owner runs `git commit` (Claude's commits are blocked). Remind them when a lot of
  work is uncommitted.
- Never work in the main `ukiyo-section-os-v1.0.0` folder; it is a different project.
- **UI wording:** say "AI engine", not "Claude". Keep copy truthful: no fake testimonials, stats or logos.
  Never say "your store is untouched"; say the current theme stays live until the owner publishes.

## Checks before saying "done"

- `npx tsc --noEmit` and `npx vitest run`: all must pass.
- UI changes: look at the page (local demo: `npm run hosted:dev`, sign in as `owner@manasites.test`;
  the code is in `.hosted-dev/dev.log`). After a deploy, check the live page in the owner's Chrome.
