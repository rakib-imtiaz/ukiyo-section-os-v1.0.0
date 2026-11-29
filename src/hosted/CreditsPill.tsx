// The credits button in the top bar and what opens under it: what is free, what running builds hold
// (and that a hold comes back minus what the build uses), the answer to the newest credit request,
// and "Request credits". The same request form is on Settings → Credits.
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Send, Wallet, X } from 'lucide-react';
import { Button, Field, Input, Spinner, ToastProvider, useToast } from '../factory/ui';
import { hostedApi, type CreditRequest, type HostedCredits } from './api';
import { money } from './mode';

const plural = (count: number, one: string) => `${count} ${count === 1 ? one : `${one}s`}`;

/** "$40.00 held by 1 running build — you get back what it doesn't use." (null when nothing is held). */
export function holdText(holds: { count: number; usd: number } | null | undefined, heldUsd?: number | null): string | null {
  const usd = holds && holds.usd > 0 ? holds.usd : heldUsd ?? 0;
  if (!(usd > 0)) return null;
  const count = holds?.count ?? 0;
  return `${money(usd)} held by ${count > 0 ? plural(count, 'running build') : 'running builds'} — you get back what ${count === 1 ? 'it doesn’t' : 'they don’t'} use.`;
}

/** "$40.00 of credits = up to $20.00 of AI work" (null when the markup is unknown). */
export function budgetWorthText(budgetUsd: number, markup: number | null | undefined): string | null {
  if (!Number.isFinite(budgetUsd) || !markup || markup <= 0) return null;
  return `${money(budgetUsd)} of credits = up to ${money(budgetUsd / markup)} of AI work`;
}

/** One line about a credit request, for the customer. */
export function requestText(request: CreditRequest): string {
  if (request.status === 'open') return `You asked for ${money(request.amountUsd)}. Waiting for an answer.`;
  if (request.status === 'approved') return `Approved: ${money(request.grantedUsd ?? request.amountUsd)} added to your credits.${request.reply ? ` “${request.reply}”` : ''}`;
  return `Your request for ${money(request.amountUsd)} was declined.${request.reply ? ` “${request.reply}”` : ''}`;
}

/** Amount + note → POST /api/hosted/credit-requests. */
export function RequestCreditsForm({ onSent, compact }: { onSent: (request: CreditRequest) => void; compact?: boolean }) {
  const toast = useToast();
  const [amount, setAmount] = useState('20');
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const value = Number(amount);
  const valid = Number.isFinite(value) && value >= 1 && value <= 500;
  const send = async (event: FormEvent) => {
    event.preventDefault();
    if (!valid || busy) return;
    setBusy(true);
    try {
      const { request } = await hostedApi.requestCredits(Math.round(value * 100) / 100, note.trim());
      toast.push({ title: 'Request sent', detail: 'You will see the answer here and under the credits button.', variant: 'success' });
      setNote('');
      onSent(request);
    } catch (error) { toast.push({ title: 'Could not send', detail: error instanceof Error ? error.message : undefined, variant: 'destructive' }); }
    finally { setBusy(false); }
  };
  return (
    <form className={compact ? 'flex flex-col gap-2.5' : 'flex flex-col gap-3 sm:flex-row sm:items-end'} onSubmit={(event) => void send(event)}>
      <div className={compact ? '' : 'sm:w-40'}>
        <Field label="Amount (USD)" error={valid || amount === '' ? null : 'From $1 to $500.'}>
          <Input type="number" min={1} max={500} step={1} value={amount} onChange={(event) => setAmount(event.target.value)} aria-label="Amount of credits to request" />
        </Field>
      </div>
      <div className="min-w-0 flex-1">
        <Field label="Note (optional)">
          <Input value={note} maxLength={300} onChange={(event) => setNote(event.target.value)} placeholder="What is it for?" aria-label="Note for the request" />
        </Field>
      </div>
      <Button type="submit" disabled={!valid || busy}>{busy ? <Spinner className="text-primary-foreground" /> : <Send />} Request credits</Button>
    </form>
  );
}

export function CreditsPill({ credits, holds, request, dark, onOpenSettings, onChanged }: {
  credits: HostedCredits | undefined; holds: { count: number; usd: number } | undefined; request: CreditRequest | null | undefined;
  dark: boolean; onOpenSettings: () => void; onChanged: () => void;
}) {
  const [open, setOpen] = useState(false);
  const [asking, setAsking] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const onDown = (event: MouseEvent) => { if (box.current && !box.current.contains(event.target as Node)) setOpen(false); };
    const onKey = (event: KeyboardEvent) => { if (event.key === 'Escape') setOpen(false); };
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    return () => { document.removeEventListener('mousedown', onDown); document.removeEventListener('keydown', onKey); };
  }, [open]);
  const held = holdText(holds, credits?.heldUsd);
  const recent = request && (request.status === 'open' || (request.decidedAt && Date.now() - Date.parse(request.decidedAt) < 7 * 86_400_000)) ? request : null;
  return (
    <div className="hosted-credits-wrap" ref={box}>
      <button type="button" className="glass-pill hosted-credits" onClick={() => setOpen((value) => !value)} aria-expanded={open} aria-haspopup="dialog" aria-label="Credits">
        <Wallet size={15} /> <b>{money(credits?.availableUsd)}</b> credits{credits && credits.heldUsd > 0 ? <span className="hosted-held"> · {money(credits.heldUsd)} held</span> : null}
        {recent && recent.status !== 'open' && <i className="hosted-credits-dot" aria-label="New answer to your credit request" />}
      </button>
      {open && (
        <ToastProvider><div className="hosted-credits-pop factory-root" data-theme={dark ? 'dark' : 'light'} role="dialog" aria-label="Credits">
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="hosted-credits-pop__big">{money(credits?.availableUsd)}</p>
              <p className="hosted-credits-pop__sub">free to start builds · balance {money(credits?.balanceUsd)}</p>
            </div>
            <button type="button" className="hosted-credits-pop__close" onClick={() => setOpen(false)} aria-label="Close"><X size={16} /></button>
          </div>
          {held && <p className="hosted-credits-pop__line">{held}</p>}
          <p className="hosted-credits-pop__hint">A build holds its whole budget while it runs. When it ends, you pay only what it used and the rest is free again. A build that waits in the queue holds nothing until it starts.</p>
          {recent && <p className="hosted-credits-pop__line" data-status={recent.status}>{requestText(recent)}</p>}
          {asking
            ? <RequestCreditsForm compact onSent={() => { setAsking(false); onChanged(); }} />
            : (
              <div className="flex flex-wrap gap-2">
                <Button size="sm" onClick={() => setAsking(true)} disabled={recent?.status === 'open'}><Send /> Request credits</Button>
                <Button size="sm" variant="outline" onClick={() => { setOpen(false); onOpenSettings(); }}>Credit history</Button>
              </div>
            )}
        </div></ToastProvider>
      )}
    </div>
  );
}
