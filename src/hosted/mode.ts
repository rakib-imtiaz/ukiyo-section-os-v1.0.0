// Hosted mode in the browser: set once at boot from /api/session (before the app renders), read by
// the shared factory screens to leave out what only makes sense on the operator's own computer —
// folder pickers, the built-in browser and terminal, Chrome helpers, store-creating bots, the global
// queue — and to show credits instead.
let hosted = false;
let demo = false;

export function setHostedMode(on: boolean, isDemo = false) { hosted = on; demo = on && isDemo; }
/** The web app runs as the multi-customer service (MANASITES_HOSTED=1 on the server). */
export const isHosted = () => hosted;
/** The local demo of the service: no Shopify store is contacted, checking after a build is off. */
export const isHostedDemo = () => demo;

/** The name customers see, online and in the desktop app (renamed from ThemeBot / Vibeport 2026-11-26).
 *  Since 2026-11-29 the code names say Manasites too, and since 2026-12-06 the engine id, the Stripe
 *  mark and the desktop app id as well (old values are still read; see CLAUDE.md "Names in code"). */
export const brand = () => 'Manasites';

/** Text that comes from the server or the Cloud (status lines, errors) may still carry the old names
 *  until those are renamed too; on screen it always says Manasites. */
export const brandText = (text: string) => text.replace(/\b(?:ThemeBot|Vibeport)\b/g, 'Manasites');

/** "$4.20", "$3,514.50" — credits are US dollars; thousands get a comma (stress test 2026-12-11:
 *  "$123456.00" was hard to read). */
export const money = (usd: number | null | undefined) => (usd == null || !Number.isFinite(usd) ? '—' : `$${usd.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`);

// The web app's pages live in the address bar (#builds, #new, …), one browser-history entry each, so
// Back and Forward move between them. Anything after the page name ("#builds/…") is left to that page.
export const HOSTED_VIEWS = ['builds', 'new', 'store', 'settings', 'usage', 'admin', 'profile'] as const;
/** Pages only the owner accounts see (MANASITES_ADMIN_EMAILS); anyone else lands on Builds. */
export const OWNER_VIEWS: readonly HostedView[] = ['usage', 'admin'];
export type HostedView = typeof HOSTED_VIEWS[number];

/** "#store" → 'store', "#builds/abc" → 'builds'; null for an empty or unknown hash. */
export function hostedViewFromHash(hash: string): HostedView | null {
  const page = hash.replace(/^#\/?/, '').split(/[/?&=]/)[0].toLowerCase();
  return (HOSTED_VIEWS as readonly string[]).includes(page) ? page as HostedView : null;
}
