# Plan: store connection optional, download the theme as a zip

**Status:** planned 2026-11-28. Owner decisions are recorded under "Decisions".

## Why

Today a build cannot start without a connected Shopify store (custom app Client ID + secret). That is the
biggest hiccup for new users. Shopify can import any theme zip (Online Store → Themes → Import → Upload
zip file, up to 50 MB), so a user can get the theme without connecting.

## What the research found

- **The server enforces the store**, not only the UI: `server/factory/routes.ts` `intakeJob` rejects a job
  without a `*.myshopify.com` URL, a 32-hex Client ID and an `shpss_` secret. `factory_jobs.store_url` and
  the key columns are `NOT NULL` (`migrations/002_factory.sql`).
- **Every build needs a store to render on.** The build pushes into an unpublished theme and the quality
  check renders each page with `?preview_theme_id=`. No offline Liquid renderer exists (Shopify CLI
  `theme dev` also needs a store). So "no store" really means "no store *of the user's*": the build runs
  on a store that Manasites owns.
- **Store setup writes data that a zip does not carry:** pages (handle + `template_suffix`), blog and
  articles, Files (images), products and collections, and menus `<prefix>-main-menu` / `<prefix>-footer`.
  The theme falls back to hard-coded links when its menus are missing.
- **Images** are Files on the build store. Sections use the `image` picker with an `image_url` text
  fallback that holds the build store's CDN URL.
- **The workspace holds the theme code**, but not always `config/settings_schema.json`,
  `config/settings_data.json` or `locales/`. The dev theme on the store is the complete copy.
- **No export exists yet.** `archiver` is already a dependency.
- **Shopify limits:** zip upload 50 MB; 20 themes per store; 250 dev stores per Dev Dashboard org;
  dev stores are free and always password-protected. Shopify CLI 4.8+ has `shopify store create dev`.
- **Pipedream Connect:** its managed Shopify OAuth client has `write_content` and `write_products`, but
  **no `write_themes`, no menus, no Files**. Production use needs the $99/month plan. Many unrelated
  merchants on our own OAuth client means a public Shopify app with review. Conclusion: not needed now.
  The existing custom-app keys stay the "connect" path. Revisit only if we publish a public Shopify app
  (then plain Shopify OAuth, no Pipedream).

## Decisions (owner, 2026-11-28)

1. **Build stores: web only.** Web builds without a user store run on a pool of Manasites dev stores.
   The desktop (agency) version keeps building on the agency's own store, and gets the zip download too.
2. **Setup pack + optional connect.** The download comes with a setup list and a products CSV. Users
   who connect a store get the full setup done for them. Users who do not connect do the setup by hand
   ("that's up to them").
3. **Default on the web: Download zip.** "Send it to my Shopify store" is the second choice.

## Phases

### Phase 1: theme zip export (both versions, no owner action)

1. New `server/factory/theme-export.ts`:
   - Read every asset of the job's dev theme from the store (Admin REST `themes/{id}/assets.json`).
   - Keep only theme folders: `assets blocks config layout locales sections snippets templates`.
   - Add `config/settings_schema.json`, `config/settings_data.json` and `locales/en.default.json`
     when missing, so Shopify accepts the upload.
   - Zip at the root (no wrapper folder). Refuse over 50 MB with a clear message.
   - Save the zip as `<workspace>/export/<slug>-theme.zip`, so it survives a store reset.
   - Never read the workspace root: no `API.txt`, `job.json`, `.claude/`, `qa/` or logs in the zip.
2. Routes: `POST /api/factory/jobs/:id/export` (make or refresh), `GET /api/factory/jobs/:id/theme.zip`.
   Hosted: add to `HOSTED_ROUTES`, owner check like the other job routes.
3. Auto-export when a build finishes (converged, or stopped with a theme).
4. UI `JobDetail`: "Download theme (.zip)" button plus the three import steps.
5. Tests: folder filter, required files, size limit, no workspace files.
6. Real check: import one exported zip into the test store `chhgad-mu` as a draft theme.

### Phase 2: setup pack

1. `GET /api/factory/jobs/:id/setup-pack.zip`, built from `qa/state/handles.json`, the inventory,
   `qa/state/images.json` and the seeded catalog:
   - `SETUP.html`: pages to create (title, handle, template to pick), menus with their links, blog
     posts, and the import steps. Plain language, printable.
   - `products.csv` in Shopify's product import format.
   - `images/`: every image, to upload in Content → Files.
2. Export sets each `image` picker to `shopify://shop_images/<file>` when the file name is known. The
   `image_url` fallback stays, so images show before the user uploads them. Check in the spike that
   Shopify accepts the upload with these values.
3. Check that the header and footer use the fallback links when the prefixed menus do not exist.

### Phase 3: web build stores (needs owner action)

1. **Owner:** create 3 free dev stores in the Manasites Dev Dashboard org ("Manasites Build 1–3"),
   install one "Manasites Builder" app on each, paste the keys on a new admin page **Build stores**.
2. Migration `008_build_stores.sql`:
   - `factory_jobs.delivery TEXT NOT NULL DEFAULT 'store'` (`store` | `download`).
   - `factory_jobs.build_store_id TEXT NULL`.
   - `factory_stores.pool BOOLEAN NOT NULL DEFAULT FALSE` (pool stores have no account).
3. `intakeJob`, hosted + `delivery: 'download'`: no store fields needed. Lease a free pool store (one
   build per store; the existing one-active-job-per-store check does this). If none is free, the build
   waits as "Waiting for a build slot" and the scheduler leases one when a store frees up.
4. On finish, fail or cancel: export (Phase 1) → reset the store (delete the dev theme, pages, blogs,
   products, collections, prefixed menus; keep Files) → free the store.
5. Later check or fix runs on a download build: lease a store again, push the theme from the saved
   zip, re-run store setup from the saved state, then run as usual.
6. Preview: build stores are password-protected, so the build page shows the checked page screenshots
   instead of a store link.
7. Admin **Build stores** page: busy/free, current build, last reset.

### Phase 4: UI and copy (about 60 places, list in the research notes of 2026-11-28)

- **Web:** New build starts with "How do you want the theme?" → "Download a theme zip (no store
  needed)" (default) or "Send it to my Shopify store". Download skips the store and keys steps.
  Stores page becomes optional. Update WelcomeCard, SignIn, Dashboard empty state, JobDetail finish
  steps, delete dialog.
- **Desktop:** store stays required. Add the download buttons and one line on the finish screen.
- **Landing:** FAQ "What do I need to start?" → your website; connecting a store is optional. Keep
  "your current theme stays live until you publish".
- **Docs:** HOSTED.md, README, FACTORY_STORE_SETUP.md (now optional), UI_CONTEXT.md + screenshots.
- **Setup video:** keep; label it "Connect your store (optional)". No re-render now.

### Phase 5 (later): one-click "Finish setup"

For download users who connect a store afterwards: create the pages, menus, products and Files, and
upload the theme as a draft, from the saved build. This reuses the store-setup step and `theme-sync`.

Two ways to connect for this step:

- **Custom-app keys** (today's Stores page): everything, including the theme upload, menus and Files.
- **Pipedream Connect** (owner has a paid Pipedream plan, 2026-11-28): one OAuth click, no keys. Its
  managed Shopify client covers pages, blog posts and products only (`write_content`,
  `write_products`); the user imports the theme zip by hand, menus use the theme's fallback links, and
  images keep loading from the build store. Shopify's consent screen names Pipedream, not Manasites.
  Server needs the Pipedream Connect project ID, client ID and secret in `/etc/vibeport-app/app.env` (`/etc/manasites-app/app.env` after the server move)
  (owner pastes them; never in chat or the repo). Full one-click (theme upload too) needs our own
  public Shopify app with Shopify's review; then plain Shopify OAuth, no Pipedream.

## Scale (owner asked: what about 100 customers?)

- **The limit is the server, not the stores.** Each build runs the AI engine and a headless browser;
  one VPS like ours runs a few builds at once. Not all customers build at the same time.
- **Build stores:** one build per store at a time. About 10 stores serve about 10 builds at once.
  Dev stores are free (250 per org; more orgs if needed).
- **Lease is atomic:** one `UPDATE … FOR UPDATE SKIP LOCKED` in Postgres, so builds on several servers
  never get the same store.
- **Fair queue:** first come, first served; one running download build per account.
- **Lazy reset:** a finished build keeps its data on its store until another build needs that store,
  so a later check or fix of the same build usually reuses the store with nothing to rebuild.
  When the store went to someone else, the build moves: a new draft theme, the theme files, and the
  pages, products, posts and menus again from the saved setup data.
- **Later:** a Shopify CLI script (`shopify store create dev`, CLI 4.8+) to make stores; worker
  machines that take builds from the same database queue; health checks that take broken stores out.

## Status (2026-11-28)

| Phase | State |
| --- | --- |
| 1 Theme zip | Done, tests pass |
| 1 Real import check | Done (chhgad-mu) |
| 2 Setup pack | Done, tests pass |
| 2 Images snap in | Done, proven on chhgad-mu |
| 3 Build stores | Code done, tests pass |
| 3 Live test | Needs build stores |
| 4 UI + copy | Done, checked in demo |
| 5 Finish setup | Later |

## Deploy rules

- Web app: standing OK, with a DB backup first.
- Migration 008 and any Cloud recipe change: ask first.
- Creating the build stores: owner does it, or says OK for Claude to do it in Chrome (never in a
  client org; check the org switcher shows the Manasites org).

## Risks

- ~~Shopify may reject `shopify://shop_images/…` values for missing files.~~ Checked 2026-11-28 on
  chhgad-mu: the upload works, the value is kept, the picker shows empty and the URL fallback renders.
- Images keep loading from the build store's CDN until the user uploads them. Files are kept on the
  build stores for that reason.
- Dev stores are meant for development. Building themes on them fits that use, but the owner should
  read Shopify's Partner terms before scale.
