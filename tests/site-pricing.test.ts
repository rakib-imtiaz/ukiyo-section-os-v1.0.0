// Landing page pricing (site/index.html): the client's decision of 2026-12-08 is ONE membership,
// the desktop app for agencies, $499 a month. These checks keep the old plans from coming back by mistake.
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

const site = (file: string) => readFileSync(path.join(__dirname, '..', 'site', file), 'utf8');

function pricingConfig() {
  const match = site('index.html').match(/<script type="application\/json" id="pricing-config">([\s\S]*?)<\/script>/);
  if (!match) throw new Error('pricing-config block not found');
  return JSON.parse(match[1]);
}

describe('landing page pricing: one plan', () => {
  it('has one desktop plan at $499 a month and no web app card', () => {
    const cfg = pricingConfig();
    expect(cfg.web).toBeUndefined();
    expect(cfg.desktop.plans).toHaveLength(1);
    expect(cfg.desktop.plans[0]).toMatchObject({ price: '$499', per: 'a month', seats: 10 });
    expect(cfg.desktop.meta).toMatch(/agencies/i);
  });

  it('never uses the catalog key "agency" (that is the $899 web credit pack)', () => {
    const plan = pricingConfig().desktop.plans[0];
    expect(plan.checkout).not.toBe('agency');
    expect(plan.yearly?.checkout).not.toBe('agency');
  });

  it('shows no old plan prices or per-site labels', () => {
    for (const file of ['index.html', 'download.html']) {
      const html = site(file);
      expect(html, file).not.toMatch(/\$79\b|\$199\b|"Solo"|"Studio"/);
      expect(html, file).not.toContain('<small class="mono">Per site</small>');
      expect(html, file).not.toContain('Desktop plans are in the pricing section');
    }
  });

  it('main.js draws one wide card when there is one plan and no web block', () => {
    const js = site('main.js');
    expect(js).toContain("const onePlan = deskPlans.length === 1 && !cfg.web;");
    expect(js).toContain("box.classList.toggle('pz--one', onePlan);");
    expect(site('next.css')).toContain('.prices.pz--one');
  });
});
