// An in-memory stand-in for Shopify + one Chrome tab, implementing the browser adapter that
// lib/flow.js expects. Ops answer the way content/driver.js would on the real pages. Time is fake:
// sleep() just moves the clock, so minute-long waits run instantly.
import { TabClosedError, PageNotReadyError } from '../../lib/flow.js';
import { isDriverUrl } from '../../lib/selectors.js';

const hex32 = (n) => n.toString(16).padStart(32, 'a').slice(-32);

export function createFakeShopify(options = {}) {
  const clock = { t: 0 };
  const quirks = options.quirks ?? {};
  const state = {
    signedIn: options.signedIn ?? true,
    /** Fake time at which the user finishes signing in (null = never). */
    signInAt: options.signInAt ?? null,
    lastOrg: options.lastOrg ?? '1111',
    stores: options.stores ?? [{ handle: 'acme-dev', org: '4242', plan: true, access: true }],
    apps: (options.apps ?? []).map((a) => ({ released: [], ...a })),
    installs: [],
    nextAppId: 9001,
    navigations: [],
    createCalls: 0,
  };
  const tab = { id: 7, url: null, closed: false, pending: null, dialog: null, draft: null, focused: 0 };

  const appById = (id) => state.apps.find((a) => String(a.id) === String(id));
  const storeBy = (handle) => state.stores.find((s) => s.handle === handle);

  const createApp = (org, name, scopes) => {
    const id = String(state.nextAppId++);
    const app = { id, org, name, clientId: hex32(Number(id) * 7919), secret: `shpss_fake${id}`, released: scopes ? [scopes] : [] };
    state.apps.push(app);
    state.createCalls += 1;
    tab.url = `https://dev.shopify.com/dashboard/${org}/apps/${id}/versions/new`;
    return app;
  };

  /** Where Shopify would leave the tab after loading `url` (redirects). */
  const resolve = (url) => {
    if (url === 'https://dev.shopify.com/dashboard') return quirks.dashboardStuck ? 'https://dev.shopify.com/dashboard/onboarding' : `https://dev.shopify.com/dashboard/${state.lastOrg}/apps`;
    return url;
  };

  const load = (url) => {
    if (!state.signedIn) { tab.url = null; tab.pending = url; return; } // accounts.shopify.com: invisible
    tab.url = resolve(url);
    tab.dialog = null;
  };

  const refreshSignIn = () => {
    if (!state.signedIn && state.signInAt !== null && clock.t >= state.signInAt) {
      state.signedIn = true;
      load(tab.pending ?? 'https://dev.shopify.com/dashboard');
    }
  };

  const browser = {
    async openTab(url) {
      if (!isDriverUrl(url)) throw new Error(`openTab outside Shopify: ${url}`);
      state.navigations.push(url);
      load(url);
      return tab.id;
    },
    async navigate(id, url) {
      if (tab.closed) throw new TabClosedError();
      if (!isDriverUrl(url)) throw new Error(`navigate outside Shopify: ${url}`);
      state.navigations.push(url);
      load(url);
    },
    async getUrl() {
      if (tab.closed) throw new TabClosedError();
      refreshSignIn();
      return tab.url;
    },
    async focusTab() { tab.focused += 1; },
    async closeTab() { tab.closed = true; },
    async run(id, op, args) {
      if (tab.closed) throw new TabClosedError();
      refreshSignIn();
      const url = tab.url;
      if (!url) throw new PageNotReadyError('off-host');
      const u = new URL(url);
      const path = u.pathname;
      options.onOp?.(op, { url, state, tab });

      switch (op) {
        case 'orgFromStoreAdmin': {
          const handle = /^\/store\/([^/]+)/.exec(path)?.[1];
          const store = handle && storeBy(handle);
          if (!store || !store.access) return { state: 'no-access' };
          if (quirks.noOrgLink) return { state: 'unknown' };
          return { state: 'ok', orgId: store.org };
        }
        case 'findApp': {
          const org = /^\/dashboard\/(\d+)\/apps$/.exec(path)?.[1];
          const app = state.apps.find((a) => a.org === org && a.name.toLowerCase() === String(args.name).toLowerCase());
          return { ready: true, appId: app ? app.id : null };
        }
        case 'createApp': {
          const org = /^\/dashboard\/(\d+)\/apps\/new$/.exec(path)?.[1];
          if (!org) throw new PageNotReadyError('wrong page');
          if (quirks.noNameField) return { ok: false, missing: 'name' };
          if (quirks.createFails) { tab.error = quirks.createFails; return { ok: true }; }
          if (quirks.firstReleaseDialog) { tab.dialog = { kind: 'first-release', org, name: args.name, scopes: args.scopes }; return { ok: true, filledScopes: true }; }
          createApp(org, args.name, null);
          return { ok: true, filledScopes: false };
        }
        case 'confirmFirstRelease': {
          if (tab.dialog?.kind !== 'first-release') return { clicked: false };
          const { org, name, scopes } = tab.dialog;
          tab.dialog = null;
          createApp(org, name, scopes);
          return { clicked: true };
        }
        case 'fillScopes': {
          if (!/\/versions\/new$/.test(path)) throw new PageNotReadyError('wrong page');
          if (quirks.noTextarea) return { ok: false };
          tab.draft = args.scopes;
          return { ok: true, textareas: 2 };
        }
        case 'release': {
          const appId = /\/apps\/(\d+)\/versions\/new$/.exec(path)?.[1];
          if (quirks.releaseDisabled) return { opened: false, confirmed: false, disabled: true };
          if (quirks.noReleaseButton) return { opened: false, confirmed: false, disabled: false };
          const app = appById(appId);
          app.released.push(tab.draft);
          tab.url = `https://dev.shopify.com/dashboard/${app.org}/apps/${app.id}/versions/${app.released.length}`;
          return { opened: true, confirmed: true };
        }
        case 'releaseState': return { dialogOpen: false };
        case 'pageError': return { text: tab.error ?? null };
        case 'readKeys': {
          const appId = /\/apps\/(\d+)\/settings$/.exec(path)?.[1];
          const app = appById(appId);
          if (!app || quirks.noClientId) return { clientId: null, clientSecret: null, revealFound: false };
          const revealed = args.reveal && !quirks.noReveal;
          return { clientId: app.clientId, clientSecret: revealed ? app.secret : null, revealFound: revealed };
        }
        case 'installPicker': {
          const org = u.searchParams.get('organization_id');
          const clientId = /client_id=([0-9a-f]+)/.exec(decodeURIComponent(u.searchParams.get('redirect') ?? ''))?.[1];
          if (quirks.crossOrgPicker) return { crossOrg: true, href: null, storeCount: 0 };
          const inOrg = state.stores.filter((s) => s.org === org);
          const wanted = args.shop.replace(/\.myshopify\.com$/, '');
          const store = inOrg.find((s) => s.handle === wanted);
          return store
            ? { crossOrg: false, href: `https://admin.shopify.com/store/${store.handle}/oauth/redirect_from_developer_dashboard?client_id=${clientId}`, storeCount: inOrg.length }
            : { crossOrg: false, href: null, storeCount: inOrg.length };
        }
        case 'installPage': {
          const handle = /^\/store\/([^/]+)\/oauth\//.exec(path)?.[1];
          if (!handle) return { state: 'none' };
          const store = storeBy(handle);
          const clientId = u.searchParams.get('client_id');
          const app = state.apps.find((a) => a.clientId === clientId);
          if (!app || app.org !== store.org) return { state: 'cross-org' };
          if (!store.plan) return { state: 'no-plan' };
          if (state.installs.some((i) => i.handle === handle && i.appId === app.id)) return { state: 'none' };
          if (!args.click) return { state: 'ready' };
          state.installs.push({ handle, appId: app.id, scopes: app.released.at(-1) });
          tab.url = `https://admin.shopify.com/store/${handle}/apps/${app.name.toLowerCase()}`;
          return { state: 'clicked' };
        }
        default:
          throw new Error(`unknown op ${op}`);
      }
    },
  };

  return {
    browser,
    state,
    tab,
    clock,
    now: () => clock.t,
    sleep: async (ms) => { clock.t += ms; },
  };
}
