// Owner 2026-12-08: "the app need to show the proper errors". A start the server refuses (credits,
// budget, AI limit) must show as an error with what fixes it: a red box on the build panel, a
// "Couldn't start" card label, never "Press Start when you are ready" next to it.
import { describe, expect, it } from 'vitest';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { startRefusal } from '../src/factory/panelModel';
import { StartRefusedBox } from '../src/factory/JobDetail';
import type { Job } from '../src/factory/types';

const job = (status: string, status_detail: string | null) => ({ id: 'j1', status, status_detail } as unknown as Job);

describe('startRefusal', () => {
  it('reads the marked refusal and picks the fix', () => {
    expect(startRefusal(job('draft', 'Could not start: This build needs $45.00 of credits and $45.00 is free. Add credits in Settings → Credits, or lower "Budget per build".')))
      .toEqual({ reason: 'This build needs $45.00 of credits and $45.00 is free. Add credits in Settings → Credits, or lower "Budget per build".', fix: 'credits' });
    expect(startRefusal(job('draft', 'Could not start: This build has used its whole budget ($10.00 of credits). Raise "Budget per build" in Settings, then press Resume.'))?.fix).toBe('budget');
    expect(startRefusal(job('draft', 'Could not start: Your account has reached its daily AI engine limit. New builds can start again tomorrow (UTC).'))?.fix).toBe('wait');
    expect(startRefusal(job('draft', 'Could not start: A card payment on this account is disputed. New builds and top-ups are paused until it is settled. Contact Manasites support.'))?.fix).toBe('support');
    expect(startRefusal(job('checked', 'Fix rounds not started — A build needs at least $1.00 of free credit and $0.20 is free.'))?.fix).toBe('credits');
  });

  it('finds refusals saved before the mark (the live Omari Rose build), and nothing else', () => {
    expect(startRefusal(job('draft', 'This build needs $45.00 of credits and $45.00 is free. Lower "Budget per build", or ask Manasites support to add credits.'))?.fix).toBe('credits');
    expect(startRefusal(job('draft', null))).toBeNull();
    expect(startRefusal(job('queued', 'Waiting for a free build slot (next in line). It starts by itself.'))).toBeNull();
    expect(startRefusal(job('building', 'Could not start: x'))).toBeNull();
  });
});

describe('StartRefusedBox', () => {
  it('shows the reason as an alert with the budget button, and nothing for a normal draft', () => {
    const html = renderToStaticMarkup(createElement(StartRefusedBox, { job: job('draft', 'Could not start: This build needs $45.00 of credits and $45.00 is free.') }));
    expect(html).toContain('role="alert"');
    expect(html).toContain('This build could not start.');
    expect(html).toContain('$45.00 is free');
    // Too little free credit: a lower budget can't help, so there is no budget button.
    expect(html).not.toContain('Budget per build');
    expect(html).toContain('Nothing was charged.');
    expect(renderToStaticMarkup(createElement(StartRefusedBox, { job: job('draft', null) }))).toBe('');
  });
  it('a used-up budget: the web app opens the build’s own budget pop-up, which starts it too', () => {
    const used = job('draft', 'Could not start: This build has used its whole budget ($10.00 of credits). Raise this build’s budget, then press Resume.');
    const html = renderToStaticMarkup(createElement(StartRefusedBox, { job: used, onBudget: () => {} }));
    expect(html).toContain('Raise this build’s budget');
    expect(html).toContain('The build starts when you save the new budget. Nothing was charged.');
    // The desktop app (no pop-up) still sends people to Settings.
    expect(renderToStaticMarkup(createElement(StartRefusedBox, { job: used }))).toContain('Raise “Budget per build”');
  });
});
