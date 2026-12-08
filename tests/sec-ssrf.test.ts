// Security Group A (2026-12-06), SEC-08: the address check and the checked network path for
// customer links (urls.ts, safe-net.ts, probe.ts). Local only: test servers on 127.0.0.1, and a fake
// resolver stands in for DNS.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import http from 'node:http';
import net, { type AddressInfo } from 'node:net';
import { existsSync } from 'node:fs';
import { parseIPv6, privateAddress } from '../server/hosted/urls';
import { BlockedAddressError, checkedAddress, safeFetchStatus, startSafeProxy, type NetRules } from '../server/hosted/safe-net';

describe('privateAddress: every form of a private address', () => {
  const privateOnes = [
    // IPv4
    '127.0.0.1', '127.1.2.3', '10.0.0.1', '172.16.0.1', '172.31.255.255', '192.168.1.1', '169.254.169.254', '100.64.0.1',
    '0.0.0.0', '192.0.0.8', '192.0.2.1', '198.18.0.1', '198.51.100.7', '203.0.113.9', '192.88.99.1', '224.0.0.1', '240.0.0.1', '255.255.255.255',
    // IPv6 loopback, unspecified, link-local, unique-local, multicast, documentation, Teredo
    '::1', '::', '0:0:0:0:0:0:0:1', 'fe80::1', 'fe80::1%eth0', '[fe80::1]', 'fc00::1', 'fd12:3456:789a::1', 'ff02::1', '2001:db8::1', '2001::1', '3fff::1', '100::1',
    // IPv4-mapped loopback in its dotted form and in the hex form the URL parser writes
    '::ffff:127.0.0.1', '::ffff:7f00:1', '[::ffff:7f00:1]', '0:0:0:0:0:ffff:7f00:0001', '::ffff:a9fe:a9fe', '::ffff:169.254.169.254', '::ffff:10.0.0.1',
    // IPv4-translated, NAT64, 6to4 and IPv4-compatible forms that carry a private IPv4 address
    '::ffff:0:7f00:1', '64:ff9b::7f00:1', '64:ff9b::10.0.0.1', '64:ff9b:1::1', '2002:7f00:1::1', '2002:a9fe:a9fe::', '::127.0.0.1',
    // Not an address at all, or a form that is not plain dotted decimal
    'localhost', '', 'not-an-ip', '0x7f.0.0.1', '017.0.0.1', '1::2::3', '12345::1',
  ];
  const publicOnes = ['8.8.8.8', '1.1.1.1', '93.184.216.34', '::ffff:8.8.8.8', '::ffff:808:808', '64:ff9b::808:808', '2002:808:808::1', '2606:4700:4700::1111', '2001:4860:4860::8888', '2a00:1450:4001:81c::200e'];

  it.each(privateOnes)('%s is private', (address) => { expect(privateAddress(address)).toBe(true); });
  it.each(publicOnes)('%s is public', (address) => { expect(privateAddress(address)).toBe(false); });

  it('reads the URL parser’s form of a mapped address', () => {
    const host = new URL('http://[::ffff:127.0.0.1]/').hostname;
    expect(host).toBe('[::ffff:7f00:1]');
    expect(privateAddress(host)).toBe(true);
    expect(parseIPv6('::ffff:127.0.0.1')).toEqual([0, 0, 0, 0, 0, 0xffff, 0x7f00, 1]);
    expect(parseIPv6('1:2:3:4:5:6:1.2.3.4')).toEqual([1, 2, 3, 4, 5, 6, 0x102, 0x304]);
  });
});

const hasChromium = await import('playwright').then(({ chromium }) => { try { return existsSync(chromium.executablePath()); } catch { return false; } }).catch(() => false);

/** A fake resolver: site.test → 127.0.0.1 (treated as public in these tests), internal.test → 10.0.0.1. */
const NAMES: Record<string, string> = { 'site.test': '127.0.0.1', 'internal.test': '10.0.0.1', 'rebind.test': '127.0.0.1' };
const rules: NetRules = {
  resolve: async (host) => { const address = NAMES[host]; if (!address) throw new Error('ENOTFOUND'); return [{ address, family: 4 }]; },
  // Only the exact address 127.0.0.1 counts as public here, so the local test server can stand in
  // for a public site. Every other private form stays private.
  isPrivate: (address) => address !== '127.0.0.1' && privateAddress(address),
};

describe('checked addresses (safe-net.ts)', () => {
  it('refuses local names, private addresses, and names that resolve to one', async () => {
    await expect(checkedAddress('localhost')).rejects.toBeInstanceOf(BlockedAddressError);
    await expect(checkedAddress('printer.local')).rejects.toBeInstanceOf(BlockedAddressError);
    await expect(checkedAddress('127.0.0.1')).rejects.toBeInstanceOf(BlockedAddressError);
    await expect(checkedAddress('[::ffff:7f00:1]')).rejects.toBeInstanceOf(BlockedAddressError);
    await expect(checkedAddress('internal.test', rules)).rejects.toBeInstanceOf(BlockedAddressError);
    // DNS rebinding: the default rule refuses a name whose answer is private, at connect time.
    await expect(checkedAddress('rebind.test', { resolve: rules.resolve })).rejects.toBeInstanceOf(BlockedAddressError);
    await expect(checkedAddress('site.test', rules)).resolves.toEqual({ address: '127.0.0.1', family: 4 });
  });
});

describe('the link check and the preview proxy', () => {
  let site: http.Server; let secret: http.Server;
  let sitePort = 0; let secretPort = 0;
  const listen = (server: http.Server) => new Promise<number>((resolve) => server.listen(0, '127.0.0.1', () => resolve((server.address() as AddressInfo).port)));

  beforeAll(async () => {
    // "secret": an internal service that must never be reached.
    secret = http.createServer((_request, response) => { response.writeHead(200, { 'content-type': 'text/html' }).end('<title>SECRET</title>internal'); });
    secretPort = await listen(secret);
    site = http.createServer((request, response) => {
      if (request.url === '/to-internal') { response.writeHead(302, { location: 'http://internal.test/' }).end(); return; }
      if (request.url === '/to-loopback') { response.writeHead(302, { location: `http://[::ffff:7f00:1]:${secretPort}/` }).end(); return; }
      if (request.url === '/to-secret-name') { response.writeHead(302, { location: `http://127.0.0.1:${secretPort}/` }).end(); return; }
      response.writeHead(200, { 'content-type': 'text/html' }).end('<title>Site</title>ok');
    });
    sitePort = await listen(site);
  });
  afterAll(async () => { await new Promise((resolve) => site.close(resolve)); await new Promise((resolve) => secret.close(resolve)); });

  it('safeFetchStatus checks every redirect and refuses one to a private address', async () => {
    await expect(safeFetchStatus(`http://site.test:${sitePort}/`, rules)).resolves.toMatchObject({ status: 200 });
    await expect(safeFetchStatus(`http://site.test:${sitePort}/to-internal`, rules)).rejects.toBeInstanceOf(BlockedAddressError);
    await expect(safeFetchStatus(`http://site.test:${sitePort}/to-loopback`, rules)).rejects.toBeInstanceOf(BlockedAddressError);
    // With the real rule, a direct link to this machine is refused before any connection.
    await expect(safeFetchStatus(`http://127.0.0.1:${secretPort}/`)).rejects.toBeInstanceOf(BlockedAddressError);
  });

  /** One request through the proxy: a plain HTTP request in absolute form. */
  const viaProxy = (proxyUrl: string, target: string) => new Promise<{ status: number; body: string }>((resolve, reject) => {
    const proxy = new URL(proxyUrl);
    const request = http.request({ host: proxy.hostname, port: Number(proxy.port), method: 'GET', path: target, headers: { host: new URL(target).host } }, (response) => {
      let body = ''; response.on('data', (chunk) => { body += chunk; }); response.on('end', () => resolve({ status: response.statusCode ?? 0, body }));
    });
    request.on('error', reject); request.end();
  });
  /** A CONNECT tunnel request: the proxy's first answer line. */
  const connectVia = (proxyUrl: string, target: string) => new Promise<string>((resolve, reject) => {
    const proxy = new URL(proxyUrl);
    const socket = net.connect(Number(proxy.port), proxy.hostname, () => socket.write(`CONNECT ${target} HTTP/1.1\r\nHost: ${target}\r\n\r\n`));
    socket.once('data', (chunk) => { resolve(chunk.toString('utf8').split('\r\n')[0]); socket.destroy(); });
    socket.on('error', reject);
  });

  it('the proxy checks each request: the page loads, a redirect to a private address does not', async () => {
    const proxy = await startSafeProxy(rules);
    try {
      expect(await viaProxy(proxy.url, `http://site.test:${sitePort}/`)).toMatchObject({ status: 200, body: expect.stringContaining('Site') });
      // The redirect itself reaches the browser; the browser's next request is checked again.
      expect((await viaProxy(proxy.url, `http://site.test:${sitePort}/to-internal`)).status).toBe(302);
      const follow = await viaProxy(proxy.url, 'http://internal.test/');
      expect(follow.status).toBe(403);
      const hex = await viaProxy(proxy.url, `http://[::ffff:7f00:1]:${secretPort}/`);
      expect(hex.status).toBe(403);
      expect(hex.body).not.toContain('SECRET');
      expect(await connectVia(proxy.url, `internal.test:443`)).toMatch(/403/);
      expect(proxy.blocked).toEqual(expect.arrayContaining(['internal.test:80', 'internal.test:443']));
    } finally { await proxy.close(); }
  });

  it('with the real rule the proxy refuses this machine, and allowHosts lets only the uploaded site’s server through', async () => {
    const proxy = await startSafeProxy({ allowHosts: [`127.0.0.1:${sitePort}`] });
    try {
      expect((await viaProxy(proxy.url, `http://127.0.0.1:${sitePort}/`)).status).toBe(200);
      const secretAnswer = await viaProxy(proxy.url, `http://127.0.0.1:${secretPort}/`);
      expect(secretAnswer.status).toBe(403);
      expect(secretAnswer.body).not.toContain('SECRET');
      expect(await connectVia(proxy.url, `127.0.0.1:${secretPort}`)).toMatch(/403/);
      expect(await connectVia(proxy.url, `[::1]:${secretPort}`)).toMatch(/403/);
      expect(await connectVia(proxy.url, `localhost:${secretPort}`)).toMatch(/403/);
    } finally { await proxy.close(); }
  });

  // The real browser test needs Playwright's Chromium, which is not installed on every machine.
  it.skipIf(!hasChromium)('the preview browser does not show a page behind a redirect to this machine', async () => {
    const { isolatedProbe } = await import('../server/hosted/probe');
    const shot = await isolatedProbe(`http://127.0.0.1:${sitePort}/to-secret-name`, { timeoutMs: 15_000, allowHosts: [`127.0.0.1:${sitePort}`] });
    expect(shot.title).not.toBe('SECRET');
    expect(shot.blocked).toEqual(expect.arrayContaining([`127.0.0.1:${secretPort}`]));
  });
});
