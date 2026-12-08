# Manasites Connect (Chrome extension)

Connects a customer's Shopify store to the Manasites web app in one click.

## What it does, and why

To build into a store, Manasites needs the **Client ID** (32 hex characters) and **Client Secret**
(`shpss_…`) of a custom app installed on that store. Today the customer makes that app by hand in
Shopify's Dev Dashboard and pastes the two keys into **Your store**. That takes about ten steps and
it's easy to get wrong.

With the extension installed, the **Your store** page can ask it to do those steps. In the customer's
**own, already signed-in Chrome** it:

1. opens `dev.shopify.com/dashboard` in a new tab (if Shopify asks them to sign in, it waits while they
   do it; it never types or reads a password, and the customer solves any captcha);
2. reads which Shopify **organization owns the store**, from the store's own admin
   (Settings → Apps → Develop apps). Nothing is ever created in another organization;
3. creates an app called **Manasites**, or reuses one with exactly that name;
4. puts the required scopes into the version editor's first (required) scopes box and **releases** a
   version;
5. **installs** it on the store, picked by its real `*.myshopify.com` domain from the organization's
   install list (display names can be renamed; the domain can't);
6. presses **Reveal client secret** on the app's Settings tab and reads both keys;
7. sends the keys to the Manasites page that asked, closes the tab, and brings Manasites back to the front.

If something fails, the Shopify tab **stays open** so the customer can see where it stopped, and the
page gets a clear error code.

The flow is ported from the desktop app's Playwright step machine (`server/factory/scripted-collector.ts`,
calibrated against the live dashboard on 2026-07-22, re-checked 2026-09-24/27).

## Files

| Path | What it is |
|---|---|
| `manifest.json` | MV3 manifest (least privilege; see below). `key` pins the unpacked id. |
| `background.js` | Service worker: listens to the web app only, runs one flow at a time, returns the keys. |
| `lib/selectors.js` | **Every fragile Shopify fact in one map**: URLs, CSS selectors, button texts, key shapes. A Shopify UI change is fixed here. |
| `lib/flow.js` | The step machine (pure logic, testable with a fake browser). |
| `lib/chrome-browser.js` | Drives the tab with `chrome.tabs` + `chrome.scripting`. |
| `content/driver.js` | Injected on demand into the Shopify tab: finds, fills, clicks, reads. Pierces open and closed shadow roots. |
| `lib/protocol.js` | Message validation, allowed origins, error codes. |
| `lib/progress.js` | The progress state machine (forward-only steps). |
| `lib/keys.js`, `lib/scopes.js` | Key shapes and redaction; the fixed scope list. |
| `popup/` | A small popup explaining what the extension does and which sites it touches. |
| `icons/` | Placeholder icons (`npm run extension:icons` redraws them). |
| `scripts/` | `zip.mjs` (Web Store package), `manifest-rules.mjs` (least-privilege checks), `extension-id.mjs`, `make-icons.mjs`. |
| `tests/` | Unit tests (vitest) and the end-to-end run against local fixtures (`tests/e2e/`). |

The web-app side is `src/hosted/extensionConnect.ts`.

## Permissions, and why each is needed

| Permission | Why |
|---|---|
| `host_permissions: https://dev.shopify.com/*` | To script the Dev Dashboard tab the extension opened: create the app, set scopes, release, read the keys. |
| `host_permissions: https://admin.shopify.com/*` | To read which organization owns the store and to press Install on the store's install screen. |
| `scripting` | To inject `content/driver.js` into that tab when a step needs it. There are no declared content scripts: nothing runs on any page unless a connect run is in progress. |

Deliberately **not** requested:

- **`tabs`**: without it, Chrome only shows the extension the URL of tabs on the two hosts above. The
  sign-in page (`accounts.shopify.com`) looks like an unreadable URL, which the flow reads as "waiting
  for the customer to sign in".
- **`storage`**: the keys are never stored, not even briefly.
- **`<all_urls>`**, `activeTab`, `cookies`, `webRequest`: none of these are needed.

`externally_connectable.matches` is exactly `https://app.manasites.com/*`, the old `https://app.getvibeport.com/*` and `http://127.0.0.1:5187/*`
(the local demo, `npm run hosted:dev`). Pages anywhere else don't even get `chrome.runtime`. The service
worker checks again in code (`isAllowedSender`): `sender.origin` and `sender.url` must both be on the
allowlist and agree with each other, and the sender must be the top frame. Other extensions can't connect.
`npm run extension:zip` and the unit tests refuse a manifest that widens any of this.

## Message protocol

Extension id: see [Extension id](#extension-id). The page talks with `chrome.runtime.sendMessage` /
`chrome.runtime.connect`; `src/hosted/extensionConnect.ts` wraps all of it.

### Detect: `ping`

```js
chrome.runtime.sendMessage(EXTENSION_ID, { type: 'ping' }, (answer) => { /* … */ });
// → { ok: true, version: '0.2.0' }
// Not installed → chrome.runtime.lastError is set (or chrome.runtime is undefined)
```

### Connect with progress (recommended): a long-lived port

```js
const port = chrome.runtime.connect(EXTENSION_ID, { name: 'manasites-connect' });
port.postMessage({ type: 'connect', shop: 'acme.myshopify.com', appName: 'Manasites' }); // appName optional
port.onMessage.addListener((message) => { /* progress events, then one result */ });
port.postMessage({ type: 'cancel' }); // optional: stop the run
```

The port name is `manasites-connect` since 2026-12-06 (version 0.2.0). Before that it was
`vibeport-connect`. The extension answers both names, so a web app page from before the change still
works. An extension older than 0.2.0 answers only `vibeport-connect`: it closes any other port at once,
with no message and no error. Then `src/hosted/extensionConnect.ts` tries once more with the old name.

Progress events (any number, forward-only):

```js
{ type: 'progress', step, index, total: 7, label, status, message }
// step:   open_dashboard → create_app → set_permissions → release → install → read_keys → done
// status: 'active' | 'waiting' (waiting for the customer, e.g. to sign in) | 'done'
// message: a readable line, e.g. 'Please sign in to Shopify in the tab that just opened…'
```

Then exactly one result, after which the extension closes the port:

```js
{ type: 'result', ok: true, clientId: '0123…cdef', clientSecret: 'shpss_…', shop: 'acme.myshopify.com' }
{ type: 'result', ok: false, code: 'NO_PLAN', message: '…', step: 'install' }
```

A malformed message on an open port gets `{ type: 'error', ok: false, code: 'BAD_REQUEST', message }`.
Closing the port (page closed or reloaded) cancels the run.

### Connect without progress: one-shot

`chrome.runtime.sendMessage(EXTENSION_ID, { type: 'connect', shop })` answers once, when finished, with
the same `{ ok: true, … }` / `{ ok: false, code, message }` (without `type`).

### Error codes

| Code | Meaning |
|---|---|
| `NOT_SIGNED_IN` | Nobody signed in to Shopify in this browser within 10 minutes. |
| `STORE_NOT_IN_ORG` | The signed-in account can't open the store, the store isn't in the organization's install list, or Shopify shows the cross-organization banner. |
| `NO_PLAN` | "Install" is disabled: the store has no active plan. |
| `SELECTOR_CHANGED` | A Shopify page didn't look as expected. Fix `lib/selectors.js`. |
| `SHOPIFY_ERROR` | Shopify showed an error (its text is in `message`). |
| `CANCELLED` | The page cancelled, went away, or the customer closed the Shopify tab. |
| `TIMEOUT` | A page didn't load in time, or the whole run took over 20 minutes. |
| `BUSY` | Another connect run is already in progress (one at a time). |
| `BAD_REQUEST` | Malformed message, invalid store address or app name. |
| `FORBIDDEN` | The sender isn't an allowed page (normally impossible thanks to `externally_connectable`). |
| `INTERNAL` | Unexpected extension error. |

The web module adds `NOT_INSTALLED`, `NOT_SUPPORTED` (not desktop Chrome), `DISCONNECTED` and
`BAD_RESPONSE`.

The scopes are fixed inside the extension (`lib/scopes.js`, same list as `AUTOPILOT_SCOPES`). A page
can't ask for more: unknown fields are ignored.

### Secrets

The Client Secret is read from the page, kept in memory only while it is posted back to the requesting
page's port, and never written to `chrome.storage` or any storage, never logged (the extension has no
`console` calls; progress text is passed through `redact()`), and never sent anywhere else (the
extension makes no network requests at all). A unit test fails if any of that creeps into the source.

## Extension id

- **Unpacked (dev): `hdfobehjbhfbkhdcoocpfohgpecmlbim`.** It stays the same on every computer because
  `manifest.json` has a `key` (a public key; the private half was discarded and isn't needed for
  unpacked loading). Check it with `node extension/scripts/extension-id.mjs`.
- **Chrome Web Store:** the store gives the published item its own id. To use one id everywhere,
  after the first upload copy the item's **public key** (Developer Dashboard → the item → Package →
  "View public key") into `manifest.json` → `key`, run `node extension/scripts/extension-id.mjs`, and
  put the new id in `DEV_EXTENSION_ID` in `src/hosted/extensionConnect.ts`.
- Or keep the two ids apart and build the web app with `VITE_MANASITES_EXTENSION_ID=<web store id>`.
  `getExtensionId()` uses that when it's set and valid, and falls back to the dev id otherwise.
- `npm run extension:zip` strips `key` from the packaged manifest, because the Web Store doesn't accept it.

## Load it unpacked (for testing)

1. Open `chrome://extensions`.
2. Turn on **Developer mode** (top right).
3. Click **Load unpacked** and choose the `extension` folder of this repo.
4. The card should show id `hdfobehjbhfbkhdcoocpfohgpecmlbim`. Pin it if you like; the popup explains
   what it does.
5. After editing the extension, click the card's reload icon.

**Updating a tester's copy.** The extension is not in the Chrome Web Store yet, so Chrome does not
update it. To get a new version (for example 0.2.0, with the new port name), the tester gets the new
`extension` folder (git pull, or a new zip), opens `chrome://extensions` and clicks the card's reload
icon. The card then shows the new version. The id stays the same, because the manifest `key` does not
change. After a Web Store release, Chrome updates installed copies by itself.

## Tests

| Command | What it covers |
|---|---|
| `npm run extension:test` | Unit tests (vitest): message validation and origin checks, normalizing the store and app name, the progress state machine, key parsing and redaction, the selector map (JSON-safe, compiles, URL facts), the least-privilege manifest rules, keeping the scopes, steps, id and port name in sync with the app, a check that nothing is logged, stored or fetched, the whole flow against an in-memory fake Shopify (happy path, reuse, sign-in wait, NOT_SIGNED_IN, STORE_NOT_IN_ORG, NO_PLAN, SELECTOR_CHANGED per step, CANCELLED, TIMEOUT), and `src/hosted/extensionConnect.ts` with a fake `chrome.runtime`. They also run in the normal `npx vitest run`. |
| `npm run extension:e2e` | Loads the **real** extension into headless Chromium (Playwright's bundled Chromium; `npx playwright install chromium` if it's missing) and drives local HTML fixtures that imitate the dashboard (`tests/e2e/fixtures/`): create app, version editor with two textareas and the Release dialog, Settings with a readonly Client ID and a Reveal button in a closed shadow root, the install picker with a decoy store, and the install screen. The page side is the real `extensionConnect.ts`, bundled. It covers 13 checks, including sign-in, NO_PLAN, BUSY, CANCELLED and the origin allowlist. **It never contacts Shopify:** every request is answered by `context.route()` or aborted, and DNS is off for everything except 127.0.0.1. Takes about 3–4 minutes and closes the browser at the end. |

## Try it on a real Shopify dev store (manual, the owner does this)

Use a **development store you own**, never a client store.

1. Load the extension unpacked (above).
2. In the same Chrome, sign in to <https://dev.shopify.com> with the Shopify account that owns the dev
   store. (Not signing in first is fine too: that tests the "waiting for sign-in" path.)
3. Start the local demo: `npm run hosted:dev`, open <http://127.0.0.1:5187>, sign in as
   `owner@manasites.test`. (Once the Store page has the button, `https://app.manasites.com` works the
   same way.)
4. Until the button exists, use the DevTools console on that page:
   ```js
   const id = 'hdfobehjbhfbkhdcoocpfohgpecmlbim';
   chrome.runtime.sendMessage(id, { type: 'ping' }, console.log);           // → {ok: true, version: '0.2.0'}
   const port = chrome.runtime.connect(id, { name: 'manasites-connect' });
   port.onMessage.addListener((m) => console.log(m.type === 'result' && m.ok ? { ...m, clientSecret: 'shpss_…(hidden)' } : m));
   port.postMessage({ type: 'connect', shop: 'YOUR-DEV-STORE.myshopify.com' });
   ```
5. Watch the new tab: dashboard → store settings → app created/reused → scopes → Release → install →
   Settings → tab closes. The console shows each progress step, then the result.
6. Check in Shopify: Dev Dashboard → Apps → **Manasites** exists once, has a released version with the
   scopes, and is installed on the dev store. Paste the keys into **Your store** and press **Test**,
   which proves they work.
7. Run it again: it should **reuse** the app (no second "Manasites"), and finish.
8. Worth trying: a store with no plan (expect `NO_PLAN`), a store of another account (expect
   `STORE_NOT_IN_ORG`), closing the tab mid-run (expect `CANCELLED`).
9. If a step fails with `SELECTOR_CHANGED`, the tab stays open on the page that changed. Compare it with
   the notes at the top of `lib/selectors.js` and fix the selector there.

## Package for the Chrome Web Store

```bash
npm run extension:zip   # → extension/dist/manasites-connect-<version>.zip (git-ignored). Uploads nothing.
```

The script refuses to package a manifest that breaks the least-privilege rules, includes only runtime
files (no tests, scripts or README), and strips the dev `key`. Bump `version` in `manifest.json` for each
upload.

Publishing needs a **Chrome Web Store developer account** (one-time registration fee) under the owner's
Google account. Then: Developer Dashboard → New item → upload the zip → store listing (description,
screenshots, the icons, a privacy policy URL) → privacy tab. The extension handles authentication
information (the app keys) and website content, so declare that, along with the single purpose
"connect a Shopify store to Manasites". Then submit for review. **Nothing has been published.**

## Known risks

- **Selector brittleness.** The flow depends on Shopify's current Dev Dashboard and admin pages:
  URLs, the "App name" label, button texts ("Create app", "Release", "Install", "Reveal client
  secret"), two scope textareas, a readonly Client ID input. When Shopify changes them, runs fail with
  `SELECTOR_CHANGED` at a specific step, and the fix belongs in `lib/selectors.js`. The manual paste
  flow on the Store page stays as the fallback.
- **Shopify UI changes we haven't seen yet.** In particular the "already installed" screen and the
  exact URL of the install screen were never observed live. Re-runs treat "no Install button" as
  installed. If that's ever wrong, the Store page's key test (`validateCreds`) catches it before saving.
  Shopify could also add a "confirm it's you" step before revealing secrets. The flow waits for a
  sign-in page there, but the exact page is untested.
- **hCaptcha / sign-in.** Shopify's login can show a captcha. That's fine here: the customer signs in
  themselves in their own browser, and the extension only waits (up to 10 minutes) and never touches
  the login page. When the desktop bot was calibrated, the captcha appeared only at login, not on the
  dashboard pages after it.
- **Organization detection** reads the Dev Dashboard link on the store's *Develop apps* settings page.
  If Shopify removes that link, the run stops (`SELECTOR_CHANGED`) **before** creating anything, by design.
- **Background tabs.** The tab is opened in the foreground on purpose. Chrome slows timers in background
  tabs, and the customer should see what is happening.
- **The keys reach the page.** Anything running on `app.manasites.com` can ask the extension for keys
  (that's the point). An XSS hole on the web app would therefore matter more. Keep the web app's CSP
  strict.
- **Not live-tested yet.** Everything above was verified against fixtures that copy the calibrated
  facts, not against real Shopify (by rule). The first real run should follow the manual steps above.
