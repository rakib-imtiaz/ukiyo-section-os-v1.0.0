// A fake dev.shopify.com / admin.shopify.com / accounts.shopify.com, served from the local HTML
// fixtures through Playwright's context.route(). Nothing here talks to the network: every request
// is either answered from memory or aborted.
import { readFileSync } from 'node:fs';
import path from 'node:path';

const hex32 = (n) => n.toString(16).padStart(32, '0').slice(-32);

export function createFakeShopifyServer({ fixturesDir, connectJs }) {
  const state = {
    signedIn: true,
    lastOrg: '1111', // the dashboard opens on ANOTHER org first, like the real one can
    stores: [
      { handle: 'acme-dev-2', org: '4242', name: 'Acme Dev 2', plan: true },          // decoy, listed first
      { handle: 'acme-dev', org: '4242', name: 'Acme (renamed)', plan: true },
      { handle: 'noplan-dev', org: '4242', name: 'No Plan Store', plan: false },
      { handle: 'theirs-dev', org: '9999', name: 'Someone else', plan: true, forbidden: true },
    ],
    apps: [{ id: '700', org: '4242', name: 'Manasites (old)', clientId: hex32(700 * 104729), secret: 'shpss_decoy700', released: [] }],
    installs: [],
    quirks: { noReveal: false },
    seen: [],     // every request answered
    blocked: [],  // every request aborted (unknown host)
    nextId: 801,
  };

  const template = (name) => readFileSync(path.join(fixturesDir, name), 'utf8');
  const render = (name, data) => template(name).replace('/*DATA*/null', JSON.stringify(data).replace(/</g, '\\u003c'));

  async function handle(route) {
    const request = route.request();
    const url = new URL(request.url());
    const method = request.method();
    const html = (name, data = {}) => route.fulfill({ status: 200, contentType: 'text/html; charset=utf-8', body: render(name, data) });
    const json = (body) => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(body) });
    const redirect = (location) => route.fulfill({ status: 302, headers: { location }, body: '' });
    const notFound = () => route.fulfill({ status: 404, contentType: 'text/plain', body: 'not found' });
    const body = () => { try { return JSON.parse(request.postData() || '{}'); } catch { return {}; } };
    const toLogin = () => redirect(`https://accounts.shopify.com/lookup?return_to=${encodeURIComponent(url.href)}`);
    const p = url.pathname;
    let m;

    if (url.protocol !== 'https:' && url.protocol !== 'http:') return route.continue();
    if (p === '/favicon.ico') return notFound();
    if (p === '/__fixture/style.css') return route.fulfill({ status: 200, contentType: 'text/css', body: template('style.css') });

    // --- the Manasites web app (allowed) and pages that are NOT allowed ---------------------------
    if (url.host === '127.0.0.1:5187' || url.host === '127.0.0.1:5999' || url.host === 'evil.example') {
      state.seen.push(`${method} ${url.origin}${p}`);
      if (p === '/') return html('test-app.html');
      if (p === '/connect.js') return route.fulfill({ status: 200, contentType: 'text/javascript', body: connectJs });
      return notFound();
    }

    const shopifyHost = ['dev.shopify.com', 'admin.shopify.com', 'accounts.shopify.com'].includes(url.hostname) && url.protocol === 'https:';
    if (!shopifyHost) { state.blocked.push(url.href); return route.abort('blockedbyclient'); }
    state.seen.push(`${method} ${url.origin}${p}`);

    // --- accounts.shopify.com: the sign-in page ---------------------------------------------------
    if (url.hostname === 'accounts.shopify.com') {
      if (p === '/lookup') return html('login.html', { returnTo: url.searchParams.get('return_to') || 'https://dev.shopify.com/dashboard' });
      if (p === '/__fixture/signin') {
        state.signedIn = true;
        // Playwright can't chain two fulfilled 302s (Chrome shows an error page), so jump straight
        // to where the dashboard root would redirect.
        const back = url.searchParams.get('return_to') || 'https://dev.shopify.com/dashboard';
        return redirect(/^https:\/\/dev\.shopify\.com\/dashboard\/?$/.test(back) ? `https://dev.shopify.com/dashboard/${state.lastOrg}/apps` : back);
      }
      return notFound();
    }

    // --- dev.shopify.com: the Dev Dashboard -------------------------------------------------------
    if (url.hostname === 'dev.shopify.com') {
      if (p === '/__fixture/api/create' && method === 'POST') {
        const { org, name } = body();
        const id = String(state.nextId++);
        state.apps.push({ id, org, name, clientId: hex32(Number(id) * 104729), secret: `shpss_e2e${id}Secret`, released: [] });
        return json({ id });
      }
      if (p === '/__fixture/api/release' && method === 'POST') {
        const { app, scopes } = body();
        const found = state.apps.find((a) => a.id === app);
        found.released.push(scopes);
        return json({ version: found.released.length });
      }
      if (p === '/__fixture/api/secret') {
        const found = state.apps.find((a) => a.id === url.searchParams.get('app'));
        return json({ secret: found?.secret ?? null });
      }
      if (!state.signedIn) return toLogin();
      if (p === '/dashboard' || p === '/dashboard/') return redirect(`https://dev.shopify.com/dashboard/${state.lastOrg}/apps`);
      if ((m = /^\/dashboard\/(\d+)\/apps$/.exec(p))) {
        const org = m[1];
        const apps = state.apps.filter((a) => a.org === org).map((a) => ({ id: a.id, name: a.name, installs: state.installs.filter((i) => i.appId === a.id).length }));
        return html('apps-list.html', { org, apps });
      }
      if ((m = /^\/dashboard\/(\d+)\/apps\/new$/.exec(p))) return html('create-app.html', { org: m[1] });
      if ((m = /^\/dashboard\/(\d+)\/apps\/(\d+)\/versions\/new$/.exec(p))) return html('version-editor.html', { org: m[1], appId: m[2] });
      if ((m = /^\/dashboard\/(\d+)\/apps\/(\d+)\/versions\/(\d+)$/.exec(p))) return html('simple.html', { title: `Version ${m[3]} released` });
      if ((m = /^\/dashboard\/(\d+)\/apps\/(\d+)\/settings$/.exec(p))) {
        const app = state.apps.find((a) => a.id === m[2] && a.org === m[1]);
        if (!app) return notFound();
        return html('settings.html', { appId: app.id, clientId: app.clientId, noReveal: state.quirks.noReveal });
      }
      if ((m = /^\/dashboard\/(\d+)\/apps\/(\d+)$/.exec(p))) return html('simple.html', { title: 'App overview' });
      return notFound();
    }

    // --- admin.shopify.com: store admin, install picker, install screen ---------------------------
    if (p === '/__fixture/api/install' && method === 'POST') {
      const { store, app } = body();
      state.installs.push({ handle: store, appId: app, scopes: state.apps.find((a) => a.id === app)?.released.at(-1) ?? null });
      return json({ ok: true });
    }
    if (!state.signedIn) return toLogin();
    if (p === '/' && url.searchParams.get('organization_id')) {
      const org = url.searchParams.get('organization_id');
      const clientId = /client_id=([0-9a-f]+)/.exec(url.searchParams.get('redirect') ?? '')?.[1] ?? '';
      return html('install-picker.html', { clientId, stores: state.stores.filter((s) => s.org === org).map(({ handle, name }) => ({ handle, name })) });
    }
    if ((m = /^\/store\/([a-z0-9-]+)\/settings\/apps\/development$/.exec(p))) {
      const store = state.stores.find((s) => s.handle === m[1]);
      return html('store-dev-apps.html', { handle: m[1], allowed: Boolean(store && !store.forbidden), org: store?.org ?? null });
    }
    if ((m = /^\/store\/([a-z0-9-]+)\/oauth\/redirect_from_developer_dashboard$/.exec(p))) {
      return redirect(`https://admin.shopify.com/store/${m[1]}/oauth/install?client_id=${url.searchParams.get('client_id')}`);
    }
    if ((m = /^\/store\/([a-z0-9-]+)\/oauth\/install$/.exec(p))) {
      const store = state.stores.find((s) => s.handle === m[1]);
      const app = state.apps.find((a) => a.clientId === url.searchParams.get('client_id'));
      if (!store || !app) return notFound();
      const slug = app.name.toLowerCase().replace(/[^a-z0-9]+/g, '-');
      // Already installed: Shopify moves on to the app. Done client-side here, because this
      // response is itself the target of a redirect (see the note at /__fixture/signin).
      if (state.installs.some((i) => i.handle === store.handle && i.appId === app.id)) return html('simple.html', { title: 'Opening app…', redirect: `https://admin.shopify.com/store/${store.handle}/apps/${slug}` });
      return html('install.html', { handle: store.handle, appId: app.id, appName: app.name, appSlug: slug, plan: store.plan, crossOrg: app.org !== store.org });
    }
    if ((m = /^\/store\/([a-z0-9-]+)\/apps\/([a-z0-9-]+)$/.exec(p))) return html('simple.html', { title: `${m[2]} is installed on ${m[1]}` });
    return notFound();
  }

  return { state, handle };
}
