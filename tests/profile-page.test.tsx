// The Profile page (owner 2026-12-15: "take out the name from this, and make a separate profile page,
// which can be accessed when user clicks on the 'A'"): src/profile/ProfilePage.tsx.
import { readFileSync } from 'node:fs';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { ProfilePage, initialOf } from '../src/profile/ProfilePage';

const noop = () => {};
const page = (account: Parameters<typeof ProfilePage>[0]['account'], onSignOut: (() => void) | null = noop) =>
  renderToStaticMarkup(createElement(ProfilePage, { account, onSignOut }));
const plain = (html: string) => html.replace(/<wbr\/?>/g, '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');

describe('Profile page', () => {
  it('says who is signed in, the plan and Online, with one Sign out button', () => {
    const html = page({ email: 'owner@manasites.test', plan: 'desktop_agency', offline: false });
    expect(html).toContain('<h2>Profile</h2>');
    expect(plain(html)).toContain('Signed in as');
    expect(plain(html)).toContain('owner@manasites.test');
    expect(html).toContain('<span class="pf-plan">Agency plan</span>');
    expect(html).toMatch(/class="ae-status is-ok"[^>]*><i aria-hidden="true"><\/i>Online/);
    expect(html).toContain('class="ae-card pf-card is-ok"');
    expect(html.match(/Sign out of this computer/g)).toHaveLength(1);
    expect(html).toMatch(/<span class="pf-avatar" aria-hidden="true">O<i><\/i><\/span>/);
  });

  it('offline: amber, the word Offline and why; no plan: no chip', () => {
    const html = page({ email: 'a@b.co', plan: null, offline: true });
    expect(html).toContain('class="ae-card pf-card is-paused"');
    expect(html).toMatch(/class="ae-status is-warn"[^>]*title="Manasites can’t reach its servers right now/);
    expect(html).not.toContain('pf-plan');
  });

  it('a very long e-mail wraps at . _ - + (no cut, no ellipsis)', () => {
    const email = 'patrick.van-der-merwe_studio+manasites-builds-2026@extremely-long-agency-domain-name.example.co.uk';
    const html = page({ email, plan: 'desktop_studio', offline: false });
    expect(plain(html)).toContain(email);
    expect(html).toContain('<wbr/>');
    expect(readFileSync('src/profile/profile.css', 'utf8')).toMatch(/\.ae-card h3\.pf-email \{[^}]*overflow-wrap: anywhere/);
  });

  it('apps without the sign-out call point to the Help menu; copies without an account say so', () => {
    const old = page({ email: 'owner@manasites.test', plan: null, offline: false }, null);
    expect(old).not.toContain('Sign out of this computer');
    expect(old).toContain('Use Help → Sign out of this PC.');
    const none = page(null);
    expect(none).toContain('not signed in to an account');
    expect(none).not.toContain('Sign out');
  });

  it('the initial is the first letter in capitals', () => {
    expect(initialOf('amy@example.com')).toBe('A');
    expect(initialOf('  zed@x.io')).toBe('Z');
    expect(initialOf('')).toBe('?');
    expect(initialOf(null)).toBe('?');
  });
});
