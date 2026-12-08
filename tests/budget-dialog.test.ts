// The "Cost and budget" pop-up's maths (src/hosted/budgetModel.ts): the budget buttons, the one it
// starts on, and what a budget means for the free credits. Same rules as the server's credit hold
// (server/hosted/billing.ts placeRunHold, server/hosted/accounts.ts effectiveBudget).
import { describe, expect, it } from 'vitest';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { barScale, budgetChoices, budgetOutcome, initialBudget, niceUp, raiseBase } from '../src/hosted/budgetModel';
import { BudgetDialog, dollars } from '../src/hosted/BudgetDialog';

describe('budget buttons', () => {
  it('rounds up to whole dollars, then to $5 above $10', () => {
    expect([niceUp(4.2), niceUp(10), niceUp(10.01), niceUp(17.5), niceUp(0), niceUp(Number.NaN)]).toEqual([5, 10, 15, 20, 1, 1]);
  });
  it('a new build: low end, high end (recommended) and a roomy one', () => {
    // 7 pages: estimate $5 – $11.
    expect(budgetChoices({ lowUsd: 5, highUsd: 11, maxUsd: 500 })).toEqual([
      { usd: 5, recommended: false }, { usd: 15, recommended: true }, { usd: 20, recommended: false },
    ]);
  });
  it('low and high round to the same amount: a bigger one is added, so there are still three', () => {
    // $2 – $2: low = high = $2, roomy = $4, so $8 (double the biggest) is added.
    expect(budgetChoices({ lowUsd: 2, highUsd: 2, maxUsd: 500 })).toEqual([{ usd: 2, recommended: true }, { usd: 4, recommended: false }, { usd: 8, recommended: false }]);
  });
  it('no estimate: $10, $20 (recommended), $40', () => {
    expect(budgetChoices({ maxUsd: 500 })).toEqual([{ usd: 10, recommended: false }, { usd: 20, recommended: true }, { usd: 40, recommended: false }]);
  });
  it('raise mode: the budget now plus $5, $10 (recommended), $20', () => {
    expect(raiseBase(9.8, 10)).toBe(10);
    expect(budgetChoices({ chargedUsd: 9.8, currentUsd: 10, maxUsd: 500 })).toEqual([
      { usd: 15, recommended: false }, { usd: 20, recommended: true }, { usd: 30, recommended: false },
    ]);
  });
  it('never above the highest budget allowed', () => {
    expect(Math.max(...budgetChoices({ lowUsd: 300, highUsd: 450, maxUsd: 500 }).map((choice) => choice.usd))).toBe(500);
  });
});

describe('the budget it starts on', () => {
  const choices = budgetChoices({ lowUsd: 5, highUsd: 11, maxUsd: 500 });
  it('the build’s own budget, else the starting budget the account chose, else the recommended one', () => {
    expect(initialBudget({ choices, currentUsd: 25 })).toBe(25);
    expect(initialBudget({ choices, startingUsd: 30, startingChosen: true })).toBe(30);
    expect(initialBudget({ choices, startingUsd: 10, startingChosen: false })).toBe(15);
    expect(initialBudget({ choices })).toBe(15);
  });
  it('skips a budget that leaves less than $1 after what the build used', () => {
    expect(initialBudget({ choices, currentUsd: 10, chargedUsd: 9.5 })).toBe(15);
  });
});

describe('what a budget means for the free credits', () => {
  it('enough free credit: the run holds the budget left', () => {
    expect(budgetOutcome({ budgetUsd: 15, availableUsd: 45 })).toEqual({ holdUsd: 15, limited: false, tooLow: false, shortOfCredits: false, freeAfterUsd: 30, canStart: true });
  });
  it('the $45 case: a $45 budget with $45 free holds $44.99 (one cent under, like the server)', () => {
    expect(budgetOutcome({ budgetUsd: 45, availableUsd: 45 })).toMatchObject({ holdUsd: 44.99, limited: true, canStart: true });
  });
  it('raise mode: only the part above what was used is held', () => {
    expect(budgetOutcome({ budgetUsd: 20, chargedUsd: 9.8, availableUsd: 30 })).toMatchObject({ holdUsd: 10.2, freeAfterUsd: 19.8, canStart: true });
    expect(budgetOutcome({ budgetUsd: 10.5, chargedUsd: 9.8, availableUsd: 30 })).toMatchObject({ tooLow: true, canStart: false });
  });
  it('under $1 free: cannot start, add credits', () => {
    expect(budgetOutcome({ budgetUsd: 15, availableUsd: 0.5 })).toMatchObject({ shortOfCredits: true, canStart: false });
  });
  it('free credits unknown: the budget is held as chosen', () => {
    expect(budgetOutcome({ budgetUsd: 15, availableUsd: null })).toMatchObject({ holdUsd: 15, freeAfterUsd: null, canStart: true });
  });
  it('the bar reaches a little past the biggest amount', () => {
    expect(barScale([5, 15, 20])).toBeCloseTo(22.4);
    expect(barScale([])).toBeCloseTo(1.12);
  });
});

describe('the pop-up', () => {
  it('closed: renders nothing; open: the title and the loading line, then the numbers', () => {
    const props = { onClose: () => {}, confirmLabel: (usd: number) => `Start build · up to ${dollars(usd)}`, onConfirm: async () => {} };
    expect(renderToStaticMarkup(createElement(BudgetDialog, { ...props, open: false }))).toBe('');
    const html = renderToStaticMarkup(createElement(BudgetDialog, { ...props, open: true, subtitle: 'Omari Rose · omarirose.kimi.page → theme zip' }));
    expect(html).toContain('role="dialog"');
    expect(html).toContain('Cost and budget for this build');
    expect(html).toContain('Omari Rose · omarirose.kimi.page → theme zip');
    expect(html).toContain('Getting the estimate and your free credits');
    expect(renderToStaticMarkup(createElement(BudgetDialog, { ...props, open: true, chargedUsd: 9.8, currentUsd: 10 }))).toContain('Raise this build’s budget');
    expect([dollars(15), dollars(15.5)]).toEqual(['$15', '$15.50']);
  });
});
