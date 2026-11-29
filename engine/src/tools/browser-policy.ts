// Where the browser tools may go, and the storefront password they enter — both read from the files
// the scaffolder puts in every build's workspace, the same ones the build scripts read:
//
//   TARGET_SITE_INFO.txt  the React site, the Shopify store and (under "store pass:") the storefront
//                         password — the capture scripts get that password from the runner as
//                         STORE_PASSWORD, which the runner reads from the same job record
//   job.json              react_url / store_url
//   qa/state/theme.json   the store's canonical host and the dev-theme preview URL (once bootstrapped)
//
// A page may open only on those hosts. localhost and 127.0.0.1 only on the ports those files name
// (a build without a website link serves its own files there: server/factory/local-reference.ts),
// never this machine's other services. Everything else is refused.
import { readFile } from 'node:fs/promises';
import path from 'node:path';

export const LOOPBACK_HOSTS = ['localhost', '127.0.0.1'];
const REFRESH_MS = 2000;
const isLoopback = (hostname: string) => LOOPBACK_HOSTS.includes(hostname.toLowerCase().replace(/\.$/, ''));
/** The port a URL really uses (the scheme's default when it names none). */
const portOf = (url: URL) => url.port || (url.protocol === 'https:' ? '443' : '80');

export interface SiteTargets {
  /** URLs of the React site (the source of truth). */
  reactUrls: string[];
  /** URLs of the Shopify store (its myshopify domain, its canonical host, the preview URL). */
  storeUrls: string[];
  /** The storefront password, when the store has one. */
  password: string | null;
}

const URL_PATTERN = /https?:\/\/[^\s"'<>]+/gi;
const LABEL = /^\s*[a-z][a-z ]*:\s*$/i;

/** The value under (or after) a label in TARGET_SITE_INFO.txt — "store pass:" then the password. */
function labelled(text: string, label: RegExp): string | null {
  const lines = text.split(/\r?\n/);
  for (let index = 0; index < lines.length; index++) {
    const match = label.exec(lines[index]);
    if (!match) continue;
    const inline = (match[1] ?? '').trim();
    if (inline) return inline;
    for (let next = index + 1; next < lines.length; next++) {
      const value = lines[next].trim();
      if (!value) continue;
      return LABEL.test(lines[next]) ? null : value;
    }
    return null;
  }
  return null;
}

/** TARGET_SITE_INFO.txt → its URLs (sorted into React / store) and the storefront password. */
export function parseTargetSiteInfo(text: string): SiteTargets {
  const reactUrls: string[] = [];
  const storeUrls: string[] = [];
  let section: 'react' | 'store' | null = null;
  for (const line of text.split(/\r?\n/)) {
    if (/^\s*(target|react)\b.*:\s*$/i.test(line)) section = 'react';
    else if (/^\s*(shopify|store)\b(?!\s*pass).*:\s*$/i.test(line)) section = 'store';
    else if (LABEL.test(line)) section = null;
    for (const url of line.match(URL_PATTERN) ?? []) {
      const store = section === 'store' || (section !== 'react' && /\.myshopify\.com/i.test(url));
      (store ? storeUrls : reactUrls).push(url);
    }
  }
  const password = labelled(text, /^\s*store\s*pass(?:word)?\s*:\s*(.*)$/i);
  return { reactUrls, storeUrls, password: password && !/^https?:\/\//i.test(password) ? password : null };
}

async function readJson(file: string): Promise<Record<string, unknown> | null> {
  try { return JSON.parse(await readFile(file, 'utf8')) as Record<string, unknown>; } catch { return null; }
}

/** Every target the workspace names (missing files are simply skipped). */
export async function readTargets(workspace: string, env: NodeJS.ProcessEnv = process.env): Promise<SiteTargets> {
  const targets: SiteTargets = { reactUrls: [], storeUrls: [], password: null };
  try {
    const parsed = parseTargetSiteInfo(await readFile(path.join(workspace, 'TARGET_SITE_INFO.txt'), 'utf8'));
    targets.reactUrls.push(...parsed.reactUrls);
    targets.storeUrls.push(...parsed.storeUrls);
    targets.password = parsed.password;
  } catch { /* no TARGET_SITE_INFO.txt */ }
  const job = await readJson(path.join(workspace, 'job.json'));
  if (typeof job?.react_url === 'string') targets.reactUrls.push(job.react_url);
  if (typeof job?.store_url === 'string') targets.storeUrls.push(job.store_url);
  const theme = await readJson(path.join(workspace, 'qa', 'state', 'theme.json'));
  if (typeof theme?.host === 'string' && theme.host.trim()) targets.storeUrls.push(`https://${theme.host.trim()}`);
  if (typeof theme?.preview_base === 'string') targets.storeUrls.push(theme.preview_base);
  if (!targets.password && env.STORE_PASSWORD?.trim()) targets.password = env.STORE_PASSWORD.trim();
  return targets;
}

function parse(url: string | URL): URL | null {
  try { return typeof url === 'string' ? new URL(url) : url; } catch { return null; }
}

/** The navigation rule, cached from the workspace files (re-read at most every two seconds). */
export class NavigationPolicy {
  private targets: SiteTargets = { reactUrls: [], storeUrls: [], password: null };
  private hostnames = new Set<string>();
  /** Ports on localhost / 127.0.0.1 that the targets name (the two names count as one host). */
  private loopbackPorts = new Set<string>();
  private storeHosts = new Set<string>();
  private reactHosts = new Set<string>();
  private loadedAt = 0;

  constructor(private readonly workspace: string, private readonly env: NodeJS.ProcessEnv = process.env) {}

  async refresh(force = false): Promise<void> {
    if (!force && Date.now() - this.loadedAt < REFRESH_MS) return;
    this.targets = await readTargets(this.workspace, this.env);
    const hostnames = new Set<string>();
    const loopbackPorts = new Set<string>();
    const storeHosts = new Set<string>();
    const reactHosts = new Set<string>();
    for (const [list, into] of [[this.targets.storeUrls, storeHosts], [this.targets.reactUrls, reactHosts]] as const) {
      for (const raw of list) {
        const url = parse(raw);
        if (!url || (url.protocol !== 'http:' && url.protocol !== 'https:')) continue;
        if (isLoopback(url.hostname)) loopbackPorts.add(portOf(url));
        else hostnames.add(url.hostname.toLowerCase());
        into.add(url.host.toLowerCase());
      }
    }
    this.hostnames = hostnames;
    this.loopbackPorts = loopbackPorts;
    this.storeHosts = storeHosts;
    this.reactHosts = reactHosts;
    this.loadedAt = Date.now();
  }

  /** Whether a page may be opened at this URL: http(s) on an allowed host (loopback: on a named port). */
  allows(raw: string | URL): boolean {
    const url = parse(raw);
    if (!url || (url.protocol !== 'http:' && url.protocol !== 'https:')) return false;
    if (isLoopback(url.hostname)) return this.loopbackPorts.has(portOf(url));
    return this.hostnames.has(url.hostname.toLowerCase().replace(/\.$/, ''));
  }

  /** Whether the URL is on the Shopify store (the only place the storefront password is ever entered). */
  isStore(raw: string | URL): boolean {
    const url = parse(raw);
    if (!url) return false;
    const host = url.host.toLowerCase();
    // A store URL listed with a port matches that port only; one listed without a port matches its
    // hostname on any port the React site does not use.
    return this.storeHosts.has(host) || (this.storeHosts.has(url.hostname.toLowerCase()) && !this.reactHosts.has(host));
  }

  password(): string | null { return this.targets.password; }

  /** For messages: the hosts a page may open on. */
  describe(): string { return [...[...this.loopbackPorts].map((port) => `127.0.0.1:${port}`), ...this.hostnames].join(', ') || 'none'; }
}
