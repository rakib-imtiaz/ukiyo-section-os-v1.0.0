// The store proxy (store safety audit item 5, 2026-12-15): with MANASITES_STORE_PROXY=1, a build's AI
// session gets no Shopify token. Its scripts send store calls to the app (qa/lib.mjs client()), and the
// app checks each one against the store owner's content rule before it adds the token.
// Local only: memory database, Shopify answered by a stubbed fetch.
import { execFile } from 'node:child_process';
import { copyFile, mkdir, mkdtemp, readFile, writeFile } from 'node:fs/promises';
import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { promisify } from 'node:util';
import express from 'express';
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { db } from '../server/db';
import { encrypt } from '../server/security';
import { createFactoryRouter } from '../server/factory/routes';
import { factoryScheduler } from '../server/factory/scheduler';
import { clearMintKeys, startMintRun } from '../server/factory/mint-keys';
import { SAFETY_SCRIPTS, refreshSafetyScripts } from '../server/factory/scaffolder';
import {
  PROXY_TOKEN_TEXT, forgetLiveThemes, forgetMadeLists, judgeStoreCall, madeFromGraphql, madeFromRest, readOperations, storeProxyOn,
  type Ownership,
} from '../server/factory/store-proxy';

const own = (over: Partial<Ownership> = {}): Ownership => ({ liveThemeId: '111', draftThemeId: '222', made: new Set(['Product/5', 'Page/7', 'Collection/8', 'Theme/333']), ...over });
const gql = (query: string, variables: unknown = {}) => ({ method: 'POST', apiPath: 'graphql.json', body: { query, variables } });
const rest = (method: string, apiPath: string, body: unknown = null) => ({ method, apiPath, body });
const ok = (verdict: ReturnType<typeof judgeStoreCall>) => verdict.ok;

describe('reading GraphQL', () => {
  it('finds the operations and their top-level fields, with aliases, arguments and strings', () => {
    const ops = readOperations(`
      # a comment with mutation in it
      query One { shop { name } }
      mutation Two($id: ID!) { a: productUpdate(product: { id: $id, title: "Say } and { here" }) { product { id } } pageCreate(page: { title: """block } text""" }) { page { id } } }
      fragment F on Product { id }
    `);
    expect(ops.map((op) => op.kind)).toEqual(['query', 'mutation']);
    expect(ops[1].fields.map((field) => [field.alias, field.name])).toEqual([['a', 'productUpdate'], ['pageCreate', 'pageCreate']]);
    expect(ops[1].fields[0].args).toContain('Say } and { here');
  });
  it('a shorthand query is a read; broken text throws', () => {
    expect(readOperations('{ shop { name } }')).toEqual([{ kind: 'query', fields: [{ alias: 'shop', name: 'shop', args: '' }] }]);
    expect(() => readOperations('mutation { productDelete(input: {id: "x"}) { deletedProductId }')).toThrow();
  });
});

describe('the rules', () => {
  it('reads pass, REST and GraphQL', () => {
    expect(ok(judgeStoreCall(rest('GET', 'products.json'), own()))).toBe(true);
    expect(ok(judgeStoreCall(rest('GET', 'themes/111/assets.json'), own()))).toBe(true);
    expect(ok(judgeStoreCall(gql('query { products(first: 5) { nodes { id } } }'), own()))).toBe(true);
  });

  it('never publishes or deletes a theme, never writes the live theme, writes only the build\'s own theme', () => {
    expect(judgeStoreCall(gql('mutation { themePublish(id: "gid://shopify/OnlineStoreTheme/222") { theme { id } } }'), own())).toMatchObject({ ok: false });
    expect(judgeStoreCall(gql('mutation($id: ID!) { themeDelete(id: $id) { deletedThemeId } }', { id: 'gid://shopify/OnlineStoreTheme/333' }), own())).toMatchObject({ ok: false });
    const upsert = (themeId: string) => gql('mutation($t: ID!, $f: [OnlineStoreThemeFilesUpsertFileInput!]!) { themeFilesUpsert(themeId: $t, files: $f) { upsertedThemeFiles { filename } } }', { t: `gid://shopify/OnlineStoreTheme/${themeId}`, f: [] });
    expect(judgeStoreCall(upsert('111'), own())).toMatchObject({ ok: false, reason: expect.stringMatching(/LIVE theme/) });
    expect(ok(judgeStoreCall(upsert('222'), own()))).toBe(true); // the draft theme the server recorded
    expect(ok(judgeStoreCall(upsert('333'), own()))).toBe(true); // a theme this build made
    expect(judgeStoreCall(upsert('444'), own())).toMatchObject({ ok: false, reason: expect.stringMatching(/not the build's own draft theme/) });
    expect(judgeStoreCall(upsert('222'), own({ liveThemeId: null }))).toMatchObject({ ok: false, reason: expect.stringMatching(/could not confirm which theme is live/) });
    expect(ok(judgeStoreCall(rest('PUT', 'themes/222/assets.json', { asset: { key: 'sections/a.liquid', value: 'x' } }), own()))).toBe(true);
    expect(ok(judgeStoreCall(rest('PUT', 'themes/111/assets.json', { asset: { key: 'sections/a.liquid', value: 'x' } }), own()))).toBe(false);
    expect(ok(judgeStoreCall(rest('DELETE', 'themes/111/assets.json'), own()))).toBe(false);
    expect(ok(judgeStoreCall(rest('DELETE', 'themes/333.json'), own()))).toBe(false);
    expect(ok(judgeStoreCall(rest('PUT', 'themes/222.json', { theme: { role: 'main' } }), own()))).toBe(false);
    expect(ok(judgeStoreCall(rest('POST', 'themes.json', { theme: { name: 'x', role: 'main' } }), own()))).toBe(false);
    expect(judgeStoreCall(rest('POST', 'themes.json', { theme: { name: 'Build (dev)', role: 'unpublished' } }), own())).toEqual({ ok: true, record: 'rest' });
    expect(ok(judgeStoreCall(gql('mutation { themeCreate(source: "https://x", name: "n", role: MAIN) { theme { id } } }'), own()))).toBe(false);
  });

  it('only adds: the owner\'s items are never changed or deleted, the build\'s own are', () => {
    const update = (id: string) => gql('mutation($p: ProductUpdateInput!) { productUpdate(product: $p) { product { id } } }', { p: { id: `gid://shopify/Product/${id}`, title: 'New' } });
    expect(judgeStoreCall(update('99'), own())).toMatchObject({ ok: false, reason: expect.stringMatching(/not made by this build/) });
    expect(ok(judgeStoreCall(update('5'), own()))).toBe(true);
    expect(ok(judgeStoreCall(gql('mutation { productDelete(input: { id: "gid://shopify/Product/99" }) { deletedProductId } }'), own()))).toBe(false);
    expect(ok(judgeStoreCall(gql('mutation { productDelete(input: { id: "gid://shopify/Product/5" }) { deletedProductId } }'), own()))).toBe(true);
    expect(ok(judgeStoreCall(gql('mutation($m: [MetafieldsSetInput!]!) { metafieldsSet(metafields: $m) { metafields { id } } }', { m: [{ ownerId: 'gid://shopify/Product/99', namespace: 'x', key: 'y', value: '1', type: 'number_integer' }] }), own()))).toBe(false);
    expect(ok(judgeStoreCall(gql('mutation { productVariantsBulkCreate(productId: "gid://shopify/Product/99", variants: []) { productVariants { id } } }'), own()))).toBe(false);
    // Owner's products may go INTO a collection the build made.
    expect(ok(judgeStoreCall(gql('mutation { collectionAddProducts(id: "gid://shopify/Collection/8", productIds: ["gid://shopify/Product/99"]) { collection { id } } }'), own()))).toBe(true);
    expect(ok(judgeStoreCall(gql('mutation { collectionAddProducts(id: "gid://shopify/Collection/77", productIds: []) { collection { id } } }'), own()))).toBe(false);
    expect(ok(judgeStoreCall(gql('mutation { menuUpdate(id: "gid://shopify/Menu/1", title: "Main menu", items: []) { menu { id } } }'), own()))).toBe(false);
    expect(ok(judgeStoreCall(rest('PUT', 'pages/7.json', { page: { id: 7 } }), own()))).toBe(true);
    expect(ok(judgeStoreCall(rest('PUT', 'pages/70.json', { page: { id: 70 } }), own()))).toBe(false);
    expect(ok(judgeStoreCall(rest('DELETE', 'products/5.json'), own()))).toBe(true);
    expect(ok(judgeStoreCall(rest('DELETE', 'products/50.json'), own()))).toBe(false);
    expect(ok(judgeStoreCall(rest('POST', 'products/50/images.json', {}), own()))).toBe(false);
    expect(ok(judgeStoreCall(rest('POST', 'collects.json', { collect: { product_id: 1, collection_id: 77 } }), own()))).toBe(false);
    expect(ok(judgeStoreCall(rest('POST', 'collects.json', { collect: { product_id: 1, collection_id: 8 } }), own()))).toBe(true);
    expect(ok(judgeStoreCall(rest('POST', 'metafields.json', { metafield: {} }), own()))).toBe(false); // store-wide
  });

  it('creates pass, and a new article may go into the owner\'s blog', () => {
    expect(judgeStoreCall(gql('mutation { productCreate(product: { title: "Mug" }) { product { id } } }'), own())).toEqual({ ok: true, record: 'graphql' });
    expect(ok(judgeStoreCall(gql('mutation { stagedUploadsCreate(input: []) { stagedTargets { url } } }'), own()))).toBe(true);
    expect(ok(judgeStoreCall(gql('mutation { metafieldDefinitionCreate(definition: { name: "a", namespace: "mns", key: "b", type: "single_line_text_field", ownerType: PRODUCT }) { createdDefinition { id } } }'), own()))).toBe(true);
    expect(judgeStoreCall(rest('POST', 'pages.json', { page: { title: 'About' } }), own())).toEqual({ ok: true, record: 'rest' });
    expect(ok(judgeStoreCall(rest('POST', 'blogs/12/articles.json', { article: { title: 'Hi' } }), own()))).toBe(true);
  });

  it('refuses what a build never needs, and what it cannot check', () => {
    for (const name of ['productSet(input: {})', 'discountCodeBasicCreate(basicCodeDiscount: {})', 'customerCreate(input: {})', 'webhookSubscriptionCreate(topic: ORDERS_CREATE)', 'shopPolicyUpdate(shopPolicy: {})', 'urlRedirectCreate(urlRedirect: {})', 'bulkOperationRunMutation(mutation: "x")']) {
      expect(ok(judgeStoreCall(gql(`mutation { ${name} { userErrors { message } } }`), own())), name).toBe(false);
    }
    for (const resource of ['customers.json', 'redirects.json', 'script_tags.json', 'webhooks.json', 'price_rules.json', 'policies.json']) {
      expect(ok(judgeStoreCall(rest('POST', resource, {}), own())), resource).toBe(false);
    }
    expect(ok(judgeStoreCall(gql('mutation { ...M } fragment M on Mutation { productDelete(input: {id: "gid://shopify/Product/5"}) { deletedProductId } }'), own()))).toBe(false);
    expect(ok(judgeStoreCall(gql('mutation { productDelete(input: {id: "gid://shopify/Product/5"}) { deletedProductId }'), own()))).toBe(false); // broken text
    expect(ok(judgeStoreCall(gql('mutation { pageUpdate(page: { title: "x" }) { page { id } } }'), own()))).toBe(false); // no id: cannot tell what it changes
    expect(ok(judgeStoreCall(gql('mutation { pageUpdate(id: "7", page: {}) { page { id } } }'), own()))).toBe(false); // not a Shopify id
    expect(ok(judgeStoreCall(rest('PATCH', 'pages/7.json'), own()))).toBe(false);
  });
});

describe('what a create made', () => {
  it('REST: the new item and its variants and pictures', () => {
    expect(madeFromRest({ product: { id: 901, variants: [{ id: 902 }], images: [{ id: 903 }] } }).sort()).toEqual(['Product/901', 'ProductImage/903', 'ProductVariant/902']);
    expect(madeFromRest({ theme: { id: 555, role: 'unpublished' } })).toEqual(['Theme/555']);
  });
  it('GraphQL: the payload\'s new item, not other items listed in the answer', () => {
    const fields = readOperations('mutation { c: collectionCreate(input: {}) { collection { id products(first: 5) { nodes { id } } } } productCreate(product: {}) { product { id variants(first: 1) { nodes { id } } } } }')[0].fields;
    const answer = { data: {
      c: { collection: { id: 'gid://shopify/Collection/40', products: { nodes: [{ id: 'gid://shopify/Product/99' }] } }, userErrors: [] },
      productCreate: { product: { id: 'gid://shopify/Product/41', variants: { nodes: [{ id: 'gid://shopify/ProductVariant/42' }] } }, userErrors: [] },
    } };
    expect(madeFromGraphql(answer, fields).sort()).toEqual(['Collection/40', 'Product/41', 'ProductVariant/42']);
  });
});

describe('the switch', () => {
  it('is off unless MANASITES_STORE_PROXY=1', () => {
    expect(storeProxyOn({})).toBe(false);
    expect(storeProxyOn({ MANASITES_STORE_PROXY: '1' })).toBe(true);
    expect(storeProxyOn({ MANASITES_STORE_PROXY: '0' })).toBe(false);
  });
});

describe('the proxy route (switch on)', () => {
  let server: Server;
  let base = '';
  const realFetch = globalThis.fetch;
  const sentToShopify: Array<{ method: string; url: string; token: string | null; body: string }> = [];
  const shop = `proxy-${Math.random().toString(36).slice(2, 8)}.myshopify.com`;

  beforeAll(async () => {
    process.env.MANASITES_STORE_PROXY = '1';
    vi.stubGlobal('fetch', async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      if (!url.includes('myshopify.com')) return realFetch(input, init);
      const headers = new Headers(init?.headers);
      const body = init?.body ? Buffer.from(init.body as Uint8Array).toString('utf8') : '';
      sentToShopify.push({ method: init?.method ?? 'GET', url, token: headers.get('x-shopify-access-token'), body });
      if (url.endsWith('/admin/oauth/access_token')) return new Response(JSON.stringify({ access_token: 'shpat_real_token', scope: 'write_themes,read_themes' }), { status: 200 });
      if (url.endsWith('/shop.json')) return new Response(JSON.stringify({ shop: { myshopify_domain: new URL(url).host } }), { status: 200 });
      if (url.includes('/themes.json?role=main')) return new Response(JSON.stringify({ themes: [{ id: 111, role: 'main' }] }), { status: 200 });
      if (url.includes('/themes/222/assets.json')) return new Response(JSON.stringify({ asset: { key: 'sections/a.liquid' } }), { status: 200 });
      if (url.endsWith('/products.json?limit=1')) return new Response(JSON.stringify({ products: [] }), { status: 200, headers: { link: `<https://${new URL(url).host}/admin/api/2025-01/products.json?page_info=abc>; rel="next"` } });
      if (url.endsWith('/graphql.json')) {
        const query = String(JSON.parse(body).query);
        if (query.includes('productCreate')) return new Response(JSON.stringify({ data: { productCreate: { product: { id: 'gid://shopify/Product/901' }, userErrors: [] } } }), { status: 200 });
        return new Response(JSON.stringify({ data: { productUpdate: { product: { id: 'gid://shopify/Product/901' }, userErrors: [] } } }), { status: 200 });
      }
      return new Response('{}', { status: 404 });
    });
    const app = express();
    app.use(express.json({ limit: '3mb' }));
    app.use('/api/factory', createFactoryRouter());
    await new Promise<void>((resolve) => { server = app.listen(0, '127.0.0.1', () => resolve()); });
    base = `http://127.0.0.1:${(server.address() as AddressInfo).port}/api/factory`;
  });
  afterAll(async () => {
    delete process.env.MANASITES_STORE_PROXY;
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
    clearMintKeys();
    forgetMadeLists();
    forgetLiveThemes();
    await new Promise((resolve) => server.close(resolve));
  });
  afterEach(() => { sentToShopify.length = 0; });

  const newJob = async () => {
    const workspace = await mkdtemp(path.join(os.tmpdir(), 'proxy-job-'));
    const job = await db.createFactoryJob({ name: 'Proxy test', slug: `proxy-${Math.random().toString(36).slice(2, 8)}`, workspace_path: workspace, react_url: 'https://example.com', store_url: `https://${shop}`, client_id_cipher: encrypt('c'.repeat(32)), client_secret_cipher: encrypt('shpss_test'), storefront_password_cipher: null, prefix: 'pt', dev_theme_name: 'Proxy (dev)', autoswap: false, auto_qa: true, qa_mode: 'both', qa_engine: 'playwright', max_iterations: 3, score_threshold: 0.9, delivery: 'store' });
    await db.bindFactoryJobDraftTheme(job.id, shop, 222);
    vi.spyOn(factoryScheduler, 'isRunning').mockImplementation((id: string) => id === job.id);
    return { job, workspace, key: startMintRun(job.id) };
  };
  const call = (jobId: string, key: string, method: string, apiPath: string, body?: unknown) => fetch(`${base}/jobs/${jobId}/store/admin/api/2025-01/${apiPath}`, {
    method, headers: { 'x-factory-mint-key': key, 'Content-Type': 'application/x-manasites-store' }, ...(body ? { body: JSON.stringify(body) } : {}),
  });

  it('the mint route gives the proxy address, never the token', async () => {
    const { job, key } = await newJob();
    const answer = await (await fetch(`${base}/jobs/${job.id}/mint-token`, { method: 'POST', headers: { 'x-factory-mint-key': key } })).json();
    expect(answer.access_token).toBe(PROXY_TOKEN_TEXT);
    expect(answer.scope).toBe('write_themes,read_themes');
    expect(answer.proxy_url).toBe(`${base}/jobs/${job.id}/store`);
    expect(JSON.stringify(answer)).not.toContain('shpat_');
  });

  it('only the running build\'s processes, with its key', async () => {
    const { job, key } = await newJob();
    expect((await call(job.id, 'wrong', 'GET', 'products.json?limit=1')).status).toBe(401);
    expect((await fetch(`${base}/jobs/${job.id}/store/admin/api/2025-01/products.json`, { headers: { 'x-factory-mint-key': key, 'x-forwarded-for': '203.0.113.9' } })).status).toBe(404);
    expect((await call(job.id, key, 'GET', '../oauth/access_token')).status).toBe(404);
    // The URL reader may resolve an encoded ".." before the app sees it (404), or the app refuses it (400).
    expect([400, 404]).toContain((await call(job.id, key, 'GET', '%2e%2e/%2e%2e/oauth/access_token')).status);
    expect([400, 404]).toContain((await call(job.id, key, 'GET', 'themes//1.json')).status);
    expect(sentToShopify.some((entry) => entry.url.includes('oauth') && !entry.url.endsWith('/admin/oauth/access_token'))).toBe(false);
    expect(sentToShopify.some((entry) => entry.url.includes('themes//'))).toBe(false);
    expect(sentToShopify.some((entry) => entry.url.includes('/products.json'))).toBe(false);
  });

  it('a refused call never reaches Shopify; an allowed one goes with the real token', async () => {
    const { job, key } = await newJob();
    const live = await call(job.id, key, 'PUT', 'themes/111/assets.json', { asset: { key: 'sections/a.liquid', value: 'x' } });
    expect(live.status).toBe(403);
    expect((await live.json()).errors).toMatch(/^Manasites refused this store call: this is the store's LIVE theme/);
    expect(sentToShopify.some((entry) => entry.url.includes('/themes/111/assets.json'))).toBe(false);
    const draft = await call(job.id, key, 'PUT', 'themes/222/assets.json', { asset: { key: 'sections/a.liquid', value: 'x' } });
    expect(draft.status).toBe(200);
    const sent = sentToShopify.find((entry) => entry.url.includes('/themes/222/assets.json'))!;
    expect(sent).toMatchObject({ method: 'PUT', token: 'shpat_real_token' });
    expect(JSON.parse(sent.body)).toEqual({ asset: { key: 'sections/a.liquid', value: 'x' } });
  });

  it('remembers what the build made, so it may change that later, and only that', async () => {
    const { job, key } = await newJob();
    const update = (id: string) => call(job.id, key, 'POST', 'graphql.json', { query: 'mutation($p: ProductUpdateInput!) { productUpdate(product: $p) { product { id } } }', variables: { p: { id: `gid://shopify/Product/${id}` } } });
    expect((await update('901')).status).toBe(403);
    expect((await call(job.id, key, 'POST', 'graphql.json', { query: 'mutation { productCreate(product: { title: "Mug" }) { product { id } userErrors { message } } }' })).status).toBe(200);
    expect((await update('901')).status).toBe(200);
    expect((await update('902')).status).toBe(403);
    // The list is kept outside the build folder.
    const { config } = await import('../server/config');
    const kept = JSON.parse(await readFile(path.join(config.factory.workspaceRoot, '.factory', 'store-made', `${job.id}.json`), 'utf8'));
    expect(kept.items).toEqual(['Product/901']);
  });

  it('next-page links point back to the proxy', async () => {
    const { job, key } = await newJob();
    const answer = await call(job.id, key, 'GET', 'products.json?limit=1');
    expect(answer.status).toBe(200);
    expect(answer.headers.get('link')).toBe(`<${base}/jobs/${job.id}/store/admin/api/2025-01/products.json?page_info=abc>; rel="next"`);
  });

  it('qa/lib.mjs sends its calls through the proxy (a real script, its own process)', async () => {
    const { job, workspace } = await newJob();
    const key = startMintRun(job.id);
    await mkdir(path.join(workspace, 'qa'), { recursive: true });
    await copyFile(path.join(__dirname, '..', 'templates', 'factory', 'workspace', 'qa', 'lib.mjs'), path.join(workspace, 'qa', 'lib.mjs'));
    await writeFile(path.join(workspace, 'TARGET_SITE_INFO.txt'), `target site:\n\nhttps://example.com\n\nstore:\n\nhttps://${shop}\n`);
    await writeFile(path.join(workspace, 'job.json'), JSON.stringify({ job_id: job.id, mint_url: `${base}/jobs/${job.id}/mint-token` }));
    const script = `const m = await import('./qa/lib.mjs');
      const { token, host } = await m.mint();
      const c = m.client(token, host);
      const live = await c.rest('themes/111/assets.json', { method: 'PUT', body: JSON.stringify({ asset: { key: 'k', value: 'v' } }) });
      const draft = await c.rest('themes/222/assets.json', { method: 'PUT', body: JSON.stringify({ asset: { key: 'k', value: 'v' } }) });
      console.log(JSON.stringify({ token, live: live.status, draft: draft.status }));`;
    const { stdout } = await promisify(execFile)(process.execPath, ['--input-type=module', '-e', script], { cwd: workspace, env: { ...process.env, FACTORY_MINT_KEY: key } });
    expect(JSON.parse(stdout.trim())).toEqual({ token: PROXY_TOKEN_TEXT, live: 403, draft: 200 });
    expect(sentToShopify.find((entry) => entry.url.includes('/themes/222/assets.json'))?.token).toBe('shpat_real_token');
  });
});

describe('old build folders get the current scripts', () => {
  it('qa/lib.mjs comes first, so the new push.mjs never runs with an old lib.mjs', async () => {
    expect(SAFETY_SCRIPTS[0].target).toBe('qa/lib.mjs');
    const dir = await mkdtemp(path.join(os.tmpdir(), 'proxy-scripts-'));
    await mkdir(path.join(dir, 'qa'), { recursive: true });
    await writeFile(path.join(dir, 'qa', 'lib.mjs'), "export const MINT = 'FACTORY_MINT_KEY';\n");
    await writeFile(path.join(dir, 'push.mjs'), "// never write to the store's LIVE theme (old, no upload lock)\n");
    expect(await refreshSafetyScripts(dir)).toEqual(['qa/lib.mjs', 'push.mjs']);
    expect(await readFile(path.join(dir, 'qa', 'lib.mjs'), 'utf8')).toContain('export async function takeStoreLock');
    expect(await readFile(path.join(dir, 'push.mjs'), 'utf8')).toContain('takeStoreLock');
    expect(await refreshSafetyScripts(dir)).toEqual([]);
  });
});
