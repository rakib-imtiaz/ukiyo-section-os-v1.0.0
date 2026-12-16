# 06 — The deploy (2026-10-16)

The owner said **"deploy"** on 2026-10-16. What went live and how it was done:

| Step | Command (run from the `themebot-desktop` folder on the PC) | Result |
|---|---|---|
| 1. Server setup for the web app | `HOST=179.197.243.215 SSH_KEY=~/.ssh/themebot_vps_ed25519 ./deploy/app/deploy-app.sh --setup` | PostgreSQL 16, user `vibeport-app`, app settings with fresh secrets, Caddy sites for the 3 addresses, Cloud moved to api.getvibeport.com |
| 2. Email settings for the Cloud | set `RESEND_API_KEY` and `MAIL_FROM` in `/etc/themebot-cloud/cloud.env` | done (values not shown here) |
| 3. Cloud | `HOST=179.197.243.215 SSH_KEY=~/.ssh/themebot_vps_ed25519 ./deploy/deploy.sh` | release `20261015-184335-6968beaf6351` live; smoke test passed (14 checks) |
| 4. Landing page + web app | `HOST=179.197.243.215 SSH_KEY=~/.ssh/themebot_vps_ed25519 ./deploy/app/deploy-app.sh` | landing `20261015-184359-6968bea`, web app `20261015-184359-6968bea` live |

(Release names use server time, so they show 2026-10-15 UTC evening; it was 2026-10-16 in Bangladesh.)

## Checks after the deploy

| Address | Answer |
|---|---|
| https://getvibeport.com | 200, Vibeport landing page; all images present |
| https://www.getvibeport.com | 301 → https://getvibeport.com |
| https://app.getvibeport.com | 200, sign-in page ("Email me a code") |
| https://api.getvibeport.com/v1/health | 200 `{"ok":true}` |
| HTTPS certificates | Valid (Let's Encrypt, renewed automatically by Caddy) |
| Services | `vibeport-app`, `themebot-cloud`, `caddy`, `postgresql` all active |
| Database | 11 tables created by the app's migrations |
| Server memory after deploy | ~730 MB used of 7.8 GB |

## Update 2026-10-20: cost tracking + Usage page (owner said "deploy")

| Step | Result |
|---|---|
| Cloud: `./deploy/deploy.sh` | First try stopped safely: the pre-deploy backup's cleanup failed when started from `/root` (the backup user can't enter it). Fixed `deploy/backup.sh` (start from `/`), installed the fix on the server and checked a backup from `/root`. Second try: release `20261019-191121-6968beaf6351` live, database upgraded (schema 5: AI cost per build run), backed up just before |
| Owner + limits in `/etc/vibeport-app/app.env` | `THEMEBOT_ADMIN_EMAILS=m.noman2112@gmail.com`, limits $20/day, $100/month |
| Manual call recorded | The 2026-10-20 key test was added to the usage log as an internal call |
| Web app: `./deploy/app/deploy-app.sh --app` | Release `20261019-191149-6968bea` live |
| Checks | All 4 services active; the Usage route answers 401 to anyone not signed in; the Cloud usage report answers; the live Usage page opens in the owner's Chrome with the limits and the internal test call |

## Update 2026-11-19: new pricing on the landing page (owner asked to host it on Hostinger)

| Step | Result |
|---|---|
| What changed | `site/` only. The pricing section has two groups:<br>• **Vibeport Desktop:** 7-day free trial, Solo $79/month ($63 yearly), Studio $199/month for 3 computers ($159 yearly), all marked "Coming soon".<br>• **Web credits:** Starter $99 / Growth $299 / Agency $899, with a per-build cost guide by site size.<br>Also a new FAQ ("Desktop or web") and the phone bar now says "Credits from $99". |
| Landing page: `./deploy/app/deploy-app.sh --site` | Release `20261119-101735-6968bea` live; `https://getvibeport.com/` → 200 |
| Checks | Headless Chrome before the deploy: desktop and phone, light and dark, no sideways scroll. Owner's Chrome after: the live page shows the six plans with the right prices, and the web buttons go to app.getvibeport.com |
| Not changed | The web app and the Cloud. The app still charges AI cost × 2 with a $10 default budget per build. The ×3 markup and the higher default budget need an app change and a deploy (see TODO) |

## Update 2026-11-19: desktop entitlement on the Cloud (owner said "deploy")

| Step | Result |
|---|---|
| What changed | A `web` plan can no longer sign in to the desktop app, get passes from the heartbeat, or call the recipe/check routes (`DESKTOP_NOT_INCLUDED`). Other plans are unchanged. The admin view shows `desktop`. The release also carries the 2026-10-22 Cloud wording (Vibeport name in emails and messages) |
| Cloud: `./deploy/deploy.sh` | Build + local smoke test passed; database backed up (`cloud-20261119T105539Z-pre-deploy-…sqlite.gz`); release `20261119-105532-6968beaf6351` live (was `20261019-191121-6968beaf6351`); healthy |
| Owner account | Was the only account, plan `web`. Moved to `desktop_studio` with 3 seats through the admin API, so the desktop app keeps working for the owner. Credits unchanged ($20 free) |
| Checks | getvibeport.com, app.getvibeport.com and api.getvibeport.com/v1/health all 200; `themebot-cloud`, `caddy`, `postgresql` active |
| Not changed | The web app (still release `20261019-191149`), so the 2026-10-22 polish and the cheaper model mix are still not live there |

## Update 2026-11-26: manasites.com live + new landing page (owner said "deploy")

| Step | Result |
|---|---|
| Backup | `/root/caddy-backups/caddy-20261126-074848.tgz` (all of `/etc/caddy`) and `vibeport.caddy.before-redirect` |
| Caddy: new names | `deploy/app/manasites.caddy` → `/etc/caddy/sites/manasites.caddy`: `manasites.com` (landing page), `www` (301 → manasites.com), `app` (web app, 8797), `api` (Cloud, 8800, same rules as api.getvibeport.com). Validated, reloaded; certificates issued in ~5 s |
| Landing page | `DOMAIN=manasites.com ./deploy/app/deploy-app.sh --site` → release `20261126-074947-6968bea` (Manasites "Matchmark" page; links to app./api.manasites.com; `site/v2` draft left out). Prices = the proposals in `pricing-config`, not approved yet |
| Old name | `getvibeport.com` and `www` → **302** to `https://manasites.com{uri}` (temporary until the name is settled). `app.getvibeport.com` and `api.getvibeport.com` unchanged (installed desktop apps and open sessions use them) |
| Checks | manasites.com 200 (title, fonts, links, no console errors in Chrome); www 301; app.manasites.com 200 (sign-in); api.manasites.com/v1/health 200; getvibeport.com 302; app./api.getvibeport.com 200; Manahouse sites unaffected |
| Not changed | The web app (still the old ThemeBot look and name; the Matchmark restyle is local only), the Cloud, sign-in emails (still "Vibeport", from getvibeport.com), Stripe (not live: `/v1/billing/catalog` 404, so checkout buttons show "Coming soon") |
| Undo | Restore the tgz above into `/etc/caddy` and `systemctl reload caddy`; landing page: point `/opt/vibeport-site/current` at `releases/20261119-101735-6968bea` |

## Update 2026-11-26 (later): two landing page deploys (owner said "deploy" each time)

| Step | Result |
|---|---|
| Guarantee fix | The live page showed the unbuilt "Free re-run or no charge" promise (`pricing-config` had `"show": true`). Set to false; release `20261126-101521-6968bea`; checked live: not visible |
| New design, first part | Owner: "deploy". A frozen copy of `site-next/` (new dark hero with the 3D scene, the zoom-in scroll story, the new nav) in `_qa/deploy-snapshot/`, with the floating capsule and the scroll number switched off (owner rejected both). Old lower sections still below. `SITE_DIR=_qa/deploy-snapshot ./deploy/app/deploy-app.sh --site` → release `20261126-102112-6968bea` |
| Checks | manasites.com 200; promise not visible; no sideways scroll at 1440/390; loads in Chrome. Only console message: the checkout price request to api.manasites.com (Stripe not live, the Cloud's 404 has no CORS header); the page shows "Coming soon" as planned |
| Backup | Previous page in `_backups/2026-11-26_site-matchmark-v1/`; the server keeps the last 3 releases |
| Full new design | Owner: "fix and deploy". `site-next/` finished (8 dark sections, 1,378 → 558 words live, 21 → 11 phone screens, slim sticky bar, looping final mark; desktop bar button always visible). `SITE_DIR=site-next ./deploy/app/deploy-app.sh --site` → release `20261126-103116-6968bea`. Checked live: promise not visible, no sideways scroll at 1440/390, only the Stripe price request in the console |
| Folders | `site-next/` is now `site/`; the old `site/` (with the `v2` draft) moved to `_backups/2026-11-26_site-matchmark-v1-final/` |
| New logo | Owner: "go with B and deploy". Bold M with a yellow "match point" in the V tip (`#4055E8` on light, `#5B6EFF` on dark). New `favicon.ico` (16/32/48), `apple-touch-icon.png`, `icon-192/512.png`, `site.webmanifest`; navbar, footer and the final section's loop use it. Also: dark text on the yellow difference badges (was about 1:1). Release `20261126-104958-6968bea`; all icon files answer 200; no page errors at 1440/390 |

## Update 2026-11-27: pricing wording + new final logo loop (owner said "deploy")

| Step | Result |
|---|---|
| What changed | `site/` only. Desktop plans by **users** ("1 user / 3 users / 10 users", "One user = one computer signed in at a time"), no site count. Web card: **"Coming soon"**, sizes without prices, no button into the app (prices wait for measured AI costs). Thanks page says users. Final section: new 8 s "Measure → Rebuild → Match" instrument loop (old falling/squashing point removed) |
| Before | Headless Chrome at 1440 and 390: no page errors, no sideways scroll; pricing JSON valid; guarantee still hidden |
| Landing page | `DOMAIN=manasites.com ./deploy/app/deploy-app.sh --site` → release `20261127-064224-6968bea`; `https://manasites.com/` → 200 |
| Checks | Live `next.css` = local; old squash keyframes gone; no page errors at 1440/390 (headless); owner's Chrome with a fresh load: web card "Coming soon", desktop "1 user / 3 users / 10 users", final loop running, guarantee hidden |
| Found | Returning visitors can see the old page for hours: the page and `next.css` have no Cache-Control (browser guesses), `main.js` has 1 hour. Fix prepared in `deploy/app/manasites.caddy` (`no-cache` for everything except images and fonts); not applied, waits for the owner's OK |
| Undo | Point `/opt/vibeport-site/current` at the previous release (the server keeps 3) |
| Broken mix found | The owner saw the new page with yesterday's `next.css` (black M, unstyled "MeasureRebuildMatch" label): the browser kept the old stylesheet |
| Fix (owner said "deploy" again) | Version tags: the pages link `file?v=dev`; `deploy-app.sh --site` now packs a copy with `?v=<release stamp>` in every `.html` and `.js` (and stops if a `?v=dev` is left). `next.js` passes its tag to the scene modules; `story3d.js` imports `scene3d.js?v=…`, so one copy loads. Release `20261127-064751-6968bea` |
| Checks | All CSS/JS and scene modules load with the release tag; no page errors at 1440/390; owner's Chrome after a hard refresh: new logo loop styled, web "Coming soon", old ruler gone. A browser that still holds yesterday's page shows that whole old page (not a mix) until its copy expires, at most a few hours. The Caddy `no-cache` fix (prepared) would end that too; not applied, waits for the owner's OK |

## Update 2026-11-27 (later): new logo "manasites." (owner: "go with circle point and update and deploy")

| Step | Result |
|---|---|
| What changed | Logo option 03: the word "manasites." with a round yellow point (ink on light pages); the "m." icon only where the word doesn't fit (under 360 px) and as the tab/app icon. Final section loop redrawn around the "m." (trace, scan, brackets close on the point). New favicon.ico, favicon.svg, apple-touch-icon, icon-192/512, mark SVGs (`_qa/logo-03/make-assets.mjs`) |
| Landing page | Release `20261127-080553-977e0d9`; favicon, SVG icon, Apple icon and 512 icon answer 200 |
| Checks | Local and live, headless Chrome at 1440 and 390: no page errors, no sideways scroll; navbar, footer, thanks header and 5 loop frames checked by eye |

## Update 2026-11-27 (evening): logo polish + smooth scrolling (owner said "deploy")

| Step | Result |
|---|---|
| What changed | More space before the logo point; load animation (wipe, measuring hairline, point lands with one pulse; ring on hover); navbar scroll ruler and the final logo's corner marks removed; eased in-page scrolling (0.45–1.1 s, instant with reduced motion); FAQ and Compare plans open/close smoothly |
| Landing page | Release `20261127-082838-21f299f` |
| Checks | Live, headless Chrome at 1440/390: no page errors, no sideways scroll; a Pricing link lands exactly on the section (desktop and the phone menu); accordions ease open |

## Update 2026-11-27 (evening, 2): roomier tab icon (owner said "deploy")

| Step | Result |
|---|---|
| What changed | The "m." sits with real margins in its tile (app icons 44 of 64, tab icons 48); icon links carry the release tag, so browsers fetch the new icon |
| Landing page | Release `20261127-085006-21f299f`; favicon.ico, favicon.svg, apple-touch-icon answer 200; no page errors at 1440/390 |

## Update 2026-11-27 (evening, 3): web app with the Manasites look (owner said "deploy", and gave standing permission for site + web app)

| Step | Result |
|---|---|
| Backup | `/root/db-backups/vibeport-20261127-085414-pre-app-deploy.sql.gz` (pg_dump of `vibeport`) |
| Web app | `deploy-app.sh --app` → release `20261127-085419-21f299f` (was `20261019-191149`, the old ThemeBot look); health check passed |
| What users see | The Matchmark restyle with the Manasites name and the "manasites." logo; sign-in "Sign in to Manasites" |
| Checks | app.manasites.com 200 and shows the new sign-in in the owner's Chrome; `/api/hosted/me` answers; app.getvibeport.com and api.manasites.com/v1/health 200; `vibeport-app` active, no errors in the log |
| Not changed | The Cloud (still `20261119-105532`); Stripe checkout and the new build recipe wait for a Cloud update |

## Update 2026-11-27 (evening, 4): clean address on link clicks (standing permission)

| Step | Result |
|---|---|
| What changed | In-page links no longer add `#section` to the address (the owner saw manasites.com/#receive) |
| Landing page | Released with `deploy-app.sh --site`; no page errors at 1440/390; a Pricing click still lands on the section |

## Update 2026-11-27 (evening, 5): web app sign-in polish (standing permission)

| Step | Result |
|---|---|
| What changed | CSP allows Google Fonts (Sora + IBM Plex Mono now load in production); sign-in / first-run left panel = the landing page's 8 s "m." instrument loop; staggered entrance, crisp field/button states, email→code crossfade; "← Back to manasites.com" link and a linked wordmark |
| Backup | `/root/db-backups/vibeport-20261127-091231-pre-app-deploy.sql.gz` |
| Web app | Release `20261127-091230-21f299f` |
| Checks | Live: Sora loaded, back link present, no console errors; CSP font-src/style-src include the Google Fonts hosts; service active |

## Update 2026-11-27 (evening, 6): pricing cards + flat hero score (standing permission)

| Step | Result |
|---|---|
| What changed | Pricing: two equal cards (Desktop app, Web app), each plan one row with its price, one tag and one button per card, no collapsing panel. Hero: the tilted 3D match ruler and its labels removed from the scene; a flat "94% match · EXAMPLE · target 92%" card sits on the window corner, counts up once at the match moment |
| Landing page | Release `20261127-091525-21f299f`; no page errors, no sideways scroll at 1440/390; Pricing links still land on the section |

## Update 2026-11-27 (evening, 7): calmer sections (standing permission)

| Step | Result |
|---|---|
| What changed | Story step 04 Match: only the rounds (85 → 91 → 94) and the comparison, one "94% match · target 92%" pill (EXAMPLE); weights, ruler and difference cards removed there. The check: clean score rows with full bars, 3 differences (2 fixed, 1 open). What you get: theme-files card no longer covers the section list. Draft first: smaller heading, larger card, aligned |
| Landing page | Released; no page errors, no sideways scroll at 1440/390; Pricing link lands on the section. Before/after: `_deliverables/2026-11-27_logo-03/sections-before-after.png` |

## Update 2026-11-28: admin console (owner said "deploy to cloud")

| Step | Result |
|---|---|
| Cloud | `./deploy/deploy.sh` → release `20261127-192824-0575db1b4d33` (was `20261119-105532`); pre-deploy backup `/var/backups/themebot-cloud/cloud-20261127T192832Z-pre-deploy-….sqlite.gz`; smoke test passed; healthy. Migration 7: purchases, invite_codes, invite_redemptions, account_notes, accounts name/company/tags/revoked_at. Also ships the waiting Cloud work: Stripe code (off until keys), recipe `2026.11.24-steps.4`. Public key unchanged |
| Admin key | `THEMEBOT_CLOUD_ADMIN_TOKEN` added to `/etc/vibeport-app/app.env`, copied on the server from the Cloud's ADMIN_TOKEN (never printed); old file kept as `/root/app.env.before-admin-*` |
| Web app | DB backup `/root/db-backups/vibeport-20261127-192906-pre-app-deploy.sql.gz`; release `20261127-192906-0575db1` with the Admin pages (`#admin`) and the invite-code field at sign-in |
| Checks | Cloud + app services active, no errors in the app log; `/api/hosted/admin/overview` refuses a signed-out request (401); public invite check answers (`unknown` for a made-up code) |

## Update 2026-11-28 (2): web app cache rule (standing permission)

| Step | Result |
|---|---|
| What changed | `server/index.ts`: index.html is sent with `Cache-Control: no-cache` (checked every visit), hashed `/assets/*` with a 1-year immutable cache. Before, index.html was cached 1 hour, so the owner saw the app without the new Admin menu after the deploy |
| Web app | DB backup `vibeport-20261127-193427-pre-app-deploy.sql.gz`; release `20261127-193427-0575db1`; headers checked live |

## Update 2026-11-28 (3): Manasites sign-in emails (owner said "go all")

| Step | Result |
|---|---|
| What changed | Emails say Manasites and show the logo (app icon + "manasites." as text); other visible Cloud messages renamed. `MAIL_FROM` display name Vibeport → Manasites (address stays login@getvibeport.com until the Resend domain); old file `/root/cloud.env.before-mailfrom-*` |
| Cloud | Release `20261127-193637-0575db1b4d33`; pre-deploy backup written; smoke test passed; healthy |

## Update 2026-11-28 (4): admin-only menu for the owner (standing permission)

| Step | Result |
|---|---|
| What changed | Owner mode: on Admin/AI usage pages the left menu holds only admin work (Home, Customers, Purchases, Invite codes, Activity, AI usage, Settings); no Builds/Stores/New build, no credits chip. Owners opening app.manasites.com land on Admin. The duplicate tab bar inside Admin is gone |
| Web app | DB backup `vibeport-20261127-202638-pre-app-deploy.sql.gz`; release `20261127-202638-af34328`; 53 UI tests pass |

## Incident 2026-11-28: plain files deleted in /root on the VPS

| | |
|---|---|
| What happened | While testing the new installer-upload receiver (`/usr/local/sbin/manasites-dl-receive`), its cleanup step ran `ls -1t <pattern>` with no matching file. With no match, `ls` listed its current folder (root's home, where an SSH forced command starts) and the step deleted every plain, non-hidden file in `/root` except the 3 newest entries |
| Lost | Today's rollback copies `/root/app.env.before-admin-*` and `/root/cloud.env.before-mailfrom-*`, and any older loose files there. Folders (db-backups, caddy-backups, mh-deploy, mh-ops, phone-relay-deploy, kits) and hidden files (.ssh) survived |
| Impact | None on running services: all services active, 0 failed units, no service or cron job references a file directly in /root; all sites answer |
| Fix | Receiver disabled at once; rewritten to work in its temp folder, expand patterns into arrays, return on no match and delete only inside its download folder; tested next to decoy files and through the real key (/root unchanged); memory rule saved |

## Update 2026-11-28 (5): web app Settings + Security, automatic installer uploads

| Step | Result |
|---|---|
| Web app | DB backup `vibeport-20261127-204451-pre-app-deploy.sql.gz`; release `20261127-204450-af34328`: admin Settings (desktop, web, plans & payments, downloads, email) + Security page; sidebar without the duplicate New build. Cloud parts of Settings wait for a Cloud deploy |
| Installer uploads | Server: `/usr/local/sbin/manasites-dl-receive` (repo `deploy/app/manasites-dl-receive.sh`), config `/etc/manasites-dl.conf` (secret folder name), files in `/opt/manasites-downloads/<folder>/{win,mac}` served at `https://manasites.com/dl/<folder>/…`; one upload key in root's authorized_keys locked with `restrict,command=…`. GitHub: repo variables `DL_BASE_URL`, `DL_KNOWN_HOSTS`; secret `DL_SSH_KEY` added by the owner; workflow job `upload` after tag builds; versions are `1.0.<run number>`; Windows builds carry the update feed `<DL_BASE_URL>win/` |

## Update 2026-11-28 (6): Cloud for the admin Settings (owner said "deploy the cloud")

| Step | Result |
|---|---|
| Cloud | Release `20261127-205041-245f9d1c96db`; pre-deploy backup written; smoke test passed; healthy; 245 Cloud tests passed before. Adds runtime sign-up mode (open / invite / closed) and starting credit, Stripe status, catalog and mail sender for Admin → Settings |
| Checks | api.manasites.com + api.getvibeport.com health 200, app.manasites.com 200, Manahouse 200 |

## Update 2026-11-28 (7): public installer links + landing origin fix (owner: "deploy the cloud do it fast")

| Step | Result |
|---|---|
| How | Deployed from a clean worktree at 245f9d1 + only the finished files, because other Cloud work was half done in the main folder |
| 20261127-210108 | New public `GET /v1/downloads` (installer links, no admin note; CORS for the landing page only). 251/252 tests (the known random watermark test) |
| 20261127-210303 | Cloud default landing origin was still getvibeport.com: now manasites.com + www (fixes the download page CORS and the Stripe return links). 252/252 tests. Checked: manasites.com + www allowed, other origins refused, Manahouse 200 |
| Installer upload | First automatic upload worked: 1.0.7 Windows + Mac arm64 + Mac x64 in /dl, admin links filled |

## Update 2026-11-28 (8): landing page download page + sign-up links

| Step | Result |
|---|---|
| Landing | Release `20261127-210711-245f9d1`: new download.html (live links 1.0.7 from /v1/downloads), Download + Sign up in the nav, pricing buttons Download the app / Start free, desktop card says Windows and Mac (beta). Checked live in Chrome |
| Not yet | Sign-up credit is $0 on the Cloud (owner asked for $5; waits for OK because it is real AI spend with open sign-up) |

## Update 2026-11-28 (9): Cloud with migrations + web app (owner: "deploy the cloud with migrations", standing OK for the web app)

| Step | Result |
|---|---|
| Rename | `_qa/rename-audit/apply.mjs`: 615 lines in 152 files (visible ThemeBot/Vibeport → Manasites, old domain links, comments, matching tests). 803 internal names kept on purpose (list in `_qa/rename-audit/AUDIT.md`) |
| Tests | tsc clean; vitest 680 passed, 3 skipped, 13 failed — all in engine/tests/browser.test.ts (Playwright Chromium not installed on this PC; same before the rename) |
| Cloud | Backup `cloud-20261127T214451Z-…`; release `20261127-214444-245f9d1c96db`; smoke test passed; healthy ("Manasites Cloud"). Adds: invite edit/delete, leak-finder fix (column `watermark_contents.original_bits`), once-per-person starting credit (migration 8), sign-up info + Google sign-in routes, Builds & usage routes + table `build_step_usage`. No errors in the log; admin routes 200 |
| Web app | DB backup `vibeport-20261127-214515-pre-app-deploy.sql.gz`; release `20261127-214515-245f9d1`: sign-up tab + welcome card + budget cap, Google sign-in (hidden: no keys), simpler Stores page + Manasites setup video, invite edit/delete, Builds & usage page, responsive admin, rename. Checked live: Create account tab, video 200 (12.4 MB) |
| Not changed | Starting credit stays $0 (owner has not said "turn on $5") |

## Update 2026-11-28 (10): landing page showcase

| Step | Result |
|---|---|
| Landing | Release `20261127-215706-245f9d1`: the demo store is now "Aurelune" (fictional fragrance brand, 8 sections) in the hero (original + editor + phone), story, The check, What you get; block-by-block scroll reveal on every section. Checked live: no Golden Crumb, no sideways scroll |
| Landing (again) | Release `20261127-220155-245f9d1`: final showcase pictures (`site/img/showcase/*.webp`, 412 KB) re-rendered after the first deploy. Checked live: `home.webp` 200 |

## Update 2026-11-28 (11): admin phone fixes (standing permission)

| Step | Result |
|---|---|
| Web app | DB backup `vibeport-20261128-082854-pre-app-deploy.sql.gz`; release `20261128-082904-daf0659` (+ uncommitted fixes): phone More sheet shows "Signed in as <email>"; Builds & usage "Rank by" menu sorts by any column; admin phone cards no longer overlap two-line labels. Checked: new code in the live bundle, app.manasites.com and app.manahouse.us 200 |

## Update 2026-11-28 (12): store connection optional (owner: "deploy", incl. migration 008)

| Step | Result |
|---|---|
| Test first | Migration 008 + lease/release SQL run on a throwaway schema-only copy (`vibeport_mig_test_008`), all checks pass, copy dropped |
| Web app | DB backup `vibeport-20261128-195813-pre-app-deploy.sql.gz` (backups now chmod 600); release `20261128-135829-f3f4e13`: theme zip + setup pack download, build-store pool (migration 008: `factory_jobs.delivery`, `build_stores`), "How do you want the theme?" on New build, admin Build stores page. Checked: `build_stores` exists, service active with no errors, app.manasites.com and app.manahouse.us 200, Build stores page loads for the owner |
| Landing page | release `20261128-135958-f3f4e13`: FAQ says a store connection is optional (Import → Upload zip file) |
| Not yet | No build stores in the pool: download builds wait until the owner adds them on Admin → Build stores |

## How to update later

- **Landing page only:** `HOST=… SSH_KEY=… ./deploy/app/deploy-app.sh --site`
- **Web app only:** `HOST=… SSH_KEY=… ./deploy/app/deploy-app.sh --app`. It builds, installs, switches,
  checks health, and switches back automatically if the new version doesn't answer.
- **Cloud:** `HOST=… SSH_KEY=… ./deploy/deploy.sh` (or `--rollback`, `--status`, `--logs`)
- **What's running:** `./deploy/app/deploy-app.sh --status`; app log: `./deploy/app/deploy-app.sh --logs`
- The server keeps the last 3 versions of the site and the app (5 of the Cloud).

Every deploy still needs the owner's explicit "deploy".

## What the deploy deliberately did NOT do

- **No AI key** on the server, so builds can't start. That avoids paying for anything and avoids running
  builds before the sandboxes exist.
- **New accounts get $0 credits.** Credits are only given by hand (admin) to trusted testers.
- **No payments:** the price buttons lead to the web app; the Lemon Squeezy links come later.
- **The web app still says "ThemeBot"** inside; renaming it is on the list.
- **No Privacy/Terms pages yet.** Needed before inviting strangers.

## Update 2026-11-29 (13): short build sessions, check fix, price fix (standing permission)

- **Released:** web app `20261128-215602-f3f4e13` (the stamp shows the last commit; the release contains the uncommitted working tree). Database backed up first: `/root/db-backups/vibeport-20261128-215548-pre-app-deploy.sql.gz` (gzip test OK). No migrations. No build was running.
- **What's in it:** web builds run as short step sessions, one per page (`THEMEBOT_HOSTED_STEP_BUILDS=off` brings back the single session); the match check re-opens the page after the store password (it compared every page with the home page before) and hides Shopify's preview bar; Sonnet 5.5 cache reads priced at $0.10, not $0.20 (engine + Usage page); Haiku compacts at 90k; shorter Read and Bash output; OpenRouter connector in the engine (off until a tier is routed with `THEMEBOT_ENGINE_ROUTE_<TIER>`).
- **Checked:** app.manasites.com, manasites.com, app.manahouse.us, app.getvibeport.com → 200; `vibeport-app` active; the new files are in `/opt/vibeport-app/current`.
- **Also on the server tonight:** Caddy site `site1.179-197-243-215.sslip.io` (`/etc/caddy/sites/manasites-test-sites.caddy`, files in `/opt/manasites-test-sites/site-1-store`) serves the 7-page test store for test builds (noindex). Validated with Caddy's env loaded before the reload. Remove after the tests. Key scripts `/root/set-ai-key.sh` and `/root/set-openrouter-key.sh` (hidden prompt, key tested before saving).

## Update 2026-11-29 (14): night work of 4 agents (standing permission)

- **Released:** web app `20261128-223840-f3f4e13` (uncommitted working tree). Database backed up first: `/root/db-backups/vibeport-20261128-223833-pre-app-deploy.sql.gz` (gzip test OK). No migrations (new settings live in `app_settings` rows). No build was running.
- **What's in it:**
  - Build panel fixes and the new cost meter: counters, time left, folders, tabs only with content, Match meter with live check stages, "Still different" with Show me / Fix this / It's fine, budget-stop box, ⋯ menu, Escape, Stopped tile.
  - Match check fixes: both check scripts re-open the page after the store password and test the draft theme; less scorer noise; faster click test; live `checkProgress`; zip on stop; push order; preflight write ⊇ read; session result; activity de-duplicated.
  - Admin → AI engine (keys, roles, routing, money), Credit requests, owner builds without credits, Back to workspace, credit holds explained.
  - Builds without a live link (plain HTML zips; JS projects refused on the web until `bwrap` exists); engine accepts `env NAME=value cmd`.
- **Checked:** full test suite 813 pass (only the 13 known browser tests fail, no local Playwright browser); the combined build loaded in the local demo (AI engine, Credit requests, credits popover, build panel); after the deploy app.manasites.com, manasites.com, app.manahouse.us and app.getvibeport.com → 200, `vibeport-app` active, the new files on the server; the new panel and the live check stages seen on the live site.

## Update 2026-11-29 (15): rename (code) + parallel builds (standing permission)

- Database backed up first: `/root/db-backups/vibeport-20261129-040936-before-rename-code.dump` (checked with `pg_restore -l`).
- Web app `20261129-040946-57e6067` with `SERVER_LAYOUT=old`: code rename to Manasites (`MANASITES_*` settings with old names as fallback, `X-Manasites-*` headers, storage keys moved on load) and parallel builds per plan.
- **Problem found at once:** the new web app sent only `X-Manasites-Session`, and the Cloud still runs the old code, which reads only `X-ThemeBot-Session`. Every page showed the sign-in screen (sessions were not lost). Fix: the web app sends both spellings (`server/hosted/cloud.ts`). Redeployed as `20261129-041224-57e6067`; sign-in checked in the owner's Chrome.
- Admin → AI engine → Builds at the same time: whole server set to **3** (in force now: 3; build stores 2 of 3 free at that moment).
- Not done here: the Cloud deploy (needs the owner's OK) and the server move (`deploy/rename-server-to-manasites.sh`; dry run on the server was clean, the owner runs `--apply`).

## Update 2026-11-29 (16): roles, remember me, redesign, redirect (owner approved Cloud + Caddy)

- Backups first: `/root/db-backups/vibeport-20261129-055409-before-roles.dump`, Cloud `cloud-20261129T055410Z-nightly.sqlite.gz` (plus the deploy's own pre-deploy backup).
- Cloud `20261129-055416-57e60671a307` (`SERVER_LAYOUT=old`): migration 9 (web session remember / renewal columns), "Keep me signed in" (180 days, sliding), mail-domain check before a sign-in code, Activity shows the address a code went to.
- Web app `20261129-055437-57e6067`: Super admin / Admin roles (admins see only Purchases, Invite codes, Build stores; everything else answers like a missing route), Team section, email typo hint, colour + motion layer (`src/vivid.css`, `src/vivid.ts`), build card menu fix, stuck build store sweep, AI key old-name fallback.
- Caddy: `app.getvibeport.com` now 301-redirects to `app.manasites.com` (path and query kept). Backup `/root/caddy-backup-20261129-055628/`. Validated with `/etc/caddy/themebot.env` loaded, then reloaded as its own step. `api.getvibeport.com` unchanged. Template `deploy/app/sites.caddy` updated the same way; `deploy-app.sh` now checks `https://app.manasites.com/` (`CHECK_URL`).
- Checked: app./api.manasites.com, api.getvibeport.com, manasites.com, app.manahouse.us all 200; the redirect keeps `/some/path?x=1`.
- Team: `sales.automateiq@gmail.com` added as Admin by the owner's account.

## Update 2026-11-29 (17): AI spending limit, theme config files, deploy fallback (standing permission)

- Cause: the AI provider account's monthly spend limit ($20) was reached; every AI call was refused (HTTP 400). The owner raised it to $200.
- Backups first: `/root/db-backups/vibeport-20261129-080823-before-limit-fix.dump`, `…-before-limit-fix-2.dump`, `…-before-theme-config.dump`.
- Web app `20261129-082232-61fec21`: the spending-limit error stops a build at once with the date it opens again, the queue waits (online it tries again after 5 minutes), customers see a plain pause line.
- First try of that deploy hung 15 minutes in `apt-get update` (Ubuntu's package servers unreachable from the server) and changed nothing. `deploy-app.sh` now gives the browser step 5 minutes, then installs the browser alone.
- Two builds ("3d furniture", "cinamtic flight") had draft themes without `config/settings_schema.json`, so Shopify refused their previews (422). Added `config/settings_schema.json` + `config/settings_data.json` to both draft themes by hand (HTTP 200 each; previews checked; line in each build's `factory/logs/sync.log`).
- Web app (this update): every build gets the two config files (`ensureThemeConfig`); a run that starts without them adds them and uploads them to its draft theme.
- Web app `20261129-083348-61fec21`: the theme config files above. Its restart (08:37:56 UTC) interrupted "3d furniture", which then started over at step 1 — that showed the next bug.
- Bug: on the web server every Resume and restart started a new step build (finished steps wiped and re-run), because Postgres returns `started_at` as a Date and the "same run?" check dropped its milliseconds. Fixed in `convergence.ts` (`sameInstant`), test `tests/same-instant.test.ts`; backup `…-before-resume-fix.dump`, then web app deploy.
- My hand-written line made `factory/logs/sync.log` root-owned in both builds; ownership given back to `vibeport-app`.

## Update 2026-11-29 (18): overnight run of the two builds (standing permission; owner asked to finish them)

- Client account (the owner's test client): budget per build $10 → $30; the client asked for $30 of credits and the owner's admin account approved it (free credits, no card). Both builds resumed and kept their finished steps (the resume fix worked).
- "3d furniture" reached its match check, which compared 9 of 10 pages with the home page: the React site routes by hash (`#/tables`), and "/tables" answers 200 with the home page. Stopped with "Stop checking" before any fix round.
- Web app (this update, backup `…-before-hash-routes.dump`): the check opens hash-routed sites at their `#/` addresses; `config/settings_data.json` no longer shows as "newer" for ever; the recipe's "Getting ready" step lists the config files and checks the preview (recipe 2026.11.29-steps.6).

## Update 2026-12-01 (19): fix rounds in short steps (standing permission; owner said "go … do the build")

- Web app `20261130-194423-61fec21` (backup `/root/db-backups/vibeport-20261130-194414-pre-fixsteps.dump`). No build was running.
- Web fix rounds now run in short steps (`server/factory/fix-steps.ts`): one Sonnet session per page with many findings, small pages together, the shared parts last; Opus only for a page Sonnet did not improve. `MANASITES_HOSTED_FIX_STEPS=off` goes back to one session. Recipe `2026.12.01-steps.7` (new `fix/fix-step.md`).
- Every fix round, step and round result is written to `factory/fix-rounds.jsonl` (per build) and `/var/lib/vibeport-app/builds/.factory/fix-rounds.jsonl` (server). `scripts/hosted/fix-data-export.mjs` collects it with the usage log and check reports for analysis.
- "3d furniture" (client test account): budget per build $45 → $65 (app setting `hosted_account:acc_EEbZez4vzdbTw--K`), build queued again (same as Resume) and the service restarted so the scheduler picked it up. Hold $26.05 of credits, AI cap $32.51.

## Update 2026-12-01 (20): check fix for `display: contents` sections (standing permission)

- Web app `20261130-202622-61fec21` (backup `/root/db-backups/vibeport-20261130-202622-before-display-contents.dump`). No build was running (both test builds paused).
- The check's section splitter (`templates/factory/qa/qa-shared.mjs` `segmentSections`, and the desktop capture `templates/factory/qa-capture/capture-lib.mjs` `dumpLayout`) now replaces a `display: contents` wrapper with its children. A theme that set `.shopify-section{display:contents}` scored "0 of N sections" on every page although it rendered correctly. Tested on the server with Playwright: old 0 sections, new 4 of 4; normal pages unchanged.
- "3d furniture" (client test account): paused on the server for a fresh test (its check 3 was free, $0 charged), budget per build back to $45. Owner budget per build back to $30.

## Update 2026-12-01 (21): cost plan cuts C1–C5, C7.3, C8, C10 (standing permission; owner: "do all")

- Web app `20261130-215628-61fec21` (backup `/root/db-backups/vibeport-20261130-215629-before-cost-cuts.dump`). No build was running.
- Check (scoring version 2): structure part = about the same number of images, links and headings (the old tag fingerprint matched 0 of 466 pairs); capture-health guard (React page not readable → "not checked"; draft theme showing the password form, the home page or no bands → "could not read"; more than 20% → no score, no fix round); click names compared without spaces; a blank page between `#/` routes.
- Fix rounds: planner version 2 (`server/factory/fix-steps.ts`): extra-section findings are notes, one session for 25 findings or fewer, pattern step, page types by template, turn/cost/context limits per step, "cannot fix here" after Opus; stop rules before automatic rounds (reach, flat Opus round, $3 per point).
- Engine: `--max-session-usd`, `--max-context`; tools accept `path` for `file_path`, Grep context above 50 and `(?i)`; Write may overwrite build notes without a Read.
- Web builds: no AI verify step after each page; build steps have turn limits (page 36, core 30, final 20) and carry their step id in the usage log; the daily AI limit no longer refuses a build that carries on; the build form asks for the source zip.
- `deploy/app/deploy-app.sh --app` now refuses while a build runs (FORCE=1 to override).
- Recipe `2026.12.01-steps.10`. Cloud (desktop builds) not deployed: needs the owner's OK.

## Update 2026-12-01 (22): check guard refinement and form fixes (standing permission)

- Web app `20261130-220629` (backup `…-before-click-guard.dump`): the click check still clicks a React page that renders but has no bands; it skips only "not found" or almost empty pages.
- Web app `20261130-235945` (backup `…-before-form-fixes.dump`): a saved draft without the source zip starts again at step 1; the section prefix never starts with a digit ("3d furniture" gave "3ff").
- Test builds on the owner account: "Hearth and Wick (fix steps test)" $2.11 → 98.4%; "3d furniture (fresh test)" $7.80 → 91.4% (best kept). Owner "Budget per build" back to $30.

## Update 2026-12-01 (23): AI meter fixes and a per-build DeepSeek test route (standing permission; owner: "go all in parallel")

- Web app `20261201-155101-61fec21` (backup `/root/db-backups/vibeport-20261201-155051-before-meter-deepseek.dump`). No build was running.
- Meter (from the T4 Console check): the compaction pass's cache writes are priced at the cache-read rate (the Console bills almost none of them as writes); a call cut off after it started answering is logged as kind `cut_off` with the usage seen so far; on SIGTERM/SIGINT/SIGHUP the engine writes every running call to the ledger and the usage log before it stops. Older ledger lines keep their old prices.
- Per-build test route: app setting `hosted_test_route:<job id>` = `{"pages":"<OpenRouter model>"}` runs only that build's page steps on the model (their Haiku helpers stay on Claude); every other step, the fix rounds and every other build stay on Claude. No page or API sets it.
- DeepSeek check on the server (by hand, logged as "internal"): one engine session on `deepseek/deepseek-v4.1-flash-1017` through OpenRouter wrote and read a file with the tools, 3 calls, $0.0012.
- Test build "Hearth and Wick (DeepSeek pages test)" (owner account, theme zip, our test site) with that route. Owner "Budget per build" set to $6 ($3 of AI) for the test.
- Web app `20261201-161054-61fec21` (backup `…-161053-before-routed-turns.dump`): a page step on a per-build test route gets 90 turns (`ROUTED_PAGE_TURNS`), not 36. DeepSeek's Home step hit the 36-turn limit twice while it was checking its own work (about $0.0025 a turn), so the page was skipped. The test build was paused (service stopped, status paused), deployed, then set to queued again; its finished Claude steps were kept.
- Found during the test: a draft theme name longer than 50 characters ("Hearth and Wick (DeepSeek pages test) (Manasites draft)") fails Shopify's theme create (HTTP 422); the setup step recovered. To fix: shorten the theme name.
- Web app `20261201-164149-61fec21` (backup `…-164148-before-theme-name.dump`): a draft theme name over 50 characters is shortened on the server (`fitThemeName` in `server/factory/routes.ts`) and in the form (default name and a 50-character field), keeping the "(Manasites draft)" ending. Checked in the local demo form ("Hearth and Wick (a very long pro (Manasites draft)") and on the live builds page.
- DeepSeek test build stopped at $1.36 (paused); free check 67.0%. Owner "Budget per build" back to $30. Results: `_deliverables/2026-12-01_fix-round-data/Manasites-Cost-Cut-Results-2026-12-01.md` section 9.

## Update 2026-12-02 (24): click check fix, no Opus in the fix loop, Haiku test switch, QA layers behind flags (standing permission; owner: "go all")

- Web app `20261201-184413-61fec21` (backup `/root/db-backups/vibeport-20261201-184412-before-click-fix-b1-haiku.dump`). No build was running.
- Click check (plan A1, part): a `#/` route load waits for the blank page and is tried once more when cut off ("interrupted by another navigation to about:blank" lost 10 of 11 React pages in T7 checks 3 and 4). Same fix in the desktop capture (`qa-capture/capture-lib.mjs`).
- Section check (plan A4): a React route that shows the home page is "not checked" (3d furniture `/journal`: 6 false "missing section" findings).
- Fix rounds (plan B1, card 3): no Opus in the automatic loop. A part that the last try left at 80% or more gets one second try on Sonnet, told to read what the first try did; after that it is skipped. A flat round that was a second try stops the loop.
- Test switch `hosted_test_route:<job id>` = `{"pages":"haiku"}`: that build's page steps run on Claude Haiku 5.5 (test M1).
- QA layers 1 and 3 (`templates/factory/qa/qa-visual.mjs`): the layout-tree section finder (`QA_FINDER=v2`) and the pixel check (`QA_PIXELS=1`) are in the release but OFF; turned on only after test F4.
- Test M1 started: "Hearth and Wick (Haiku pages test)" (job `8f2e5299`), owner budget per build $2 ($1 of AI), automatic check and fix off.

## Update 2026-12-02 (25): check repairs, fix-round safety, fonts, page rule (standing permission; owner: "start the remaining work")

- Web app `20261201-205548-61fec21` (backup `/root/db-backups/vibeport-20261201-205547-before-check-repairs-fonts.dump`). No build was running.
- Check (plan A2, A3, A6): no score when the click test could not open more than 20% of its pages; animations stopped before the page is measured; a finding keeps its key when only its "% match" or band number changes (fix-round records, both check summaries).
- Fix rounds (plan B2, B3, I6 stage 1): a step close to its turn, cost or context limit is told to push and finish; the "all" step must try every finding; the factory pushes any file a step left unpushed at each quiet point; the keep-best restore also writes the workspace.
- Fonts (decision I4): `qa/fonts.mjs` copies the website's own web fonts (latin + latin-ext woff2) into the theme and uploads them itself; the theme setup step links them and uses the same family names. Never the hosted font stylesheet. Tried on the Hearth and Wick source: Cormorant Garamond + Jost, 4 files, 112 KB. `push.mjs` (new workspaces) sends font and image files as binary.
- Recipe `2026.12.02-steps.11`: a shared template (product, collection, article, blog) reads the item from Shopify's object, never one item's text (the Haiku test showed one product on every product page).
- QA layers 1 and 3 can be switched on for the whole server with `MANASITES_QA_FINDER=v2` and `MANASITES_QA_PIXELS=1` (both still off).
- Web app `20261201-212952-61fec21` (backup `…-212952-before-finder-v2-default.dump`): the layout-tree section finder is the default (scoring version 3; `MANASITES_QA_FINDER=v1` brings back the old one). Free controls before the switch: Hearth and Wick (Haiku build) text 91.3% → 93.9%, presence 95.5% → 96.4%, the contact page read, the same 12 findings; 3d furniture level (99.0% vs 98.0%, 8 findings each); the same theme twice: presence equal, text within 0.2 points, 7 of 8 findings equal. Plan I8/A5 (section check part): the first check saves the React side (bands, health, pictures) in `qa/state/react-cache/`; later checks of the build reuse it for 24 hours (tied to the React address, source contents, finder and scoring version); test: identical result, 298 s → 239 s.
- Web app `20261202-130944-61fec21` (backup `…-130943-before-click-reuse.dump`): (1) plan I8, click part: the click test saves the React side (each page's controls and the effect of each React click) in `qa/state/react-cache/clicks.json`; later checks of the build click only on Shopify. One shared stamp helper (`reactSourceStamp` / `loadReactCache` in qa-shared.mjs; React address, source contents, versions; 24 hours; `QA_REACT_CACHE=0` turns it off). Test on the Hearth and Wick build, two full checks: identical results (sections 12 of 12 findings, clicks 23 of 23, same scores, 409 controls tested), 508 s → 388 s per check (clicks 202 s → 140 s). (2) Plan I6 stage 2, LOG ONLY: after each round the round record (`fix-rounds.jsonl`, `round-result`) gets `stepVerdicts`: per fix step keep / would_undo / unclear, from the page scores of the checks before and after (would_undo: its pages lost over 1 point, or a new missing section or page). Nothing is undone yet.

## Update 2026-12-06 (26): AI engine price-step guard, engine files only (owner said "DEPLOY")

- Web app `20261205-192502-61fec21-engine` (backup `/root/db-backups/vibeport-20261205-192506-before-engine-price-step.dump`). No build was running.
- **Engine files only, not the whole working tree:** the release is a copy of the live `20261202-130944-61fec21` with 3 files replaced: `engine/src/models.ts`, `engine/src/agent.ts` and the new `engine/src/context-guard.ts`. Before the deploy, every other live `engine/src` file was byte-identical to the local copy. Other local work (credit top-ups, build map, security plan items) was **not** shipped, because `deploy-app.sh --app` packs the whole working tree.
- **What it does:** keeps every AI request under its model's price step (Haiku 5.5: 5× above 100K prompt tokens; GPT-6.1 Terra: 2× / 1.5× from 272K). It cuts a turn's new tool outputs, limits WebFetch summaries to what fits, clears old tool outputs on OpenRouter routes past 150K, and bills GPT-6.1 Terra's long rate card. See the project log entry of the same date.
- **Checks:** before the switch, a smoke run of the new release's engine on the server with the scripted fake model (no AI call, no key). A Haiku session at 90K got its 60K-character Read output cut ("Shortened 1 long tool output(s)…"). Then: health 200, `vibeport-app` active, no errors in the journal, no fake lines in `ai-usage.jsonl`, smoke folders removed. The first try stopped before the switch because the smoke check looked for a note that the log shortens; the release folder was removed and the live site was never touched. In the owner's Chrome: app.manasites.com Admin and Admin → AI engine load (model slots and prices read from the new table).
- **Releases on the server:** 4 (the script keeps 3; the next scripted deploy prunes the oldest).

## Update 2026-12-07 (27): clean look + all local web-app work, with migration 009 (owner: "add this and deploy")

- Web app `20261207-104924-61fec21` (backup `/root/db-backups/vibeport-20261207-104912-before-clean-look-group-ab.dump`, 61 entries in `pg_restore -l`, same size as earlier backups). No build was running.
- **Scope, chosen by the owner ("Web app only"):** the whole working tree, not only the clean look. Since the last full deploy (2026-12-02) that is: the clean look (`src/hosted/clean.css`, top bar, new Builds home) and the sign-in alignment fix; credit top-ups phases 1–3 and the Stripe pilot code; security Group A and Group B part 1 (app parts), with database migration `009_draft_theme_id.sql` (two empty columns on `factory_jobs`); the build map; the 14-minute stale preview fix.
- **Not deployed:** the Cloud (live release still `20261129-055416`) and Caddy. The live Cloud has no `/topups`, `/auto-recharge` or `/billing-portal` routes yet. The app hides "Add credits" and auto-recharge when those answer with an error (`useTopupOptions` → null), so nothing is broken; they appear after the Cloud deploy.
- **Checks before:** `tsc` clean; vitest 1174 pass, 14 fail = 13 `engine/tests/browser.test.ts` (Playwright browser missing on this PC) + 1 timing failure in `tests/steps-lifecycle.test.ts` that passed 3 of 3 runs alone. The built bundle (`vite preview` with the local API) rendered the sign-in page with no page errors.
- **Checks after:** `vibeport-app` active, `/api/hosted/me` 200, no errors in the journal, `factory_jobs.draft_theme_id` (bigint) and `draft_theme_shop` (text) present. Live sign-in page (headless, 1440 and 390): clean look, tabs centred, no page errors (`_deliverables/redesign/2026-12-07-clean/signin/signin-live-*.png`). The owner's Chrome was not reachable (extension not connected), so the signed-in pages were not checked by Claude.
- **Releases on the server:** 3 (the oldest was pruned).

## Update 2026-12-07 (28): build chat, the "Changes" tab (owner said "deploy")

- Web app `20261207-161512-61fec21` (backup `/root/db-backups/vibeport-20261207-161506-before-build-chat.dump`), then the layout fix `20261207-161845-61fec21` (backup `…-161845-before-build-chat-css.dump`). No build was running. No database migration and no Cloud or Caddy change.
- **What it ships:** the build chat (`server/factory/chat.ts`, routes `/jobs/:id/chat…`, `src/factory/BuildChat.tsx`), the engine's file limits (`readPaths`/`writePaths`), one-run credit holds for the chat (`server/hosted/chat-billing.ts`), upload of only some files and file delete on the draft theme, and the check's saved section positions (`themeLayout`, one-page chat check). The fake chat AI (`MANASITES_CHAT_FAKE_AI`) is off in production.
- **Checks before:** `tsc` clean; vitest: 99 of 100 files pass (only the 13 headless-browser tests fail, no Chromium on this PC); new tests `tests/build-chat.test.ts`, `tests/build-chat-ui.test.tsx`, `engine/tests/chat-scope.test.ts`. The built bundle loaded in headless Chrome with no script errors.
- **Checks after:** `vibeport-app` active, no errors in the journal. In the owner's Chrome (owner account): `GET /jobs/<Hearth and Wick fix steps test>/chat?pages=1` → 200 (20 pages, pictures from check round 4, no part positions yet: that check is older than this release). The Changes tab first showed the phone-only "Changes / Page" switch on a wide panel (a later CSS rule won); fixed and redeployed, then checked again: chat left, page right, page picker, Desktop / Phone. Screenshot: `_deliverables/2026-12-07_build-chat/live-changes-tab-desktop.jpg`. No chat request was sent (it would be a real paid AI run).
- **Seen:** the page pictures are full-size PNGs (1.1 MB for the Hearth and Wick home page) and took 44 s on the owner's connection at that time (the app's own script came at about 45 KB/s). Follow-up in TODO.md.
- **Releases on the server:** 3.

## Update 2026-12-08 (29): Builds home v2, card pictures, Chat tab name, Compare toggle fix (owner: "port and deploy")

- Web app `20261208-035451-61fec21` (backup `/root/db-backups/vibeport-20261208-095444-before-home-v2.dump`, 62 KB). No database change.
- **What it ships:** the web app's Builds home v2 (`src/factory/BuildsHome.tsx`, `src/factory/countUp.tsx`, `cs-*` styles in `src/hosted/clean.css`): side rail on wide customer pages (`src/hosted/WorkspaceRail.tsx`, credits card in `CreditsPill`), headline + "Your builds" board, All builds bar, picture cards, Rows view, motion. Card pictures: `GET /api/factory/jobs/:id/thumb` (`server/factory/thumbs.ts`). The build chat tab is named "Chat" (was "Changes"). The Compare tab's selected "Desktop 1440" toggle has dark text again (it was white on white).
- **Checks before:** `tsc` clean; vitest 102 of 103 files pass (only the 13 headless-browser tests fail: no Chromium on this PC); new tests `tests/build-thumbs.test.ts`, `tests/builds-home-ui.test.tsx`. A copy of the local demo (own data folder and ports) at 1440 and 390 px, light and dark, Cards and Rows: no page errors, all 5 pictures shown. Found and fixed there: Express `sendFile` refuses paths under `.factory/` (dotfiles), and the shared tab styles took over the filter buttons.
- **Checks after:** `https://app.manasites.com/` → 200. In the owner's Chrome (owner account): rail, board and 8 cards; all 8 pictures made on the server (`/var/lib/vibeport-app/builds/.factory/thumbs/`, 25–82 KB each) and shown.
- **Releases on the server:** 3.

## Update 2026-12-08 (30): side rail Sign out row + fold (owner: "deploy")

- Web app `20261208-072107-61fec21` (backup `/root/db-backups/vibeport-20261208-132056-before-rail-fold.dump`). No database change.
- **What it ships:** the side rail's **Dark theme** and **Sign out** rows (owner: "signout button hard to reach"), and the edge handle that folds the rail from 240 px to 68 px (owner: "collapsebar for the sidebar with slick animation"): icons stay in place, words fade, tooltips when folded, the "m." mark, a short credits amount; kept in the browser (`manasites-rail`). Code: `src/hosted/WorkspaceRail.tsx`, `src/hosted/CreditsPill.tsx` (`shortMoney`), `src/hosted/clean.css` (Side rail).
- **Checks before:** `tsc` clean; vitest: all pass except the 13 headless-browser tests (no Chromium on this PC); new test `tests/workspace-rail-ui.test.ts` (it caught "$15,999" → "$16k", fixed). Demo copy at 1440 px: open, folded, light, dark, after a reload; no page errors.
- **Checks after:** `https://app.manasites.com/` → 200; the live page script has the handle and the Sign out row. Not opened in the owner's Chrome (the owner was using the app at the time).
- **Releases on the server:** 3.

## Update 2026-12-08 (31): a build with exactly enough credits starts; refused starts show as errors (owner: "deploy", owner ran the command)

- Web app `20261208-075422-61fec21` (backup `/root/db-backups/vibeport-20261208-135333-before-start-errors.dump`). No database change.
- **Bug:** a member's Omari Rose build ($45 budget, "$45.00" free) went back to Draft: "This build needs $45.00 of credits and $45.00 is free". The Cloud shows free credits rounded to the nearest cent but holds against the exact balance (a fraction of a cent under $45). **Fix:** `effectiveBudget` (`server/hosted/accounts.ts`) asks one cent under the shown figure ($44.99).
- **Errors shown (owner: "the app need to show the proper errors"):** a start refused at launch is saved as "Could not start: …" (`server/hosted/build-slots.ts`). The build panel shows a red box above the tabs with the reason and the fix (credits, budget, AI limit, disputed payment), a pop-up when it happens with the panel open, and the card says "Couldn't start" (`StartRefusedBox`, `startRefusal`). Refusals saved before this are found too.
- **Checks before:** `tsc` clean; vitest 1,211 pass, the same 13 headless-browser tests fail (no Chromium on this PC); new tests `tests/effective-budget.test.ts`, `tests/start-refused-ui.test.ts`.
- **Checks after (owner's Chrome, read only, nothing pressed):** settings give the account $44.99 per build; the Omari Rose card says "Couldn't start" in red; the panel shows the red box with "Request credits in Settings" and "Lower Budget per build".

## Update 2026-12-08 (32): check-script fix, motion queue, per-build budget pop-up (owner said "deploy")

- Web app `20261208-100112-61fec21` (backup `/root/db-backups/vibeport-20261208-100038-before-check-fix-budget-motion.dump`, 63 KB). No database change: build budgets live in the settings row `hosted_budgets`.
- **Check-script fix (live bug since Update 28):** `shotDirFor` in `templates/factory/qa/section-compare.mjs` called itself, so every page of every full check failed with "Maximum call stack size exceeded"; failed pages also left their browser windows open until the browser crashed. Fixed, plus the window closes after an error.
- **Also in this release:** the motion + polish queue (rail highlight slide, pop-up fade, button motion, home headline, dark blurred veil, panel tab jump, smooth step/page lists) and the per-build budget pop-up (Settings loses the Build engine and Budget per build cards).
- **FORCE=1:** the guard counted 1 running build: the Omari Rose check, which was failing on the bug. The owner OK'd it ("its test build we can spend for test"). After the restart the app picked the check back up by itself.
- **Checks before:** `npm run build` clean; the production build loaded in headless Chrome (`/`, `#builds`, `#settings`, `#new`, index script import) with no page errors; the real check-script test passes with the installed Chrome (`QA_E2E=1 QA_BROWSER_CHANNEL=chrome`) and fails with the old line; new test `tests/qa-scripts-static.test.ts`.
- **Checks after:** `https://app.manasites.com/` → 200; the release and the Omari Rose workspace both have the fixed line; the resumed check compared the home page `4/4 matched`; the check finished in 26 min (sections 11, clicks 15) and the build converged at 93.5% with no fix round.

## Update 2026-12-08 (33): faster check + 3 pages at a time (owner: "GO")

- Web app `20261208-132032-61fec21` (backup `/root/db-backups/vibeport-20261208-132026-before-faster-check-2.dump`, 63 KB). No database change. No build was running (the guard did not need `FORCE=1`).
- **What it ships:** the check compares 2 pages per repeated layout in full and gives the others a quick "does it load" test (`MANASITES_QA_SAMPLE`, `0` = every page); the store password once per check; 150 s per page (`MANASITES_QA_PAGE_LIMIT_SEC`); stop after the first 3 full pages all fail; "check failed" when more than half the pages can't be opened; no hang after the report; a website copy saved without pictures is not reused; blog and tag pages count as one layout. Web builds build 3 pages at a time (was 2).
- **Earlier tries:** auto mode refused this deploy twice while the owner slept (once with `FORCE=1` during the Omari Rose check, once after it). Nothing was deployed then.
- **Checks before:** `tsc` clean; static check-script tests 18/18; the real check script passes with the installed Chrome (`QA_E2E=1 QA_BROWSER_CHANNEL=chrome`); full suite only the known headless-browser failures; replay of the Omari Rose reports: 92.7% with 10 full pages against 93.1% with all 34 (same pass).
- **Checks after:** `https://app.manasites.com/` → 200; the service is active; the live release has `FAIL_FAST_AFTER`, `QA_SAMPLE` and `hosted ? 3 : 2`. Omari Rose rebuild started from the owner's Chrome at 13:23 UTC to measure the gain.

## Update 2026-12-08 (34): build panel layout + black side rail (owner: "deploy")

- **Asked:** the owner marked the cost card, match card, tabs and chat in red ("why haven't you fixed this layout"), said "the borders not clear", and asked for a side rail in "black or something ash".
- **Ships (web app only):** one bar for credits + the match check; the steps and page bars in Overview; darker panel lines (`#d6d6d1`); sticky, left-aligned tabs with an ink underline; no jump on tab clicks; the chat fits on screen; a black side rail on the white theme.
- **Releases:** `20261208-162221-61fec21`, `20261208-162634-61fec21` (tab jump fix), `20261208-163114-61fec21` (chat height fix). No build was running for any of them.
- **Backups:** `/root/db-backups/vibeport-20261208-162132-before-panel-layout-rail.dump`, `…-162628-before-tab-jump-fix.dump`, `…-163114-before-chat-height.dump`.
- **Checks before:** tsc clean; `tests/build-panel-layout.test.ts`; full suite only the 13 known browser tests; the built app loads in headless Chrome with no page errors.
- **Checks after (owner's Chrome, Omari Rose panel):** tab clicks near the top keep `scrollTop` 60 and the bar at the same place; when stuck, the new tab opens right under the bar; "Plan it" ends at 997 px on a 1304 px screen; the rail is black.

## Update 2026-12-08 (35): desktop release `desktop-all-4` (owner: "deploy")

- **Why:** the owner's installed app (1.0.8, old app id, old `win/` feed) never found a new version: no desktop release since 2026-11-28, and the `windows/` feed was empty.
- **Ships:** Help → "Check for updates…" with a result box and the version in the Help menu; the 2026-12-08 web panel changes and black side rail in the desktop look; everything in the owner's commit `ce17b01` (rename, app id change, security, web app work Nov 29 – Dec 8).
- **How:** the owner ran the release script (commit `ebbd8a5`, push `desktop-electron`, tag `desktop-all-4` at ~16:52 UTC). CI sets the version to `1.0.<run number>`, builds Windows, Mac (arm64 + Intel) and Linux, and uploads Windows + Mac to the private download folder.
- **Checks before:** tsc clean; full suite only the 13 known browser tests; the desktop look checked on the live panel in a Chrome tab. The packed app was not built locally (low memory and disk).
- **After:** the owner uninstalls 1.0.8 once and installs the new version (`docs/DESKTOP.md`, "App id change").

## Update 2026-12-08 (36): rail fixes + hero build route (web app; owner: "don't ask, deploy auto")

- **`20261208-170130-ebbd8a5`:** the folded rail's "m" logo was ink on the black rail (only the lime dot showed); the rail's own colour rule now wins.
- **`20261208-170525-ebbd8a5`:** the whole e-mail shows (wraps); brighter dim text and lines in the black rail; the credits pop-up and account menu keep the white page look (their text was dark on dark).
- **`20261208-171055-ebbd8a5`:** the build route under the hero buttons: every build as its website picture on its step (Waiting, Copying, Checking, Fixing, Finished), with load motion, hover details that light up the build's card, click to open, and a pointer hairline. Still with reduce motion.
- **Backups:** `/root/db-backups/vibeport-20261208-170128-before-rail-logo.dump`, `…-170518-before-rail-contrast.dump`, `…-171047-before-build-route.dump`. No build was running.
- **Checks:** tests (`build-panel-layout`, `build-route-ui`, `builds-home-ui`), tsc clean, the built app loads with no page errors; each change checked live in a Chrome tab of mine (pop-up, long e-mail, route hover, card light, pointer hairline).

## Update 2026-12-09 (37): build page, review step, budget pop-up, credits card, clearer borders (web app; owner: "deploy")

- **`20261208-192816-ebbd8a5`:** a build opens as its own page (web app; the desktop app keeps the side panel): "← All builds", a sticky left menu (Overview, Chat, Compare, Still different, Live code) with the cost card under it, up to 1,680 px wide. Same release: the e-mail row, the one-line "…" menu, the filter bar border, the rail fold button, the budget pop-up (usual chip, glow on Start), the new "Review & start" step, the water-glow hero card, the credits card (spent only), and the preview fix (Next → Back → Next).
- **`20261208-193355-ebbd8a5`:** the list comes back at its scroll place (set before the browser draws, so it also works in a background tab); a 16 px gap above a section after a menu switch.
- **`20261208-194002-ebbd8a5`:** review tiles always 2 × 2; the 404 page is listed as "Page not found", so the page count matches the budget pop-up (was 6 vs 7).
- **`20261208-194725-ebbd8a5`:** light-theme lines `#ececea` → `#d6d6d1`; the review page list opens smoothly with the chips fading in; a tab opened before a deploy reloads once instead of going blank when it opens Usage or Admin (`vite:preloadError`).
- **Backups:** `/root/db-backups/vibeport-20261208-192809-before-build-page.dump`, `…-193353-before-build-page-2.dump`, `…-193959-before-review-tiles.dump`, `…-194723-before-borders.dump`. No build was running at any of them.
- **Checks:** tsc clean; full vitest 1,292 passed, 13 failed (only the known `engine/tests/browser.test.ts`: headless Chromium can't start on this PC). Live in my Chrome tab: open/Back/Forward/"All builds"/shared link on the build page, list scroll place, the "…" menu, the New build flow up to the budget pop-up (no build started), the page list timing, the reload-after-deploy event and its once-a-minute guard. The test draft was discarded afterwards.

## Update 2026-12-09 (38): desktop release `desktop-all-5` (owner: "go and deploy")

- **Why `desktop-all-4` never reached installed apps:** the upload receiver on the server (`/usr/local/sbin/manasites-dl-receive`, Nov 27) still accepts only `win/` and `mac/`. The CI runner reached it on 2026-12-08 at 17:03 UTC (`20.64.66.155`) and it refused the `windows/` folder, so nothing was stored: the server has only 1.0.7 and 1.0.8. The fixed receiver (`deploy/app/manasites-dl-receive.sh`, `windows/`, `win/` frozen) was never installed (`deploy/RENAME-SERVER.md`, step 9). The diff was checked on 2026-12-09: only that change, and the Cloud settings path (new layout first, then the old one).
- **Ships:** each build as its own page in the desktop app, the Builds home v2 (with the desktop's Pause/Resume queue), the black rail, a solid top bar, plus all shared web work since `ebbd8a5` (review step, preview fix, "…" menu). Checked on screen in a local desktop-mode copy; tsc clean; vitest 1,298 passed (13 known browser tests).
- **Step 1, the owner (auto mode blocked Claude), from this folder, PowerShell or Git Bash:**
  ```
  scp -i $HOME/.ssh/themebot_vps_ed25519 deploy/app/manasites-dl-receive.sh root@179.197.243.215:/root/dlr.new
  ssh -i $HOME/.ssh/themebot_vps_ed25519 root@179.197.243.215 "sed -i 's/\r$//' /root/dlr.new && bash -n /root/dlr.new && cp -p /usr/local/sbin/manasites-dl-receive /root/manasites-dl-receive.bak-20261209 && install -m 0755 /root/dlr.new /usr/local/sbin/manasites-dl-receive && rm /root/dlr.new && echo installed"
  ```
  Undo: `cp -p /root/manasites-dl-receive.bak-20261209 /usr/local/sbin/manasites-dl-receive`.
  **Done 2026-12-09:** the owner pasted the command and Claude ran it: "installed"; the server copy has the same sha as the repo copy (`4bb68e7e…`), the backup is there, the temp file is gone.
- **Step 2, the owner:** commit without the promo videos (`_deliverables/2026-12-06_promo-video/`), then push and tag:
  ```
  git add -u
  git add src/factory/BuildRoute.tsx src/factory/ReviewSummary.tsx src/factory/review-step.css src/hosted/EmailLines.tsx tests/build-route-ui.test.tsx tests/owner-fixes-1209.test.tsx
  git commit -m "Desktop app: build page, Builds home v2, black rail; web work Dec 8-9"
  git push origin desktop-electron
  git tag desktop-all-5
  git push origin desktop-all-5
  ```
  **Done 2026-12-09:** commit `952ac89` (36 files; one file had only a line-ending change), branch and tag `desktop-all-5` pushed at 2026-12-08 22:30 UTC.
- **Result:** CI uploaded version **1.0.10** at 22:44 UTC (14 minutes). On the server: `windows/latest.yml`, `Manasites-Setup-1.0.10-x64.exe` (157,747,502 bytes), `Manasites-1.0.10-arm64.dmg`, `Manasites-1.0.10-x64.dmg`. The Cloud's download list (`/v1/downloads`) points to 1.0.10 for all three. Every public `manasites.com/dl/...` link answers 200. `win/latest.yml` still says 1.0.8: frozen for the old app id, as planned. (1.0.9 was `desktop-all-4`, which the old receiver refused.)
- **Step 3, Claude:** after CI (about 20-30 minutes), confirm `windows/latest.yml` and the new installer on the server; then the owner uninstalls 1.0.8 once and installs the new version (`docs/DESKTOP.md`, "App id change").

## Update 2026-12-09 (39): owner's evening notes (web app; standing permission, owner: "start edits now")

Two web-app deploys (`--app`), each after a database backup. No build was running.

- **Release 1, `20261209-062753`:**
  - Run time on cards and the build page counts only the time the build really ran (Haiku test card: 99 h 26 → 17 min).
  - Chat Apply and Undo on a stopped theme-zip build borrow a free build slot; no free slot: the plan stays open, nothing charged.
  - Live code box fills the free height, no page scrollbar.
  - Build page top and the Match card stay in place while the page scrolls.
  - Match card title keeps 220 px.
  - Backup: `/root/db-backups/vibeport-20261209-062747-before-run-time-chat-slot.dump` (64,030 bytes).
- **Release 2, `20261209-064134`:**
  - Builds home hero: waves from every edge in four colours (none under Calm).
  - Chat replies show bold labels and lists; long replies end after a full sentence.
  - A chat slot borrow no longer writes the build's status line.
  - Backup: `/root/db-backups/vibeport-20261209-064136-before-waves-chat-text.dump` (64,008 bytes).
- **Checks before:** `tsc` clean; vitest 1,325 passed, the same 13 headless-browser tests fail (no Chromium on this PC). New tests: `tests/run-time.test.ts`, `tests/owner-notes-1209-evening.test.ts`; more cases in `tests/build-stores.test.ts` and `tests/build-store-orphans.test.ts`.
- **Checked live in my Chrome tab:**
  - Cards: 17 min, 41 min, 1 h 21.
  - Live code: 635 px, no page scrollbar; top block and Match card sticky.
  - Waves running (5 at once).
  - Chat replies as lists.
- **Chat test (owner asked for it):**
  - Applied the owner's open plan on "Hearth and Wick (Haiku pages test)": the menu and the Home banner.
  - Result: 2 files sent to the draft theme; page check 4 of 4 → 5 of 5 parts.
  - Cost: AI $0.09, charged $0 (owner account).
  - The borrowed build slot was given back.

## Update 2026-12-10 (40): desktop release `desktop-all-6`, version 1.0.11 (owner: "deploy the desktop app")

- **Ships:** the shared build page work of Update 39: real run time, the Live code box fills the free height, the sticky build page top and Match card, the Match card title floor, and the hero waves on the Builds home. The chat fixes are web only (the desktop app has no build chat).
- **Checks before:** `tsc` clean; vitest: the same 13 headless-browser tests fail (no Chromium on this PC), everything else passed.
- **Release:** commit `712f4c3` (43 files, promo videos left out), branch `desktop-electron` and tag `desktop-all-6` pushed by Claude on the owner's "deploy". CI run #11 ("Desktop installers"): Windows, Mac Apple Silicon, Mac Intel and Linux built, then the upload passed.
- **Checked after:** the Cloud's download list (`/v1/downloads`) gives 1.0.11 for all three; `windows/Manasites-Setup-1.0.11-x64.exe`, `mac/Manasites-1.0.11-arm64.dmg` and `mac/Manasites-1.0.11-x64.dmg` answer 200; `windows/latest.yml` says 1.0.11.
- **Found:** the GitHub repo `rakib-imtiaz/ukiyo-section-os-v1.0.0` is public (the API answers without a login). Not changed: the owner decides (private repos get fewer free macOS CI minutes).

## Update 2026-12-10 (41): Usage table fits its card, Connections, New build steps (web app; the owner ran the backup and the deploy)

- **Ships:**
  - **Admin → AI usage:** one line per build, with "Where the AI cost went" under a Details button. Long names and emails end in "…". Big amounts get commas. CSV is the same button as Refresh.
  - **Connections:** even columns and one-line titles.
  - **New build:** step names are never cut, and "Stop the setup" is an outlined button.
  - **Setup log:** "npm warn … error" lines are no longer red errors, and "npm ERR!" lines now are.
- **Checks before:** `tsc` clean; all tests pass except the 13 headless-browser tests (no Playwright browser on this PC). The local build loaded in Chrome, and the Usage page's code file loaded.
- **Backup:** `/root/db-backups/vibeport-20261209-213514-before-usage-table.dump` (64,774 bytes). The owner ran it, because auto mode blocked it for Claude.
- **Deploy:** the owner ran `deploy-app.sh --app`, which gave web app `20261209-213552-712f4c3`; `https://app.manasites.com/` → 200.
- **Checked after (owner's Chrome):** all 12 builds have 50 px rows; the table is 1100 of 1100 px (Margin and Details visible); Details opens the breakdown; Refresh and CSV are both 36 px.
- **Found after:** "By AI model" still hid Cache read and Cost behind a sideways scroll (679 px of table in a 514 px card). The fix is local (the two small tables stacked; "fix 2" is now "Fix round 2"), checked at 1152 px. It waits for the next web-app deploy.

## Update 2026-12-10 (42): Usage "By AI model" fits its card (web app; the owner ran the backup and the deploy)

- **Ships:** the "By AI model" and "By customer" tables stacked, one per row, so Cache read and Cost show; the breakdown chips "fix 1", "fix 2" read "Fix round 1", "Fix round 2".
- **Checks before:** `tsc` clean; all tests pass except the 13 headless-browser tests (no Playwright browser on this PC); checked in a local preview at 1152 px.
- **Backup:** `/root/db-backups/vibeport-20261209-214243-before-ai-model-table.dump` (64,776 bytes), run by the owner.
- **Deploy:** the owner ran `deploy-app.sh --app`, which gave web app `20261209-214303-712f4c3`; `https://app.manasites.com/` → 200.
- **Checked after (owner's Chrome):** all four Usage tables are 1100 of 1100 px; 12 builds with 50 px rows; By AI model shows Cache read and Cost.
- **Found after:** the breakdown still showed the code names `fix:all`, `fix:pages` and `fix:shared`. Named locally ("Fix round, whole site", "Fix round, pages", "Fix round, shared parts", "Fix round, repeated differences"); waits for the next web-app deploy.

## Update 2026-12-10 (43): landing page pricing is one plan, $499 a month (the owner ran the deploy)

- **Ships:** Patrick's decision (email 2026-12-08): one membership, the desktop app for agencies, $499 a month. The Pricing section is one wide card (Agency plan, $499 /month, Download the app, what it includes). The Web app card and the Solo / Studio rows are gone. Menu label "One plan". The download page names the plan.
- **Checks before:** local preview at 1440 / 1024 / 760 / 390 / 320 px, with a huge test price and long lines; `tests/site-pricing.test.ts` passes; `tsc` clean.
- **Deploy:** the owner ran `deploy-app.sh --site`, which gave landing page `20261210-102434-712f4c3`.
- **Checked after:** the live `https://manasites.com/` has the new price block; the live `main.js` and `next.css` (`?v=20261210-102434-712f4c3`) have the one-plan code. The owner saw the new card after a reload.
- **Found after:** the owner's Chrome first showed the OLD page. The landing page HTML has no `Cache-Control` header, so a browser can keep an old copy after a deploy. Fix: `Cache-Control: no-cache` for the site's HTML in Caddy (a Caddy change: needs the owner's OK; TODO).

## Update 2026-12-10 (44): store password pause, stuck "Building your theme" fix, redesign styles (web app; owner: "yes do a, deploy")

- **Ships:** (1) a check that could not get past the store's password page says so ("The check could not open your store: it asks for a password …") and the stopped build shows a **Store password** field + **Save and run check**; (2) Admin → customer → Builds shows a stopped build's own stop text (owner only, secrets removed); (3) `checkRounds()`: a Resume after all check rounds were used runs the next round (it ran none and left the build marked "Building your theme" for good); (4) `settleIfLeftRunning()`: a run that ends still marked as running parks the build as blocked ("Press Resume to try again"); (5) the five-screen redesign's shared styles (New build progress line, choice rows, "Is this your website?", log box), checked on the web New build first.
- **Why:** Patrick's build "Omari`" (store `manahouse-2.myshopify.com`, password protected, no store password saved): checks 3–5 each saw the password page on 26 of 26 pages, the message said "contact Manasites support", and his Resume at 09:36 UTC left the build stuck as running. The deploy guard then refused every deploy.
- **Checks before:** `tsc` clean; `tests/store-password-pause.test.ts` (5), `tests/build-left-running.test.ts` (6), the 14 build/scheduler test files (110 tests) pass; password box on screen light, dark, 600 px; web New build on screen light, dark, 390 px.
- **Backup:** `/root/db-backups/vibeport-20261210-174133-before-stuck-build-fix.dump` (67,597 bytes; an earlier one at 11:02 UTC too).
- **Deploy:** the owner approved FORCE=1 once. Not needed: Patrick had pressed Stop on "Omari`" at 11:50 UTC, so no build was running. Normal `deploy-app.sh --app` → web app `20261210-174149-712f4c3`, `https://app.manasites.com/` → 200, service restarted 17:43 UTC, no errors in its log.
- **Checked after:** the live bundle has "Save and run check"; the queue is empty; Admin insights for Patrick's account returns each build's stop text (his build "WC1" is blocked on the same password page, 16 of 16 pages). The Admin view itself was not looked at on screen: the owner was signing in again in that tab.

## Update 2026-12-11 (45): Builds page stage lane fix (web app; owner: "OK MAKE NOTE ON THIS AND UPDATE AND DEPLOY")

- **Ships:** the stage lane on the Builds page (`src/factory/BuildRoute.tsx`, `src/hosted/clean.css`). "Fixing" shows only builds fixing now; a paused or blocked build rests where its work stopped (after a check: "Checking"); builds the owner stopped leave the lane; the number under a step counts only builds waiting, working or finished there. Layout: 3 pictures per step + "+N" on top ("99+" past 99), spacing from the lane width, numbers under the step names on narrow screens.
- **Why:** owner's screenshot of the live page: "Fixing 3" while none of the 3 builds had ever run a fix (WC1 paused on the store password page; Warriors Council and Omari` stopped by the owner). A simulation of 100 builds then found three older layout faults (steps ran into each other, "+N" hidden and cut, phone labels ran into each other).
- **Checks before:** `tsc` clean; `tests/build-route-ui.test.tsx` (8, including 20 × 100 random builds); full suite: only the 13 known browser tests fail (no local browser), 3 Cloud tests timed out under load and pass alone, `tests/cost-cuts.test.ts` updated for the store-password text of update 44. On screen locally: the owner's 4 builds, 100, 999 and 1 build, light and dark, 390 / 600 / 1280 px.
- **Backup:** `/root/db-backups/vibeport-20261210-202214-before-build-lane-fix.dump` (67,598 bytes). No build running at 20:22 UTC.
- **Deploy:** normal `deploy-app.sh --app` → web app `20261210-202218-712f4c3`, `https://app.manasites.com/` → 200, service active, no errors in its log. (Auto mode refused the first try at 18:21 UTC because the owner had not said "deploy" yet.)
- **Checked after:** the live bundle has the new lane code; the owner's Builds page in a new Chrome tab shows WC1 at "Checking" (amber ring), WC at "Finished 1", no number at "Fixing", the stopped builds off the lane. Pictures: `_deliverables/2026-12-11_build-lane-fix/` (6, 7). Phone width checked locally only: the Chrome window did not resize.

## Update 2026-12-11 (46): store bot removed, one store takes many builds, cost estimate (web app; owner: "after the fix, deploy it")

- **Ships:** the six-step keys guide on the keys screen (`src/factory/StoreKeysGuide.tsx`), the bot screens removed from the shared screens, the store fix (`server/db.ts` `findActiveFactoryJobByStore`, `storeBusy` in `server/factory/routes.ts`), and the cost estimate phases 0–5 with both switches OFF (Admin → Settings → Cost estimate).
- **Checks before:** `tsc` clean; full suite: only the 13 known browser tests fail (no local test browser). One extension test still read the deleted `SetupChecklist.tsx`; it now reads `StoreKeysGuide.tsx` and passes. Screens checked in my local copies (desktop and web; light, dark; 1440, 600, 390 wide; long store name). Pictures: `_deliverables/2026-12-11_store-bot-removed/`.
- **Backup:** `/root/db-backups/vibeport-20261211-055442-before-store-bot-removal.dump` (67,607 bytes). No build running at 05:54 UTC. No migration (live release already had `009`).
- **Deploy:** normal `deploy-app.sh --app` → web app `20261211-055509-712f4c3`, `https://app.manasites.com/` → 200, service active, no errors in its log.
- **Checked after:** in a new tab of the owner's Chrome, the New build stepper reads "Website · Store · App keys · Review & start"; the live bundle has "How to get the two keys", "Copy the list" and the greyed-out note, and none of "Let Manasites do it", "Keys collected", "Shopify sign-in". The live server files have the store fix. The test draft was removed from the browser afterwards. I did not upload a zip to the owner's live account, so the keys screen itself was checked only in the local copy.

## Update 2026-12-11 (47): desktop release `desktop-all-7`, version 1.0.12 (owner: "deploy")

- **Ships:** the "Check for updates" button (Connections → Manasites app, lime rail row; Mac self-update from the download list), the store bot removal and the six-step keys guide, the store fix (a finished build no longer holds its store), and the redesign work of 2026-12-10 (rail, Connections, store setup, New build, "Is this your website?").
- **Checks before:** `tsc` clean on the final tree; full suite earlier the same day: only the 13 known browser tests fail. Secret scan of the 186 files: only fake test values (`shpss_aaaa…` in `tests/hosted.test.ts`).
- **Release:** commit `5cc2cfa` (186 files, promo videos left out), branch `desktop-electron` and tag `desktop-all-7` pushed by Claude on the owner's "deploy" at 13:06 UTC. CI run #12 ("Desktop installers"): Windows, Mac Apple Silicon, Mac Intel and Linux built, then the upload passed at 13:18 UTC (12 minutes).
- **Checked after:** the Cloud's download list (`/v1/downloads`) gives 1.0.12 for all three (updated 13:18:38 UTC). `Manasites-Setup-1.0.12-x64.exe` (157,753,142 bytes), `Manasites-1.0.12-arm64.dmg` (188,802,238) and `Manasites-1.0.12-x64.dmg` (196,273,731) answer 200. `windows/latest.yml` says 1.0.12.
- **After:** Windows apps on 1.0.11 update themselves. Mac apps on 1.0.11 have no button: Mac users download 1.0.12 by hand once. The first real test of the Mac button is 1.0.12 → 1.0.13.

## Update 2026-12-13 (48): clean landing page addresses + no-cache pages (Caddy, owner: "ok do it"; site: standing permission)

- **Why:** the owner saw `manasites.com/download.html` in the address bar: "is this even professional?". `/download` gave 404.
- **Caddy (`/etc/caddy/sites/manasites.caddy`, manasites.com block only):**
  - `redir /download.html /download{?query} permanent` and `try_files {path} {path}.html`.
  - The waiting no-cache rule (TODO, "Caddy setting: your OK"): `@fresh not path /img/* /fonts/* /dl/*` → `Cache-Control: no-cache`. It replaces the 1-hour rule for `styles.css`, `main.js`, `motion.js`, `thanks.js`.
  - Backup: `/root/caddy-backups/manasites.caddy.bak-20261212-202437`. `caddy validate` (caddy user, `themebot.env`): valid, exit 0; then `systemctl reload caddy` on its own: exit 0, active. The repo copy `deploy/app/manasites.caddy` matches.
  - Undo: `cp -p /root/caddy-backups/manasites.caddy.bak-20261212-202437 /etc/caddy/sites/manasites.caddy`, validate, reload.
- **Site `20261212-202612-5cc2cfa`:** the 5 Download links (menu, phone menu, hero, pricing button, footer) go to `/download`; canonical `https://manasites.com/download`. Before the deploy the live files matched the local ones (only the version tags differed). The desktop app's "Download page" link (`desktop/updater.ts`) is `/download` from the next desktop version; the redirect covers 1.0.12.
- **Checked after (curl):** `/` and `/download` 200; `/download.html` → 301 to `/download` (a query is kept); `/thanks` and `/thanks.html` 200; `/nope` 404; pages, CSS and JS send `no-cache`; `/img/*` keeps `max-age=604800`; the installer link keeps `max-age=3600` and `attachment`.
- **Checked after (Chrome tab):** the home page loaded the new release at once; all 5 Download links are `/download`; a click on the menu link opens `manasites.com/download` with the three 1.0.12 buttons and all three style files. A browser that saved `/download.html` before the change (no cache header then) can show its saved copy for a few hours; a fresh request redirects.

## Update 2026-12-14 (49): overnight batch on the web app (owner: "deploy")

- **Ships:** the store-safety work (no write to a live theme; the old "Test with a tiny edit" button is gone and the store test only reads the granted permissions), the build lifecycle fixes, and the redesigned shared screens: one account menu, Stores in the side bar, Settings one topic at a time, the new-build steps (picture kept on Back / Next, keys guide one step at a time, Review & start, no jump on Change, the locked-store error next to the password box), simpler build cards, build page buttons, copy buttons, the match percent cap. Budget stop messages point at the AI engine page.
- **Checks before:** `tsc` clean. Full suite (one worker): 1,583 passed, 7 skipped, 0 failed. It failed once on a sync test: the paused extension's permission list still had the 4 removed write permissions; `extension/lib/scopes.js` now matches the server and the guide (extension tests 94/94). The 13 browser tests that failed on this PC before now pass (they use the installed Chrome). Built locally and loaded in Chrome (`vite preview`): the app draws its first screen, no console errors. Secret scan of the changed files: only fake test values.
- **Backup:** `/root/db-backups/vibeport-20261214-160702-before-overnight-batch.dump` (67,613 bytes, 12 tables, chmod 600). No migration.
- **Deploy:** `deploy-app.sh --app` (no running build) → web app `20261214-160710-5cc2cfa` (the uncommitted working tree), `https://app.manasites.com/` → 200, service active, no warnings in its log.
- **Checked after:** the live bundle has "Take a new picture" and "I already have the keys: skip", and no "Test with a tiny edit". In a new tab of the owner's Chrome (555 px wide): Builds, Settings (Credits / General) and Stores load with no sideways scroll.
- **Not deployed:** the Cloud (the recipe's store-content rule and no live swap for web builds): waits for the owner's OK.

## Update 2026-12-14 (50): desktop release `desktop-all-8`, version 1.0.13 (owner: "deploy")

- **Ships:** everything in (49) for the desktop app, plus: the update window (the app downloads, then asks Update now / Later with 3 "What's new" lines from `desktop/release-notes.md`; Later keeps the staged Mac copy and asks again at the next start), page checks with the installed Chrome or Edge, copy buttons through the app, the AI engine page, Settings one topic at a time, the version line in the side bar.
- **Checks before:** the same run as (49): `tsc` clean, full suite 1,583 passed, 0 failed. Secret scan of the 236 staged files: none found (only the known fake values in `tests/sec-group-b.test.ts`). Left out of the commit: the promo video (630 MB) and the unfinished Patrick report folder.
- **Release:** commit `efb4022` (236 files), branch `desktop-electron` and tag `desktop-all-8` pushed by Claude on the owner's "deploy" at about 16:10 UTC. CI run #13 ("Desktop installers"): Windows, Mac Apple Silicon, Mac Intel and Linux built, then the upload passed.
- **Checked after:** `/v1/downloads` gives 1.0.13 for all three (updated 16:22:56 UTC). `Manasites-Setup-1.0.13-x64.exe` (158,064,942 bytes), `Manasites-1.0.13-arm64.dmg` (188,873,255) and `Manasites-1.0.13-x64.dmg` (197,055,127) answer 200. `windows/latest.yml` says 1.0.13 with the 3 release-note lines.
- **After:** Windows apps on 1.0.12 update themselves (1.0.12 still installs on quit; from 1.0.13 the app asks first). Mac apps on 1.0.12 show "Update to 1.0.13" at the bottom of the side bar: the first real Mac test of the button (TODO). Axiom: install 1.0.13, type the store password in the new box, press Save and resume.

## Update 2026-12-14 (51): download page: Mac hint under the Mac cards (site: standing permission; owner: "fix this")

- **Why:** the owner's screenshot: the "On a Mac? …" hint sat under the Windows card, with a large empty gap below it.
- **Change (`site/download.html`, `download.css`, `download.js`):** the hint is the card grid's last item: under the two Mac cards on screens of 760 px and wider (full width for phones and other systems), after the Mac cards on phones; balanced lines that break between sentences (quoted phrases never split); the section's bottom space is smaller (`clamp(40px, 5vw, 72px)`). Also: from 760 to 1099 px the yellow "Your computer" tag covered "Windows"; there it now sits on the card's top border.
- **Checked:** the change first on the live page in my own tab (1292 px), then the real code from a local copy at 390, 780, 860 and 1000 px: the hint's left edge equals the Mac card's, no sideways scroll, the tag no longer overlaps. After the deploy: live page `20261214-171417-efb4022`: the hint is in the grid at the Mac card's edge, all three cards say 1.0.13. Picture: `_deliverables/2026-12-14_download-hint/after-live-1292.png`.

## Update 2026-12-14 (52): Cloud updated to the current code and rules (owner: "yes update the cloud", then "yes … cloud and desktop app need to be in sync")

- **Why:** the desktop app (1.0.13) and the web app were current, but the Cloud still ran the release of 2026-11-29 (`20261129-055416-57e60671a307`, recipe `2026.11.29-steps.5`, built from a dirty tree). The store-safety rules in the recipe reach builds only through the Cloud.
- **The owner was told first** what the update holds: the recipe changes, the Manasites names (old headers still accepted), remember-me sign-in, the invite and email-domain checks, and the Stripe top-up / auto-recharge / tax code; plus database step 10.
- **Pre-checks:** no Cloud log lines in the 30 minutes before; 0 open credit holds; one build row `running` (Axiom, paused since 2026-12-12, waits for the store password; a paused build takes the new recipe when it resumes, no version guard); 81 GB disk free; backup tool present; nothing uncommitted under `cloud/`, `scripts/`, `deploy/`, `engine/`, `templates/`. No new required settings (the four start-up checks are unchanged; 11 new optional settings, all `STRIPE_*` plus `CLOUD_EMAIL_DOMAIN_CHECK` and `CLOUD_WEB_REMEMBER_DAYS`).
- **Deploy:** `deploy/deploy.sh`: smoke test passed; backup `/var/backups/themebot-cloud/cloud-20261214T171938Z-pre-deploy-20261214-171933-efb4022daabb.sqlite.gz` (184K); release `20261214-171933-efb4022daabb` (commit `efb4022`, not dirty, recipe `2026.12.02-steps.11`) healthy. Rollback: `HOST=179.197.243.215 SSH_KEY=~/.ssh/themebot_vps_ed25519 ./deploy/deploy.sh --rollback`.
- **Database:** `user_version` 9 → 10 (additive): `credit_ledger.test` (0 rows marked), tables `auto_recharge` and `auto_recharge_attempts` with 2 indexes. Same row counts as the pre-deploy backup (3 accounts, 36 ledger rows, 1 invite code, 2 redemptions).
- **Checked after:** `/v1/health` ok; the signing public key is the same as before (installed apps keep working); 6 of the 8 changed recipe files are byte-identical to the repo, `knowledge/lessons.md` and `models.md` differ only by Windows line ends (same text); `/v1/downloads` gives 1.0.13 for all three; log since the switch: 0 errors, 2 expected warnings (`STRIPE_SECRET_KEY` not set: card checkout is off; Lemon Squeezy webhook secret not set). In the owner's Chrome: still signed in, Settings → Credits loads the balance from the Cloud, Admin → Purchases (2), Invite codes (Open 0, Expired 1: the only code expired 2026-12-11), Builds: no console errors.
- **Not changed:** Caddy (the Security Group A header rules still need their own OK), the web app, the site.

## Update 2026-12-15 (53): desktop release `desktop-all-9` (1.0.14) + web app (owner: "deploy")

- **Ships:** the store password fix (Save never stored the password on the build; Remove keys never cleared the build's keys; `db.setFactoryJobCredentials`, a Shopify check at Save, the saved store's password as a fallback), stop messages that say what to do (timeline stop row, Enter store password button, the stop box scrolls into view), D2 one build per store (app side; the Cloud side waits, below), the Waiting state, the download page Mac hint. 3 "What's new" lines in `desktop/release-notes.md`.
- **Checks before:** `tsc` clean; full suite 1,596 passed, 7 skipped, 0 failed. Secret scan of the 30 staged files: none (only the known fake test passwords). `_deliverables` left out.
- **Release:** commit `a9d36be` (30 files), branch `desktop-electron` and tag `desktop-all-9` pushed at 18:43 UTC → CI run #14 ("Desktop installers").
- **Found during the deploy (owner: "why can't I start the new build?"):** "Start building" dropped every normal mouse click in 1.0.13, and 1.0.14 still has it: the steady-click guard compared the button's left edge, and the pressed button shrinks to 98 %. Fixed (centre, `anchorOf`), proved in headless Chrome (held 10 / 120 / 300 ms), wizard tests 19/19. Full suite after the fix: 1,595 passed, 1 timeout in `build-chat.test.ts` (Axiom was building on the same PC); that file alone: 8/8. Workaround for desktop users: click Start building, then press Enter. Needs a desktop 1.0.15 (asked).
- **Web app:** backup `/root/db-backups/vibeport-20261214-184342-before-1.0.14-batch.dump` (67,610 bytes, 12 tables, chmod 600), no migration. `deploy-app.sh --app` (no running web build) → `20261214-184803-a9d36be` + the click fix (working tree), `https://app.manasites.com/` → 200, service active, 0 errors / warnings in 5 min. Live bundle has "Type the store password first", "Enter store password", "did not start again", "Waiting to start" and the centre check; the live server has `setFactoryJobCredentials` and the wrong-password message.
- **Cloud (D2, migration 11):** held until no build runs in the owner's app (Axiom was building at 18:41 UTC; a Cloud restart between steps pauses a build with "can't reach its servers"). 1.0.14 works with the current Cloud: the Cloud ignores the new fields, the app ignores a failed heartbeat.
- **CI run #14 failed (GitHub, not our code):** Windows, Linux and Mac Intel built; Mac Apple Silicon was cancelled after 15 minutes in the queue ("The job was not acquired by Runner … Due to capacity constraints, jobs targeting macOS arm64 runners …"), so the upload was skipped. `/v1/downloads` still gives 1.0.13. The next run's number makes the next release 1.0.15 (asked: with the click fix and the Profile page).

## Update 2026-12-15 (54): Cloud with D2 one build per store, migration 11; test builds ended (owner: "deploy", then "stop all cloud builds these nothing but test")

- **Waited for:** no build running in the owner's app (a restart between steps pauses a build). The owner stopped Axiom at 19:00 UTC.
- **Test builds ended:** backup `/var/backups/themebot-cloud/cloud-20261214T190151Z-before-abort-test-builds.sqlite.gz` (chmod 600), then the 3 builds still marked running (all the owner's Axiom tests from DESKTOP-S2HEFJO on `v7qtng-ms`: `bld_zbWs1-79GHWLiDMW`, `bld_L6SVkrf62yFCCFXz`, `bld_sGewr2-QYv-v-JfM`) set to `aborted` ("Stopped by the owner: test build (2026-12-15)."). 0 open credit holds. 0 unfinished builds after.
- **Pre-checks:** nothing uncommitted under `cloud/`, `scripts/`, `deploy/`, `engine/`, `templates/`; no Cloud log lines in the 10 minutes before; 81 GB free. No new required settings.
- **Deploy:** `deploy/deploy.sh`: smoke test passed; backup `/var/backups/themebot-cloud/cloud-20261214T190211Z-pre-deploy-20261214-190206-a9d36be128df.sqlite.gz` (292K); release `20261214-190206-a9d36be128df` (commit `a9d36be`, recipe `2026.12.02-steps.11`) healthy. Rollback: `HOST=179.197.243.215 SSH_KEY=~/.ssh/themebot_vps_ed25519 ./deploy/deploy.sh --rollback`.
- **Database:** `user_version` 10 → 11 (additive): column `builds.alive_at`. Row counts unchanged (3 accounts, 3 builds, 36 ledger rows).
- **Checked after:** `/v1/health` ok; log since the switch: 0 errors, the 2 expected warnings (Stripe and Lemon Squeezy secrets not set); the owner's installed 1.0.13 still signed in and online (Agency plan).

## Update 2026-12-15 (55): desktop release `desktop-all-10` (1.0.15) started; download page without the Intel Mac card (owner: "just push for mac mini no need older apple versions", "yes hide the intel card"; site: standing permission)

- **Release:** commit `cc9dfa4`, tag `desktop-all-10` → CI run #15 (1.0.15): Windows, Apple Silicon Mac, Linux. The Intel Mac build is removed from `.github/workflows/desktop.yml`; Intel Macs keep 1.0.13 (the Mac update check asks only for its own chip). Ships 1.0.14's changes + the Start building click fix + the Profile page.
- **Download page (`site/download.html`, `download.js`, `download.css`):** two cards (Windows, Mac Apple Silicon), two columns from 760 px (max 880 px); the Mac hint says the Mac app needs Apple Silicon (M1 and newer); a Chromium browser on an Intel Mac reads "This Mac has an Intel chip … so it does not run on this Mac" and no card is marked; a Mac browser that does not tell its chip (Safari, Firefox) gets the Mac card marked plus the hint. Test: `tests/download-page-no-intel.test.ts`.
- **Checked:** locally in headless Chrome (Windows 1440 / 390, Apple Silicon Mac 1440, Intel Mac 900, Mac without chip info 1100): right card marked, right hint, no sideways scroll. Live after `deploy-app.sh --site` (`20261214-191029-cc9dfa4`): `https://manasites.com/download` at 1440 and 390 px shows the two cards with links, no "Intel" anywhere, no sideways scroll.
- **1.0.15 published:** CI run #15 passed (Windows, Apple Silicon Mac, Linux, upload) at 19:16 UTC. `/v1/downloads` gives 1.0.15 for Windows and Apple Silicon Mac (Intel stays 1.0.13, no longer shown). `Manasites-Setup-1.0.15-x64.exe` (158,066,211 bytes) and `Manasites-1.0.15-arm64.dmg` (188,872,287) answer 200; `windows/latest.yml` says 1.0.15.

## Update 2026-12-15 (56): download page layout fix (owner: "so ugly layout and text fromatting"; site: standing permission)

- **Why:** after (55) the two cards stopped at 880 px with an empty right side, and the Mac note hung under the Mac card alone, broken at "(M1 and / newer)".
- **Change (`site/download.css`, `download.html`, `download.js`):** the cards span the full width in two equal columns (the same edges and 20 px gap as the boxes below); from 1000 px each card is one row (logo, name, chip, version left; Download button right); the "Your computer" tag sits on the card's top edge there; "(M1 and newer)" never breaks inside; the note is one line under both cards ("The Mac app needs Apple Silicon (M1 and newer). Not sure? Apple menu → About This Mac shows your chip."), normal wrapping on phones.
- **Checked:** locally at 1770, 1280, 1000, 900 and 390 px (cards, steps, boxes and note share the same left and right edges; no sideways scroll) and the 5 visitor cases; tests 40/40. Live `20261214-191900-cc9dfa4`: `https://manasites.com/download` at 1770, 1000 and 390 px, both cards 1.0.15 with links, no "Intel", no sideways scroll.

## Update 2026-12-15 (57): desktop release `desktop-all-11` (1.0.16): build speed on the build card, AI-busy wait, auto-resume (owner: "yes build the speed chip and fixes and deploy")

- **What ships:** the "Speed" chip on the build card (1 to 4 pages at the same time, changed while the build runs; the next free slot uses it), the same choice on the review screen, Settings keeps the default. AI busy (429/529) is no longer a plan limit: a step waits 1, 2, 4 min and tries again, the build makes 1 page less for 10 min, then stops with "AI engine busy" and resumes by itself 15 min later. A plan-limit stop reads the reset time and resumes by itself 1 min after it. Also the local fixes since 1.0.15: Profile row in the side bar, folded side bar expand button, Start building takes the user to a missing field, web Profile page and phone menu item.
- **Tests:** `tsc` passed; full suite 1,624 passed, 0 failed; a second full run had 2 timeouts while a build used the PC (`build-chat`, `hosted`), and both files passed alone (25/25).
- **Checked on screen (headless Chrome, `playwright-core` + the installed Chrome, read-only on the owner's running build; the speed calls faked):** chip and menu in light and dark, 760, 1280 and 1770 px, 7.4 / 12 / 16 GB memory, the AI-busy state; review screen cards at 760 and 1280 px, light and dark. No sideways scroll, no page errors.
- **Release:** commit `0669cf3`, tag `desktop-all-11` → CI run #16 (Windows, Apple Silicon Mac, Linux).
- **Web app (standing permission):** backup `/root/db-backups/vibeport-20261214-205824-before-1.0.16-speed.dump` (67,606 bytes, 12 tables, chmod 600), no migration. `deploy-app.sh --app` (the guard found no running web build) → `20261214-205831-0669cf3`, `https://app.manasites.com/` 200. Carries the Profile page, rail and Start building fix; the speed chip is hidden on the web (bundle checked; the speed routes answer 401 to a visitor and are not in `HOSTED_ROUTES`).
- **1.0.16 published:** CI run #16 passed (Windows, Apple Silicon Mac, Linux, upload) at 21:15 UTC. `/v1/downloads` gives 1.0.16 for Windows and Apple Silicon Mac (Intel stays 1.0.13). `Manasites-Setup-1.0.16-x64.exe` (158,070,830 bytes) and `Manasites-1.0.16-arm64.dmg` (188,875,143) answer 200; `windows/latest.yml` says 1.0.16.

## Update 2026-12-15 (58): desktop release `desktop-all-12` (1.0.17): no false "sign-in stopped working" after a Temp clean-up (owner: "go")

- **Why:** the owner's 1.0.15 said "Your Claude CLI sign-in stopped working (expired?): spawn …claude.exe ENOENT" while AXIOM_TRIAL_2 built fine. The sign-in check runs in `%TEMP%\sectionos-probe`, which the app made once per start; a Temp clean-up removed it, and on Windows a spawn in a missing folder fails with ENOENT. A reload would have shown "Connect your AI". The folder was made again by hand; the installed app then said connected (`oauth-cli`).
- **Change:** `server/claude-connect.ts` makes the folder again before every check (trust is still set once). `tests/claude-probe-dir.test.ts` (own Temp folder, node as the program) fails on the old code and passes now. Release notes: the 1.0.16 busy line was over the 110-character limit of the update window; it is shorter now.
- **Tests:** `tsc` passed; full suite 1,625 passed, 1 timeout under load (`sec-ssrf`), which passed alone (70/70 with the new test).
- **Release:** tag `desktop-all-12` (commit `7716dd9`) → CI run #17 (1.0.17): Windows and Linux built; Mac Apple Silicon was cancelled after 15 minutes in the queue ("The job was not acquired by Runner …", GitHub capacity for macOS arm64), so the upload was skipped and 1.0.17 was never published. No web app or Cloud change.
- **Retry:** tag `desktop-all-13` on the same commit → CI run #18 (1.0.18) passed (Windows, Apple Silicon Mac, Linux, upload) at 22:15 UTC. `/v1/downloads` gives 1.0.18 for Windows and Apple Silicon Mac (Intel stays 1.0.13). `Manasites-Setup-1.0.18-x64.exe` (158,070,774 bytes) and `Manasites-1.0.18-arm64.dmg` (188,874,943) answer 200; `windows/latest.yml` says 1.0.18.

## Update 2026-12-15 (59): web app with build guards, a live build page, Rebuild fixes and the store proxy (off) (owner: "all accepted go all donmt stop"; web app: standing permission)

- **What ships on the web:** G6 (uploads to one store take turns) and G7 (two pages that share a template or a file never run side by side) for web builds; the build page asks again when it is seen or focused, and only the newest answer counts; Rebuild asks for the store password first ("Save and rebuild"), its box says what it keeps, the build map counts the last run's pages apart ("28 from the last run"), Live code shows old files as they are; the store password button no longer squeezes on phones. The store proxy is in the code but OFF (`MANASITES_STORE_PROXY` is not set).
- **Tests:** `tsc` passed; full suite 1,665 passed, 3 failed: one source check that the change made out of date (updated, 9/9), and two that passed alone (`build-store-orphans`, `session-registry`, 12/12). After the last fixes: 138 related tests passed.
- **Checked on screen (headless Chrome, `playwright-core` + the installed Chrome, read-only on the owner's running build, answers rewritten in the test):** build map counters at 390, 1024, 1280 and 1440 px, light and dark, 1 / 28 / 998 last-run pages; the password box at 320, 390, 768 and 1280 px; the Rebuild box at 390 and 1280 px; Live code with old and new files. No sideways scroll, no page errors, nothing sent to the app.
- **Web app:** backup `/root/db-backups/vibeport-20261214-230248-before-guards-proxy.dump` (67,610 bytes, 12 tables, chmod 600), no migration. Commit `9edc751`, `deploy-app.sh --app` (the guard found no running web build) → `20261214-230255-9edc751`, `https://app.manasites.com/` 200, the sign-in page loads with no script errors, the new text is in the bundle, and `/api/factory/jobs/x/store/…` and `/mint-token` answer 404 from outside.
- **Not deployed (needs "deploy"):** desktop release (G4/G5 computer limits, G6 for desktop builds, the Windows covered-window fix) and the Cloud (G7 for desktop builds; recipe `2026.12.15-steps.12` with the "every store call through `client()`" rule).

## Update 2026-12-15 (60): desktop 1.0.19 + Cloud + web app: Mac sign-in fixes, app.log, build guards for desktop (owner: "yes fix the mac bugs then deploy all")

- **What ships:** desktop 1.0.19 (Windows, Apple Silicon Mac; Intel stays 1.0.13): G4/G5 (at most 4 pages at once on one computer, starts 20 s apart, a 0.6 GB memory floor), G6 for desktop builds, the Windows covered-window fix and the frozen build page fix, the Rebuild fixes (password first, "Save and rebuild", what it keeps, last-run pages counted apart), the phone button fix; the Mac sign-in fixes (the Keychain is asked for "Claude Code-credentials", attributes only; honest "If you've signed in ..." wording when it can't tell; a failed "Use my Claude CLI login" shows the check's own words and the next step and writes them to server.log); `logs/app.log` for window errors and crashes (log only, secrets scrubbed, 2 MB + one old copy). Cloud: G7 for desktop builds and the recipe's "every store call through `client()`" rule. Web app: the AI engine's file tools also take `path` when `file_path` is null or empty.
- **Tests:** `tsc` passed; full suite 1,683 passed, 6 skipped, 1 failed: the release-notes check (a line of exactly 110 characters; shortened, then 1/1 passed). Mac sign-in screen checked headless (faked answers) at 390, 768 and 1280 px, light and dark, with a 300-character reason: no sideways scroll, no page errors.
- **Cloud:** `deploy.sh` (no running build seen in the Cloud log for 30 minutes; no migration) → `20261215-035513-48b7ca595ca2`, recipe `2026.12.15-steps.12`, pre-deploy backup `/var/backups/themebot-cloud/cloud-20261215T035518Z-pre-deploy-20261215-035513-48b7ca595ca2.sqlite.gz` (1.1 MB); `/v1/health` ok.
- **Web app (standing permission):** backup `/root/db-backups/vibeport-20261215-035534-before-mac-fixes.dump` (67,613 bytes, 12 tables, chmod 600), no migration. `deploy-app.sh --app` (the guard found no running web build) → `20261215-035538-48b7ca5`, `https://app.manasites.com/` 200, sign-in page loads with no script errors.
- **Desktop release:** commit `48b7ca5`, tag `desktop-all-14` → CI run #19 passed (Windows, Apple Silicon Mac, Linux, upload) at 04:05 UTC. `/v1/downloads` gives 1.0.19 for Windows and Apple Silicon Mac; `Manasites-Setup-1.0.19-x64.exe` (158,079,334 bytes) and `Manasites-1.0.19-arm64.dmg` (188,879,979) answer 200; `windows/latest.yml` says 1.0.19. Mac users install it by hand (the Mac app is not signed, so it can't update itself).

## Update 2026-12-15 (61): web app: the match check opens each page of an .html site at its own file

- **Why:** Patrick's Warrior Council web build (a kimi.place site made of separate .html pages) stopped "exhausted" at 45% after 8 checks. On that host "/about" shows the home page with HTTP 200, and the page itself is "/pages/about.html". The check compared all 9 other pages with the home page (section presence 27%, while the text that was compared matched 86%), and link checks expected "/pages/pages-about.html". Fix round 2 had already said so and changed nothing.
- **Fix (`8f24416`):** `templates/factory/qa/qa-shared.mjs` and `qa-capture/capture-lib.mjs`: when the inventory's home page is an .html file, each route opens its own file ("app/pages/about.html" -> "/pages/about.html"); .html links map to routes; a saved React side read with the old rule is not reused. Other sites: no change. Tests: `tests/qa-html-site-addresses.test.ts` (7, with a browser) and 11 other check test files passed; `tsc` passed. Checked against the real site: the old rule opened the home page for all 10 pages; the new rule opens each page's own file (all 200, right titles).
- **Deploy (standing permission):** backup `/root/db-backups/vibeport-20261215-170856-before-html-site-check.dump` (70,249 bytes, 12 tables), no migration. `deploy-app.sh --app` -> `20261215-170856-8f24416`; `https://app.manasites.com/` 200, the sign-in page loads with no script errors; the live release holds the new rule in both files. Each check copies the newest check scripts into the build, so Warrior Council gets the fix at its next check.
- **Not yet:** desktop builds get `capture-lib.mjs` with the next desktop release; the Cloud's link scorer (`cloud/src/qa/routing.ts`) still maps "/pages/about.html" the old way (Cloud deploy).

## Update 2026-12-15 (62): landing page price: $500/month for the first 100 agencies, $1,000/month regular (Patrick's advice; owner: "do this part"; site: standing permission)

- **Released:** landing page `20261215-172007-ea9e23b` with `deploy/app/deploy-app.sh --site`.
- **Changed:** the one plan card shows a "Founding price: first 100 agencies" tag, $500/month, and "$1,000/month regular price" struck through. The download page line says the same. No live counter, no "spots left".
- **Checked:** `tests/site-pricing.test.ts` 5/5 (now also fails on any "$499" in `site/`); local screenshots at 1440 and 390 in `site/_qa/2026-12-15-price-1000/`; the live HTML on manasites.com and /download carries the new lines and no "$499".
- **Not changed:** Stripe test catalog `scripts/stripe/setup-test-catalog.mjs` still has 49900/478800 for the desktop plan (card checkout isn't open; owner decides).

## Update 2026-12-15 (63): web app + desktop 1.0.20: the match check never compares a page with the home page (owner: "u nbeed fix this and deploy to both app , and web apop")

- **Why:** Warrior Council stayed at a false 45%: pages it could not find opened the home page, so every page was compared with it. The old "95% same text" test missed it (the site's scripts change some words on each load: 87%).
- **What:** commit `4a09469` (`templates/factory/qa/qa-shared.mjs` + `templates/factory/qa-capture/capture-lib.mjs`, same block): a page with the home page's title, first heading and most of its words is the home page again; the check then opens the page through the home page's own menu link and keeps the address (`qa/state/react-addresses.json`); with no link the page is "not compared" (never scored, no fix round). More than half not readable → no score, no fix round (desktop now too: `server/factory/qa-cloud.ts` `homeLookalikeFailure`). Customer text in `server/factory/customer-text.ts`.
- **Checked:** 6 real sites with no page list: Warrior Council .html site found 8 of 9 pages by link (1 has no link); 3d furniture, Omari Rose, cinamtic flight, Hearth and Wick: no real page marked as home. Checker tests 13 files pass, full suite 147 files pass (1 opt-in skipped), tsc clean.
- **Released:** DB backup `/root/db-backups/vibeport-20261215-182025-before-wrong-page-guard.dump` (12 tables); web app `20261215-182025-4a09469` (live files hold `checkRightPage`, page loads, no script errors). Desktop: release notes commit `abdadba`, tag `desktop-all-15`, run #20 success; `/v1/downloads` windows + macArm 1.0.20 (installer 158 MB and dmg 189 MB answer 200), `windows/latest.yml` says 1.0.20. macIntel stays 1.0.13 (no Intel build in CI).
- **Not done:** the Cloud's link scorer (`cloud/src/qa/routing.ts`) does not map .html addresses yet: needs a Cloud deploy, owner's OK. Patrick's Warrior Council build still shows 45% until he presses Run check (free).

## Update 2026-12-16 (64): web app + desktop 1.0.21: Live code opens a full-screen chat workspace with versions and rollback (owner: "do it asap ... for both web and desktop", then "contiue" + "and deploy")

- **What:** commit `4deeabb`. The Live code tab opens a workspace over the whole window (Kimi-style, the owner's screenshot): chat left, page picture or live code right; version cards V1 As built, V2…, Roll back to Vn (free), Undo rollback; the web Chat tab merged into it. Server: version numbers, `POST /jobs/:id/chat/versions/:id/rollback` and `/chat/rollbacks/:id/undo` (no AI, no credit hold), failed applies waived ("Not charged"), phone-only requests. Desktop: the chat runs on the owner's own AI engine plan (build engine setting), with a narrow Claude Code permission list (plan: read only; apply: the planned files only, plain names; no shell, agents or web).
- **Built by:** 2 parallel agents (server, UI) against a shared contract in `src/factory/chatTypes.ts` + `src/factory/api.ts`; I reviewed both and added the plain-name rule for write permissions (`tests/chat-permissions.test.ts`).
- **Checked:** full suite 151 files pass (1 opt-in skipped), tsc clean; UI screenshots at 1280/1440/1920/390, light/dark/Calm, web + desktop mode, 0 and 12 versions, 90-letter name, waived apply, rollback lock (fake AI engine, scratch data). Live: the owner's "WC" build in Chrome: Live code opens full screen with the earlier chat, the page picture loads (about 20 s: full-size PNG, open TODO item), no console errors, Esc returns to the build page.
- **Released:** DB backup `/root/db-backups/vibeport-20261215-195653-before-chat-workspace.dump` (12 tables). First web build failed on this PC: disk full (`ENOSPC`, 5.3 GB free after); the second try worked: web app `20261215-195813-4deeabb`, service active, live bundle has the new routes. Desktop: tag `desktop-all-16` on `4deeabb` (release notes in that commit). CI run #21 success; `/v1/downloads` windows + macArm 1.0.21 (installer 158 MB and dmg 189 MB answer 200), `windows/latest.yml` says 1.0.21. macIntel stays 1.0.13.

## Update 2026-12-16 (65): web app + desktop 1.0.22: chat v2 (history, pictures, model picker, edit, stop…), engine budget fix, web mic (owner: "go all and build in parallel", then "go")

- **Why:** the owner rejected chat v1 ("so much unfinished stuff … plan this properly with Fable … each individual thing mapped properly and clean UI").
- **Plan:** Fable agent with web research (Kimi, ChatGPT, Claude.ai, Gemini, Lovable, Bolt, v0, Replit, Cursor): `_deliverables/2026-12-16_chat-workspace-v2/Chat-Workspace-v2-Plan.md`; owner OK'd all 6 defaults.
- **Built:** step 0 contract (`cc11bbe`), 3 parallel agents (server, shell, thread+composer: `85e4d12`), an end-to-end pass on a real local server with the fake AI engine, desktop + web, 390–1920, light/dark (12 fixes + the engine budget float bug in `engine/src/cost.ts`: `4aecab1`).
- **Checked:** full suite in two halves: 159 files pass, 1 opt-in skipped (1,848 tests); tsc clean. Screens: `_deliverables/2026-12-16_chat-workspace-v2/v2-shots/`. Live: the owner's "WC" build: the old thread is "Chat 1", the page picture loads in ~4 s, no console errors.
- **Released:** DB backup `/root/db-backups/vibeport-20261216-002509-before-chat-v2.dump` (12 tables); web app `20261216-002509-4aecab1` (service active, routes present). Caddy: `/etc/caddy/sites/manasites.caddy` gives app.manasites.com its own header snippet with `microphone=(self)` (backup `manasites.caddy.bak-20261216-002757`; validated as the caddy user with `themebot.env`, then reloaded); manasites.com and api.manasites.com keep `microphone=()` (checked with curl). Repo copy: `deploy/app/manasites.caddy` (`dbfe892`). Desktop: tag `desktop-all-17` on `dbfe892`. CI run #22 success; `/v1/downloads` windows + macArm 1.0.22 (installer 158 MB and dmg 189 MB answer 200), `windows/latest.yml` says 1.0.22. macIntel stays 1.0.13.
- **Not done:** the preview-bar fix is checked only on a local copy of Shopify's bar: the test store chhgad-mu is paused (Shopify shows "reactivate"), so it is left out of the release notes.

