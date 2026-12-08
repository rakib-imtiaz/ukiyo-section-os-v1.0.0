// Network access to customer links from the hosted server (SEC-08, 2026-12-06).
//
// The link check in urls.ts runs once, when a build or a preview is created. That is not enough:
// - a page can load sub-resources or redirect to any address, and
// - a host name can resolve to a public address at the check and to a private one a moment later.
// So every request that the server makes for a customer link goes through the rules here. They
// resolve the host name, refuse a local name or ANY private address, and then connect to the checked
// address itself (the address is pinned, so a second DNS answer cannot change it).
//
// - safeFetchStatus: the "does the site answer?" check. It follows redirects by hand and checks each one.
// - startSafeProxy: a small HTTP proxy on 127.0.0.1 for the preview browser. Chromium sends every
//   request through it (also requests to loopback addresses), so each request and each redirect is checked.
import http from 'node:http';
import https from 'node:https';
import net from 'node:net';
import { lookup as dnsLookup } from 'node:dns/promises';
import { localHostName, privateAddress } from './urls';

export interface Address { address: string; family: number }
export type Resolve = (host: string) => Promise<Address[]>;

/** Test hooks: another resolver, another rule for "private". */
export interface NetRules { resolve?: Resolve; isPrivate?: (address: string) => boolean }

const systemResolve: Resolve = (host) => dnsLookup(host, { all: true, verbatim: true });

/** A request went to a local name or a private address, and was refused. */
export class BlockedAddressError extends Error {
  constructor(readonly host: string, message: string) { super(message); this.name = 'BlockedAddressError'; }
}

const bareHost = (host: string) => host.trim().toLowerCase().replace(/^\[|\]$/g, '').replace(/\.$/, '');

/**
 * The address to connect to for `host`. It throws BlockedAddressError for a local name, or when the
 * host is a private address or resolves to ANY private address. It throws a plain Error when the
 * name does not resolve.
 */
export async function checkedAddress(host: string, rules: NetRules = {}): Promise<Address> {
  const name = bareHost(host);
  const isPrivate = rules.isPrivate ?? privateAddress;
  if (!name || localHostName(name)) throw new BlockedAddressError(name, `${name || 'An empty host'} is a local name.`);
  const family = net.isIP(name);
  if (family) {
    if (isPrivate(name)) throw new BlockedAddressError(name, `${name} is a private address.`);
    return { address: name, family };
  }
  let addresses: Address[];
  try { addresses = await (rules.resolve ?? systemResolve)(name); } catch { throw new Error(`Could not find ${name}.`); }
  if (!addresses.length) throw new Error(`Could not find ${name}.`);
  if (addresses.some((entry) => isPrivate(entry.address))) throw new BlockedAddressError(name, `${name} points to a private address.`);
  return addresses[0];
}

/** Default port of an http(s) URL. */
const portOf = (url: URL) => Number(url.port || (url.protocol === 'https:' ? 443 : 80));

/**
 * GET `raw` and give back the first answer that is not a redirect. Each redirect target is checked
 * like the first address. The body is not read. Throws BlockedAddressError for a private target.
 */
export async function safeFetchStatus(raw: string, options: NetRules & { timeoutMs?: number; maxRedirects?: number } = {}): Promise<{ status: number; statusText: string; finalUrl: string }> {
  let url = new URL(raw);
  const maxRedirects = options.maxRedirects ?? 5;
  for (let hop = 0; ; hop += 1) {
    if (url.protocol !== 'http:' && url.protocol !== 'https:') throw new BlockedAddressError(url.protocol, 'Only http:// and https:// links can be opened.');
    const target = await checkedAddress(url.hostname, options);
    const answer = await new Promise<{ status: number; statusText: string; location: string | null }>((resolve, reject) => {
      const host = bareHost(url.hostname);
      const request = (url.protocol === 'https:' ? https : http).request({
        host: target.address, family: target.family, port: portOf(url), method: 'GET', path: `${url.pathname}${url.search}`,
        headers: { host: url.host, 'user-agent': 'Mozilla/5.0 (compatible; Manasites link check)', accept: 'text/html,*/*' },
        // TLS: check the certificate against the host name, not against the pinned address.
        ...(url.protocol === 'https:' && !net.isIP(host) ? { servername: host } : {}),
        timeout: options.timeoutMs ?? 5000,
      }, (response) => {
        response.resume();
        const location = response.headers.location;
        resolve({ status: response.statusCode ?? 0, statusText: response.statusMessage ?? '', location: typeof location === 'string' ? location : null });
        response.destroy();
      });
      request.on('timeout', () => request.destroy(new Error('timed out')));
      request.on('error', reject);
      request.end();
    });
    if (answer.status >= 300 && answer.status < 400 && answer.location) {
      if (hop >= maxRedirects) throw new Error('Too many redirects.');
      url = new URL(answer.location, url);
      continue;
    }
    return { status: answer.status, statusText: answer.statusText, finalUrl: url.toString() };
  }
}

export interface SafeProxy {
  /** Give this to the browser as its proxy, e.g. "http://127.0.0.1:51234". */
  url: string;
  /** "host:port" of each refused request (for the preview log and the tests). */
  blocked: string[];
  close(): Promise<void>;
}

/** Splits "host:port" and "[v6]:port" (a CONNECT target). */
function splitTarget(target: string): { host: string; port: number } | null {
  const match = /^\[([^\]]+)\]:(\d{1,5})$/.exec(target) ?? /^([^:\s]+):(\d{1,5})$/.exec(target);
  if (!match) return null;
  const port = Number(match[2]);
  return port > 0 && port < 65536 ? { host: match[1], port } : null;
}

const HOP_HEADERS = ['proxy-connection', 'proxy-authorization', 'connection', 'keep-alive', 'upgrade', 'te'];

/**
 * Starts a filtering proxy on 127.0.0.1 (a free port). It forwards plain HTTP requests and opens
 * CONNECT tunnels (HTTPS, WebSockets) only to checked public addresses. `allowHosts` lists
 * "host:port" pairs that skip the check: the local server that serves an uploaded site.
 */
export async function startSafeProxy(options: NetRules & { allowHosts?: string[] } = {}): Promise<SafeProxy> {
  const allowed = new Set((options.allowHosts ?? []).map((entry) => entry.toLowerCase()));
  const blocked: string[] = [];
  const sockets = new Set<net.Socket>();
  const keyOf = (host: string, port: number) => `${net.isIPv6(bareHost(host)) ? `[${bareHost(host)}]` : bareHost(host)}:${port}`;
  const target = async (host: string, port: number): Promise<Address> => {
    const key = keyOf(host, port);
    if (allowed.has(key)) { const bare = bareHost(host); return { address: bare, family: net.isIP(bare) || 4 }; }
    try { return await checkedAddress(host, options); }
    catch (error) { blocked.push(key); throw error; }
  };

  const server = http.createServer(async (request, response) => {
    let url: URL;
    try { url = new URL(request.url ?? ''); } catch { response.writeHead(400).end(); return; }
    if (url.protocol !== 'http:') { response.writeHead(400).end(); return; }
    let address: Address;
    try { address = await target(url.hostname, portOf(url)); }
    catch { response.writeHead(403, { 'content-type': 'text/plain' }).end('Manasites does not open this address.'); return; }
    const headers = { ...request.headers };
    for (const name of HOP_HEADERS) delete headers[name];
    const upstream = http.request({ host: address.address, family: address.family, port: portOf(url), method: request.method, path: `${url.pathname}${url.search}`, headers, setHost: false }, (answer) => {
      response.writeHead(answer.statusCode ?? 502, answer.statusMessage, answer.headers);
      answer.pipe(response);
    });
    upstream.on('error', () => { if (!response.headersSent) response.writeHead(502); response.end(); });
    request.pipe(upstream);
  });

  server.on('connect', async (request: http.IncomingMessage, client: net.Socket, head: Buffer) => {
    sockets.add(client);
    client.on('close', () => sockets.delete(client));
    client.on('error', () => client.destroy());
    const parts = splitTarget(request.url ?? '');
    if (!parts) { client.end('HTTP/1.1 400 Bad Request\r\n\r\n'); return; }
    let address: Address;
    try { address = await target(parts.host, parts.port); }
    catch { client.end('HTTP/1.1 403 Forbidden\r\n\r\n'); return; }
    const upstream = net.connect({ host: address.address, port: parts.port, family: address.family }, () => {
      client.write('HTTP/1.1 200 Connection Established\r\n\r\n');
      if (head.length) upstream.write(head);
      upstream.pipe(client);
      client.pipe(upstream);
    });
    sockets.add(upstream);
    upstream.on('close', () => { sockets.delete(upstream); client.destroy(); });
    upstream.on('error', () => client.destroy());
    client.on('close', () => upstream.destroy());
  });
  server.on('connection', (socket) => { sockets.add(socket); socket.on('close', () => sockets.delete(socket)); });

  await new Promise<void>((resolve, reject) => { server.once('error', reject); server.listen(0, '127.0.0.1', () => resolve()); });
  const { port } = server.address() as net.AddressInfo;
  return {
    url: `http://127.0.0.1:${port}`,
    blocked,
    close: () => new Promise<void>((resolve) => {
      for (const socket of sockets) socket.destroy();
      server.close(() => resolve());
    }),
  };
}
