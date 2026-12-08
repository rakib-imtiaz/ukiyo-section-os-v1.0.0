// Settings → Credits: auto-recharge and "Manage billing" (cloud/src/billing/auto-recharge.ts and
// topups.ts billingPortal, through server/hosted/routes.ts).
//
// Auto-recharge uses the card saved with a top-up ("Save this card for auto-recharge"). After a build
// leaves the free credits below the low mark, the card pays enough to bring them up to the refill
// amount. Turning it on needs the consent box each time. A failed payment turns it off (and emails).
import { useEffect, useState } from 'react';
import { CreditCard, ExternalLink, RefreshCw, Save, Trash2 } from 'lucide-react';
import { Badge, Button, Field, Input, Spinner, useToast } from '../factory/ui';
import { hostedApi, type AutoRecharge, type TopupOptions } from './api';
import { money } from './mode';

/** The consent text (the lawyer checks it: docs/launch-setup/10-credit-terms-draft.md, term 7). */
export function autoRechargeConsent(view: Pick<AutoRecharge, 'limits'>, lowUsd: number, targetUsd: number): string {
  return `I let Manasites charge my saved card when my free credits fall below ${money(lowUsd)} after a build: enough to bring them up to ${money(targetUsd)}, at most ${money(view.limits.maxPerPaymentUsd)} a payment, ${view.limits.perDay} payment${view.limits.perDay === 1 ? '' : 's'} a day and ${money(view.limits.monthlyUsd)} a month. Each payment buys credits on the same terms as Add credits. I can turn this off at any time.`;
}

const cardName = (card: NonNullable<AutoRecharge['card']>) => `${card.brand ? card.brand[0].toUpperCase() + card.brand.slice(1) : 'Card'} •••• ${card.last4 ?? '????'}`;

export function AutoRechargeCard() {
  const toast = useToast();
  const [view, setView] = useState<AutoRecharge | null | undefined>(undefined);
  const [enabled, setEnabled] = useState(false);
  const [low, setLow] = useState('10');
  const [target, setTarget] = useState('50');
  const [consent, setConsent] = useState(false);
  const [busy, setBusy] = useState(false);
  const take = (next: AutoRecharge) => { setView(next); setEnabled(next.enabled); setLow(String(next.lowUsd)); setTarget(String(next.targetUsd)); setConsent(false); };
  useEffect(() => { void hostedApi.autoRecharge().then(take).catch(() => setView(null)); }, []);
  if (view === undefined) return <Spinner />;
  if (!view || !view.available) return null;

  const lowUsd = Number(low);
  const targetUsd = Number(target);
  const lowOk = Number.isInteger(lowUsd) && lowUsd >= 5 && lowUsd <= 1000;
  const targetOk = Number.isInteger(targetUsd) && targetUsd >= lowUsd + 10 && targetUsd <= 2000;
  const changed = enabled !== view.enabled || lowUsd !== view.lowUsd || targetUsd !== view.targetUsd;
  // Every save that leaves it on needs the box: the amounts in the consent text change with it.
  const canSave = changed && lowOk && targetOk && (!enabled || consent);
  const save = async () => {
    setBusy(true);
    try {
      const next = await hostedApi.saveAutoRecharge({ enabled, lowUsd, targetUsd, ...(enabled ? { consent } : {}) });
      take(next);
      toast.push({ title: next.enabled ? 'Auto-recharge is on' : 'Auto-recharge is off', variant: 'success' });
    } catch (error) { toast.push({ title: 'Could not save', detail: error instanceof Error ? error.message : undefined, variant: 'destructive' }); }
    finally { setBusy(false); }
  };
  const removeCard = async () => {
    setBusy(true);
    try { take(await hostedApi.saveAutoRecharge({ removeCard: true })); toast.push({ title: 'Card removed', detail: 'Auto-recharge is off.', variant: 'success' }); }
    catch (error) { toast.push({ title: 'Could not remove the card', detail: error instanceof Error ? error.message : undefined, variant: 'destructive' }); }
    finally { setBusy(false); }
  };

  return (
    <div className="flex flex-col gap-3 rounded-xl border border-border p-4" aria-label="Auto-recharge" role="group">
      <div className="flex items-center justify-between gap-3">
        <p className="flex items-center gap-2 text-[14px] font-bold"><RefreshCw className="size-4" /> Auto-recharge</p>
        <Badge variant={view.enabled ? 'success' : 'secondary'} className="shrink-0">{view.enabled ? 'On' : 'Off'}</Badge>
      </div>
      <p className="text-[13px] font-medium text-muted-foreground">When a build leaves your free credits below the low mark, your saved card pays to bring them up to the refill amount. Builds then don’t stop for credits.{view.testMode ? ' Test mode: the test card is charged, no real money.' : ''}</p>
      {view.offReason && !view.enabled && <p className="text-[13px] font-semibold text-warning" role="status">Auto-recharge turned off: {view.offReason}.</p>}
      {!view.card ? (
        <p className="text-[13px] font-medium">To use it, add credits once with “Save this card for auto-recharge” ticked.</p>
      ) : (
        <>
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-muted/40 px-3 py-2 text-[13px]">
            <span className="flex items-center gap-2 font-semibold"><CreditCard className="size-4" /> Saved card: {cardName(view.card)}</span>
            <Button type="button" size="sm" variant="ghost" disabled={busy} onClick={() => void removeCard()}><Trash2 /> Remove card</Button>
          </div>
          {!view.cardSupported ? (
            <p className="text-[13px] font-medium">Cards issued in India can’t be charged automatically. Add credits by hand instead.</p>
          ) : (
            <>
              <label className="flex items-center gap-2 text-[13.5px] font-semibold">
                <input type="checkbox" className="size-4 accent-[hsl(var(--primary))]" checked={enabled} onChange={(event) => { setEnabled(event.target.checked); setConsent(false); }} />
                Turn on auto-recharge
              </label>
              <div className="grid gap-3 sm:grid-cols-2">
                <Field label="Low mark (USD)" error={lowOk ? null : 'Whole dollars, from $5 to $1,000.'}>
                  <Input type="number" inputMode="numeric" min={5} max={1000} step={1} value={low} onChange={(event) => setLow(event.target.value)} aria-label="Low mark" />
                </Field>
                <Field label="Refill to (USD)" error={targetOk ? null : `Whole dollars, at least ${money((lowOk ? lowUsd : 5) + 10)}.`}>
                  <Input type="number" inputMode="numeric" min={15} max={2000} step={1} value={target} onChange={(event) => setTarget(event.target.value)} aria-label="Refill to" />
                </Field>
              </div>
              {/* The consent box appears when turning it on or changing the amounts while it is on. */}
              {enabled && changed && (
                <label className="flex items-start gap-2 text-[13px] font-medium">
                  <input type="checkbox" className="mt-0.5 size-4 shrink-0 accent-[hsl(var(--primary))]" checked={consent} onChange={(event) => setConsent(event.target.checked)} />
                  <span>{autoRechargeConsent(view, lowOk ? lowUsd : view.lowUsd, targetOk ? targetUsd : view.targetUsd)}</span>
                </label>
              )}
              <div><Button type="button" onClick={() => void save()} disabled={busy || !canSave}>{busy ? <Spinner className="text-primary-foreground" /> : <Save />} Save</Button></div>
            </>
          )}
        </>
      )}
      {view.lastAttempt && (
        <p className="text-[12.5px] font-medium text-muted-foreground">
          Last auto-recharge: {money(view.lastAttempt.amountUsd)}, {view.lastAttempt.status === 'succeeded' ? 'paid' : view.lastAttempt.status === 'pending' ? 'in progress' : 'did not go through'}{view.lastAttempt.at ? ` on ${new Date(view.lastAttempt.at).toLocaleDateString()}` : ''}.
        </p>
      )}
    </div>
  );
}

/** "Manage billing": Stripe's own page for cards, invoices and plans (accounts that paid by card). */
export function ManageBilling({ options }: { options: TopupOptions }) {
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  if (!options.billing) return null;
  const open = async () => {
    setBusy(true);
    try { const { url } = await hostedApi.billingPortal(); window.location.assign(url); }
    catch (error) { toast.push({ title: 'Could not open billing', detail: error instanceof Error ? error.message : undefined, variant: 'destructive' }); setBusy(false); }
  };
  return (
    <div className="flex flex-col gap-2 rounded-xl border border-border p-4">
      <p className="text-[14px] font-bold">Billing</p>
      <p className="text-[13px] font-medium text-muted-foreground">See your invoices, change your card, or cancel a desktop plan on a secure Stripe page. You come back here after.{options.testMode ? ' Test mode: the page shows test payments only.' : ''}</p>
      <div><Button type="button" variant="outline" onClick={() => void open()} disabled={busy}>{busy ? <Spinner /> : <ExternalLink />} Manage billing</Button></div>
    </div>
  );
}
