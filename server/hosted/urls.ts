// Hosted mode fetches customer-given websites from OUR servers (the preview picture, the build's
// comparisons), so a link must not point at this machine or its private network — that would let
// a customer read internal services through Manasites. Checked when a build or preview is created:
// the host name, and every address it resolves to. (The per-build sandboxes planned next close the
// remaining gap — a name that changes its address after the check — with an egress firewall.)
import { lookup } from 'node:dns/promises';
import { isIP } from 'node:net';
import { hostedConfig } from './config';

function privateV4(address: string): boolean {
  const [a, b] = address.split('.').map(Number);
  return a === 0 || a === 10 || a === 127 || a >= 224
    || (a === 100 && b >= 64 && b <= 127)
    || (a === 169 && b === 254)
    || (a === 172 && b >= 16 && b <= 31)
    || (a === 192 && b === 168)
    || (a === 198 && (b === 18 || b === 19));
}

export function privateAddress(address: string): boolean {
  const value = address.toLowerCase().replace(/^\[|\]$/g, '').split('%')[0];
  const version = isIP(value);
  if (version === 4) return privateV4(value);
  if (version !== 6) return true;
  if (value === '::' || value === '::1') return true;
  const mapped = /^::ffff:(\d+\.\d+\.\d+\.\d+)$/.exec(value);
  if (mapped) return privateV4(mapped[1]);
  const first = parseInt(value.split(':')[0] || '0', 16);
  return (first & 0xfe00) === 0xfc00 || (first & 0xffc0) === 0xfe80 || (first & 0xff00) === 0xff00;
}

/** Why this link can't be used from the hosted service, or null when it can. */
export async function publicUrlProblem(raw: string): Promise<string | null> {
  let url: URL;
  try { url = new URL(raw); } catch { return 'That is not a web address.'; }
  if (!/^https?:$/.test(url.protocol)) return 'The website link must start with http:// or https://';
  if (hostedConfig.allowPrivateUrls) return null;
  const host = url.hostname.toLowerCase().replace(/^\[|\]$/g, '');
  if (host === 'localhost' || /\.(localhost|local|internal|lan|home\.arpa)$/.test(host)) return 'Manasites can only open websites that are online — not one on your own computer or network.';
  if (isIP(host)) return privateAddress(host) ? 'Manasites can only open websites that are online — not one on your own computer or network.' : null;
  let addresses: Array<{ address: string }>;
  try { addresses = await lookup(host, { all: true, verbatim: true }); } catch { return `Manasites could not find ${host}. Check the website link.`; }
  if (!addresses.length || addresses.some((entry) => privateAddress(entry.address))) return 'Manasites can only open websites that are online — not one on your own computer or network.';
  return null;
}
