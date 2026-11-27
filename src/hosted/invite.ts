// Invite codes on the sign-in page: read one from the link (#signin?code=MS-…), tidy what was typed,
// and say what a check found in plain words. Codes look like MS-XXXX-XXXX (docs/ADMIN-CONSOLE.md).
import type { InviteCheck } from './api';

/** "#signin?code=ms-abcd-efgh" → "MS-ABCD-EFGH"; null when the link has no code. */
export function inviteCodeFromHash(hash: string): string | null {
  const match = /^#\/?signin\?(.*)$/i.exec(hash);
  if (!match) return null;
  const code = new URLSearchParams(match[1]).get('code');
  return code ? tidyInviteCode(code) || null : null;
}

/** Upper case, no spaces; "msabcdefgh" becomes "MS-ABCD-EFGH". Anything else is left as typed (upper case). */
export function tidyInviteCode(text: string): string {
  const bare = text.toUpperCase().replace(/[^A-Z0-9]/g, '');
  if (/^MS[A-Z0-9]{8}$/.test(bare)) return `MS-${bare.slice(2, 6)}-${bare.slice(6)}`;
  return text.toUpperCase().replace(/\s+/g, '').slice(0, 32);
}

/** Long enough to be worth checking (MS + 8 characters). */
export const inviteCodeComplete = (text: string) => /^MS[A-Z0-9]{8}$/.test(text.toUpperCase().replace(/[^A-Z0-9]/g, ''));

const PLAN_NAME: Record<string, string> = { desktop_solo: 'Solo', desktop_studio: 'Studio', desktop_agency: 'Agency', web: 'Web' };

/** What the code gives, or why it can't be used. `ok` false with no reason = couldn't check (still sent). */
export function inviteCheckText(check: InviteCheck): { ok: boolean; text: string } {
  if (check.ok) {
    const plan = PLAN_NAME[check.plan] ?? check.plan.replace(/_/g, ' ');
    const extras = [check.seats && check.seats > 1 ? `${check.seats} users` : null, check.creditsUsd ? `$${check.creditsUsd} web credits` : null].filter(Boolean);
    return { ok: true, text: `${plan} for ${check.days} ${check.days === 1 ? 'day' : 'days'}${extras.length ? ` · ${extras.join(' · ')}` : ''}` };
  }
  const reasons: Record<string, string> = {
    used: 'This code has already been used.',
    expired: 'This code has expired. Ask for a new one.',
    revoked: 'This code was turned off. Ask for a new one.',
    unknown: 'We don’t know this code. Check it for typos.',
    rate_limited: 'Too many checks for now. You can still sign in with the code.',
  };
  return { ok: false, text: reasons[check.reason] ?? reasons.unknown };
}
