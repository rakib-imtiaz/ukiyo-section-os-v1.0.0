// What the Admin console calls invite and purchase states, purchase kinds and methods: the words the
// admin's pages (Purchases, Invite codes) need. words.tsx adds the super admin's words on top.
import { Pill, type Tone } from './parts';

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
