// The connect flow: a deterministic step machine ported from server/factory/scripted-collector.ts.
// It drives ONE tab through: dashboard (sign-in) → org that owns the store → create or reuse app →
// scopes → release → install (matched by the real myshopify domain) → reveal + read keys.
//
// Pure logic: every browser action goes through `deps.browser`, so tests run it against a fake
// Shopify (extension/tests/flow.test.mjs) and the extension runs it against Chrome
// (lib/chrome-browser.js). Page-level DOM work happens in content/driver.js ("ops").
import { SELECTORS, URLS, toRegExp, isDriverUrl } from './selectors.js';
import { ERROR_CODES as E, FlowError } from './protocol.js';
import { isClientId, isClientSecret } from './keys.js';

/** The tab was closed (by the user, usually). */
export class TabClosedError extends Error { constructor() { super('tab closed'); this.name = 'TabClosedError'; } }
/** The page couldn't be scripted right now (navigating, off the Shopify hosts…). */
export class PageNotReadyError extends Error { constructor(why = 'not ready') { super(why); this.name = 'PageNotReadyError'; } }

export const TIMING = Object.freeze({
  overallMs: 20 * 60_000,   // the whole run, sign-in included
  signInMs: 10 * 60_000,    // how long we wait for the user to sign in (they may solve a captcha)
  loginGraceMs: 6_000,      // an unreadable/login URL must last this long before we ask to sign in
                            // (signed-in users still bounce through accounts.shopify.com briefly)
  pollMs: 500,
  pageMs: 45_000,           // a page we navigate to must show up within this
  opMs: 15_000,             // in-page waits for elements
  orgMs: 20_000,
  createMs: 45_000,         // "Create app" → app URL
  releaseMs: 30_000,
  installMs: 45_000,
  noPlanStableMs: 2_500,    // "Install" must stay disabled this long to count as "no plan"
});

const RE = {
  login: toRegExp(SELECTORS.loginUrl),
  org: toRegExp(SELECTORS.dashboardOrgUrl),
  app: toRegExp(SELECTORS.appUrl),
  versionEditor: toRegExp(SELECTORS.versionEditorUrl),
  storeAdmin: toRegExp(SELECTORS.storeAdminUrl),
};

const SIGN_IN_MESSAGE = 'Please sign in to Shopify in the tab that just opened. Manasites carries on by itself once you are in. (We never see or type your password.)';
const isAdminUrl = (url) => typeof url === 'string' && url.startsWith('https://admin.shopify.com/');
const pathStarts = (prefix) => (url) => typeof url === 'string' && (url === prefix || url.startsWith(`${prefix}/`) || url.startsWith(`${prefix}?`) || url.startsWith(`${prefix}#`));

/**
 * Run the flow. Resolves { clientId, clientSecret, shop } or throws FlowError.
 * @param {{ shop: string, appName: string, scopes: string }} request
 * @param {{ browser: object, progress: object, signal?: AbortSignal, now?: () => number,
 *           sleep?: (ms: number) => Promise<void>, timing?: object, onTab?: (tabId: any) => void }} deps
 */
export async function runConnectFlow(request, deps) {
  const { shop, appName, scopes } = request;
  const { browser, progress, signal } = deps;
  const timing = { ...TIMING, ...(deps.timing ?? {}) };
  const now = deps.now ?? (() => Date.now());
  const sleep = deps.sleep ?? ((ms) => new Promise((resolve) => setTimeout(resolve, ms)));
  const handle = shop.replace(/\.myshopify\.com$/i, '');
  const startedAt = now();
  let tabId = null;

  const fail = (code, message) => new FlowError(code, message, progress.step);

  const check = () => {
    if (signal?.aborted) {
      const reason = signal.reason;
      throw reason instanceof FlowError ? reason : fail(E.CANCELLED, 'Connecting was cancelled.');
    }
    if (now() - startedAt > timing.overallMs) throw fail(E.TIMEOUT, 'Connecting took too long. The Shopify tab is still open so you can see where it stopped.');
  };

  const pause = async (ms = timing.pollMs) => { check(); await sleep(ms); check(); };

  const tabClosed = () => fail(E.CANCELLED, 'The Shopify tab was closed before connecting finished.');

  const navigate = async (url) => {
    try { await browser.navigate(tabId, url); }
    catch (error) { if (error instanceof TabClosedError) throw tabClosed(); throw error; }
  };

  const currentUrl = async () => {
    try { return await browser.getUrl(tabId); }
    catch (error) {
      if (error instanceof TabClosedError) throw tabClosed();
      throw error;
    }
  };

  /** Run a content-script op, retrying while the page is mid-navigation. */
  const op = async (name, args = {}) => {
    for (let attempt = 0; ; attempt += 1) {
      check();
      try {
        return await browser.run(tabId, name, args);
      } catch (error) {
        if (error instanceof TabClosedError) throw tabClosed();
        if (attempt >= 4) throw fail(E.SELECTOR_CHANGED, `Manasites could not read the Shopify page (${name}). The page may have changed.`);
        await pause(timing.pollMs * 2);
      }
    }
  };

  /**
   * Wait until the tab URL satisfies `target`. While Shopify shows a sign-in page (or a page the
   * extension can't see, which is what accounts.shopify.com is to it) we tell the user and wait up
   * to timing.signInMs. Returns { state:'ok', url } | { state:'signed-in' } | { state:'timeout', url }.
   */
  const waitForUrl = async (target, ms) => {
    const deadline = now() + ms;
    let loginSince = 0;
    let waiting = false;
    let signInUntil = 0;
    for (;;) {
      check();
      const url = await currentUrl();
      if (url && target(url)) {
        if (waiting) progress.note('Signed in, carrying on…');
        return { state: 'ok', url };
      }
      const onLogin = !url || RE.login.test(url);
      if (onLogin) {
        loginSince = loginSince || now();
        if (!waiting && now() - loginSince >= timing.loginGraceMs) {
          waiting = true;
          signInUntil = now() + timing.signInMs;
          progress.wait(SIGN_IN_MESSAGE);
          await browser.focusTab(tabId).catch(() => {});
        }
        if (waiting && now() > signInUntil) throw fail(E.NOT_SIGNED_IN, 'Nobody signed in to Shopify in this browser. Sign in at dev.shopify.com with the account that owns your store, then try again.');
      } else {
        loginSince = 0;
        if (waiting) { progress.note('Signed in, carrying on…'); return { state: 'signed-in', url }; }
        if (now() >= deadline) return { state: 'timeout', url };
      }
      await pause();
    }
  };

  /** Navigate and wait for `target` (default: the URL itself). Re-navigates once after a sign-in. */
  const open = async (url, target = pathStarts(url), ms = timing.pageMs) => {
    if (!isDriverUrl(url)) throw fail(E.INTERNAL, 'Refusing to open a page outside the Shopify dashboard.');
    for (let round = 0; round < 3; round += 1) {
      check();
      await navigate(url);
      const result = await waitForUrl(target, ms);
      if (result.state === 'ok') return result.url;
      if (result.state === 'timeout') return null;
      // signed-in: Shopify may have dropped us somewhere else afterwards — go back to `url`.
    }
    return null;
  };

  const pageErrorText = async () => {
    const answer = await op('pageError').catch(() => null);
    return typeof answer?.text === 'string' && answer.text.trim() ? answer.text.trim().slice(0, 300) : null;
  };

  // ---------------------------------------------------------------- 1. dashboard + organization
  progress.start('open_dashboard', 'Opening the Shopify Dev Dashboard…');
  tabId = await browser.openTab(URLS.dashboard());
  deps.onTab?.(tabId);

  const dash = await waitForUrl((url) => RE.org.test(url), timing.pageMs);
  if (dash.state !== 'ok') {
    // Not org-scoped yet (blank tab, slow redirect, or right after sign-in): nudge to the root.
    const again = await open(URLS.dashboard(), (url) => RE.org.test(url));
    if (!again) throw fail(E.TIMEOUT, 'The Shopify Dev Dashboard did not open. Check that this Shopify account can use dev.shopify.com, then try again.');
  }

  progress.note(`Finding the Shopify organization that owns ${shop}…`);
  // The dashboard opens on whichever organization was used last — possibly another client's.
  // The org that OWNS the store is read from the store's own admin; nothing is created elsewhere.
  let orgId = null;
  for (let round = 0; round < 2 && !orgId; round += 1) {
    const adminUrl = await open(URLS.storeDevApps(handle), (url) => isAdminUrl(url) || RE.org.test(url));
    if (!adminUrl) throw fail(E.TIMEOUT, `Shopify admin did not open for ${shop}.`);
    // A redirect straight to some dashboard can't prove which org owns the store: stop safely.
    if (!isAdminUrl(adminUrl)) throw fail(E.SELECTOR_CHANGED, `Shopify's store settings page for ${shop} changed, so Manasites could not tell which organization owns it. Nothing was created.`);
    const found = await op('orgFromStoreAdmin', { timeoutMs: timing.orgMs });
    const landed = await currentUrl();
    const storeInUrl = RE.storeAdmin.exec(landed ?? '')?.[1]?.toLowerCase() ?? null;
    if (found?.state === 'no-access' || (landed && isAdminUrl(landed) && storeInUrl !== handle)) {
      throw fail(E.STORE_NOT_IN_ORG, `The Shopify account signed in to this browser can't open ${shop}. Sign in with the account that owns the store, then try again.`);
    }
    if (found?.state === 'ok' && /^\d+$/.test(String(found.orgId))) orgId = String(found.orgId);
    else if (round === 0) await pause(timing.pollMs * 4);
  }
  if (!orgId) throw fail(E.SELECTOR_CHANGED, `Manasites could not tell which Shopify organization owns ${shop}, so it stopped before creating anything.`);

  // ---------------------------------------------------------------- 2. create or reuse the app
  progress.start('create_app', `Looking for an app called "${appName}"…`);
  let appId = null;
  let reused = false;
  const findExisting = async () => {
    const list = await open(URLS.apps(orgId));
    if (!list) return null;
    const answer = await op('findApp', { name: appName, timeoutMs: timing.opMs });
    return answer?.appId && /^\d+$/.test(String(answer.appId)) ? String(answer.appId) : null;
  };
  appId = await findExisting();
  if (appId) {
    reused = true;
    progress.note(`Reusing your existing app "${appName}".`);
  } else {
    progress.note(`Creating the app "${appName}"…`);
    const form = await open(URLS.appsNew(orgId));
    if (!form) throw fail(E.TIMEOUT, 'The "Create app" page did not open.');
    const created = await op('createApp', { name: appName, scopes, timeoutMs: timing.opMs });
    if (!created?.ok) throw fail(E.SELECTOR_CHANGED, created?.missing === 'button' ? 'Could not find the "Create app" button.' : 'Could not find the "App name" box on the Create app page.');
    // Sept 2026: Create opens a "Release version" dialog; the app exists once it is released.
    const until = now() + timing.createMs;
    let confirmed = false;
    for (;;) {
      const url = await currentUrl();
      const match = url ? RE.app.exec(url) : null;
      if (match) { appId = match[1]; break; }
      if (!confirmed) {
        const dialog = await op('confirmFirstRelease').catch(() => null);
        if (dialog?.clicked) { confirmed = true; progress.note('Shopify asked to release the first version — released.'); }
      }
      if (now() >= until) break;
      await pause(timing.pollMs * 2);
    }
    if (!appId) {
      const shopifySays = await pageErrorText();
      // Slow redirects happen: the app may exist anyway.
      appId = await findExisting();
      if (!appId) {
        if (shopifySays) throw fail(E.SHOPIFY_ERROR, `Shopify did not create the app: ${shopifySays}`);
        throw fail(E.SELECTOR_CHANGED, 'Clicked "Create app" but the new app never opened.');
      }
    }
  }

  // ---------------------------------------------------------------- 3. permissions (scopes)
  progress.start('set_permissions', 'Setting the permissions Manasites needs…');
  const editorUrl = URLS.versionsNew(orgId, appId);
  const here = await currentUrl();
  if (!(here && here.includes(`/apps/${appId}/versions/new`))) {
    const editor = await open(editorUrl, (url) => url.includes(`/apps/${appId}/versions/new`));
    if (!editor) throw fail(E.TIMEOUT, 'The app version editor did not open.');
  }
  const filled = await op('fillScopes', { scopes, timeoutMs: timing.opMs });
  if (!filled?.ok) throw fail(E.SELECTOR_CHANGED, 'Could not find the scopes box in the app version editor.');

  // ---------------------------------------------------------------- 4. release
  progress.start('release', 'Releasing the new app version…');
  const release = await op('release', { timeoutMs: timing.opMs });
  if (!release?.opened) {
    if (release?.disabled && reused) {
      progress.note('Nothing new to release — the app already has these permissions.');
    } else {
      throw fail(E.SELECTOR_CHANGED, 'Could not find the "Release" button in the app version editor.');
    }
  } else {
    if (!release.confirmed) throw fail(E.SELECTOR_CHANGED, 'The "Release this new version?" dialog did not look as expected.');
    const until = now() + timing.releaseMs;
    for (;;) {
      const url = await currentUrl();
      if (url && !RE.versionEditor.test(url)) break;
      const state = await op('releaseState');
      if (!state?.dialogOpen) {
        const problem = await pageErrorText();
        if (problem && /error|invalid|not valid|couldn.t|could not|failed|problem/i.test(problem)) throw fail(E.SHOPIFY_ERROR, `Shopify did not release the version: ${problem}`);
        break;
      }
      if (now() >= until) {
        const problem = await pageErrorText();
        throw problem ? fail(E.SHOPIFY_ERROR, `Shopify did not release the version: ${problem}`) : fail(E.TIMEOUT, 'Releasing the app version took too long.');
      }
      await pause(timing.pollMs * 2);
    }
  }

  // ---------------------------------------------------------------- 5. install on the store
  progress.start('install', `Installing the app on ${shop}…`);
  const settingsUrl = URLS.settings(orgId, appId);
  if (!await open(settingsUrl, (url) => url.includes(`/apps/${appId}/settings`))) throw fail(E.TIMEOUT, "The app's Settings page did not open.");
  const idOnly = await op('readKeys', { reveal: false, timeoutMs: timing.opMs });
  const clientIdForInstall = isClientId(idOnly?.clientId) ? idOnly.clientId.trim() : null;
  if (!clientIdForInstall) throw fail(E.SELECTOR_CHANGED, "Could not read the Client ID on the app's Settings page.");

  if (!await open(URLS.installPicker(orgId, clientIdForInstall), isAdminUrl)) throw fail(E.TIMEOUT, 'The Shopify install page did not open.');
  let installUrl = null;
  const landedOnPicker = await currentUrl();
  const directStore = RE.storeAdmin.exec(landedOnPicker ?? '')?.[1]?.toLowerCase() ?? null;
  if (directStore && /\/oauth\//.test(landedOnPicker)) {
    // Single-store orgs may skip the picker and go straight to that store's install page.
    if (directStore !== handle) throw fail(E.STORE_NOT_IN_ORG, `${shop} is not in the same Shopify organization as the app.`);
    installUrl = landedOnPicker;
  } else {
    const picker = await op('installPicker', { shop, timeoutMs: timing.opMs });
    if (picker?.crossOrg) throw fail(E.STORE_NOT_IN_ORG, `${shop} belongs to a different Shopify organization than the app.`);
    if (!picker?.href) {
      if (picker?.storeCount > 0) throw fail(E.STORE_NOT_IN_ORG, `${shop} is not in this Shopify organization's store list.`);
      throw fail(E.SELECTOR_CHANGED, "Could not read the organization's store list on the install page.");
    }
    if (!isDriverUrl(picker.href) || !isAdminUrl(picker.href)) throw fail(E.SELECTOR_CHANGED, 'The install link pointed somewhere unexpected, so Manasites stopped.');
    installUrl = await open(picker.href, isAdminUrl);
    if (!installUrl) throw fail(E.TIMEOUT, 'The Shopify install page did not open.');
  }

  const withoutHash = (url) => String(url ?? '').replace(/#.*$/, '');
  const install = await op('installPage', { click: true, timeoutMs: timing.opMs, stableMs: timing.noPlanStableMs });
  const screenUrl = withoutHash(await currentUrl()); // the screen the Install button was on
  if (install?.state === 'cross-org') throw fail(E.STORE_NOT_IN_ORG, `${shop} belongs to a different Shopify organization than the app.`);
  if (install?.state === 'no-plan') throw fail(E.NO_PLAN, `"Install" is disabled on ${shop}. The store needs an active Shopify plan (the starter plan is enough). Pick a plan, then try again.`);
  if (install?.state === 'clicked') {
    progress.note('Confirming the install…');
    const until = now() + timing.installMs;
    for (;;) {
      await pause(timing.pollMs * 2);
      const url = await currentUrl();
      if (!url) break;                          // went on to the app's own page (outside admin)
      if (withoutHash(url) !== screenUrl) break; // left the install screen
      // Still on the install screen: done only once the Install button is gone. (While it
      // installs, Shopify shows the button disabled — that is not "no plan" and not done.)
      const state = await op('installPage', { click: false, timeoutMs: 0, stableMs: Number.MAX_SAFE_INTEGER });
      if (state?.state === 'cross-org') throw fail(E.STORE_NOT_IN_ORG, `${shop} belongs to a different Shopify organization than the app.`);
      if (state?.state === 'none') break;
      if (now() >= until) throw fail(E.TIMEOUT, 'Shopify did not finish installing the app.');
    }
  } else if (install?.state === 'none') {
    // No Install button and no error: Shopify shows that for an app that is already installed
    // (a re-run). If it wasn't, the Store page's connection test with the keys will say so.
    progress.note(`The app already looks installed on ${shop}.`);
  } else {
    throw fail(E.SELECTOR_CHANGED, `The install screen for ${shop} did not look as expected.`);
  }

  // ---------------------------------------------------------------- 6. reveal + read the keys
  progress.start('read_keys', 'Reading the Client ID and secret…');
  const onSettings = (url) => url.includes(`/apps/${appId}/settings`);
  let clientId = null;
  let clientSecret = null;
  for (let attempt = 0; attempt < 2 && !(clientId && clientSecret); attempt += 1) {
    if (!await open(settingsUrl, onSettings)) throw fail(E.TIMEOUT, "The app's Settings page did not open.");
    let keys = null;
    try {
      keys = await op('readKeys', { reveal: true, timeoutMs: timing.opMs });
    } catch (error) {
      // Revealing a secret can make Shopify ask "confirm it's you" (a sign-in page): wait for the
      // user, then read again from a fresh Settings page.
      if (!(error instanceof FlowError) || error.code !== E.SELECTOR_CHANGED || attempt > 0) throw error;
      const url = await currentUrl();
      if (url && !RE.login.test(url)) throw error;
      await waitForUrl(onSettings, timing.pageMs);
      continue;
    }
    clientId = isClientId(keys?.clientId) ? keys.clientId.trim() : null;
    clientSecret = isClientSecret(keys?.clientSecret) ? keys.clientSecret.trim() : null;
    if (!clientSecret && attempt === 0) {
      const url = await currentUrl();
      if (!url || RE.login.test(url)) { await waitForUrl(onSettings, timing.pageMs); continue; }
      break;
    }
  }
  if (!clientId) throw fail(E.SELECTOR_CHANGED, "Could not read the Client ID on the app's Settings page.");
  if (!clientSecret) throw fail(E.SELECTOR_CHANGED, 'Could not reveal the client secret on the Settings page.');

  progress.start('done', 'Connected.');
  return { clientId, clientSecret, shop };
}
