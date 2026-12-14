// The store proxy (store safety audit item 5, 2026-12-15).
//
// Before: an AI session got the store's full Admin API token from the mint route, so only the
// instruction text stopped it from publishing a theme or deleting the owner's products. With the proxy
// switched on (MANASITES_STORE_PROXY=1), the session gets no Shopify token. Its scripts send each Admin
// API call to this app (qa/lib.mjs client()), and the app adds the token itself after it checked the call:
//
// - Reads pass.
// - The store owner's content rule (recipe store-setup.md): a build only ADDS. It may create items and
//   change or delete only the items it created itself (this file keeps their ids, outside the build
//   folder), and only its own draft theme. The live theme is never written. A theme is never
//   published or deleted.
// - Only the kinds of items a build needs: themes, products, collections, pages, blogs, articles,
//   menus, metafields, metaobjects and files. Never policies, orders, customers, discounts, webhooks,
//   redirects or shop settings.
//
// The checks are pure functions (judgeStoreCall, madeFrom*) so tests can run them without a store.
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { config } from '../config';
import { envAny } from '../../engine/src/env-names';

/** Off until a test build on a test store has passed with it (TODO.md, store safety item 5). */
export function storeProxyOn(env: NodeJS.ProcessEnv = process.env): boolean {
  return envAny('MANASITES_STORE_PROXY', env) === '1';
}

/** qa/lib.mjs sends proxy calls with this type, so the app's JSON reader (3 MB cap) leaves the body alone. */
export const STORE_PROXY_CONTENT_TYPE = 'application/x-manasites-store';
/** What the mint route gives instead of a token when the proxy is on. Shopify refuses it. */
export const PROXY_TOKEN_TEXT = 'manasites-store-proxy-use-client-from-qa-lib';

// ---- ids --------------------------------------------------------------------------------------------

/** "Product/123": one form for GraphQL ids and REST ids. */
export type ItemKey = string;
const GID_TYPES: Record<string, string> = { OnlineStoreTheme: 'Theme', OnlineStorePage: 'Page', OnlineStoreArticle: 'Article', OnlineStoreBlog: 'Blog' };
export function keyOfGid(gid: unknown): ItemKey | null {
  const match = typeof gid === 'string' ? /^gid:\/\/shopify\/([A-Za-z0-9]+)\/(\d+)(?:\?.*)?$/.exec(gid) : null;
  return match ? `${GID_TYPES[match[1]] ?? match[1]}/${match[2]}` : null;
}
/** REST path part → item type. Only these can be written through REST. */
const REST_TYPES: Record<string, string> = {
  pages: 'Page', products: 'Product', custom_collections: 'Collection', smart_collections: 'Collection',
  blogs: 'Blog', articles: 'Article', themes: 'Theme', metafields: 'Metafield', variants: 'ProductVariant',
  images: 'ProductImage', collects: 'Collect',
};
/** REST answer key → item type (POST pages.json answers { page: { id } }). */
const REST_SINGULAR: Record<string, string> = {
  page: 'Page', product: 'Product', custom_collection: 'Collection', smart_collection: 'Collection', blog: 'Blog',
  article: 'Article', theme: 'Theme', metafield: 'Metafield', variant: 'ProductVariant', image: 'ProductImage', collect: 'Collect',
};
/** Parts of a new item that are new too (a new product's variants and pictures). */
const CHILD_TYPES = new Set(['ProductVariant', 'ProductImage', 'MediaImage', 'Video', 'ExternalVideo', 'Model3d', 'ProductOption', 'ProductOptionValue', 'MenuItem', 'InventoryItem', 'Metafield']);

// ---- GraphQL reading ----------------------------------------------------------------------------------

export interface GqlField { alias: string; name: string; args: string }
export interface GqlOperation { kind: 'query' | 'mutation' | 'subscription'; fields: GqlField[] }

/** The operations of a GraphQL document and their top-level fields. Throws on text it cannot read. */
export function readOperations(src: string): GqlOperation[] {
  let i = 0;
  const n = src.length;
  const skipSpace = () => {
    while (i < n) {
      const c = src[i];
      if (c === '#') { while (i < n && src[i] !== '\n') i++; }
      else if (c === ',' || c === ' ' || c === '\t' || c === '\n' || c === '\r' || c === '﻿') i++;
      else break;
    }
  };
  const readName = (): string | null => {
    const match = /^[A-Za-z_][A-Za-z0-9_]*/.exec(src.slice(i, i + 200));
    if (!match) return null;
    i += match[0].length;
    return match[0];
  };
  const skipString = () => {
    if (src.startsWith('"""', i)) { const end = src.indexOf('"""', i + 3); if (end < 0) throw new Error('unclosed block string'); i = end + 3; return; }
    i++;
    while (i < n && src[i] !== '"') { if (src[i] === '\\') i++; i++; }
    if (i >= n) throw new Error('unclosed string');
    i++;
  };
  /** Skips a ( … ), { … } or [ … ] group at src[i] and returns its text. */
  const skipGroup = (): string => {
    const start = i;
    let depth = 0;
    while (i < n) {
      const c = src[i];
      if (c === '"') { skipString(); continue; }
      if (c === '#') { while (i < n && src[i] !== '\n') i++; continue; }
      if (c === '(' || c === '{' || c === '[') depth++;
      else if (c === ')' || c === '}' || c === ']') { depth--; if (depth === 0) { i++; return src.slice(start, i); } }
      i++;
    }
    throw new Error('unbalanced brackets');
  };
  const skipDirectives = () => {
    skipSpace();
    while (src[i] === '@') { i++; readName(); skipSpace(); if (src[i] === '(') skipGroup(); skipSpace(); }
  };

  const operations: GqlOperation[] = [];
  for (;;) {
    skipSpace();
    if (i >= n) break;
    let kind: GqlOperation['kind'] = 'query';
    if (src[i] !== '{') {
      const word = readName();
      if (word === 'fragment') {
        while (i < n && src[i] !== '{') { if (src[i] === '"') skipString(); else i++; }
        if (i >= n) throw new Error('fragment without a body');
        skipGroup();
        continue;
      }
      if (word !== 'query' && word !== 'mutation' && word !== 'subscription') throw new Error(`unexpected "${word ?? src[i]}"`);
      kind = word;
      while (i < n && src[i] !== '{') {
        if (src[i] === '(') skipGroup();
        else if (src[i] === '"') skipString();
        else i++;
      }
      if (i >= n) throw new Error('operation without a body');
    }
    i++; // into the selection set
    const fields: GqlField[] = [];
    for (;;) {
      skipSpace();
      if (i >= n) throw new Error('unbalanced brackets');
      if (src[i] === '}') { i++; break; }
      if (src.startsWith('...', i)) {
        // A fragment at the top level: what it runs is not visible here.
        i += 3; skipSpace();
        const word = readName();
        if (word === 'on') { skipSpace(); readName(); }
        skipDirectives();
        if (src[i] === '{') skipGroup();
        fields.push({ alias: '...', name: '...', args: '' });
        continue;
      }
      const first = readName();
      if (!first) throw new Error(`unexpected "${src[i]}"`);
      skipSpace();
      let name = first;
      if (src[i] === ':') { i++; skipSpace(); name = readName() ?? ''; if (!name) throw new Error('alias without a field'); skipSpace(); }
      const args = src[i] === '(' ? skipGroup() : '';
      skipDirectives();
      if (src[i] === '{') skipGroup();
      fields.push({ alias: first, name, args });
    }
    operations.push({ kind, fields });
  }
  return operations;
}

// ---- the rules ----------------------------------------------------------------------------------------

/** What the build owns on its store. */
export interface Ownership {
  /** The store's live theme now (numeric id), or null when it could not be read. */
  liveThemeId: string | null;
  /** The build's own draft theme, as the server recorded it (db draft_theme_id). */
  draftThemeId: string | null;
  /** Items this build created through the proxy. */
  made: ReadonlySet<ItemKey>;
}
export interface StoreCall {
  method: string;
  /** The part after /admin/api/<version>/, e.g. "themes/12/assets.json" or "graphql.json". */
  apiPath: string;
  /** The parsed JSON body, or null. */
  body: unknown;
}
export type Verdict = { ok: true; record: 'rest' | 'graphql' | null } | { ok: false; reason: string };

const refuse = (reason: string): Verdict => ({ ok: false, reason });

/** GraphQL families a build may write at all. */
const GQL_WRITABLE = /^(theme|product|collection|page|blog|article|menu|metafield|metaobject|file|stagedUploads|publishable)/;
/** Never, whatever the target. */
const GQL_NEVER = new Set(['themePublish', 'themeDelete', 'productSet', 'bulkOperationRunMutation']);
/** Keys whose id is the item a mutation changes. */
const TARGET_KEYS = new Set(['id', 'ownerId', 'productId', 'themeId']);

function themeWritable(id: string, own: Ownership): string | null {
  if (own.liveThemeId == null) return 'Manasites could not confirm which theme is live on the store, so it did not write any theme. Try again in a minute.';
  if (id === own.liveThemeId) return 'this is the store\'s LIVE theme. A build writes only its own draft theme.';
  if (id !== own.draftThemeId && !own.made.has(`Theme/${id}`)) return 'this theme is not the build\'s own draft theme. A build writes only the theme it made.';
  return null;
}

function itemWritable(key: ItemKey, own: Ownership): string | null {
  if (key.startsWith('Theme/')) return themeWritable(key.slice(6), own);
  if (own.made.has(key)) return null;
  return `${key} was not made by this build. A build only adds: it never changes or deletes the store owner's own items.`;
}

/** The ids in variables (any depth) and inline arguments that name the item a mutation changes. */
export function targetsOf(args: string, variables: unknown): ItemKey[] {
  const found = new Set<ItemKey>();
  const unknown: string[] = [];
  const walk = (value: unknown, key: string | null, depth: number) => {
    if (depth > 12 || value == null) return;
    if (Array.isArray(value)) { for (const entry of value) walk(entry, key, depth + 1); return; }
    if (typeof value === 'object') { for (const [name, entry] of Object.entries(value as Record<string, unknown>)) walk(entry, name, depth + 1); return; }
    if (key && TARGET_KEYS.has(key)) { const item = keyOfGid(value); if (item) found.add(item); else unknown.push(String(value)); }
  };
  walk(variables, null, 0);
  for (const match of args.matchAll(/\b(id|ownerId|productId|themeId)\s*:\s*"([^"]*)"/g)) {
    const item = keyOfGid(match[2]);
    if (item) found.add(item); else unknown.push(match[2]);
  }
  // An id argument that names a variable of any name (themeFilesUpsert(themeId: $t)).
  const values = variables && typeof variables === 'object' ? variables as Record<string, unknown> : {};
  for (const match of args.matchAll(/\b(id|ownerId|productId|themeId)\s*:\s*\$([A-Za-z_][A-Za-z0-9_]*)/g)) {
    for (const value of [values[match[2]]].flat()) {
      const item = keyOfGid(value);
      if (item) found.add(item); else unknown.push(String(value));
    }
  }
  if (unknown.length) found.add(`?/${unknown[0]}`);
  return [...found];
}

const setsMainRole = (text: string, variables: unknown): boolean =>
  /\brole\s*:\s*"?main"?\b/i.test(text) || /"role"\s*:\s*"main"/i.test(JSON.stringify(variables ?? null));

function judgeGraphql(body: unknown, own: Ownership): Verdict {
  const query = body && typeof body === 'object' ? (body as { query?: unknown }).query : null;
  const variables = body && typeof body === 'object' ? (body as { variables?: unknown }).variables : null;
  if (typeof query !== 'string' || !query.trim()) return refuse('a GraphQL call needs a "query".');
  let operations: GqlOperation[];
  try { operations = readOperations(query); }
  catch (error) {
    // Text Manasites cannot read: a read passes (Shopify answers it), anything that may write does not.
    if (!/\bmutation\b|\bsubscription\b/.test(query)) return { ok: true, record: null };
    return refuse(`Manasites could not read this GraphQL text (${error instanceof Error ? error.message : 'unknown'}), so it did not send it.`);
  }
  const writes = operations.filter((operation) => operation.kind !== 'query');
  if (!writes.length) return { ok: true, record: null };
  if (writes.some((operation) => operation.kind === 'subscription')) return refuse('subscriptions are not used by builds.');
  let creates = false;
  for (const field of writes.flatMap((operation) => operation.fields)) {
    if (field.name === '...') return refuse('a mutation built from a fragment cannot be checked. Write the mutation fields out.');
    if (field.name === '__typename') continue;
    if (GQL_NEVER.has(field.name)) return refuse(`${field.name} is never allowed: a build does not publish or delete themes, replace products, or run bulk changes.`);
    if (!GQL_WRITABLE.test(field.name)) return refuse(`${field.name} is not something a build may change in the store (only themes, products, collections, pages, blogs, articles, menus, metafields, metaobjects and files).`);
    if (/^theme/.test(field.name) && setsMainRole(field.args, variables)) return refuse('a build never makes a theme the live theme.');
    const targets = targetsOf(field.args, variables);
    const isCreate = /Create$/.test(field.name);
    if (!isCreate && !targets.length) return refuse(`Manasites could not tell which item ${field.name} changes. Name it with "id" (an id this build created).`);
    for (const target of targets) {
      if (target.startsWith('?/')) return refuse(`"${target.slice(2)}" is not a Shopify id Manasites can check.`);
      const problem = itemWritable(target, own);
      if (problem) return refuse(`${field.name}: ${problem}`);
    }
    if (isCreate) creates = true;
  }
  return { ok: true, record: creates ? 'graphql' : null };
}

/** Item kinds a build may write through REST, as the first path part. */
const REST_NEVER_TEXT = 'only themes, products, collections, pages, blogs, articles and their metafields can be written by a build.';

export function judgeStoreCall(call: StoreCall, own: Ownership): Verdict {
  const method = call.method.toUpperCase();
  const apiPath = call.apiPath.replace(/^\/+/, '');
  if (apiPath === 'graphql.json') return method === 'POST' ? judgeGraphql(call.body, own) : refuse('GraphQL calls are POST.');
  if (method === 'GET' || method === 'HEAD') return { ok: true, record: null };
  if (!['POST', 'PUT', 'DELETE'].includes(method)) return refuse(`${method} is not used by builds.`);
  const match = /^([a-z_]+)(?:\/(\d+)(?:\/([a-z_]+)(?:\/(\d+))?)?)?\.json$/.exec(apiPath);
  if (!match) return refuse(`Manasites does not know the store address "${apiPath}", so it did not send a change to it.`);
  const [, resource, id, child, childId] = match;
  const type = REST_TYPES[resource];
  if (!type) return refuse(`"${resource}": ${REST_NEVER_TEXT}`);
  const body = (call.body ?? {}) as Record<string, Record<string, unknown> | undefined>;

  if (resource === 'themes') {
    if (!id) {
      if (method !== 'POST') return refuse('only a new theme can be posted here.');
      if (String(body.theme?.role ?? '').toLowerCase() === 'main') return refuse('a build never makes a theme the live theme.');
      return { ok: true, record: 'rest' };
    }
    if (!child) {
      if (method === 'DELETE') return refuse('a build never deletes a theme.');
      if (method !== 'PUT') return refuse('only a theme change (PUT) is allowed here.');
      if (String(body.theme?.role ?? '').toLowerCase() === 'main') return refuse('a build never makes a theme the live theme.');
      const problem = themeWritable(id, own);
      return problem ? refuse(problem) : { ok: true, record: null };
    }
    if (child !== 'assets' || childId || method === 'POST') return refuse(`themes/${id}/${child}: only theme files (assets.json, PUT or DELETE) can be written.`);
    const problem = themeWritable(id, own);
    return problem ? refuse(problem) : { ok: true, record: null };
  }

  if (!id) {
    if (method !== 'POST') return refuse(`${resource}.json takes only new items (POST).`);
    if (resource === 'metafields') return refuse('store-wide metafields are the store owner\'s. A build sets metafields only on items it made.');
    // A collect puts a product into a collection: the collection must be one the build made.
    if (resource === 'collects') {
      const collection = String(body.collect?.collection_id ?? '');
      const problem = /^\d+$/.test(collection) ? itemWritable(`Collection/${collection}`, own) : 'a collect needs a collection_id.';
      if (problem) return refuse(problem);
    }
    return { ok: true, record: 'rest' };
  }
  if (!child) {
    if (method === 'POST') return refuse(`${resource}/${id}.json takes no POST.`);
    const problem = itemWritable(`${type}/${id}`, own);
    return problem ? refuse(problem) : { ok: true, record: null };
  }
  const childType = REST_TYPES[child];
  if (!childType) return refuse(`"${resource}/${id}/${child}": ${REST_NEVER_TEXT}`);
  if (!childId) {
    if (method !== 'POST') return refuse(`${resource}/${id}/${child}.json takes only new items (POST).`);
    // A new article in the owner's blog only adds. Anything else hangs on an item the build must own.
    if (!(resource === 'blogs' && child === 'articles')) {
      const problem = itemWritable(`${type}/${id}`, own);
      if (problem) return refuse(problem);
    }
    return { ok: true, record: 'rest' };
  }
  if (method === 'POST') return refuse(`${resource}/${id}/${child}/${childId}.json takes no POST.`);
  const problem = itemWritable(`${childType}/${childId}`, own);
  return problem ? refuse(problem) : { ok: true, record: null };
}

// ---- what a create made -------------------------------------------------------------------------------

function addChildren(value: unknown, into: Set<ItemKey>, depth = 0) {
  if (depth > 8 || value == null || typeof value !== 'object') return;
  if (Array.isArray(value)) { for (const entry of value) addChildren(entry, into, depth + 1); return; }
  for (const [name, entry] of Object.entries(value as Record<string, unknown>)) {
    if (name === 'id' || name === 'admin_graphql_api_id') {
      const item = keyOfGid(entry);
      if (item && CHILD_TYPES.has(item.split('/')[0])) into.add(item);
    } else addChildren(entry, into, depth + 1);
  }
}

/** Ids a REST create answered with: the new item, and its variants and pictures. */
export function madeFromRest(answer: unknown): ItemKey[] {
  const made = new Set<ItemKey>();
  if (!answer || typeof answer !== 'object') return [];
  for (const [name, value] of Object.entries(answer as Record<string, unknown>)) {
    const type = REST_SINGULAR[name];
    if (!type || !value || typeof value !== 'object') continue;
    const item = value as Record<string, unknown>;
    if (typeof item.id === 'number' || (typeof item.id === 'string' && /^\d+$/.test(item.id))) made.add(`${type}/${item.id}`);
    for (const [part, partType] of [['variants', 'ProductVariant'], ['images', 'ProductImage']] as const) {
      const list = item[part];
      if (Array.isArray(list)) for (const entry of list) if (entry && typeof entry === 'object' && /^\d+$/.test(String((entry as { id?: unknown }).id ?? ''))) made.add(`${partType}/${(entry as { id: unknown }).id}`);
    }
  }
  return [...made];
}

/** Ids a GraphQL create answered with: each payload's new item (any type) and its new parts. Ids of
 *  other items in the answer (a new collection's existing products) are not taken. */
export function madeFromGraphql(answer: unknown, fields: GqlField[]): ItemKey[] {
  const made = new Set<ItemKey>();
  const data = answer && typeof answer === 'object' ? (answer as { data?: Record<string, unknown> }).data : null;
  if (!data) return [];
  for (const field of fields) {
    if (!/Create$/.test(field.name)) continue;
    const payload = data[field.alias];
    if (!payload || typeof payload !== 'object') continue;
    for (const [name, value] of Object.entries(payload as Record<string, unknown>)) {
      if (name === 'userErrors' || value == null || typeof value !== 'object') continue;
      for (const entry of Array.isArray(value) ? value : [value]) {
        if (!entry || typeof entry !== 'object') continue;
        const item = keyOfGid((entry as { id?: unknown }).id);
        if (item) made.add(item);
        addChildren(entry, made);
      }
    }
  }
  return [...made];
}

// ---- the store's live theme ---------------------------------------------------------------------------

const liveThemes = new Map<string, { id: string | null; at: number }>();
const LIVE_THEME_TTL_MS = 30_000;
/** The store's live theme id (asked again after 30 s, so a theme the owner just published counts). Null
 *  when Shopify did not answer: theme writes are then refused. */
export async function liveThemeId(host: string, token: string, version: string, now = Date.now()): Promise<string | null> {
  const cached = liveThemes.get(host);
  if (cached && cached.id && now - cached.at < LIVE_THEME_TTL_MS) return cached.id;
  try {
    const answer = await fetch(`https://${host}/admin/api/${version}/themes.json?role=main&fields=id,role`, { headers: { 'X-Shopify-Access-Token': token }, signal: AbortSignal.timeout(20_000) });
    if (!answer.ok) return null;
    const themes = ((await answer.json()) as { themes?: Array<{ id: number; role: string }> }).themes ?? [];
    const id = themes.find((theme) => theme.role === 'main')?.id;
    const value = id != null ? String(id) : null;
    liveThemes.set(host, { id: value, at: now });
    return value;
  } catch { return null; }
}
/** Test hook. */
export function forgetLiveThemes(): void { liveThemes.clear(); }

// ---- the list of made items, per build ------------------------------------------------------------------

const madeLists = new Map<string, Set<ItemKey>>();
// Outside every build folder: a session cannot add the owner's items to it by writing a file there.
const madeFile = (jobId: string) => path.join(config.factory.workspaceRoot, '.factory', 'store-made', `${jobId.replace(/[^A-Za-z0-9_-]/g, '')}.json`);

export async function madeItems(jobId: string): Promise<Set<ItemKey>> {
  const cached = madeLists.get(jobId);
  if (cached) return cached;
  let list: Set<ItemKey>;
  try { list = new Set((JSON.parse(await readFile(madeFile(jobId), 'utf8')) as { items?: string[] }).items ?? []); }
  catch { list = new Set(); }
  madeLists.set(jobId, list);
  return list;
}

export async function rememberMade(jobId: string, items: ItemKey[]): Promise<void> {
  if (!items.length) return;
  const list = await madeItems(jobId);
  const before = list.size;
  for (const item of items) list.add(item);
  if (list.size === before) return;
  await mkdir(path.dirname(madeFile(jobId)), { recursive: true });
  await writeFile(madeFile(jobId), JSON.stringify({ job: jobId, items: [...list] }, null, 1));
}

/** Test hook. */
export function forgetMadeLists(): void { madeLists.clear(); }
