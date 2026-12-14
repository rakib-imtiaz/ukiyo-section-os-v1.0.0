// Owner fixes of 2026-12-09: the e-mail account row (any length, never cut mid-word), the "…" menu
// on one line, the rail's fold button, the "All builds" filter bar. Server render, no browser.
import { createElement } from 'react';
import { renderToString } from 'react-dom/server';
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { EmailLines, splitEmail } from '../src/hosted/EmailLines';
import { AccountMenu } from '../src/hosted/HostedNav';

const read = (file: string) => readFileSync(file, 'utf8');
const text = (html: string) => html.replace(/<!-- -->/g, '');

describe('e-mail lines', () => {
  it('splits at the last @', () => {
    expect(splitEmail('anonymous21120620@gmail.com')).toEqual({ name: 'anonymous21120620', domain: 'gmail.com' });
    expect(splitEmail('"odd@name"@example.co.uk')).toEqual({ name: '"odd@name"', domain: 'example.co.uk' });
    expect(splitEmail('no-at-sign')).toEqual({ name: 'no-at-sign', domain: null });
    expect(splitEmail('@x.io')).toEqual({ name: '@x.io', domain: null });
  });
  it('shows the name, then "@domain"; in the menu it may break only after . _ - +', () => {
    const glide = text(renderToString(createElement(EmailLines, { email: 'anonymous21120620@gmail.com', glide: true })));
    expect(glide).toContain('<b class="cs-email__line cs-email__name"><span>anonymous21120620</span></b>');
    expect(glide).toContain('<span class="cs-email__line cs-email__domain"><span><i>@</i>gmail.com</span></span>');
    const wrap = text(renderToString(createElement(EmailLines, { email: 'first.middle_last-studio+x@long-company.co.uk' })));
    expect(wrap).toContain('first.<wbr/>middle_<wbr/>last-<wbr/>studio+<wbr/>x');
    expect(wrap).toContain('<i>@</i>long-<wbr/>company.<wbr/>co.<wbr/>uk');
  });
  it('makes the rail row one button with the initial, the e-mail and an up/down mark', () => {
    const html = text(renderToString(createElement(AccountMenu, { email: 'anonymous21120620@gmail.com', onSignOut: () => {}, label: createElement(EmailLines, { email: 'anonymous21120620@gmail.com', glide: true }) })));
    expect(html).toMatch(/<button type="button" class="cl-account__row" aria-haspopup="menu" aria-expanded="false" aria-label="Account: anonymous21120620@gmail.com"/);
    expect(html).toContain('<span class="cl-avatar" aria-hidden="true">a</span>');
    expect(html).toContain('cl-account__caret');
    // The top bar keeps its round button.
    expect(text(renderToString(createElement(AccountMenu, { email: 'a@b.co', onSignOut: () => {} })))).toContain('class="cl-avatar" aria-haspopup="menu"');
  });
  it('the rail has no e-mail row any more (a Profile row since 2026-12-15); the menu keeps the gliding e-mail styles', () => {
    const rail = read('src/hosted/WorkspaceRail.tsx');
    expect(rail).not.toContain('<EmailLines');
    expect(rail).toContain('href="#profile"');
    expect(rail).not.toContain("'Your workspace'");
    const css = read('src/hosted/clean.css');
    expect(css).toContain('.cl-account__row:is(:hover, :focus-visible) .cs-email.is-glide .cs-email__line.is-over > span { transform: translateX(var(--over));');
    expect(css).toContain(":root[data-motion='off'] .cs-email.is-glide .cs-email__line > span { transition: none; }");
  });
});

describe('menus, fold button, filter bar', () => {
  it('keeps every "…" menu item on one line, with short words on a build', () => {
    const ui = read('src/factory/ui.tsx');
    expect(ui).toContain('w-max min-w-52 max-w-[calc(100vw-32px)]');
    expect(ui).toContain('flex w-full items-center gap-2.5 whitespace-nowrap');
    // Since 2026-12-13 these are buttons under the build's name, not "…" items (owner: "shift these items to here").
    const detail = read('src/factory/JobDetail.tsx');
    for (const label of ['Open website', 'Preview draft theme', 'Download theme zip', 'Copy build link', 'Open project folder']) expect(detail).toContain(`<b>${label}`);
  });
  it('shows the fold button inside the rail and the filter bar with a clear edge', () => {
    const css = read('src/hosted/clean.css');
    // 2026-12-13: the white circle on the rail's edge was cut in half; the button now sits in the logo row.
    expect(css).toMatch(/\.cs-rail \.cs-rail__toggle \{ position: absolute; top: 50%; right: 0;[^}]*width: 28px; height: 28px;/);
    expect(css).not.toMatch(/\.cs-rail__toggle \{[^}]*right: -1\dpx/);
    expect(css).toContain(":root[data-ui='clean']:not([data-app-theme='dark']) .cs-tabs { border-color: #d6d6d2; background: #f1f1ee; }");
  });
});

// ---- second batch: budget pop-up, review step, water-glow card, credits card ----
import { walletView } from '../src/hosted/CreditsPill';
import { ReviewSummary, plainPageName, plainPages } from '../src/factory/ReviewSummary';

describe('credits card while a build runs', () => {
  const credits = { balanceUsd: 36.82, heldUsd: 36.81, availableUsd: 0.01, markup: 2 };
  it('the big number drops only by what was spent; the rest of the hold is its own line', () => {
    expect(walletView(credits, { count: 1, usd: 36.81, spentUsd: 1.57 })).toEqual({ bigUsd: 35.25, freeUsd: 0.01, onHoldUsd: 35.24, count: 1, running: true });
  });
  it('nothing running: the free credits, as before', () => {
    expect(walletView({ ...credits, heldUsd: 0, availableUsd: 36.82 }, { count: 0, usd: 0, spentUsd: 0 })).toMatchObject({ bigUsd: 36.82, running: false, onHoldUsd: 0 });
  });
  it('an older server without spentUsd keeps the old number', () => {
    expect(walletView(credits, { count: 1, usd: 36.81 })).toMatchObject({ bigUsd: 0.01, freeUsd: 0.01, running: true });
  });
  it('the card: big dollars with smaller cents, then "Free to start another build" and the hold as rows', () => {
    const pill = read('src/hosted/CreditsPill.tsx');
    expect(pill).toContain('<em>Free for a new build</em><b>{money(view.freeUsd)}</b>');
    expect(pill).toMatch(/cs-wallet__row cs-wallet__hold"><em>Held while/);
    expect(pill).toContain('{text.slice(0, dot)}<small>{text.slice(dot)}</small>');
    const css = read('src/hosted/clean.css');
    expect(css).toMatch(/\.cs-wallet__num \{[^}]*font: 650 27px/);
    expect(css).toMatch(/\.cs-wallet__num small \{[^}]*font-size: 16px/);
    expect(read('server/hosted/routes.ts')).toMatch(/spentUsd: cents\(spent\.reduce/);
  });
});

describe('budget pop-up', () => {
  const dialog = read('src/hosted/BudgetDialog.tsx');
  it('the Start button says the same number the build can really use', () => {
    expect(dialog).toMatch(/confirmLabel\(budget, capUsd \?\? budget\)/);
    expect(read('src/factory/NewJobWizard.tsx')).toContain('`Start build · up to ${dollars(cap ?? usd)}`');
  });
  it('the usual budget is always one of the buttons', () => { expect(dialog).toContain('usual: true'); });
  it('"Request credits" is a footer button and Start glows', () => {
    expect(dialog).toMatch(/needCredits && <div className="bd-foot__add"><AddCreditsPrompt \/><\/div>/);
    expect(dialog).toContain('className="bd-go"');
    const css = read('src/hosted/budget-dialog.css');
    expect(css).toMatch(/\.bd-go::before \{[^}]*conic-gradient/);
    expect(css).toMatch(/:root\[data-motion='off'\][^{]*\.bd-go/);
  });
});

describe('review step', () => {
  it('names pages in plain words; the 404 page is "Page not found" (the estimate counts it)', () => {
    expect(plainPageName('/')).toBe('Home');
    expect(plainPageName('/journal/ArticlePage')).toBe('Journal article');
    expect(plainPageName('/about-us')).toBe('About us');
    expect(plainPageName('/products/:handle')).toBe('Product page');
    expect(plainPageName('/NotFound')).toBe('Page not found');
    expect(plainPages(['/', '/index.html', '/shop', '/404', '/blog/index.html'])).toEqual(['Home', 'Shop', 'Page not found', 'Blog']);
    expect(plainPages(['/About', '/Contact', '/FAQ', '/', '/NotFound', '/ProductPage', '/Shop'])).toHaveLength(7);
  });
  const props = { name: 'Hearth and Wick', siteUrl: 'https://hearth.example.com/', fromFiles: false, previewId: null, pages: ['/', '/shop', '/about'],
    hosted: true, download: true, shop: '', autoQa: true, threshold: 0.92, maxIterations: 5, autoswap: false, qaEngine: 'playwright', settings: null, optionsOpen: false, onToggleOptions: () => {} };
  // Redesigned 2026-12-13 ("bland"): the picture left, one flat list right (owner-notes-1213-wizard.test.tsx).
  it('one card: name, the website picture frame, one flat list, details behind "How it works"', () => {
    const html = text(renderToString(createElement(ReviewSummary, props)));
    expect(html).toContain('<h3 class="rv-title">Hearth and Wick</h3>');
    expect(html).toContain('hearth.example.com');
    for (const label of ['Website', 'Store', 'Pages', 'Cost', 'Goal', 'You get', 'Check and fix']) expect(html).toMatch(new RegExp(`<span class="rv-row__label"><svg[^>]*>.*?</svg>${label}</span>`));
    expect(html).toContain('<b class="rv-num">3</b>');
    expect(html).toContain('92% match');
    expect(html).toContain('A theme zip and a setup pack.');
    expect(html).toMatch(/<summary>.*How it works<\/summary>/);
    expect(html).toContain('On · quiet check');
    expect(html).not.toMatch(/font-mono|mm-mono|\[|\]/);
  });
  it('a store build says "draft theme" and warns when it publishes by itself', () => {
    const html = text(renderToString(createElement(ReviewSummary, { ...props, download: false, shop: 'x.myshopify.com', autoswap: true })));
    expect(text(renderToString(createElement(ReviewSummary, { ...props, download: false, shop: 'x.myshopify.com' })))).toContain('A draft theme in your store. Your live theme stays live until you publish.');
    expect(html).toContain('published live when it passes');
    expect(html).toContain('publish when it passes');
  });
  it('shows at most 12 page names, then "+N more"; each row keeps a small icon by the label', () => {
    const code = read('src/factory/ReviewSummary.tsx');
    expect(code).toContain('const PAGE_CHIPS = 12;');
    expect(code).toContain('+{names.length - PAGE_CHIPS} more');
    const css = read('src/factory/review-step.css');
    expect(css).toMatch(/\.rv-row__label svg \{ flex: none; width: 15px; height: 15px;/);
    expect(css).toMatch(/@container \(max-width: 640px\)/);
  });
  it('the wizard uses it: the rights box on its own row, then Back and Start building', () => {
    const wizard = read('src/factory/NewJobWizard.tsx');
    expect(wizard).toContain('<ReviewSummary ');
    expect(wizard).not.toContain('<RightsCheck');
    expect(wizard).toMatch(/<label className=\{`rv-rights[\s\S]{0,700}<\/label>\s*\{rightsAsk && !rightsOk && <p id="rv-rights-ask"[^\n]*\n\s*<div className="rv-actions__row">[\s\S]{0,500}<Button size="lg" className="bd-go" \{\.\.\.startClick\} disabled=\{busy\}>/);
    // Owner 2026-12-15: never a greyed-out Start that says nothing. Without the tick it marks the box.
    expect(wizard).toContain("if (!rightsOk) { setRightsAsk(true); rightsBox.current?.focus(); return; }");
  });
});

describe('water-glow card', () => {
  it('wraps the greeting, headline and buttons; the light stops under Calm', () => {
    // Two drifting pools; the waves (HeroWaves, evening notes 2026-12-09) replaced the single corner ring.
    expect(read('src/factory/BuildsHome.tsx')).toMatch(/<div className="cs-hero__card">\s*<span className="cs-water" aria-hidden><i \/><i \/><\/span>\s*<HeroWaves \/>/);
    const css = read('src/hosted/clean.css');
    expect(css).toMatch(/:root\[data-motion='off'\] \.cs-water i \{ animation: none !important; \}/);
    expect(css).toMatch(/prefers-reduced-motion: reduce\) \{ \.cs-water i \{ animation: none !important; \}/);
  });
});

describe('build page (web app)', () => {
  const detail = read('src/factory/JobDetail.tsx');
  const app = read('src/factory/FactoryApp.tsx');
  const css = read('src/factory/build-panel.css');

  it('both apps open a build as a page (the desktop app too since 2026-12-09)', () => {
    expect(app).not.toMatch(/asPage/);
    expect(app).not.toMatch(/isHosted/);
    expect(app).toMatch(/\{tab === 'dashboard' && openJobId && <JobDetail page jobId=\{openJobId\}/);
    expect(app).not.toMatch(/<JobDetail jobId=/);
    expect(app).toMatch(/<div className=\{openJobId \? 'hidden' : 'contents'\}>/);
    expect(detail).toMatch(/const Frame = page \? PageFrame : Sheet;/);
  });

  it('Back returns to the list, and a reload does not add a second history entry', () => {
    expect(app).toMatch(/if \(window\.location\.hash !== target\) window\.history\.pushState\(\{ buildPage: id \}, '', target\);/);
    expect(app).toMatch(/window\.history\.state\?\.buildPage === openJobId\) \{ window\.history\.back\(\); return; \}/);
    expect(app).toMatch(/window\.addEventListener\('popstate', onAddress\);/);
    expect(app).toMatch(/useLayoutEffect\(\(\) => \{\s+if \(openJobId\) \{ wasOpen\.current = true; return; \}[\s\S]{0,160}\(box \?\? window\)\.scrollTo\(\{ top \}\);/);
  });

  it('a vertical menu with the same sections, and the cost under it', () => {
    expect(detail).toMatch(/<nav className="bpage-nav" role="tablist" aria-orientation="vertical"/);
    expect(detail).toMatch(/aria-selected=\{shownTab === item\.id\} className="bpage-nav__item" onClick=\{\(\) => switchTab\(item\.id\)\}/);
    expect(detail).toMatch(/\{!page && tabs\.length > 1 && <Tabs className="job-tabs job-tabs--line"[^\n]*tabs=\{tabItems\} \/>\}/);
    expect(detail).toMatch(/\{!page && job\.cost && <CostMeter/);
    expect(detail).toMatch(/<button type="button" className="bpage-back" onClick=\{onClose\}><ArrowLeft aria-hidden \/> All builds<\/button>/);
  });

  it('the review is two columns (picture | list) down to 640 px, then one', () => {
    expect(read('src/factory/review-step.css')).toMatch(/\.rv-card \{ display: grid; grid-template-columns: minmax\(0, 1fr\) clamp\(280px, 40%, 460px\);/);
  });

  it('own class names (".bp" is the progress card), wider page, clear buttons, a row on narrow screens', () => {
    expect(detail).not.toMatch(/className="bp[ "-]/);
    expect(css).toMatch(/:root\[data-ui='clean'\] \.glass-shell\[data-hosted\] \.glass-page:has\(\.bpage\) \{ max-width: 1680px; \}/);
    expect(css).toMatch(/\.bpage-back \{[^}]*border: 1px solid color-mix\(in srgb, var\(--mm-text, #0c0c0d\) 22%, transparent\);[^}]*height: 36px|\.bpage-back \{[^}]*height: 36px;[^}]*border: 1px solid color-mix\(in srgb, var\(--mm-text, #0c0c0d\) 22%, transparent\)/);
    expect(css).toMatch(/\.bpage-nav__item\[aria-selected='true'\] \{ background: color-mix\(in srgb, var\(--mm-text, currentColor\) 8%, transparent\);/);
    expect(css).toMatch(/@media \(max-width: 960px\) \{\r?\n  \.bpage-grid \{ grid-template-columns: minmax\(0, 1fr\); gap: 16px; \}/);
    expect(css).toMatch(/\.bpage-nav \{ flex-direction: row; overflow-x: auto;/);
    expect(css).toMatch(/:root\[data-motion='off'\] \.bpage \{ animation: none; \}/);
  });
});

describe('blank app after a deploy', () => {
  it('a page whose code was replaced by a deploy reloads the app once (no blank page, no loop)', () => {
    const main = read('src/main.tsx');
    expect(main).toMatch(/window\.addEventListener\('vite:preloadError', \(\) => \{/);
    expect(main).toMatch(/if \(Date\.now\(\) - last < 60_000\) return;/);
    expect(main).toMatch(/window\.location\.reload\(\);/);
  });
});

describe('page list on the review step', () => {
  it('stays in the page, folded, and opens smoothly with the chips fading in one by one', () => {
    const tsx = read('src/factory/ReviewSummary.tsx');
    const css = read('src/factory/review-step.css');
    expect(tsx).toMatch(/<div className="rv-pages-wrap" data-open=\{pagesOpen\} aria-hidden=\{!pagesOpen\} inert=\{!pagesOpen\}>/);
    expect(tsx).not.toMatch(/\{pagesOpen && names\.length > 0 && \(/);
    expect(css).toMatch(/\.rv-pages-wrap \{ display: grid; grid-template-rows: 0fr; transition: grid-template-rows/);
    expect(css).toMatch(/\.rv-pages-wrap\[data-open='true'\] \{ grid-template-rows: 1fr; \}/);
    expect(css).toMatch(/transition-delay: calc\(min\(var\(--i, 0\), 12\) \* 24ms \+ 70ms\);/);
    expect(css).toMatch(/:root\[data-motion='off'\] \.rv-pages-wrap, :root\[data-motion='off'\] \.rv-pages li \{ transition: none !important; \}/);
  });
});

describe('desktop app gets the web changes (owner 2026-12-09: "go and deploy")', () => {
  const shell = read('src/App.tsx');
  const factory = read('src/factory/FactoryApp.tsx');
  const board = read('src/factory/Dashboard.tsx');
  const home = read('src/factory/BuildsHome.tsx');
  const main = read('src/main.tsx');
  const hostedApp = read('src/hosted/HostedApp.tsx');
  const clean = read('src/hosted/clean.css');

  it('the clean look is switched on for both apps in main.tsx, not as a side effect of HostedApp', () => {
    expect(main).toMatch(/document\.documentElement\.dataset\.ui = 'clean';/);
    expect(hostedApp).not.toMatch(/dataset\.ui = 'clean'/);
  });

  it('the desktop shell reads "#builds/<id>" as Builds, keeps that address, and Builds in the rail closes the page', () => {
    expect(shell).toMatch(/const hash = window\.location\.hash\.replace\(\/\^#\/, ''\)\.split\('\/'\)\[0\];/);
    expect(shell).toMatch(/if \(view === 'builds' && window\.location\.hash\.startsWith\('#builds\/'\)\) return;/);
    expect(shell).toMatch(/if \(target === 'builds' && window\.location\.hash\.startsWith\('#builds\/'\)\) window\.location\.hash = 'builds';/);
  });

  it('a build picked on Home opens as a page, and "All builds" comes back to the list, not to Home', () => {
    expect(factory).toMatch(/useLayoutEffect\(\(\) => \{ if \(focusJobId\) openJob\(focusJobId\); \}, \[focusJobId\]\);/);
    expect(factory).toContain("if (!/^#builds(\\/|$)/.test(window.location.hash)) window.history.replaceState(null, '', '#builds');");
  });

  it('both apps show the Builds home v2; the desktop app adds its queue button and a paused line', () => {
    expect(board).not.toMatch(/function StatTile|function JobCard|if \(hosted\) \{/);
    expect(board).toMatch(/const queue = !hosted && scheduler && jobs\.length > 0 \? scheduler : null;/);
    expect(board).toMatch(/extraAction=\{queueButton\}/);
    expect(board).toMatch(/<div className="cl-queue rise-in" role="status">/);
    expect(home).toMatch(/\{extraAction\}/);
  });

  it('cards have no credits line (since 2026-12-13 on both apps), and "Connect a store" opens Stores (Connections page removed 2026-12-13)', () => {
    expect(home).not.toContain('creditsUsd');
    expect(home).toMatch(/href=\{isHosted\(\) \? '#store' : '#stores'\}/);
  });

  it('the desktop rail is black on the white theme (lime New build, white open page), onyx in dark; the top bar is solid', () => {
    expect(clean).toMatch(/:root\[data-ui='clean'\]:not\(\[data-app-theme='dark'\]\) \.glass-shell:not\(\[data-hosted\]\) \.mm-side \{[\s\S]{0,900}--cl-action: #d9f24a;[\s\S]{0,300}background: #0c0c0d;/);
    expect(clean).toMatch(/--mm-blue: #f3f3f1; --v-blue: 243, 243, 241;/);
    expect(clean).toMatch(/:root\[data-ui='clean'\]\[data-app-theme='dark'\] \.glass-shell:not\(\[data-hosted\]\) \.mm-side \{\s+--v-glass: #0e0e10; background: #0e0e10;/);
    expect(clean).toMatch(/:root\[data-ui='clean'\] \.glass-shell:not\(\[data-hosted\]\) \.glass-topbar \{ background: var\(--mm-bg\);/);
  });
});
