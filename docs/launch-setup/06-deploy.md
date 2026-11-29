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
