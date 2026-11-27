// The web app's small pieces of logic that decide what the customer sees: which page a hash opens
// (browser history), the one wizard stepper's "step N of 3", and the resume card that reads it back.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';

// The wizard's modules read window.location when they load (the setup-video address).
vi.hoisted(() => { (globalThis as { window?: unknown }).window ??= { location: { port: '', protocol: 'http:', hostname: 'localhost' } }; });

import { brand, brandText, hostedViewFromHash, setHostedMode } from '../src/hosted/mode';
import { stepperLabels, wizardPhase } from '../src/factory/EasyFlow';
import { clearWizardDraft, getWizardDraft } from '../src/factory/NewJobWizard';

describe('hosted pages in the address bar', () => {
  it('maps each page hash, and leaves anything after the page name to that page', () => {
    expect(hostedViewFromHash('#builds')).toBe('builds');
    expect(hostedViewFromHash('#new')).toBe('new');
    expect(hostedViewFromHash('#store')).toBe('store');
    expect(hostedViewFromHash('#settings')).toBe('settings');
    expect(hostedViewFromHash('#usage')).toBe('usage');
    expect(hostedViewFromHash('#/store')).toBe('store');
    expect(hostedViewFromHash('#builds/abc123')).toBe('builds');
    expect(hostedViewFromHash('#Settings')).toBe('settings');
  });
  it('an empty or unknown hash is no page (the app shows Builds and leaves the hash alone)', () => {
    expect(hostedViewFromHash('')).toBeNull();
    expect(hostedViewFromHash('#')).toBeNull();
    expect(hostedViewFromHash('#home')).toBeNull();
    expect(hostedViewFromHash('#preferences')).toBeNull();
  });
});

describe('brand', () => {
  afterEach(() => setHostedMode(false));
  it('is Manasites online and in the desktop app (renamed 2026-11-26)', () => {
    setHostedMode(true);
    expect(brand()).toBe('Manasites');
    setHostedMode(false);
    expect(brand()).toBe('Manasites');
  });
  it('shows server and Cloud text under the new name', () => {
    expect(brandText('Sign in to Vibeport again, then press Resume')).toBe('Sign in to Manasites again, then press Resume');
    expect(brandText('Could not reach ThemeBot Cloud')).toBe('Could not reach Manasites Cloud');
    expect(brandText('ThemeBotBrowser stays')).toBe('ThemeBotBrowser stays');
  });
});

describe('the one wizard stepper (the four-part ruler)', () => {
  it('online: website, store, permissions, review & start', () => {
    expect(stepperLabels(true, true)).toEqual(['Website', 'Store', 'Permissions', 'Review & start']);
    expect(wizardPhase(0, true)).toBe(0); // about your website
    expect(wizardPhase(1, true)).toBe(0); // is this your website? (the picture)
    expect(wizardPhase(3, true, 0)).toBe(1); // pick the store
    expect(wizardPhase(3, true, 1)).toBe(2); // its keys and their permission check
    expect(wizardPhase(3, true, 2)).toBe(3); // review & start
  });
  it('desktop: the store-setup choice is part 2; the script ends on "Ready to go" (it grants the permissions after Start)', () => {
    expect(stepperLabels(false, false)).toEqual(['Website', 'Store', 'Permissions', 'Ready to go']);
    expect(stepperLabels(false, true)[3]).toBe('Review & start');
    expect(wizardPhase(2, false)).toBe(1);
    expect(wizardPhase(3, false)).toBe(3);
  });
});

describe('the draft card on Builds', () => {
  const store = new Map<string, string>();
  beforeEach(() => {
    store.clear();
    vi.stubGlobal('localStorage', {
      getItem: (key: string) => store.get(key) ?? null,
      setItem: (key: string, value: string) => { store.set(key, value); },
      removeItem: (key: string) => { store.delete(key); },
    });
    setHostedMode(true);
  });
  afterEach(() => { vi.unstubAllGlobals(); setHostedMode(false); });

  const easy = (step: number) => store.set('factory-easy-draft', JSON.stringify({ step, storeName: 'Golden Crumb', siteUrl: 'https://golden.example', setupMode: 'manual' }));
  const expert = (step: number) => store.set('factory-wizard-draft', JSON.stringify({ step, name: 'Golden Crumb', reactUrl: 'https://golden.example' }));

  it('never counts past "step 4 of 4"', () => {
    easy(0); expect(getWizardDraft()).toEqual({ name: 'Golden Crumb', step: 1 });
    easy(1); expect(getWizardDraft()?.step).toBe(1);
    easy(3); expert(0); expect(getWizardDraft()?.step).toBe(2);
    easy(3); expert(1); expect(getWizardDraft()?.step).toBe(3);
    easy(3); expert(2); expect(getWizardDraft()?.step).toBe(4);
  });
  it('a store-screens draft on its own still reads as step 2, 3 or 4', () => {
    expert(1); expect(getWizardDraft()).toEqual({ name: 'Golden Crumb', step: 3 });
    expert(2); expect(getWizardDraft()?.step).toBe(4);
  });
  it('throwing the draft away clears both parts, so no card is left', () => {
    easy(3); expert(2);
    clearWizardDraft();
    expect(getWizardDraft()).toBeNull();
  });
});

describe('fonts in production', () => {
  // The headings use Sora from Google Fonts (index.html). The web app's Content-Security-Policy must let
  // the stylesheet and the font files load, or production falls back to a thin system face.
  const csp = /'Content-Security-Policy',"([^"]+)"/.exec(readFileSync('server/index.ts', 'utf8'))?.[1] ?? '';
  const directive = (name: string) => csp.split(';').map((part) => part.trim()).find((part) => part.startsWith(`${name} `)) ?? '';
  it('allows fonts.googleapis.com for styles and fonts.gstatic.com for fonts, and stays strict elsewhere', () => {
    expect(directive('style-src')).toContain('https://fonts.googleapis.com');
    expect(directive('font-src')).toContain('https://fonts.gstatic.com');
    expect(directive('script-src')).toBe("script-src 'self'");
    expect(directive('default-src')).toBe("default-src 'self'");
  });
  it('index.html asks for Sora 600 and IBM Plex Mono', () => {
    const html = readFileSync('index.html', 'utf8');
    expect(html).toMatch(/fonts\.googleapis\.com\/css2\?[^"]*family=Sora:wght@[^"&]*600/);
    expect(html).toMatch(/family=IBM\+Plex\+Mono/);
  });
});
