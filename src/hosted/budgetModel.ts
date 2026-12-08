// The maths behind the "Cost and budget" pop-up (BudgetDialog.tsx): which budgets to offer, which one
// to pick first, and what a budget means for the free credits. Pure, so the tests can check it.
//
// The server decides for real (server/hosted/billing.ts placeRunHold): a run holds the build's budget
// minus what the build was already charged, never more than the free credits. The free credits count
// one cent less than shown, because the account service rounds them to the cent
// (server/hosted/accounts.ts effectiveBudget). This file uses the same rules, so the pop-up says what
// the server will do.

export interface BudgetChoice { usd: number; recommended: boolean }

/** Up to $10: whole dollars. Above: the next $5. */
export function niceUp(usd: number): number {
  if (!Number.isFinite(usd) || usd <= 0) return 1;
  return usd <= 10 ? Math.ceil(usd) : Math.ceil(usd / 5) * 5;
}

const round2 = (usd: number) => Math.round(usd * 100) / 100;

/** Raise mode: the amount the "+$5 / +$10 / +$20" buttons add to (the budget now, or what was used when more). */
export function raiseBase(chargedUsd: number, currentUsd?: number | null): number {
  return Math.max(chargedUsd, currentUsd ?? 0);
}

/**
 * The budget buttons. A new build: the low end of the estimate, the high end (recommended: most builds
 * finish inside it) and a roomy one. A build that already used credits (raise mode): its budget now
 * plus $5, $10 (recommended) and $20. No estimate (the estimate did not load): $10, $20 (recommended), $40.
 */
export function budgetChoices(input: { lowUsd?: number | null; highUsd?: number | null; chargedUsd?: number; currentUsd?: number | null; minRunUsd?: number; maxUsd: number }): BudgetChoice[] {
  const charged = Math.max(0, input.chargedUsd ?? 0);
  const minRun = input.minRunUsd ?? 1;
  const floor = charged > 0 ? round2(charged + minRun) : minRun;
  let values: number[];
  let recommendedAt: number;
  if (charged > 0) {
    const base = raiseBase(charged, input.currentUsd);
    values = [5, 10, 20].map((add) => niceUp(base + add));
    recommendedAt = 1;
  } else if (input.lowUsd != null && input.highUsd != null && input.highUsd > 0) {
    const high = niceUp(input.highUsd);
    values = [niceUp(input.lowUsd), high, niceUp(input.highUsd * 1.6)];
    recommendedAt = 1;
  } else {
    values = [10, 20, 40];
    recommendedAt = 1;
  }
  const recommended = values[recommendedAt];
  const unique = [...new Set(values.map((usd) => Math.min(input.maxUsd, Math.max(floor, usd))))].sort((a, b) => a - b);
  // Low and high end round to the same amount: offer double the recommended one instead.
  if (unique.length < 3) {
    const extra = Math.min(input.maxUsd, niceUp(Math.max(...unique) * 2));
    if (!unique.includes(extra)) unique.push(extra);
  }
  const pick = Math.min(input.maxUsd, Math.max(floor, recommended));
  return unique.map((usd) => ({ usd, recommended: usd === pick }));
}

/** The budget the pop-up starts on: the build's own (if it can still run), the starting budget the
 *  account chose, else the recommended one. */
export function initialBudget(input: { choices: BudgetChoice[]; currentUsd?: number | null; startingUsd?: number | null; startingChosen?: boolean; chargedUsd?: number; minRunUsd?: number }): number {
  const charged = Math.max(0, input.chargedUsd ?? 0);
  const minRun = input.minRunUsd ?? 1;
  const usable = (usd: number | null | undefined): usd is number => usd != null && Number.isFinite(usd) && usd - charged >= minRun;
  const recommended = input.choices.find((choice) => choice.recommended)?.usd ?? input.choices[0]?.usd ?? 10;
  if (usable(input.currentUsd)) return input.currentUsd;
  if (input.startingChosen && usable(input.startingUsd)) return input.startingUsd;
  return recommended;
}

export interface BudgetOutcome {
  /** Credits this run may use: the budget left, limited to the free credits. */
  holdUsd: number;
  /** The budget left is more than the free credits: the run is limited to what is free. */
  limited: boolean;
  /** The budget leaves less than the minimum for one run (it must be above what the build used). */
  tooLow: boolean;
  /** Too little free credit for any run: add credits first. */
  shortOfCredits: boolean;
  /** Free credits while the run holds its share (null when the free credits are not known). */
  freeAfterUsd: number | null;
  canStart: boolean;
}

export function budgetOutcome(input: { budgetUsd: number; chargedUsd?: number; availableUsd: number | null | undefined; minRunUsd?: number }): BudgetOutcome {
  const charged = Math.max(0, input.chargedUsd ?? 0);
  const minRun = input.minRunUsd ?? 1;
  const left = round2(input.budgetUsd - charged);
  const known = input.availableUsd != null && Number.isFinite(input.availableUsd);
  const free = known ? Math.max(0, Math.round(input.availableUsd! * 100) - 1) / 100 : Number.POSITIVE_INFINITY;
  const holdUsd = round2(Math.max(0, Math.min(left, free)));
  const tooLow = left < minRun;
  const shortOfCredits = known && free < minRun;
  return {
    holdUsd, limited: free < left, tooLow, shortOfCredits,
    freeAfterUsd: known ? round2(Math.max(0, input.availableUsd! - holdUsd)) : null,
    canStart: !tooLow && !shortOfCredits && holdUsd >= minRun,
  };
}

/** The scale of the pop-up's bar: a little past the biggest amount shown. */
export function barScale(values: number[]): number {
  const top = Math.max(1, ...values.filter((value) => Number.isFinite(value)));
  return top * 1.12;
}
