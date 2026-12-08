# Showing a live preview of an unpublished Shopify theme inside Manasites

State on 2026-12-05. All web sources were opened on 2026-12-05 unless a line says "search summary only".

How to read these notes:

- I did not call any Shopify store or API (read-only task). So I did not measure live response headers or cookies. Each place where a 5-minute live test is needed is listed under "Gaps".
- Pages were read through a fetch tool that summarises. Re-check exact quotes and clause numbers before legal use.
- "Search summary only" means I saw the fact in a search result and did not open the page.
- Local code facts point to files in `C:\patrick_workspace\SHOPIFY_APP\themebot-desktop`.

## 1. Can a Shopify storefront page be shown in an `<iframe>` on another domain?

### Takeaway
No, not by default. Shopify storefronts send frame-blocking headers, and the merchant cannot change them in the admin or in theme code. Only Shopify Support can turn the protection off, per store, and never for checkout or the admin.

### Cited Findings
- A Shopify staff member (Shay, May 28, 2024) said the frame protection "is enabled by default for all online stores as a preventative measure". Merchants can ask authenticated Support to turn it off, for the storefront only. The setting is "either fully ON or fully OFF". — [Shopify Community thread](https://community.shopify.com/t/unnecessarily-strict-and-uncustomizable-http-response-headers-x-frame-options-csp/90216)
- The same staff reply: "It's not possible to disable this in order to access the admin OR our checkout inside an iFrame." — [Shopify Community thread](https://community.shopify.com/t/unnecessarily-strict-and-uncustomizable-http-response-headers-x-frame-options-csp/90216)
- The first post in that thread (January 2022, older) reports the headers `X-Frame-Options: DENY` and/or `Content-Security-Policy: frame-ancestors 'none'`, set on the server and not editable by the merchant. — [Shopify Community thread](https://community.shopify.com/t/unnecessarily-strict-and-uncustomizable-http-response-headers-x-frame-options-csp/90216)
- A February 2024 thread reports `frame-ancestors 'none'` on storefronts. It blocks even same-origin iframes inside a theme. No staff reply and no theme-level fix. — [Shopify Community thread](https://community.shopify.com/t/csp-blocking-same-origin-iframes-in-themes/294353)
- `frame-ancestors` "specifies valid parents that may embed a page using `<frame>`, `<iframe>`, `<object>`, or `<embed>`". `'none'` means "This resource may not be embedded." A `<meta>` tag cannot set it. The browser checks every ancestor. — [MDN, frame-ancestors](https://developer.mozilla.org/en-US/docs/Web/HTTP/Reference/Headers/Content-Security-Policy/frame-ancestors)
- Shopify's developer docs on iframe protection are about apps in the admin, not storefronts. — [shopify.dev, set up iframe protection](https://shopify.dev/docs/apps/build/security/set-up-iframe-protection)
- Shopify frames storefronts in its own products. The Theme Store shows theme demos in a cross-origin iframe. — [Shopify dev forum, Nov 26, 2026](https://community.shopify.dev/t/theme-demo-in-safari-ios-iframe-empty-cart-after-adding-to-cart-40-drop-in-view-to-trial-conversion/40108)
- The theme editor also renders the storefront in a preview iframe. — [Shopify dev forum bug report](https://community.shopify.dev/t/theme-editor-injects-a-duplicate-script-type-importmap-into-the-preview-iframe-breaks-all-module-imports-in-firefox/35700) (search summary only)
- For dev stores, a "demo link from a Shopify Theme Store or App Store listing" skips the password page. — [shopify.dev, dev stores](https://shopify.dev/docs/storefronts/themes/tools/development-stores)
- Manasites' own web app also blocks this today. Its CSP has `frame-src https://www.youtube-nocookie.com` only. — local file `server/index.ts` line 43

### Inferences
- A plain `<iframe src="https://<store>.myshopify.com/?preview_theme_id=...">` on app.manasites.com will fail in every browser. The browser refuses the frame before any cookie question starts.
- Shopify lets its own domains (admin, Theme Store) frame storefronts. No source shows a way for a third-party domain to join that list.
- A Support request per store does not scale. It also weakens clickjacking protection for the customer's store. Do not build on it.
- Any iframe route also needs a change to the Manasites CSP (`frame-src`).

### Gaps
- I found no official Shopify doc or changelog entry about framing storefronts. The only official statement is the 2024 staff forum reply.
- I did not confirm the exact headers that a build store sends in December 2026. Test: run `curl -sI "https://<build-store>.myshopify.com/password"` and read `x-frame-options` and `content-security-policy`.
- I do not know if `preview_theme_id` or the visitor preview domain (`*.shopifypreview.com`) changes the frame headers.

## 2. Do the password page and the preview session work inside a cross-site iframe (cookie rules in 2026)?

### Takeaway
Even if framing were allowed, the session would be unreliable. The storefront password and the preview session use cookies. In a cross-site iframe these are third-party cookies. Chrome still allows them by default. Safari, Brave and Chrome Incognito block them, and Firefox partitions them.

### Cited Findings
- Chrome: "Google Chrome doesn't block third-party cookies by default, only in Incognito mode, or when users explicitly set it to block third-party cookies". — [MDN, Third-party cookies (page modified June 15, 2026)](https://developer.mozilla.org/en-US/docs/Web/Privacy/Guides/Third-party_cookies)
- Firefox: Total Cookie Protection is on by default. It "gives third-party cookies a separate cookie jar per site". — [MDN, Third-party cookies](https://developer.mozilla.org/en-US/docs/Web/Privacy/Guides/Third-party_cookies)
- Safari: tracking prevention (ITP) is on by default with similar protections. In Safari, "allowing access to third-party cookies per frame can only be done at the code level, via the Storage Access API". — [MDN, Third-party cookies](https://developer.mozilla.org/en-US/docs/Web/Privacy/Guides/Third-party_cookies)
- Brave "blocks tracking cookies by default". Edge blocks trackers from unvisited sites. — [MDN, Third-party cookies](https://developer.mozilla.org/en-US/docs/Web/Privacy/Guides/Third-party_cookies)
- A cookie with no `SameSite` attribute defaults to `Lax` in Chromium browsers. A cross-site iframe needs `SameSite=None`, and that needs `Secure`. — [MDN, Third-party cookies](https://developer.mozilla.org/en-US/docs/Web/Privacy/Guides/Third-party_cookies)
- Google decided on April 22, 2025 to keep its current approach and not show a new third-party cookie prompt in Chrome. — [Google Privacy Sandbox blog](https://privacysandbox.google.com/blog/privacy-sandbox-next-steps)
- On October 17, 2025 Google retired most Privacy Sandbox APIs. It kept CHIPS, FedCM and Private State Tokens. It retired Related Website Sets, including `requestStorageAccessFor`. — [Google Privacy Sandbox blog](https://privacysandbox.google.com/blog/update-on-plans-for-privacy-sandbox-technologies)
- CHIPS needs the site that sets the cookie to add the `Partitioned` attribute. — [MDN, Third-party cookies](https://developer.mozilla.org/en-US/docs/Web/Privacy/Guides/Third-party_cookies)
- The Storage Access API must be called by the embedded page, after a user click, in each frame. Chrome and Safari show a prompt. Firefox denies the request if the user did not use the embedded site as a first party in the last 30 days. — [MDN, Storage Access API](https://developer.mozilla.org/en-US/docs/Web/API/Storage_Access_API)
- A sandboxed iframe needs `allow-storage-access-by-user-activation`, `allow-scripts` and `allow-same-origin` before it can ask for storage access. — [MDN, Storage Access API](https://developer.mozilla.org/en-US/docs/Web/API/Storage_Access_API)
- Shopify's cookie policy describes `storefront_digest` as a digest of the storefront password, kept for one year. — [Shopify cookie policy](https://www.shopify.com/legal/cookies) (search summary only)
- A developer reported in September 2025 that `storefront_digest` is no longer set after the password is entered. They think it moved into `_shopify_essential`, which is not documented. No staff reply. — [Shopify dev forum](https://community.shopify.dev/t/replacing-storefront-digest-cookie-for-crawling-password-protected-shopify-stores/22460)
- Shopify CLI's own proxy code treats `_shopify_essential` as the session cookie. It captures it from responses and stores it in the CLI session. — [Shopify/cli source, proxy.ts](https://raw.githubusercontent.com/Shopify/cli/main/packages/theme/src/cli/utilities/theme-environment/proxy.ts)
- Older method (April 2023): Shopify's performance blog told users to set the `storefront_digest` cookie in WebPageTest to load a password-protected store. — [Shopify performance blog](https://performance.shopify.com/blogs/blog/using-webpagetest-on-shopify-preview-sites-with-passwords)
- Shopify's own theme editor breaks when third-party cookies are off. Merchants with the store password on were sent to the password page in a loop. One fixed it "by enabling third party cookies in the chrome menu" (July 2024), and a second user confirmed. — [Shopify Community thread](https://community.shopify.com/t/cannot-edit-my-storefront-when-password-enabled/264831)
- In the Theme Store demo iframe on Safari and iOS, the cart empties on the next page load. The poster blames ITP. Another member says Shopify has known for years. No staff reply. — [Shopify dev forum, Nov 26, 2026](https://community.shopify.dev/t/theme-demo-in-safari-ios-iframe-empty-cart-after-adding-to-cart-40-drop-in-view-to-trial-conversion/40108)
- A similar tool has the same problem: Builder.io's visual editor fails on password-protected preview sites until the password cookie is rewritten to `SameSite=None`. — [Builder.io forum](https://forum.builder.io/t/using-builder-io-with-vercel-s-password-protected-deployments/15459) (search summary only)

### Inferences
- The theme editor fix shows that Shopify's storefront session cookie can work as a third-party cookie in Chrome when the user allows third-party cookies. So the cookie is probably `SameSite=None; Secure`.
- In a cross-site iframe (if framing were allowed): Chrome and Edge with default settings would probably keep the password and preview session. Safari, Brave and Chrome Incognito would show the password page again and again. Firefox would keep a separate session inside our app only.
- The Storage Access API does not help us. Shopify's page must call it, and the dev store password page cannot be customised (see section 3).
- CHIPS does not help us either, unless Shopify adds `Partitioned` to its cookies or our own proxy rewrites them.
- The only cookie-safe designs are: (a) the storefront is the top-level page (a tab, a pop-up window, an Electron view, a headless browser), or (b) a proxy keeps the Shopify cookies on the server side.

### Gaps
- I found no source for the `SameSite`, `Secure` or `Partitioned` attributes of `_shopify_essential` or of the preview cookie. Test: enter the password on a build store and read `Set-Cookie` in DevTools.
- I found no source that says which cookie holds the `preview_theme_id` session, or how long it lasts.
- MDN's CHIPS browser-support table did not load, so I give no version numbers for CHIPS support.

## 3. Shopify preview links, `preview_theme_id` expiry, and preview without the storefront password

### Takeaway
Shopify now has two official preview link types: a visitor link on `shopifypreview.com` (2 days, no login) and a merchant link (30 days, admin login). I found no public API that creates either one. Dev stores always keep the storefront password, so the only sure way past it is to enter the password, which Manasites already stores and uses for its quality check.

### Cited Findings
- "Visitor previews are visible to anyone with the URL and don't require authentication." "These previews expire 2 days after the URL is created." Format: `https://<token>-<shop_id>.shopifypreview.com`. — [Shopify Help Center, Adding themes](https://help.shopify.com/en/manual/online-store/themes/adding-themes)
- "Merchant previews require admin authentication and have access to checkouts." "These previews expire 30 days after the URL is created." They use the primary domain with a token parameter. — [Shopify Help Center, Adding themes](https://help.shopify.com/en/manual/online-store/themes/adding-themes)
- The user makes a visitor link with the link button in the preview bar. New links do not cancel old links. A published theme has no share preview. — [Shopify Help Center, Adding themes](https://help.shopify.com/en/manual/online-store/themes/adding-themes)
- A stray `preview_theme_id` parameter on a live store can "force the preview bar to display for all visitors". — [Shopify Help Center, Adding themes](https://help.shopify.com/en/manual/online-store/themes/adding-themes)
- Theme limits: 20 themes on Basic, Grow and Advanced; 100 on Plus. — [Shopify Help Center, Adding themes](https://help.shopify.com/en/manual/online-store/themes/adding-themes)
- Older third-party guides say share links last 14 days. Newer ones say 2 days. The Help Center now says 2 days. — [Help Scout guide (14 days, older)](https://groupthought.helpscoutdocs.com/article/678-how-to-send-a-preview-share-link) (search summary only); [Shopify Help Center](https://help.shopify.com/en/manual/online-store/themes/adding-themes)
- The `_ab` cookie "was used to enable/disable the preview bar". Shopify stopped setting it on August 18, 2025. Use `pb=0` in the URL to hide the preview bar. — [shopify.dev changelog, July 12, 2025](https://shopify.dev/changelog/the-ab-cookie-will-no-longer-be-set)
- Shopify CLI's proxy removes the `_fd` and `pb` parameters from redirect URLs. — [Shopify/cli source, proxy.ts](https://raw.githubusercontent.com/Shopify/cli/main/packages/theme/src/cli/utilities/theme-environment/proxy.ts)
- "Dev stores are always password protected." The password page cannot be removed or replaced. Three ways in: the password, an admin login, or a Theme Store or App Store demo link. — [shopify.dev, dev stores](https://shopify.dev/docs/storefronts/themes/tools/development-stores)
- Partners cannot turn off the password page unless they transfer the store or pick a plan. — [Shopify changelog](https://changelog.shopify.com/posts/important-changes-to-new-development-stores) (search summary only)
- An app developer (December 2025) wanted to copy the admin "Preview in My Store" action. He wrote that the `OnlineStorePreviewSessionCreate` method "is not available to plugin developers". His workaround: `preview_theme_id` in the URL starts preview mode even when the password prompt shows first. No staff reply. — [Shopify dev forum](https://community.shopify.dev/t/redirect-user-to-a-theme-preview-bypassing-password/27813)
- Theme Rollouts have no shareable preview URL. Shopify staff confirmed this on July 3, 2026. — [Shopify dev forum](https://community.shopify.dev/t/frustrating-no-shareable-preview-links-for-theme-rollouts/35757)
- `shopify theme share` uploads the theme as a new unpublished theme with a random name and returns "a preview link that you can share with others". It accepts a Theme Access password or an Admin API token. — [shopify.dev, theme share](https://shopify.dev/docs/api/shopify-cli/theme/theme-share)
- `shopify theme preview` "Applies a JSON overrides file to a theme and creates or updates a preview". It returns a preview URL and a preview identifier. `--json` prints both. `--preview-id` updates the same preview. — [shopify.dev, theme preview](https://shopify.dev/docs/api/shopify-cli/theme/theme-preview)
- Shopify's connector for Claude gives a store view link that ends after about 30 minutes (paraphrase). — [Shopify Help Center](https://help.shopify.com/en/manual/ai-powered-tools/connecting-ai-tools/shopify-connector-for-claude)
- Users report that preview links sometimes fall back to the published theme. A community member blames an expired or replaced preview session. Not confirmed by staff. — [Shopify dev forum, April 2025](https://community.shopify.dev/t/are-preview-theme-urls-broken/12905)
- Manasites already stores the storefront password per build (`storefront_password_cipher`) and types it into the password page in headless Chrome. — local files `server/factory/qa-cloud.ts` line 305, `templates/factory/qa/qa-shared.mjs` (`handlePassword`, `openShopify`)
- Manasites builds the preview link as `<store>/?preview_theme_id=<id>` and the quality check opens the same form of URL. — local files `src/factory/JobDetail.tsx` lines 24-30, `server/factory/build-stores.ts` line 90

### Inferences
- The plain `?preview_theme_id=<id>` link still works when the browser session has passed the storefront password. Manasites' own quality check depends on this every day.
- The visitor link (`shopifypreview.com`) is the only official "no login" preview. It may also skip the dev-store password, but no source says so. It lasts 2 days and a person must make it in the preview bar. So it does not fit an automatic in-app preview.
- `shopify theme preview --json` may be a scripted way to get a tokenised preview URL with an Admin API token. This is worth one test on a build store.
- For in-app preview, plan on: store password from the build record + `preview_theme_id` + `pb=0`.

### Gaps
- No official text says how long a `preview_theme_id` session lasts or which cookie holds it.
- I found no documented meaning for `_fd` and `_sc`. `_ab` is documented (see above) and is no longer set.
- No source says if a visitor preview link skips the dev-store password, or if `shopifypreview.com` pages can be framed. Test both on a build store.
- I found no Admin API field that reads or sets the storefront password, and no public API that creates a share link. The `OnlineStorePreviewSessionCreate` claim comes from one forum post.
- I did not find the URL format that `theme dev`, `theme share` and `theme preview` print.

## 4. `shopify theme dev` (Shopify CLI) as the preview source

### Takeaway
`theme dev` is Shopify's own local reverse proxy with hot reload. It works well on one developer's machine. It can run on a server only with extra work, and in 2026 it has open bugs with password-protected stores and with custom host names.

### Cited Findings
- `theme dev` "Uploads the current theme as the specified theme, or a development theme, to a store so you can preview it." It prints a local link (`http://127.0.0.1:9292`), a theme editor link and a preview link to share. — [shopify.dev, theme dev](https://shopify.dev/docs/api/shopify-cli/theme/theme-dev)
- At the local link, CSS and section changes hot reload. Other file changes reload the page. `--live-reload` takes `hot-reload` (default), `full-page` or `off`. — [shopify.dev, theme dev](https://shopify.dev/docs/api/shopify-cli/theme/theme-dev)
- "You can't preview checkout customizations using http://127.0.0.1:9292." — [shopify.dev, theme dev](https://shopify.dev/docs/api/shopify-cli/theme/theme-dev)
- Useful flags: `--host` (default 127.0.0.1), `--port`, `--store-password`, `--password` (Theme Access password or Admin API token), `--theme`, `--no-input`, `--notify` (a file or webhook URL that reports file changes), `--theme-editor-sync`, `--nodelete`. — [shopify.dev, theme dev](https://shopify.dev/docs/api/shopify-cli/theme/theme-dev)
- "Development themes don't count toward your theme limit, and are deleted from the store after seven days of inactivity." `shopify auth logout` also deletes them. — [shopify.dev, Shopify CLI for themes](https://shopify.dev/docs/storefronts/themes/tools/cli)
- Three ways to sign in: a Shopify account, a Theme Access password, or a custom app token with `read_themes` and `write_themes`. Hot reload with a custom app token also needs `unauthenticated_read_content`. — [shopify.dev, Shopify CLI for themes](https://shopify.dev/docs/storefronts/themes/tools/cli)
- The CLI can run in CI/CD for push, pull and publish. — [shopify.dev, Shopify CLI for themes](https://shopify.dev/docs/storefronts/themes/tools/cli)
- How the proxy works (source code): HTML page requests go to a local renderer. Cart, checkout, account, `/cdn/` and non-GET requests go to the store. — [Shopify/cli source, proxy.ts](https://raw.githubusercontent.com/Shopify/cli/main/packages/theme/src/cli/utilities/theme-environment/proxy.ts)
- The proxy deletes `content-security-policy` from proxied responses. It removes `Domain=<store>` from `Set-Cookie`. It rewrites `Location` and `Link` headers and CDN URLs to local paths. It does not rewrite image URLs. It leaves checkout redirects alone. — [Shopify/cli source, proxy.ts](https://raw.githubusercontent.com/Shopify/cli/main/packages/theme/src/cli/utilities/theme-environment/proxy.ts)
- The proxy adds an `Authorization: Bearer <storefront token>` header for theme requests. It keeps the `_shopify_essential` session cookie in the CLI process. It drops analytics calls (`/shopify/monorail`, `/wpm`, `/api/collect`). — [Shopify/cli source, proxy.ts](https://raw.githubusercontent.com/Shopify/cli/main/packages/theme/src/cli/utilities/theme-environment/proxy.ts)
- Deprecation (posted August 27, 2026): from September 23, 2026, `theme dev` on password-protected stores needs CLI 3.84.0 or later. The entry names 4.7.0 as the latest version. — [shopify.dev changelog](https://shopify.dev/changelog/password-protected-shop-dev-flows-on-shopify-theme-cli-v3-83-x-and-older-to-be-deprecated)
- Open bug (September 22, 2026, CLI 4.7.0 and 4.8.0): with a Theme Access token and `--store-password`, the local session holds for a few requests, then redirects to `/password`. The correct password POST returns 401. A Shopify account login works on the same store. Staff replied on September 23, 2026 that the team is "looking into the session persistence issue". No fix is in the thread. — [Shopify dev forum](https://community.shopify.dev/t/theme-dev-localhost-session-stops-persisting-on-password-protected-store-when-authenticated-with-theme-access/37878)
- With a Theme Access token, render requests go through `theme-kit-access.shopifyapps.com/cli/sfr/`. Repeated wrong password posts caused storefront rate limits (429) in that report. — [Shopify dev forum](https://community.shopify.dev/t/theme-dev-localhost-session-stops-persisting-on-password-protected-store-when-authenticated-with-theme-access/37878)
- Behind a reverse proxy with a custom host name, CLI 4.4.0 returned 400 "Bad Request" (July 2026). The fix was to send the upstream Host header (`header_up Host {upstream_hostport}` in Caddy). The reporter guessed that newer CLI versions have DNS-rebinding protection. — [Shopify dev forum](https://community.shopify.dev/t/unable-to-use-caddy-local-proxy-in-shopify-cli-v4/35950)
- Other 2025-2026 reports: the dev server crashes with "Theme ID mismatch", and changes show on only some reloads. — [Shopify dev forum](https://community.shopify.dev/t/theme-id-mismatch/33427); [Shopify dev forum](https://community.shopify.dev/t/shopify-theme-dev-randomly-shows-hides-local-changes-50-success-rate-on-reload/23339) (both search summary only)
- Manasites' own plan note says: "No offline Liquid renderer exists (Shopify CLI `theme dev` also needs a store)". — local file `docs/STORE-OPTIONAL-PLAN.md` line 17

### Inferences
- The proxy code I read does not touch `X-Frame-Options`. It only deletes CSP on proxied responses. So I cannot say that the `127.0.0.1:9292` page can be framed. One local test will answer this.
- Desktop app: `theme dev` could run as a child process, one per open build, on a free port. An Electron view (section 6) can show `http://127.0.0.1:<port>` with hot reload. Frame headers do not matter there.
- Hosted web app: one `theme dev` process per live build, each on its own port, behind Caddy with TLS and a Host-header rewrite. This is our own reverse proxy in practice (section 5), with Shopify's code doing the rewriting. It adds one Node process per viewer and the open bugs above.
- `theme dev` uploads files by itself. Manasites already uploads through `server/factory/theme-sync.ts`. Two uploaders on one theme can conflict. Choose one, or run `theme dev` against the build's existing theme with `--theme`.
- The Manasites build token is a client-credentials Admin API token. The docs say `--password` accepts "an Admin API token", so this may work with no Theme Access app. Hot reload may then need the `unauthenticated_read_content` scope.

### Gaps
- No source says if the local preview can be framed. Test: start `theme dev` on a build store and run `curl -sI http://127.0.0.1:9292/`.
- No Shopify source covers `theme dev` as a hosted service for many users, or limits on parallel dev sessions per store.
- I did not check the Shopify CLI licence for use inside a paid hosted product.
- The hot-reload script details come from one third-party post that I did not open. — [vincentschmalbach.com](https://www.vincentschmalbach.com/shopify-theme-dev-replace-templates/) (search summary only)

## 5. Proxying the storefront through our own server

### Takeaway
A reverse proxy that removes the frame headers is technically possible. Shopify's own CLI does almost the same thing for local work. For a hosted product it has the highest terms-of-service and upkeep risk of all options, and checkout must stay out of it.

### Cited Findings
- Shopify API Terms (last updated October 7, 2026), clause 2.3.7: a developer must "not circumvent technological measures or access authorization requirements". — [Shopify API License and Terms of Use](https://www.shopify.com/legal/api-terms)
- Clause 2.3.8 forbids to "copy, scrape, mine, or create derivative works of the Shopify API, Merchant Data, any Merchant Store". Clause 2.3.6 forbids unauthorised access to Shopify's servers, security or networks. — [Shopify API License and Terms of Use](https://www.shopify.com/legal/api-terms)
- Clause 2.2 gives the licence "solely in the manner described in the Terms and in the Developer Documentation". Clause 2.4 lets Shopify set limits, and a developer "will not attempt to circumvent such limitations". — [Shopify API License and Terms of Use](https://www.shopify.com/legal/api-terms)
- Checkout must not be shown through "an in-line frame HTML element" (clause 2.3.18(ii) and the "Pop-Up Implementation" definition). — [Shopify API License and Terms of Use](https://www.shopify.com/legal/api-terms)
- The terms have no clause that names proxying or mirroring. Under clause 7.1 Shopify may suspend access without notice if it reasonably believes the terms are broken. — [Shopify API License and Terms of Use](https://www.shopify.com/legal/api-terms)
- Shopify staff: frame protection cannot be turned off for checkout or the admin. — [Shopify Community thread](https://community.shopify.com/t/unnecessarily-strict-and-uncustomizable-http-response-headers-x-frame-options-csp/90216)
- Technical work, as Shopify's own proxy shows: delete the CSP header, remove the cookie `Domain`, rewrite `Location` and `Link` headers, rewrite `/cdn/` and `cdn.shopify.com` theme asset URLs, pass images through, keep checkout redirects absolute, drop analytics calls. — [Shopify/cli source, proxy.ts](https://raw.githubusercontent.com/Shopify/cli/main/packages/theme/src/cli/utilities/theme-environment/proxy.ts)
- Password posts through a proxy can fail (401) and repeated tries bring rate limits (429). — [Shopify dev forum, Sept 2026](https://community.shopify.dev/t/theme-dev-localhost-session-stops-persisting-on-password-protected-store-when-authenticated-with-theme-access/37878)
- App pages that are not in the admin should send `frame-ancestors 'none'`. Manasites does this, and its CSP also limits `frame-src`. — [shopify.dev, set up iframe protection](https://shopify.dev/docs/apps/build/security/set-up-iframe-protection); local file `server/index.ts` lines 42-43

### Inferences
- Removing `frame-ancestors` and `X-Frame-Options` from Shopify's responses so that a third-party site can frame them can be read as "circumventing a technological measure" (2.3.7). This is my reading, not legal advice. Two facts lower the risk: the store is Manasites' own build store or the customer's own store, and Shopify ships the same header removal in its CLI for local work.
- Design rules if we build it:
  1. Serve the proxy from a separate registrable domain (not `*.manasites.com`). Storefront scripts must not reach app cookies.
  2. Keep the Shopify cookies in a server-side jar per build. The browser then needs no Shopify cookie, so third-party cookie rules do not apply.
  3. Limit each proxy session to one store host and one build. Use a short-lived signed token in the URL.
  4. Block `/checkouts`, `/account` and `/admin`. Open them in a new tab.
  5. Send `frame-ancestors https://app.manasites.com` on proxy responses.
  6. Add `X-Robots-Tag: noindex`. A proxied copy must never be public or indexed.
- Things that will break or need care: absolute links to the store domain in theme code, app embeds that check `location.host`, Shopify analytics and bot checks that see our server IP, web sockets, and service workers.
- Cost: more build and upkeep work than every other option. Shopify changes storefront internals often (cookie merge in 2025, password flow in 2026).
- Benefit: a real DOM in the page. Fast. Easy device widths. Easy click-to-select with an injected script and `postMessage`.

### Gaps
- No Shopify statement says that a storefront reverse proxy by a third-party tool is allowed or forbidden. Ask Shopify Partner Support in writing before launch.
- I did not read the Shopify Partner Program Agreement or the Acceptable Use Policy.
- I found no source on bot protection or captcha for requests from data-centre IPs to password pages.

## 6. Electron: `<webview>` and `WebContentsView`

### Takeaway
The desktop app has the cleanest answer. A `WebContentsView` (or a `<webview>`) loads the storefront as its own top-level page, so frame headers and third-party cookie rules do not apply. Electron recommends `WebContentsView` over `<webview>`.

### Cited Findings
- Electron lists three embed options. An iframe "can show external web pages, provided that their Content Security Policy allows it". — [Electron docs, Web embeds](https://www.electronjs.org/docs/latest/tutorial/web-embeds)
- "We do not recommend you to use WebViews." "We do not guarantee that the WebView API will remain available in future versions of Electron." WebViews are a little slower than iframes but give more control. — [Electron docs, Web embeds](https://www.electronjs.org/docs/latest/tutorial/web-embeds)
- `WebContentsView` gives "the greatest control over their contents". The main process controls it. It is not a DOM element, so its position needs coordination between the main and renderer processes. — [Electron docs, Web embeds](https://www.electronjs.org/docs/latest/tutorial/web-embeds)
- `WebContentsView` is "A View that displays a WebContents". Create it in the main process with `webPreferences`, place it with `setBounds`, attach it with `contentView.addChildView`. `BrowserView` is marked deprecated. — [Electron docs, WebContentsView](https://www.electronjs.org/docs/latest/api/web-contents-view)
- The `<webview>` tag is off by default (needs `webviewTag`). The guest page runs in a separate process. It has `partition`, `preload`, `loadURL`, `reload`, `insertCSS`, `executeJavaScript`, `capturePage`, `setZoomFactor`, and the events `did-navigate`, `ipc-message` and `console-message`. — [Electron docs, webview tag](https://www.electronjs.org/docs/latest/api/webview-tag)
- The webview docs warn that the tag is "based on Chromium's `webview`, which is undergoing dramatic architectural changes". — [Electron docs, webview tag](https://www.electronjs.org/docs/latest/api/webview-tag)
- Security rules for remote content: no Node integration, context isolation on, sandbox on, `webSecurity` on. — [Electron docs, Security](https://www.electronjs.org/docs/latest/tutorial/security)
- More rules: check webview options in `will-attach-webview`, limit navigation in `will-navigate` (parse the URL, do not compare strings), deny unexpected windows with `setWindowOpenHandler`, set a permission request handler, and never pass untrusted URLs to `shell.openExternal`. — [Electron docs, Security](https://www.electronjs.org/docs/latest/tutorial/security)
- The security page says to show remote content in a `<webview>` or a `WebContentsView` with Node integration off and context isolation on. — [Electron docs, Security](https://www.electronjs.org/docs/latest/tutorial/security)
- An Electron app can also remove frame headers with `session.webRequest.onHeadersReceived` so a plain iframe loads. — [GitHub gist](https://gist.github.com/jangnezda/50855df0afb3abe6dc7b315cd77bdebe) (search summary only)
- `frame-ancestors` applies to pages embedded with `<frame>`, `<iframe>`, `<object>` or `<embed>`. — [MDN, frame-ancestors](https://developer.mozilla.org/en-US/docs/Web/HTTP/Reference/Headers/Content-Security-Policy/frame-ancestors)
- The Manasites main window already uses `contextIsolation: true, sandbox: true, nodeIntegration: false`, a `setWindowOpenHandler` and a `will-navigate` handler. — local file `desktop/main.ts` lines 133-144

### Inferences
- A `WebContentsView` is a separate top-level page, not one of the four embed elements. So Shopify's frame headers do not block it. The storefront's cookies are first-party there, so the password and the preview session work as in a normal tab. (I found no Electron page that says this in one sentence. It follows from the MDN definition and how the view works.)
- Recommended setup for the desktop app:
  1. One `WebContentsView` beside the chat panel. The renderer sends the panel rectangle over IPC, and the main process calls `setBounds`.
  2. A separate session partition for previews (for example `persist:preview-<store>`), with sandbox on, no preload with privileges, and a deny-all permission handler.
  3. Allow navigation only to the build's store host and Shopify asset hosts. Send every other link to the system browser after a URL check.
  4. Fill the storefront password from the build record once per session.
  5. After each push, call `webContents.reload()`, or `loadURL` with the same path.
  6. Device widths: change the view bounds (390, 768, 1440) and scale to fit.
  7. Click-to-select: run a small script with `executeJavaScript` (see section 7).
- `<webview>` is quicker to wire into React because it is a DOM element. It carries the risk that Electron drops or changes it. Use it only as a short-term step.
- Header removal plus a plain iframe is the weakest desktop choice. It changes security headers for the session and keeps the storefront inside the app's own page.

### Gaps
- I did not check which Electron version the app ships, or if `BaseWindow` and `WebContentsView` are available in it. Check `package.json`.
- I did not confirm `webContents.enableDeviceEmulation` in the current docs. Check before use.

## 7. Fallbacks: screenshots, CDP screencast, device widths, click-to-select

### Takeaway
A server-side headless Chrome that streams pictures into the app works in every user browser and avoids all frame and cookie limits. Manasites already has this code as a local tool. Shopify's own AI tools use screenshots too. The cost is server memory and CPU per viewer, and a picture stream instead of a real page.

### Cited Findings
- Chrome DevTools Protocol: `Page.startScreencast` "Starts sending each frame using the `screencastFrame` event." Parameters: `format` (jpeg or png), `quality`, `maxWidth`, `maxHeight`, `everyNthFrame`. Each frame needs `Page.screencastFrameAck`. All screencast commands are marked experimental. — [ChromeDevTools protocol source, Page.pdl](https://raw.githubusercontent.com/ChromeDevTools/devtools-protocol/master/pdl/domains/Page.pdl)
- `Page.captureScreenshot` is stable. It takes `format` (jpeg, png, webp), `quality` and `clip`. — [ChromeDevTools protocol source, Page.pdl](https://raw.githubusercontent.com/ChromeDevTools/devtools-protocol/master/pdl/domains/Page.pdl)
- Manasites already has a managed Playwright browser "streamed into the app via CDP screencast over WebSocket (/browser)". It sends JPEG frames at quality 68 and draws them on a canvas. The header says: "Disabled in production, localhost-only." — local files `server/browser.ts` lines 1-6 and 349-355, `src/BrowserPane.tsx` lines 1-3
- The Manasites quality check already opens `?preview_theme_id=` pages in headless Chrome and passes the password page. — local file `templates/factory/qa/qa-shared.mjs` (`handlePassword`, `openShopify`)
- Shopify's connector for Claude previews theme edits with screenshots. The `theme_screenshot` action shows the page in chat with pending edits included. — [Shopify Help Center](https://help.shopify.com/en/manual/ai-powered-tools/connecting-ai-tools/shopify-connector-for-claude)
- In Shopify Canvas, Sidekick takes screenshots of its own work, so it sees what the merchant sees (paraphrase). — [TechCrunch, Oct 1, 2026](https://techcrunch.com/2026/10/01/shopify-debuts-canvas-a-way-to-build-online-stores-by-chatting-with-ai/)
- Device widths in Shopify Canvas: Wide, Desktop, Tablet, Mobile, and a custom width in pixels. — [Shopify Help Center, Canvas](https://help.shopify.com/en/manual/online-store/themes/canvas/navigating)
- Click-to-select at Shopify: since December 10, 2025 a merchant can click a section or block in the theme preview and ask Sidekick to change it. — [Shopify changelog](https://changelog.shopify.com/posts/customize-your-theme-with-sidekick)
- In Canvas, a selected block gets its own "Work with Sidekick" field. A Select tool switches between editing blocks and browsing the store like a customer. — [Shopify Help Center, Canvas](https://help.shopify.com/en/manual/online-store/themes/canvas/navigating)
- How to map a click to a section: "By default, when Shopify renders a section, it's wrapped in a `<div>` element with a unique `id` attribute": `<div id="shopify-section-[id]" class="shopify-section">`. — [shopify.dev, Section schema](https://shopify.dev/docs/storefronts/themes/architecture/sections/section-schema)
- Blocks: the block container gets `{{ block.shopify_attributes }}`, and "Shopify's theme editor uses that attribute to identify blocks". — [shopify.dev, Section schema](https://shopify.dev/docs/storefronts/themes/architecture/sections/section-schema)
- `theme dev --notify` can call a webhook URL when files change. — [shopify.dev, theme dev](https://shopify.dev/docs/api/shopify-cli/theme/theme-dev)
- Manasites uploads only the changed theme files (MD5 compare) in `theme-sync.ts`. — local file `server/factory/theme-sync.ts` lines 1-4

### Inferences
- Three fallback levels, from cheap to rich:
  1. **Still screenshots.** After each push, take one desktop and one phone screenshot with `Page.captureScreenshot` and show them beside the chat. Chrome runs only for a few seconds per change. Lowest cost. No scroll or click.
  2. **Screenshots on demand.** Add scroll position and page choice, and take a new picture on each request.
  3. **Live screencast.** Stream frames and send mouse, wheel and key events back. It feels like a real browser. One Chrome page stays open per viewer.
- To use the existing `server/browser.ts` on the hosted app, it needs: one browser context per build, a navigation allow-list for the build's store host (the engine already has a URL policy in `engine/src/tools/browser-policy.ts`), an idle timeout, a cap on live sessions, and no access to local or internal addresses.
- Refresh after each change: when the theme-sync upload returns, send `Page.reload` (screencast), `webContents.reload()` (Electron) or a `postMessage` reload (proxy iframe). Add a short wait and one retry, because Shopify needs a moment to serve the new file.
- Device toggles: set the viewport (for example 390x844, 768x1024, 1440x900) with CDP emulation, then scale the picture to the panel.
- Click-to-select in a screencast: send the click point to the page, run `document.elementFromPoint(x, y).closest('.shopify-section')`, and return the section `id` and its box. Draw the outline in our own overlay. The same script works in Electron (`executeJavaScript`) and in a proxy iframe (`postMessage`).
- Section `id` to file: the wrapper id holds the section id from the JSON template, and the template JSON gives the section type, which is the file `sections/<type>.liquid`. For blocks, Manasites writes the theme, so it can add its own `data-` attribute with `{{ block.id }}` at build time.

### Gaps
- I have no measured memory or CPU numbers for one live headless Chrome page on the Manasites server. Measure before choosing level 3.
- The docs do not say if `block.shopify_attributes` prints anything outside the theme editor. Do not depend on it.
- No public source says how long Shopify takes to serve a changed asset on a preview URL after upload.
- The screencast commands are experimental and can change between Chrome versions.

## 8. How page builders and AI theme tools show previews

### Takeaway
Page builders (Replo, PageFly) draw their own editor canvas from their own page model. They show the real storefront only in a separate "Preview" step or after publish. Shopify's own AI tools show a render of the real theme code, and they also use screenshots. A third party can copy the screenshot route, not Shopify's privileged iframe.

### Cited Findings
- Replo's editor has its own canvas with a toolbar for preview mode, device views, undo and zoom. — [Replo docs, The Replo Editor](https://docs.replo.app/docs/building/replo-editor) (search summary only)
- In Replo, a Shopify section shows as a placeholder on the canvas. The real content appears only in preview or after publish. — [Replo support](https://support.replo.app/articles/2301829189-shopify-section-component) (search summary only)
- "the Replo editor will load your theme in order to show you previews of headers, footers". This fails for some themes because "some themes rely on dynamic layout positioning code, animations, or Javascript that Replo can't control". — [Replo support](https://support.replo.app/articles/6824875055-i-see-an-error-that-says-unable-to-show-theme-header-and-footer)
- Replo says custom HTML or Liquid can behave differently in the editor, and tells users to test with Page Preview or the published page. — [Replo support](https://support.replo.app/articles/17196208191117-Custom-HTML-and-Liquid) (search summary only)
- PageFly: "The canvas shows your page." The user can "Select an element directly on the page". Device views are Wide, Desktop, Tablet and Mobile. "Use Preview to review the page before you publish it." — [PageFly Help Center](https://help.pagefly.io/page-structure-and-elements/editor/user-interface/how-to-work-with-pagefly-editor)
- Shopify Canvas (announced October 1, 2026): a chat-driven design surface with Sidekick. Merchants edit a render of the store's real code, not a static mockup. Pages preview with full interaction and at different screen sizes. Merchants can click elements to edit them. — [Shopify News](https://www.shopify.com/news/introducing-canvas)
- Canvas limits at launch: no third-party themes, no app blocks or extensions, no markets, translations, rollouts or theme updates. Desktop only. — [TechCrunch, Oct 1, 2026](https://techcrunch.com/2026/10/01/shopify-debuts-canvas-a-way-to-build-online-stores-by-chatting-with-ai/)
- Canvas layout: all templates side by side, pan and zoom, width controls, a Preview button, a Publish button, version history, and several Sidekick chats at once. — [Shopify Help Center, Canvas](https://help.shopify.com/en/manual/online-store/themes/canvas/navigating)
- Shopify's connector for Claude keeps theme edits pending until commit, and shows screenshots in the chat. Committed edits on a connected store go to an unpublished theme. — [Shopify Help Center](https://help.shopify.com/en/manual/ai-powered-tools/connecting-ai-tools/shopify-connector-for-claude)
- Shopify's theme editor needs third-party cookies when the store password is on. — [Shopify Community thread](https://community.shopify.com/t/cannot-edit-my-storefront-when-password-enabled/264831)

### Inferences
- Page builders can draw their own canvas because they own the page content model. Manasites edits free-form Liquid themes, and no offline Liquid renderer exists (local note in `docs/STORE-OPTIONAL-PLAN.md`). So Manasites must show a Shopify-rendered page, by one of the routes in sections 4 to 7.
- Shopify's products (theme editor, Canvas, Theme Store) can frame the storefront because Shopify controls both sides. A third party does not get this.
- The product pattern to copy from Canvas: chat beside the preview, width toggles, click a block to scope the chat, a separate "browse like a customer" mode, and screenshots for the AI's own check.
- Canvas is now a direct competitor for "chat edits my theme with live preview", but only for supported Shopify themes at launch.

### Gaps
- I found no vendor documents that explain the editor internals of GemPages, Shogun or EComposer. Two searches returned nothing from their help centres.
- No vendor states in public if its canvas is an iframe of the storefront or its own render. The Replo and PageFly lines above are the closest evidence.
- I found no public description of how Canvas renders the page (iframe or other).

## 9. Options list and recommendation per platform (web app vs desktop)

### Takeaway
Desktop: show the real storefront in an Electron `WebContentsView`. Web app: start with server-side screenshots after each change, then add the live headless-Chrome stream that already exists as a local tool. Treat our own reverse proxy as a later, higher-risk step, and only after a written answer from Shopify.

### Cited Findings
- Storefront frame headers block a plain iframe, and only Shopify Support can lift them per store. — [Shopify Community thread](https://community.shopify.com/t/unnecessarily-strict-and-uncustomizable-http-response-headers-x-frame-options-csp/90216)
- Third-party cookies still work by default in Chrome only. — [MDN, Third-party cookies](https://developer.mozilla.org/en-US/docs/Web/Privacy/Guides/Third-party_cookies)
- Electron recommends `WebContentsView` and warns against `<webview>`. — [Electron docs, Web embeds](https://www.electronjs.org/docs/latest/tutorial/web-embeds)
- `theme dev` has an open session bug with Theme Access on password-protected stores (September 2026). — [Shopify dev forum](https://community.shopify.dev/t/theme-dev-localhost-session-stops-persisting-on-password-protected-store-when-authenticated-with-theme-access/37878)
- The API Terms forbid circumventing technological measures and forbid framing checkout. — [Shopify API License and Terms of Use](https://www.shopify.com/legal/api-terms)
- Shopify's own AI connector previews with screenshots. — [Shopify Help Center](https://help.shopify.com/en/manual/ai-powered-tools/connecting-ai-tools/shopify-connector-for-claude)
- Manasites already has the CDP screencast pane and the password handling in code. — local files `server/browser.ts`, `src/BrowserPane.tsx`, `templates/factory/qa/qa-shared.mjs`

### Inferences

Options at a glance (my rating; "Risk" covers terms and breakage):

| # | Option | Web app | Desktop | Cost | Risk |
|---|---|---|---|---|---|
| 1 | Plain iframe of store | No | No | - | - |
| 2 | Support lifts headers | Poor | Poor | Low | High |
| 3 | Electron WebContentsView | - | Yes | Low | Low |
| 4 | Electron `<webview>` | - | Yes | Low | Medium |
| 5 | Screenshots per change | Yes | Yes | Low | Low |
| 6 | Live CDP screencast | Yes | Yes | Medium | Low |
| 7 | Own reverse proxy | Yes | Not needed | High | High |
| 8 | `theme dev` as proxy | Hard | Yes | Medium | Medium |
| 9 | Pop-up window or new tab | Yes | Yes | None | None |
| 10 | Visitor preview link | Unknown | Unknown | Low | Medium |
| 11 | Browser extension strips headers | Chrome only | - | Medium | Medium |

Notes on the table:

- Option 1 fails on the frame headers (section 1).
- Option 2 needs one Support request per store and leaves the cookie problem in Safari (section 2).
- Option 9 is today's link, improved: `window.open(url, 'manasites-preview', 'popup,width=480,height=900')` opens a real top-level window beside the app. The app can load the URL again in the same named window after each push. It has no frame or cookie problem. It is not "inside" the workspace.
- Option 10 depends on two unknowns: whether the visitor link skips the dev-store password, and whether it can be framed. A person must also make the link, and it ends after 2 days.
- Option 11: an extension could remove the frame headers for requests from app.manasites.com only. It works in Chromium browsers only, needs store review, and keeps the Safari gap. I saw only search-level sources for it.

Recommendation for the desktop app (Electron):

1. Use option 3. Put a `WebContentsView` beside the chat. Load `<store>/?preview_theme_id=<id>&pb=0`.
2. Use a separate session partition, the security rules in section 6, and a navigation allow-list.
3. Fill the storefront password from the build record.
4. Reload the view when the theme-sync upload returns.
5. Add width toggles (phone, tablet, desktop) and click-to-select with the section wrapper id.
6. Later, test `theme dev` as a child process for hot reload without a page reload (option 8). Wait until the open CLI password bug is fixed.

Recommendation for the hosted web app (app.manasites.com):

1. Ship option 5 first. After each change, take a desktop and a phone screenshot on the server and show them beside the chat. Keep the "Open preview" button, and make it a named pop-up window (option 9) so it reloads after each change.
2. Then add option 6. Make the existing screencast pane safe for production: one context per build, a store-host allow-list, an idle timeout, a cap on live sessions. Measure memory per session first.
3. Use the same click-to-select script through CDP, so the chat can target a section in both products.
4. Hold option 7. It gives the best feel (real DOM, fast, no stream), but it has the most risk. Ask Shopify Partner Support in writing first. If we build it, follow the six design rules in section 5.
5. Do not use options 1, 2 or 10 as the main route.

Shared work for both platforms: one "preview target" module that knows the store host, theme id, password and current path; one reload signal that fires after `theme-sync`; one overlay for device width and selected section.

### Gaps
- Five small live tests would close most open points. Each needs the owner's go-ahead and a Manasites build store, never a client store:
  1. Read the response headers of a build store page (`x-frame-options`, `content-security-policy`).
  2. Read the `Set-Cookie` attributes after the storefront password is entered.
  3. Make one visitor preview link and check: does it skip the password, and can it be framed?
  4. Run `shopify theme preview --json` and `theme dev` on a build store, and check the printed URLs and the local frame headers.
  5. Check if a named pop-up window can be loaded again after it shows a Shopify page (a `Cross-Origin-Opener-Policy` header could break the link to the window).
- No cost numbers exist yet for the screencast route on the Manasites server.
- No written Shopify position exists on a third-party storefront proxy.
