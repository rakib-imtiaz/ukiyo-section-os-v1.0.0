// The "Cost and budget" pop-up (web app, since 2026-12-08). Each build has its own budget, chosen when
// it starts, instead of one "Budget per build" in Settings that most people never opened.
//
// It opens from: Start building (new-build review), a Draft build's Start, "This build stopped at its
// budget" (raise and resume), the red "could not start" box, and the cost meter's "Raise budget".
// It shows the estimate, budget buttons with a recommended one, a bar with the estimate shaded, what
// the free credits will be while the build runs, and Add credits when they are too low. The maths is
// in budgetModel.ts; the server makes the same decision again (server/hosted/billing.ts).
import { useEffect, useId, useMemo, useRef, useState, type CSSProperties } from 'react';
import { Calculator, Coins, TriangleAlert } from 'lucide-react';
import { Button, Spinner, usePresence } from '../factory/ui';
import { hostedApi, type BuildQuote, type HostedSettings } from './api';
import { AddCreditsPrompt } from './CreditsPill';
import { barScale, budgetChoices, budgetOutcome, initialBudget, raiseBase } from './budgetModel';
import { money } from './mode';
import './budget-dialog.css';

/** $15 for whole dollars, $15.50 otherwise. */
export const dollars = (usd: number) => (Number.isInteger(usd) ? `$${usd.toLocaleString('en-US')}` : money(usd));

/** A number that glides to its new value (about 0.4 s) instead of jumping; still under reduce motion. */
function useGlidingNumber(target: number | null): number | null {
  const [shown, setShown] = useState(target);
  const from = useRef(target);
  useEffect(() => {
    if (target == null || from.current == null || typeof window === 'undefined'
      || window.matchMedia?.('(prefers-reduced-motion: reduce)').matches || document.documentElement.dataset.motion === 'off') {
      from.current = target; setShown(target); return undefined;
    }
    const start = from.current; const began = performance.now(); let frame = 0;
    const step = (now: number) => {
      const t = Math.min(1, (now - began) / 420); const eased = 1 - (1 - t) ** 3;
      const value = Math.round((start + (target - start) * eased) * 100) / 100;
      from.current = value; setShown(value);
      if (t < 1) frame = requestAnimationFrame(step);
    };
    frame = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frame);
  }, [target]);
  return shown;
}

export interface BudgetDialogProps {
  open: boolean;
  onClose: () => void;
  /** The build's name and where it goes, under the title. */
  subtitle?: string;
  /** Pages of the website; 0 or none = not counted yet (the estimate is for a typical site). */
  pages?: number;
  /** The upload's id: the estimate comes from its zip scan. */
  intakeId?: string | null;
  /** Credits the build already used (a build that ran before: the pop-up raises its budget). */
  chargedUsd?: number;
  /** The build's budget now (an existing build). */
  currentUsd?: number | null;
  /** A run is going now: the new budget applies from the next run. */
  running?: boolean;
  /** The main button's text for a budget. `capUsd`: what this build may reach on this run (the budget,
   *  or less when the free credits are short), so the button and the credits box say the same number. */
  confirmLabel: (usd: number, capUsd?: number) => string;
  /** Saves (and starts or resumes). Throw to show the error in the pop-up. */
  onConfirm: (usd: number, remember: boolean) => Promise<void>;
}

export function BudgetDialog({ open, onClose, subtitle, pages = 0, intakeId = null, chargedUsd = 0, currentUsd = null, running = false, confirmLabel, onConfirm }: BudgetDialogProps) {
  const { mounted, state } = usePresence(open, 240);
  const raise = chargedUsd > 0;
  const titleId = useId();
  const [settings, setSettings] = useState<HostedSettings | null>(null);
  const [quote, setQuote] = useState<BuildQuote | null>(null);
  const [loaded, setLoaded] = useState(false);
  const [picked, setPicked] = useState<number | null>(null);
  const [custom, setCustom] = useState<string | null>(null);
  const [remember, setRemember] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const panel = useRef<HTMLDivElement>(null);

  // Fresh numbers each time it opens: free credits move while other builds run.
  useEffect(() => {
    if (!open) return;
    let live = true;
    setLoaded(false); setPicked(null); setCustom(null); setRemember(false); setError(null); setBusy(false);
    void Promise.all([
      hostedApi.settings().catch(() => null),
      raise ? Promise.resolve(null) : hostedApi.quote(pages, undefined, intakeId).catch(() => null),
    ]).then(([nextSettings, nextQuote]) => { if (!live) return; setSettings(nextSettings); setQuote(nextQuote); setLoaded(true); });
    return () => { live = false; };
  }, [open, pages, raise]);

  const minRun = settings?.minRunUsd ?? 1;
  const maxUsd = settings?.maxBudgetUsd ?? 500;
  const baseChoices = useMemo(() => budgetChoices({ lowUsd: quote?.lowUsd, highUsd: quote?.highUsd, chargedUsd, currentUsd, minRunUsd: minRun, maxUsd }), [quote, chargedUsd, currentUsd, minRun, maxUsd]);
  // Raise mode starts on the recommended raise, never on the budget it already has.
  const start = useMemo(() => initialBudget({ choices: baseChoices, currentUsd: raise ? null : currentUsd, startingUsd: settings?.budgetUsd, startingChosen: settings?.budgetChosen, chargedUsd, minRunUsd: minRun }), [baseChoices, raise, currentUsd, settings, chargedUsd, minRun]);
  // Owner 2026-12-09: the pop-up opened on the account's usual budget ($45), which was not one of the
  // buttons, so none looked picked while the button said "up to $45". That budget gets its own button.
  const choices = useMemo(() => (baseChoices.some((choice) => choice.usd === start) ? baseChoices
    : [...baseChoices, { usd: start, recommended: false, usual: true }].sort((a, b) => a.usd - b.usd)), [baseChoices, start]);
  const base = raiseBase(chargedUsd, currentUsd);
  const customValue = custom == null ? null : Number(custom);
  const floor = raise ? Math.round((chargedUsd + minRun) * 100) / 100 : minRun;
  const customBad = custom != null && (!(customValue! >= floor) || customValue! > maxUsd);
  const budget = custom != null ? (customBad ? null : Math.round(customValue! * 100) / 100) : picked ?? start;
  const outcome = budget == null ? null : budgetOutcome({ budgetUsd: budget, chargedUsd, availableUsd: settings?.availableUsd, minRunUsd: minRun });
  // A running build only saves the budget now (its run keeps its hold), so free credits don't block it.
  const canConfirm = outcome != null && (running ? !outcome.tooLow : outcome.canStart);
  // What this build may reach on this run: the budget, or less when the free credits are short.
  const capUsd = budget == null ? null : outcome && !running && outcome.limited ? Math.round((chargedUsd + outcome.holdUsd) * 100) / 100 : budget;
  const freeAfter = useGlidingNumber(outcome?.freeAfterUsd ?? null);
  const needCredits = Boolean(outcome && settings?.availableUsd != null && !running && (outcome.shortOfCredits || (outcome.limited && !outcome.tooLow)));

  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => { if (event.key !== 'Escape') return; event.preventDefault(); if (!busy) onClose(); };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [open, busy, onClose]);
  // Focus goes to the pop-up itself (no ring on a budget button that is not picked); Tab reaches the buttons.
  useEffect(() => { if (open) requestAnimationFrame(() => panel.current?.focus()); }, [open]);

  if (!mounted) return null;

  const confirm = async () => {
    if (budget == null || !canConfirm) return;
    setBusy(true); setError(null);
    try { await onConfirm(budget, remember); }
    catch (cause) { setError(cause instanceof Error ? cause.message : 'Something went wrong. Try again in a moment.'); }
    finally { setBusy(false); }
  };

  // The bar: the estimate shaded, what the build used so far, and the picked budget.
  const scale = barScale([quote?.highUsd ?? 0, ...choices.map((choice) => choice.usd), budget ?? 0, chargedUsd]);
  const at = (usd: number) => `${Math.min(100, Math.max(0, (usd / scale) * 100))}%`;
  const belowEstimate = !raise && quote != null && budget != null && budget < quote.highUsd;

  return (
    <div className="bd-root fixed inset-0 z-[60] flex items-center justify-center p-4">
      <div className="dialog-overlay absolute inset-0" data-state={state} onClick={() => { if (!busy) onClose(); }} aria-hidden="true" />
      <div ref={panel} tabIndex={-1} role="dialog" aria-modal="true" aria-labelledby={titleId} aria-busy={busy} data-state={state} className="dialog-panel bd relative z-10 w-full rounded-xl border border-border bg-card shadow-2xl">
        <div className="bd-head">
          <Coins aria-hidden className="bd-head__icon" />
          <div>
            <h2 id={titleId} className="mm-head">{raise ? 'Raise this build’s budget' : 'Cost and budget for this build'}</h2>
            {subtitle && <p className="bd-sub">{subtitle}</p>}
          </div>
        </div>

        {!loaded ? (
          <div className="bd-loading" aria-live="polite"><Spinner className="size-4 text-primary" /> Getting the estimate and your free credits…</div>
        ) : (
          <div className="bd-body">
            {raise ? (
              <p className="bd-line"><Calculator aria-hidden /><span>Used so far: <b>{money(chargedUsd)}</b>{currentUsd ? <> of its <b>{money(currentUsd)}</b> budget</> : null}. Everything built is kept.</span></p>
            ) : quote ? (
              <p className="bd-line" data-testid="bd-estimate"><Calculator aria-hidden /><span>Estimate: about <b>{dollars(quote.lowUsd)}</b>, at most <b>{dollars(quote.highUsd)}</b> of credits {quote.typical ? <>for a typical site of {quote.typical.fromPages} to {quote.typical.toPages} pages. The build counts the pages when it plans them.</> : <>for {quote.pages} page{quote.pages === 1 ? '' : 's'}, from past builds.</>}</span></p>
            ) : (
              <p className="bd-line"><Calculator aria-hidden /><span>The estimate did not load. The budgets below suit most sites.</span></p>
            )}

            <fieldset className="bd-pick">
              <legend>{raise ? 'New budget for this build' : 'Budget for this build'}</legend>
              <div className="bd-chips" style={{ '--bd-n': choices.length + 1 } as CSSProperties}>
                {choices.map((choice) => {
                  const on = custom == null && budget === choice.usd;
                  return (
                    <button key={choice.usd} type="button" className="bd-chip" aria-pressed={on} disabled={busy}
                      onClick={() => { setCustom(null); setPicked(choice.usd); }}>
                      <b>{dollars(choice.usd)}</b>
                      {choice.recommended && <span>recommended</span>}
                      {'usual' in choice && <span>your usual</span>}
                      {raise && choice.usd > base && <span>+{dollars(Math.round((choice.usd - base) * 100) / 100)}</span>}
                    </button>
                  );
                })}
                <label className="bd-chip bd-chip--other" data-on={custom != null}>
                  <span className="sr-only">Other amount in dollars</span>
                  <span aria-hidden>$</span>
                  <input type="number" inputMode="decimal" min={floor} max={maxUsd} step={1} placeholder="Other" disabled={busy}
                    value={custom ?? ''} onFocus={() => { if (custom == null) setCustom(''); }} onChange={(event) => setCustom(event.target.value)}
                    onBlur={() => { if (custom === '') setCustom(null); }} aria-invalid={customBad} />
                </label>
              </div>
              {customBad && custom !== '' && <p className="bd-bad" role="alert">Pick an amount from {money(floor)} to {money(maxUsd)}.</p>}

              <div className="bd-bar" aria-hidden>
                {quote && !raise && <i className="bd-bar__band" style={{ left: at(quote.lowUsd), width: `calc(${at(quote.highUsd)} - ${at(quote.lowUsd)})` }} />}
                {raise && <i className="bd-bar__used" style={{ width: at(chargedUsd) }} />}
                {budget != null && <i className="bd-bar__mark" style={{ left: at(budget) }} />}
              </div>
              <div className="bd-bar__key" aria-hidden>
                {quote && !raise && <span><i className="bd-key bd-key--band" /> estimate</span>}
                {raise && <span><i className="bd-key bd-key--used" /> used</span>}
                <span><i className="bd-key bd-key--mark" /> budget</span>
              </div>
            </fieldset>

            <p className="bd-note">You pay only what the build uses. If it reaches the budget, it pauses and keeps everything. Raise the budget and press Resume to carry on.</p>
            {belowEstimate && <p className="bd-warn"><TriangleAlert aria-hidden /> This budget is below the estimate’s “at most”, so the build may pause before it finishes.</p>}
            {running && <p className="bd-warn"><TriangleAlert aria-hidden /> This run keeps its budget. The new budget applies when the build resumes, and the next run holds only what is left of it.</p>}
            {outcome?.tooLow && <p className="bd-bad" role="alert">This build has used {money(chargedUsd)}. Pick at least {money(floor)} so it can carry on.</p>}

            {outcome && settings?.availableUsd != null && !running && (
              outcome.shortOfCredits ? (
                <div className="bd-credits is-short" role="alert">
                  <p>You have <b>{money(settings.availableUsd)}</b> of free credit. A build needs at least <b>{money(minRun)}</b> to start.</p>
                </div>
              ) : (
                <div className="bd-credits">
                  <p>Free credits <b>{money(settings.availableUsd)}</b> → <b className="bd-num">{money(freeAfter ?? outcome.freeAfterUsd ?? 0)}</b> while this build runs. What it does not use comes back when it ends.</p>
                  {outcome.limited && !outcome.tooLow && budget != null && (
                    <p className="bd-credits__limit">Only {money(outcome.holdUsd)} is free, so this build can use up to <b>{money(capUsd ?? outcome.holdUsd)}</b> of its {dollars(budget)} budget. Add credits to give it all of it.</p>
                  )}
                </div>
              )
            )}

            {!raise && budget != null && !(settings?.budgetChosen && settings.budgetUsd === budget) && (
              <label className="bd-remember">
                <input type="checkbox" checked={remember} onChange={(event) => setRemember(event.target.checked)} disabled={busy} />
                <span>Use {dollars(budget)} as my starting budget for new builds</span>
              </label>
            )}
            {error && <p className="bd-error" role="alert">{error}</p>}
          </div>
        )}

        {/* Owner 2026-12-09: "Request credits" sat loose inside the credits box; it is a real button
            at the left of this row now, with Back and the main button on the right. */}
        <div className="bd-foot">
          {loaded && needCredits && <div className="bd-foot__add"><AddCreditsPrompt /></div>}
          <Button variant="outline" onClick={onClose} disabled={busy}>Back</Button>
          <Button className="bd-go" onClick={() => void confirm()} disabled={busy || !loaded || budget == null || !canConfirm}>
            {busy && <Spinner className="size-4 text-current" />}{budget == null ? confirmLabel(0).replace(/ · .*$/, '') : confirmLabel(budget, capUsd ?? budget)}
          </Button>
        </div>
      </div>
    </div>
  );
}
