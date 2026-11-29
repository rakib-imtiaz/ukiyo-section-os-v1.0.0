// Can this email domain receive mail at all? Checked before a sign-in code is sent (src/auth.ts),
// so a typo like "@gmai.com" is caught at once instead of a code that never arrives
// (owner 2026-11-29: Patrick typed team.manahouse@gmai.com and waited for nothing).
//
//   ok       the domain has MX records, or no MX but an A/AAAA record (mail falls back to it)
//   none     the domain does not exist, has no mail and no address records, or says "no mail"
//            (a null MX, RFC 7505) → the code is refused: BAD_EMAIL_DOMAIN
//   unknown  the lookup failed or took longer than 3 s → the code is sent anyway (DNS trouble
//            never blocks a sign-in)
//
// Answers (ok / none) are cached 1 hour. On by default in production; CLOUD_EMAIL_DOMAIN_CHECK=1 or
// 0 turns it on or off anywhere (local demos use made-up domains like manasites.test).
import { promises as dns } from 'node:dns';

export type DomainVerdict = 'ok' | 'none' | 'unknown';
export type MailDomainCheck = (domain: string) => Promise<DomainVerdict>;

export interface DomainResolver {
  mx(domain: string): Promise<Array<{ exchange: string; priority: number }>>;
  a(domain: string): Promise<string[]>;
  aaaa(domain: string): Promise<string[]>;
}

const systemResolver: DomainResolver = { mx: (domain) => dns.resolveMx(domain), a: (domain) => dns.resolve4(domain), aaaa: (domain) => dns.resolve6(domain) };

/** "No such domain" or "no records of that type": an answer, not trouble. */
const NO_RECORDS = new Set(['ENOTFOUND', 'ENODATA', 'ENONAME']);
const codeOf = (error: unknown) => (error && typeof error === 'object' && 'code' in error ? String((error as { code: unknown }).code) : '');

class Timeout extends Error {}
function within<T>(promise: Promise<T>, ms: number): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  return Promise.race([promise, new Promise<T>((_resolve, reject) => { timer = setTimeout(() => reject(new Timeout('timeout')), ms); })]).finally(() => clearTimeout(timer));
}

export function createMailDomainCheck(options: { resolver?: DomainResolver; timeoutMs?: number; cacheMs?: number; now?: () => number } = {}): MailDomainCheck {
  const resolver = options.resolver ?? systemResolver;
  const timeoutMs = options.timeoutMs ?? 3000;
  const cacheMs = options.cacheMs ?? 60 * 60_000;
  const now = options.now ?? Date.now;
  const cache = new Map<string, { verdict: Exclude<DomainVerdict, 'unknown'>; at: number }>();

  const lookup = async (domain: string): Promise<DomainVerdict> => {
    try {
      const records = await resolver.mx(domain);
      if (records.length === 0) throw Object.assign(new Error('no MX'), { code: 'ENODATA' });
      // A null MX ("." or empty exchange) says the domain takes no mail.
      return records.every((record) => !record.exchange || record.exchange === '.') ? 'none' : 'ok';
    } catch (error) {
      const code = codeOf(error);
      if (code === 'ENOTFOUND' || code === 'ENONAME') return 'none'; // no such domain
      if (!NO_RECORDS.has(code)) return 'unknown';
    }
    // No MX: mail goes to the domain's own address, if it has one.
    const [v4, v6] = await Promise.allSettled([resolver.a(domain), resolver.aaaa(domain)]);
    if ((v4.status === 'fulfilled' && v4.value.length) || (v6.status === 'fulfilled' && v6.value.length)) return 'ok';
    const answered = (result: PromiseSettledResult<string[]>) => (result.status === 'fulfilled' ? true : NO_RECORDS.has(codeOf(result.reason)));
    return answered(v4) && answered(v6) ? 'none' : 'unknown';
  };

  return async (rawDomain) => {
    const domain = rawDomain.trim().toLowerCase().replace(/\.$/, '');
    if (!domain) return 'none';
    const cached = cache.get(domain);
    if (cached && now() - cached.at < cacheMs) return cached.verdict;
    let verdict: DomainVerdict;
    try { verdict = await within(lookup(domain), timeoutMs); } catch { verdict = 'unknown'; }
    if (verdict !== 'unknown') {
      if (cache.size >= 5000) cache.delete(cache.keys().next().value as string);
      cache.set(domain, { verdict, at: now() });
    }
    return verdict;
  };
}

/** The check the Cloud uses (config.emailDomainCheck): the real DNS lookup, or none at all. */
export function defaultMailDomainCheck(on: boolean): MailDomainCheck {
  return on ? createMailDomainCheck() : async () => 'unknown';
}
