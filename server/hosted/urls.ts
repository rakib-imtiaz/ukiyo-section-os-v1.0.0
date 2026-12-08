// Hosted mode fetches customer-given websites from OUR servers (the preview picture, the build's
// comparisons), so a link must not point at this machine or its private network — that would let
// a customer read internal services through Manasites. Checked when a build or preview is created:
// the host name, and every address it resolves to. The preview browser and the link check also go
// through safe-net.ts, which checks every request (and every redirect) after DNS resolution and
// connects to the checked address only.
//
// SEC-08 (2026-12-06): the address check below parses every IPv6 form into its 16 bytes. The old
// check read only the first group of an IPv6 address, so `[::ffff:7f00:1]` (127.0.0.1 written the way
// the URL parser writes it) passed as a public address.
import { lookup } from 'node:dns/promises';
import { isIP } from 'node:net';
import { hostedConfig } from './config';

/** Four bytes of a dotted-decimal IPv4 address, or null. Only the plain form (no hex, no octal). */
export function parseIPv4(text: string): number[] | null {
  const parts = text.split('.');
  if (parts.length !== 4) return null;
  const bytes = parts.map((part) => (/^(0|[1-9]\d{0,2})$/.test(part) ? Number(part) : NaN));
  return bytes.every((byte) => Number.isInteger(byte) && byte >= 0 && byte <= 255) ? bytes : null;
}

/**
 * The eight 16-bit groups of an IPv6 address, or null. Handles `::` anywhere, a dotted IPv4 tail
 * (`::ffff:127.0.0.1`), square brackets and a zone id (`fe80::1%eth0`).
 */
export function parseIPv6(raw: string): number[] | null {
  let text = raw.trim().toLowerCase().replace(/^\[|\]$/g, '');
  const zone = text.indexOf('%');
  if (zone >= 0) text = text.slice(0, zone);
  if (!text.includes(':')) return null;
  // A dotted IPv4 tail ("::ffff:127.0.0.1") becomes the last two groups.
  let tail: number[] = [];
  const lastColon = text.lastIndexOf(':');
  const last = text.slice(lastColon + 1);
  if (last.includes('.')) {
    const v4 = parseIPv4(last);
    if (!v4) return null;
    tail = [(v4[0] << 8) | v4[1], (v4[2] << 8) | v4[3]];
    text = text.slice(0, lastColon + 1);
    if (!text.endsWith('::')) text = text.slice(0, -1); // "1:2:3:4:5:6:" → "1:2:3:4:5:6"; "::" stays
  }
  const halves = text.split('::');
  if (halves.length > 2) return null;
  const groupsOf = (part: string) => (part === '' ? [] : part.split(':').map((value) => (/^[0-9a-f]{1,4}$/.test(value) ? parseInt(value, 16) : Number.NaN)));
  const head = groupsOf(halves[0]);
  const back = halves.length === 2 ? groupsOf(halves[1]) : [];
  if ([...head, ...back].some((group) => Number.isNaN(group))) return null;
  const count = head.length + back.length + tail.length;
  if (halves.length === 1) return count === 8 ? [...head, ...tail] : null;
  if (count > 7) return null;
  return [...head, ...new Array<number>(8 - count).fill(0), ...back, ...tail];
}

/** True for an IPv4 address that is not on the public internet (RFC 6890 special-purpose blocks). */
function privateV4([a, b, c]: number[]): boolean {
  return a === 0 || a === 10 || a === 127 || a >= 224              // this network, private, loopback, multicast + reserved
    || (a === 100 && b >= 64 && b <= 127)                            // carrier-grade NAT
    || (a === 169 && b === 254)                                      // link-local (cloud metadata)
    || (a === 172 && b >= 16 && b <= 31)                             // private
    || (a === 192 && b === 168)                                      // private
    || (a === 192 && b === 0 && (c === 0 || c === 2))                // IETF protocol assignments, TEST-NET-1
    || (a === 192 && b === 88 && c === 99)                           // old 6to4 relay
    || (a === 198 && (b === 18 || b === 19))                         // benchmarking
    || (a === 198 && b === 51 && c === 100)                          // TEST-NET-2
    || (a === 203 && b === 0 && c === 113);                          // TEST-NET-3
}

const v4From = (high: number, low: number) => [high >> 8, high & 0xff, low >> 8, low & 0xff];

/** True for an IPv6 address that is not on the public internet, or that carries a private IPv4 address. */
function privateV6(g: number[]): boolean {
  const zeros = (from: number, to: number) => g.slice(from, to).every((group) => group === 0);
  // Forms that carry an IPv4 address: judged by that address.
  if (zeros(0, 5) && g[5] === 0xffff) return privateV4(v4From(g[6], g[7]));                       // ::ffff:a.b.c.d (mapped)
  if (zeros(0, 4) && g[4] === 0xffff && g[5] === 0) return privateV4(v4From(g[6], g[7]));         // ::ffff:0:a.b.c.d (translated)
  if (g[0] === 0x64 && g[1] === 0xff9b && zeros(2, 6)) return privateV4(v4From(g[6], g[7]));      // 64:ff9b::/96 (NAT64)
  if (g[0] === 0x2002) return privateV4(v4From(g[1], g[2]));                                       // 2002::/16 (6to4)
  // Only global unicast (2000::/3) is public. That also refuses ::, ::1, ::a.b.c.d (compatible),
  // 64:ff9b:1::/48, 100::/64, fc00::/7, fe80::/10, fec0::/10 and ff00::/8.
  if ((g[0] & 0xe000) !== 0x2000) return true;
  if (g[0] === 0x2001 && g[1] < 0x0200) return true;                                               // 2001::/23 (Teredo, benchmarking, ORCHID …)
  if (g[0] === 0x2001 && g[1] === 0x0db8) return true;                                             // 2001:db8::/32 (documentation)
  if (g[0] === 0x3fff && g[1] < 0x1000) return true;                                               // 3fff::/20 (documentation)
  return false;
}

/** True when an address is not a public internet address. Anything that is not an IP address counts as private. */
export function privateAddress(address: string): boolean {
  const value = address.trim().toLowerCase().replace(/^\[|\]$/g, '');
  const v4 = parseIPv4(value);
  if (v4) return privateV4(v4);
  const v6 = parseIPv6(value);
  if (v6) return privateV6(v6);
  return true;
}

/** Host names that never mean a public website. */
export function localHostName(host: string): boolean {
  const name = host.toLowerCase().replace(/^\[|\]$/g, '').replace(/\.$/, '');
  return name === 'localhost' || /\.(localhost|local|internal|lan|home\.arpa)$/.test(name);
}

const PRIVATE_LINK = 'Manasites can only open websites that are online — not one on your own computer or network.';

/** Why this link can't be used from the hosted service, or null when it can. */
export async function publicUrlProblem(raw: string): Promise<string | null> {
  let url: URL;
  try { url = new URL(raw); } catch { return 'That is not a web address.'; }
  if (!/^https?:$/.test(url.protocol)) return 'The website link must start with http:// or https://';
  if (hostedConfig.allowPrivateUrls) return null;
  const host = url.hostname.toLowerCase().replace(/^\[|\]$/g, '').replace(/\.$/, '');
  if (localHostName(host)) return PRIVATE_LINK;
  if (isIP(host)) return privateAddress(host) ? PRIVATE_LINK : null;
  let addresses: Array<{ address: string }>;
  try { addresses = await lookup(host, { all: true, verbatim: true }); } catch { return `Manasites could not find ${host}. Check the website link.`; }
  if (!addresses.length || addresses.some((entry) => privateAddress(entry.address))) return PRIVATE_LINK;
  return null;
}
