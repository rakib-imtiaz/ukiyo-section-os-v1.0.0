// "Did you mean …@gmail.com?" on the sign-in page (owner 2026-11-29: a code went to "gmai.com" and
// never arrived). A domain one small slip away from a common mail domain gets a suggestion. It never
// blocks sending: the person may really use that domain.

/** Mail domains people use most. */
export const COMMON_DOMAINS = ['gmail.com', 'googlemail.com', 'yahoo.com', 'hotmail.com', 'outlook.com', 'icloud.com', 'live.com', 'proton.me', 'protonmail.com'];

/** Real domains that sit close to a common one: never "corrected". */
const REAL_NEIGHBOURS = new Set(['mail.com', 'email.com', 'ymail.com', 'gmx.com', 'aol.com', 'me.com', 'mac.com', 'hotmail.co.uk', 'yahoo.co.uk', 'live.co.uk', 'live.ca', 'outlook.de', 'proton.ch', 'pm.me']);

/** Edit distance with swapped neighbours as one step ("gmial" → "gmail" is 1). */
export function editDistance(a: string, b: string): number {
  const rows = a.length + 1;
  const cols = b.length + 1;
  const d: number[][] = Array.from({ length: rows }, (_, i) => Array.from({ length: cols }, (_, j) => (i === 0 ? j : j === 0 ? i : 0)));
  for (let i = 1; i < rows; i += 1) {
    for (let j = 1; j < cols; j += 1) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + cost);
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1);
    }
  }
  return d[a.length][b.length];
}

/**
 * The likely meant address, or null. One slip (a missing, extra, wrong or swapped letter) from a
 * common domain; two slips only for the long ones (googlemail.com, protonmail.com).
 * "team.manahouse@gmai.com" → "team.manahouse@gmail.com".
 */
export function suggestEmail(raw: string): string | null {
  const email = raw.trim();
  const at = email.lastIndexOf('@');
  if (at < 1 || at === email.length - 1) return null;
  const local = email.slice(0, at);
  const domain = email.slice(at + 1).toLowerCase();
  if (COMMON_DOMAINS.includes(domain) || REAL_NEIGHBOURS.has(domain)) return null;
  let best: { domain: string; distance: number } | null = null;
  for (const candidate of COMMON_DOMAINS) {
    const limit = candidate.length >= 13 ? 2 : 1;
    const distance = editDistance(domain, candidate);
    if (distance <= limit && (!best || distance < best.distance)) best = { domain: candidate, distance };
  }
  return best ? `${local}@${best.domain}` : null;
}
