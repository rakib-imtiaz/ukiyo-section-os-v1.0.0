// What the Admin console calls things: customer, invite and purchase states as a dot and a word,
// purchase kinds and methods, audit actions in plain words, and the link to a customer.
import type { ReactNode } from 'react';
import { Pill, type Tone } from './parts';
import { adminHash, type CustomerTab } from './route';

const CUSTOMER_STATE: Record<string, { word: string; tone: Tone }> = {
  active: { word: 'Active', tone: 'ok' },
  trial: { word: 'Trial', tone: 'info' },
  expiring: { word: 'Ends soon', tone: 'warn' },
  expired: { word: 'Ended', tone: 'warn' },
  inactive: { word: 'Inactive', tone: 'warn' },
  revoked: { word: 'Turned off', tone: 'danger' },
};
/** `revoked`: the owner turned access off (the Cloud's status says only "inactive", which also covers an ended plan). */
export const CustomerState = ({ status, revoked }: { status: string | null | undefined; revoked?: boolean }) => {
  const state = CUSTOMER_STATE[revoked ? 'revoked' : String(status ?? '').toLowerCase()] ?? { word: status ? String(status) : '—', tone: 'neutral' as Tone };
  return <Pill tone={state.tone}>{state.word}</Pill>;
};

const INVITE_STATE: Record<string, { word: string; tone: Tone }> = {
  open: { word: 'Open', tone: 'ok' }, used: { word: 'Used', tone: 'neutral' }, expired: { word: 'Expired', tone: 'warn' }, revoked: { word: 'Revoked', tone: 'danger' },
};
export const InviteState = ({ state }: { state: string }) => {
  const entry = INVITE_STATE[state] ?? { word: state, tone: 'neutral' as Tone };
  return <Pill tone={entry.tone}>{entry.word}</Pill>;
};

const PURCHASE_STATUS: Record<string, { word: string; tone: Tone }> = {
  paid: { word: 'Paid', tone: 'ok' }, refunded: { word: 'Refunded', tone: 'neutral' }, disputed: { word: 'Disputed', tone: 'danger' },
  pending: { word: 'Pending', tone: 'info' }, failed: { word: 'Failed', tone: 'danger' },
};
export const PurchaseStatus = ({ status }: { status: string }) => {
  const entry = PURCHASE_STATUS[status] ?? { word: status || '—', tone: 'neutral' as Tone };
  return <Pill tone={entry.tone}>{entry.word}</Pill>;
};

export const KIND_WORD: Record<string, string> = {
  new: 'New plan', renewal: 'Renewal', license: 'License', credits: 'Credits', refund: 'Refund', dispute: 'Dispute', manual: 'Recorded by hand', comp: 'Free (invite)',
};
export const METHOD_WORD: Record<string, string> = { card: 'Card', invoice: 'Invoice', bank: 'Bank transfer', cash: 'Cash', free: 'Free', other: 'Other' };
export const SOURCE_WORD: Record<string, string> = { stripe: 'Stripe', lemonsqueezy: 'Lemon Squeezy', manual: 'By hand', admin: 'By hand', web: 'Web sign-up', invite: 'Invite code' };

/** Audit actions as words ("customer.created" → "Customer added"). Unknown ones keep their code. */
const ACTION_WORD: Record<string, string> = {
  'customer.created': 'Customer added', 'customer.updated': 'Customer changed', 'customer.extended': 'Access extended',
  'account.created': 'Account made', 'account.updated': 'Account changed', 'account.revoked': 'Access turned off', 'account.restored': 'Access turned back on',
  'credits.granted': 'Credits changed', 'device.released': 'Computer released', 'invite.created': 'Invite code made', 'invite.revoked': 'Invite code revoked',
  'invite.redeemed': 'Joined with an invite code', 'purchase.recorded': 'Payment recorded', 'note.added': 'Note added', 'note.deleted': 'Note deleted',
  'settings.updated': 'Settings changed', 'downloads.updated': 'Download links changed',
  'auth.code_sent': 'Sign-in code sent', 'auth.signed_in': 'Signed in on a computer', 'auth.web_signed_in': 'Signed in on the web', 'auth.web_signed_out': 'Signed out on the web',
  'billing.conflict': 'Second purchase held', 'billing.conflict_resolved': 'Held purchase decided', 'billing.stripe.confirm': 'Stripe payment applied',
  'build.created': 'Desktop build started', 'credits.charge': 'Web build charged', 'credits.hold': 'Credits held for a build', 'device.token_reuse': 'Security: sign-in reused',
};
export const actionWord = (action: string) => ACTION_WORD[action] ?? action.replace(/[._]/g, ' ');

export const customerHref = (id: string, tab?: CustomerTab) => adminHash({ page: 'customers', customerId: id, tab });
export const CustomerLink = ({ id, children, tab, title, className }: { id: string; children: ReactNode; tab?: CustomerTab; title?: string; className?: string }) => (
  <a className={className ? `adm-row-link ${className}` : 'adm-row-link'} href={customerHref(id, tab)} title={title}>{children}</a>
);

export const tagsOf = (tags: string | string[] | null | undefined) => (Array.isArray(tags) ? tags : String(tags ?? '').split(',')).map((tag) => tag.trim()).filter(Boolean);
