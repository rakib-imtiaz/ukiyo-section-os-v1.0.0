// The credits button in the top bar and what opens under it: what is free, what running builds hold
// (and that a hold comes back minus what the build uses), the answer to the newest credit request,
// and "Add credits" (card payment through Stripe; server/hosted/routes.ts /topups). When card
// payments are off, "Request credits" asks Manasites instead. Both forms are on Settings → Credits too.
// In Stripe test mode (the payment pilot) the form says so and names the test card (D2).
// AddCreditsPrompt is the "Add credits" button on out-of-credits messages (wizard, build panel).
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { CreditCard, FlaskConical, Plus, Send, Wallet, X } from 'lucide-react';
import { useCountUp } from '../factory/countUp';
import { Button, Field, Input, Spinner, ToastProvider, useToast } from '../factory/ui';
import { hostedApi, type CreditRequest, type HostedCredits, type TopupOptions } from './api';
import { money } from './mode';
import { usePresence } from './usePresence';

const plural = (count: number, one: string) => `${count} ${count === 1 ? one : `${one}s`}`;

/** What the credits card shows (owner 2026-12-09: "it should only cut what is spent, not what is
 *  capped"). While builds run, the big number is the balance minus what they have used so far; the
 *  rest of their hold is a small line under it, and "free" says what a new build can still use.
 *  An older server sends no spentUsd: then the big number stays the free credits, as before. */
export function walletView(credits: HostedCredits | undefined, holds: { count: number; usd: number; spentUsd?: number } | null | undefined) {
  const cents = (value: number) => Math.round(value * 100) / 100;
  const free = credits?.availableUsd;
  const running = Boolean(credits && credits.heldUsd > 0);
  const spent = running ? holds?.spentUsd : undefined;
  if (!credits || !running || spent == null) return { bigUsd: free, freeUsd: free, onHoldUsd: running ? credits?.heldUsd ?? 0 : 0, count: holds?.count ?? 0, running };
  return { bigUsd: cents(Math.max(0, credits.balanceUsd - spent)), freeUsd: free, onHoldUsd: cents(Math.max(0, credits.heldUsd - spent)), count: holds?.count ?? 0, running };
}

/** "$40.00 held by 1 running build — you get back what it doesn't use." (null when nothing is held). */
export function holdText(holds: { count: number; usd: number } | null | undefined, heldUsd?: number | null): string | null {
  const usd = holds && holds.usd > 0 ? holds.usd : heldUsd ?? 0;
  if (!(usd > 0)) return null;
  const count = holds?.count ?? 0;
  return `${money(usd)} held by ${count > 0 ? plural(count, 'running build') : 'running builds'} — you get back what ${count === 1 ? 'it doesn’t' : 'they don’t'} use.`;
}

/** The "start now" consent (EU/UK consumer law; decision 11). Unticked by default; Pay needs it. */
export const START_NOW_TEXT = 'Make these credits usable now. I understand that if I cancel within 14 days, I get a refund only for the credits I have not used.';

/** The optional box under the amount: keep the card for auto-recharge (off by default; nothing is charged until auto-recharge is on). */
export const SAVE_CARD_TEXT = 'Save this card for auto-recharge. Stripe keeps the card. We charge it only after you turn on auto-recharge in Settings → Credits. You can remove the card there at any time.';

/** Stripe's test card: any future date and any CVC (docs/launch-setup/11-stripe-test-pilot.md). */
export const TEST_CARD = '4242 4242 4242 4242';

/** What is left of the test credit limit, or null outside test mode. */
export function testCreditsLeft(options: Pick<TopupOptions, 'testMode' | 'testLimitUsd' | 'testBoughtUsd'>): number | null {
  if (!options.testMode || options.testLimitUsd == null) return null;
  return Math.max(0, options.testLimitUsd - (options.testBoughtUsd ?? 0));
}

/** The test-mode note on every "Add credits" form (D2): no real money, the test card, the limit. */
export function TestModeNote({ options }: { options: TopupOptions }) {
  if (!options.testMode) return null;
  const left = testCreditsLeft(options);
  return (
    <div role="note" className="flex items-start gap-2.5 rounded-xl border border-warning/40 bg-warning/10 p-3 text-[13px] font-medium leading-5" data-testid="test-mode-note">
      <FlaskConical className="mt-0.5 size-4 shrink-0 text-warning" aria-hidden />
      <span>
        <b>Test mode: no real money is taken.</b> Pay with the test card <b className="whitespace-nowrap tabular-nums">{TEST_CARD}</b>, any future date and any CVC.
        {options.testLimitUsd != null && <> Each account can buy up to {money(options.testLimitUsd)} of test credits{left != null ? `; you can buy ${money(left)} more` : ''}.</>}
      </span>
    </div>
  );
}

/** Where "Add credits" was pressed (a build, the wizard), so Settings can offer the way back after Stripe. */
const RETURN_KEY = 'manasites-topup-return';
export function rememberTopupReturn() {
  try {
    const hash = window.location.hash;
    if (hash && hash !== '#settings') sessionStorage.setItem(RETURN_KEY, hash); else sessionStorage.removeItem(RETURN_KEY);
  } catch { /* storage off: no way back link */ }
}
/** The page to go back to after a payment (once), or null. */
export function takeTopupReturn(): string | null {
  try {
    const hash = sessionStorage.getItem(RETURN_KEY);
    sessionStorage.removeItem(RETURN_KEY);
    return hash && /^#[\w/?=&.-]{1,200}$/.test(hash) && hash !== '#settings' ? hash : null;
  } catch { return null; }
}

/** The amount box: a whole number of dollars in [minUsd, maxUsd], or the reason it isn't. */
export function topupProblem(raw: string, options: Pick<TopupOptions, 'minUsd' | 'maxUsd'>): string | null {
  const value = Number(raw);
  if (raw.trim() === '' || !Number.isFinite(value)) return 'Type an amount in dollars.';
  if (!Number.isInteger(value)) return 'Use whole dollars.';
  if (value < options.minUsd || value > options.maxUsd) return `From ${money(options.minUsd)} to ${money(options.maxUsd)}.`;
  return null;
}

/** The card payment options once per page load (null = still loading or off). */
let topupCache: Promise<TopupOptions | null> | null = null;
/** Load the options again (after a payment: what was bought of the test limit, "Manage billing"). */
export function refreshTopupOptions() { topupCache = null; }
export function useTopupOptions(version = 0): TopupOptions | null | undefined {
  const [options, setOptions] = useState<TopupOptions | null | undefined>(undefined);
  useEffect(() => {
    topupCache ??= hostedApi.topupOptions().then((value) => (value.enabled ? value : null)).catch(() => { topupCache = null; return null; });
    let live = true;
    void topupCache.then((value) => { if (live) setOptions(value); });
    return () => { live = false; };
  }, [version]);
  return options;
}

/** Presets + any amount → Stripe Checkout (the browser leaves the app, and comes back to Settings). */
export function AddCreditsForm({ options, compact }: { options: TopupOptions; compact?: boolean }) {
  const toast = useToast();
  const [amount, setAmount] = useState(String(options.presetsUsd[0] ?? options.minUsd));
  const [busy, setBusy] = useState(false);
  const [startNow, setStartNow] = useState(false);
  const [saveCard, setSaveCard] = useState(false);
  const left = testCreditsLeft(options);
  // Test mode: never more than is left of the test credit limit (the server checks it too).
  const problem = left === 0
    ? 'You have bought all the test credits.'
    : topupProblem(amount, options) ?? (left != null && Number(amount) > left ? `You can buy ${money(left)} more of test credits.` : null);
  const pay = async (event: FormEvent) => {
    event.preventDefault();
    if (problem || busy || !startNow) return;
    setBusy(true);
    try {
      const { url } = await hostedApi.startTopup(Number(amount), startNow, saveCard);
      rememberTopupReturn();
      window.location.assign(url);
    } catch (error) {
      toast.push({ title: 'Could not start the payment', detail: error instanceof Error ? error.message : undefined, variant: 'destructive' });
      setBusy(false);
    }
  };
  return (
    <form className="flex flex-col gap-3" onSubmit={(event) => void pay(event)} aria-label="Add credits">
      <TestModeNote options={options} />
      <div className="flex flex-wrap gap-2" role="group" aria-label="Amounts">
        {options.presetsUsd.map((usd) => (
          <Button key={usd} type="button" size="sm" variant={Number(amount) === usd ? 'default' : 'outline'} aria-pressed={Number(amount) === usd} onClick={() => setAmount(String(usd))}>${usd.toLocaleString('en-US')}</Button>
        ))}
      </div>
      <div className={compact ? '' : 'sm:w-48'}>
        <Field label="Or any amount (USD)" error={amount === '' ? null : problem}>
          <Input type="number" inputMode="numeric" min={options.minUsd} max={options.maxUsd} step={1} value={amount} onChange={(event) => setAmount(event.target.value)} aria-label="Amount of credits to buy" />
        </Field>
      </div>
      {/* The consent comes before Pay, so it is read first. */}
      <label className="flex items-start gap-2 text-[13px] font-medium">
        <input type="checkbox" className="mt-0.5 size-4 shrink-0 accent-[hsl(var(--primary))]" checked={startNow} onChange={(event) => setStartNow(event.target.checked)} />
        <span>{START_NOW_TEXT}</span>
      </label>
      <label className="flex items-start gap-2 text-[13px] font-medium">
        <input type="checkbox" className="mt-0.5 size-4 shrink-0 accent-[hsl(var(--primary))]" checked={saveCard} onChange={(event) => setSaveCard(event.target.checked)} />
        <span>{SAVE_CARD_TEXT} <span className="text-muted-foreground">(Optional.)</span></span>
      </label>
      <div>
        <Button type="submit" className={compact ? 'w-full' : undefined} disabled={Boolean(problem) || busy || !startNow}>{busy ? <Spinner className="text-primary-foreground" /> : <CreditCard />} Pay {problem ? '' : money(Number(amount))} by card</Button>
      </div>
      <p className="text-[12px] font-medium text-muted-foreground">You pay on a secure Stripe page, then come back here. One dollar paid gives one dollar of credits; tax may be added where the law asks for it. Credits don’t expire, and you can ask for a refund of unused credits within 14 days.</p>
    </form>
  );
}

/**
 * "Add credits" on an out-of-credits message (the wizard's review step, a build that stopped for
 * credits): opens the card form in place. Card payments off: a link to Settings → Credits instead,
 * where "Request credits" is. Stripe brings the buyer back to Settings, with a link back here.
 */
export function AddCreditsPrompt({ label = 'Add credits' }: { label?: string }) {
  const topups = useTopupOptions();
  const [open, setOpen] = useState(false);
  if (topups === undefined) return null;
  if (!topups) return <a href="#settings" className="inline-flex items-center gap-1 font-bold text-primary underline-offset-2 hover:underline"><Send className="size-3.5" /> Request credits in Settings</a>;
  if (!open) return <div><Button type="button" size="sm" onClick={() => setOpen(true)}><CreditCard /> {label}</Button></div>;
  return (
    <div className="flex flex-col gap-2 rounded-xl border border-border bg-card p-4 text-foreground">
      <div className="flex items-center justify-between gap-3">
        <p className="text-[14px] font-bold">Add credits</p>
        <button type="button" className="text-muted-foreground hover:text-foreground" onClick={() => setOpen(false)} aria-label="Close"><X size={16} /></button>
      </div>
      <AddCreditsForm options={topups} compact />
      <p className="text-[12px] font-medium text-muted-foreground">After the payment you come back to Settings. Press “Back to your build” there; your build and its settings are kept.</p>
    </div>
  );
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

/** The amount in the folded rail's 40 px: "$7.66", "$45", "$1.2k". Never rounded up. */
export function shortMoney(usd: number | undefined) {
  if (usd === undefined || !Number.isFinite(usd)) return '—';
  if (usd < 10) return `$${(Math.floor(usd * 100) / 100).toFixed(2)}`;
  if (usd < 1000) return `$${Math.floor(usd)}`;
  if (usd < 10_000) return `$${(Math.floor(usd / 100) / 10).toFixed(1)}k`;
  return `$${Math.floor(usd / 1000)}k`;
}

/** The card's big number: whole dollars large, cents smaller, so long amounts still fit (owner
 *  2026-12-09: "better fit this number in good font and size"). Counts up when it changes. */
function WalletFigure({ usd }: { usd: number | undefined }) {
  const shown = useCountUp(usd ?? 0, 1100);
  if (usd == null) return <b className="cs-wallet__num">{money(undefined)}</b>;
  const text = money(shown);
  const dot = text.lastIndexOf('.');
  return <b className="cs-wallet__num">{dot > 0 ? <>{text.slice(0, dot)}<small>{text.slice(dot)}</small></> : text}</b>;
}

/** variant "card": the side rail's credits card (Builds home v2, 2026-12-07); the pop-up opens above it.
 *  Both forms are always there; the folded rail (2026-12-08) shows the short one (clean.css cross-fades them). */
export function CreditsPill({ credits, holds, request, dark, onOpenSettings, onChanged, variant = 'pill', compact = false }: {
  credits: HostedCredits | undefined; holds: { count: number; usd: number; spentUsd?: number } | undefined; request: CreditRequest | null | undefined;
  dark: boolean; onOpenSettings: () => void; onChanged: () => void; variant?: 'pill' | 'card'; compact?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [asking, setAsking] = useState(false);
  const [buying, setBuying] = useState(false);
  const topups = useTopupOptions();
  const pop = usePresence(open);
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
  const view = walletView(credits, holds);
  const recent = request && (request.status === 'open' || (request.decidedAt && Date.now() - Date.parse(request.decidedAt) < 7 * 86_400_000)) ? request : null;
  return (
    <div className={`hosted-credits-wrap${variant === 'card' ? ' is-card' : ''}`} ref={box}>
      {variant === 'card' ? (
        <button type="button" className={`cs-wallet${view.running ? ' is-running' : ''}`} onClick={() => setOpen((value) => !value)} aria-expanded={open} aria-haspopup="dialog"
          aria-label={view.running ? `Credits: ${money(view.bigUsd)}, ${money(view.freeUsd)} free to start another build` : `Credits: ${money(view.freeUsd)} free`}
          data-tip={compact ? (view.running ? `${money(view.bigUsd)} · ${money(view.freeUsd)} free` : `${money(view.freeUsd)} free`) : undefined}>
          <span className="cs-wallet__full"><span>
            <span className="cs-wallet__top"><small>Credits</small>{view.running && <span className="cs-wallet__live"><i aria-hidden />{view.count > 1 ? `${view.count} builds running` : 'Build running'}</span>}</span>
            <WalletFigure usd={view.bigUsd} />
            {view.running ? (
              <span className="cs-wallet__rows">
                <span className="cs-wallet__row"><em>Free for a new build</em><b>{money(view.freeUsd)}</b></span>
                <span className="cs-wallet__row cs-wallet__hold"><em>Held while {view.count > 1 ? 'they run' : 'it runs'}</em><b>{money(view.onHoldUsd)}</b></span>
              </span>
            ) : <span className="cs-wallet__sub">free to start builds</span>}
            <span className="cs-wallet__add"><Plus aria-hidden /> Add credits</span>
          </span></span>
          <span className="cs-wallet__mini" aria-hidden><span><Wallet /><b>{shortMoney(view.bigUsd)}</b></span></span>
          {recent && recent.status !== 'open' && <i className="hosted-credits-dot" aria-label="New answer to your credit request" />}
        </button>
      ) : (
        <button type="button" className="glass-pill hosted-credits" onClick={() => setOpen((value) => !value)} aria-expanded={open} aria-haspopup="dialog" aria-label="Credits">
          {/* On a phone the word and the "free" part drop (clean.css), so the amount is never cut (2026-12-13). */}
          <Wallet size={15} /> <b>{money(view.bigUsd)}</b><span className="hosted-credits__word"> credits</span>{view.running ? <span className="hosted-held"> · {money(view.freeUsd)} free</span> : null}
          {recent && recent.status !== 'open' && <i className="hosted-credits-dot" aria-label="New answer to your credit request" />}
        </button>
      )}
      {pop.mounted && (
        <ToastProvider><div className="hosted-credits-pop factory-root cs-pop" data-state={pop.state} data-theme={dark ? 'dark' : 'light'} role="dialog" aria-label="Credits">
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="hosted-credits-pop__big">{money(view.bigUsd)}</p>
              <p className="hosted-credits-pop__sub">{view.running ? <>{money(view.freeUsd)} free to start another build · balance {money(credits?.balanceUsd)}</> : <>free to start builds · balance {money(credits?.balanceUsd)}</>}</p>
            </div>
            <button type="button" className="hosted-credits-pop__close" onClick={() => setOpen(false)} aria-label="Close"><X size={16} /></button>
          </div>
          {held && <p className="hosted-credits-pop__line">{held}</p>}
          <p className="hosted-credits-pop__hint">A build holds its whole budget while it runs. When it ends, you pay only what it used and the rest is free again. A build that waits in the queue holds nothing until it starts. A run that fails because of a problem on our side costs nothing.</p>
          {recent && <p className="hosted-credits-pop__line" data-status={recent.status}>{requestText(recent)}</p>}
          {buying && topups
            ? <AddCreditsForm compact options={topups} />
            : asking
              ? <RequestCreditsForm compact onSent={() => { setAsking(false); onChanged(); }} />
              : (
                <div className="flex flex-wrap gap-2">
                  {topups
                    ? <Button size="sm" onClick={() => setBuying(true)}><CreditCard /> Add credits</Button>
                    : <Button size="sm" onClick={() => setAsking(true)} disabled={recent?.status === 'open' || topups === undefined}><Send /> Request credits</Button>}
                  <Button size="sm" variant="outline" onClick={() => { setOpen(false); onOpenSettings(); }}>Credit history</Button>
                </div>
              )}
        </div></ToastProvider>
      )}
    </div>
  );
}
