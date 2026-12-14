// Owner's notes of 2026-12-10 (Patrick's Mac test of the desktop app).
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { classify } from '../server/factory/intake';

const read = (file: string) => readFileSync(new URL(`../${file}`, import.meta.url), 'utf8');

describe('"Is this your website?" log: npm warnings are not errors', () => {
  it('keeps npm warn lines as info, even when they contain the word "error"', () => {
    expect(classify("npm warn tar TAR_ENTRY_ERROR UNKNOWN: unknown error, open 'C:\\x\\node_modules\\a\\index.js'")).toBe('info');
    expect(classify('npm WARN deprecated inflight@1.0.6: not supported')).toBe('info');
  });
  it('still marks real failures as errors', () => {
    expect(classify('npm ERR! code E404')).toBe('err');
    expect(classify('Error: Cannot find module vite')).toBe('err');
    expect(classify('Found 0 errors')).toBe('out');
  });
});

// The Connections page is gone since 2026-12-13 (owner notes): its store list is the desktop Stores page,
// with the same rows (tests/owner-notes-1213-rail.test.tsx).
describe('Stores page (was Connections): one list of rows ("is it looking overwhelming??", owner 2026-12-10)', () => {
  const page = read('src/StoresPage.tsx');
  const css = read('src/glass.css');
  it('shows one row per store with a short status, and no "Build a new store"', () => {
    expect(page).toContain('<ul className="cx-list" aria-label="Stores">');
    expect(page).not.toContain('Build a new store');
    // Owner 2026-12-11: no Manasites browser, so no "Shopify sign-in" row.
    expect(page).not.toContain('Shopify sign-in');
    expect(page).not.toContain('easyProfile');
  });
  it('lines up statuses and buttons across rows (subgrid) and stacks them in a narrow window', () => {
    expect(css).toMatch(/\.cx-list \{ display: grid; grid-template-columns: 36px minmax\(0, 1\.2fr\) minmax\(0, 1fr\) 118px minmax\(176px, max-content\);/);
    expect(css).toMatch(/\.cx-row \{ display: grid; grid-column: 1 \/ -1; grid-template-columns: subgrid;/);
    expect(css).toMatch(/@media \(max-width: 760px\) \{\s*\.cx-list \{ grid-template-columns: 36px minmax\(0, 1fr\); \}/);
    expect(css).not.toContain('.conn-card');
  });
  it('long values end in "…" with the full text on hover', () => {
    expect(page).toContain('<span className="cx-row__value" title={store.shop_domain}>{store.shop_domain}</span>');
    expect(css).toMatch(/\.cx-row__value \{[^}]*text-overflow: ellipsis; white-space: nowrap; \}/);
  });
});

describe('New build steps: names are never cut ("Permi… at start", owner 2026-12-10)', () => {
  const css = read('src/matchmark.css');
  const flow = read('src/factory/EasyFlow.tsx');
  it('puts the "Done for you" note under the step name, not beside it', () => {
    expect(flow).toMatch(/<span className="mm-step__text">\s*<span className="mm-step__label">\{label\}<\/span>\s*\{state === 'auto' && <span className="mm-step__auto" aria-hidden>Done for you<\/span>\}/);
    expect(flow).not.toContain('>at start<');
    expect(css).toMatch(/\.mm-step__text \{ display: flex; flex-direction: column/);
  });
  it('drops the number in a narrow part (beside the rail)', () => {
    expect(css).toMatch(/@media \(min-width: 901px\) \{\s*@container \(max-width: 130px\) \{ \.mm-steps \.mm-step__n \{ display: none; \} \}/);
  });
  it('keeps the phone layout: no size container there, and the current name wraps', () => {
    expect(css).toMatch(/\.mm-step \{ container-type: normal; \}/);
    expect(css).toMatch(/\.mm-step\.is-current \.mm-step__label \{ display: block; white-space: normal; \}/);
  });
  it('is one thin progress line, not four boxes ("full redesigned", owner 2026-12-10)', () => {
    expect(css).toContain(".mm-step.is-current button::before { background: linear-gradient(90deg, var(--mm-text) 0 50%, var(--mm-line) 50%); }");
    expect(css).toContain('padding: 12px 0 2px; border: 0; border-radius: 0; background: none;');
    expect(css).not.toContain('.mm-step + .mm-step::before');
  });
});

describe('Usage page Builds table fits its card ("cant even seeing fully", owner 2026-12-10)', () => {
  const page = read('src/hosted/UsagePage.tsx');
  const css = read('src/vivid.css');
  it('moves "Where the AI cost went" into a row that Details opens', () => {
    expect(page).toContain('aria-expanded={open}');
    expect(page).toMatch(/<tr className="u-detail">\s*<td colSpan=\{9\}>/);
    expect(page).not.toMatch(/<th>Where the AI cost went<\/th>/);
  });
  it('lets the name and customer columns shrink with "…" so Margin stays on the card', () => {
    expect(css).toMatch(/td\.u-cut \{ width: 24%; min-width: 110px; max-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; \}/);
    expect(page).toContain('<td className="font-semibold u-cut"><span title={build.name}>');
  });
  it('writes big amounts with thousands commas and makes CSV the same button as Refresh', () => {
    expect(page).toContain("toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })");
    expect(page).toMatch(/<Button size="sm" variant="outline" onClick=\{\(\) => \{ const link = document\.createElement\('a'\)/);
  });
});

describe('Usage page: the small tables get the full width, fix rounds have names (owner 2026-12-10)', () => {
  const page = read('src/hosted/UsagePage.tsx');
  it('stacks "By AI model" and "By customer" instead of putting them side by side', () => {
    expect(page).toMatch(/<div className="grid grid-cols-1 gap-5">\s*<Card>\s*<CardHeader>\s*<CardTitle className="flex items-center gap-2"><Cpu className="size-5" \/> By AI model/);
  });
  it('names "fix 2" as "Fix round 2"', () => {
    expect(page).toContain("purpose.replace(/^fix (\\d+)$/, 'Fix round $1')");
    expect(page).not.toContain('{PURPOSE[purpose] ?? purpose}');
  });
});

describe('Usage page: fix-step purposes read as words, not code names (owner 2026-12-10)', () => {
  it('names fix:all, fix:pattern, fix:pages and fix:shared', () => {
    const page = read('src/hosted/UsagePage.tsx');
    for (const key of ['fix:all', 'fix:pattern', 'fix:pages', 'fix:shared']) expect(page).toContain(`'${key}': 'Fix round, `);
  });
});

describe('Desktop side rail in the web look ("this side bar also old design", owner 2026-12-10)', () => {
  const app = read('src/App.tsx');
  const rail = read('src/DesktopRail.tsx');
  it('the desktop app uses the web rail (fold, tooltips, highlight) instead of the old Sidebar', () => {
    expect(app).toContain('<div className="glass-shell" data-layout="rail">');
    expect(app).toContain('<DesktopRail');
    expect(app).not.toMatch(/<Sidebar\b/);
    expect(rail).toContain("useRail(RAIL_KEY, [openPage])");
    expect(rail).toContain('className={`cs-rail${collapsed ? \' is-collapsed\' : \'\'}`}');
    expect(read('src/hosted/WorkspaceRail.tsx')).toContain('useRail(RAIL_KEY, [view, role])');
  });
  it('has the account with "Sign out of this computer", through the same step as the Help menu', () => {
    // 2026-12-15: the rail's initial opens the Profile page, which holds Sign out (the same bridge call).
    expect(read('src/App.tsx')).toContain("const signOut = account && desktopBridge?.signOut ? () => void desktopBridge?.signOut?.() : null;");
    expect(read('src/App.tsx')).toContain("{view === 'profile' && <ProfilePage account={account} onSignOut={signOut} />}");
    expect(rail).toContain("profile?.onSelect");
    expect(read('desktop/preload.ts')).toContain("signOut: (): Promise<void> => ipcRenderer.invoke('manasites:sign-out')");
    expect(read('desktop/main.ts')).toContain("ipcMain.handle('manasites:sign-out', (event) => { if (fromOurWindow(event) && account.required) void signOutHere(); });");
  });
  it('keeps the New build label ink on lime (a global button rule made it white)', () => {
    expect(read('src/hosted/clean.css')).toMatch(/\.cs-rail \.cs-rail__new \{[^}]*background: #d9f24a; color: #0c0c0d;/);
  });
});

describe('AI engine page: the "Cheap first, then escalate to" column is hidden until it exists (owner 2026-12-10)', () => {
  it('has no escalate column and no "Not available yet" cells', () => {
    const page = read('src/hosted/admin/AiEnginePage.tsx');
    expect(page).not.toContain('<th>Cheap first, then escalate to</th>');
    expect(page).not.toContain('<span className="adm-muted">Not available yet</span>');
  });
});

describe('"Is this your website?" redesign (navy scene and orange button became onyx/lime, owner 2026-12-10)', () => {
  const glass = read('src/glass.css');
  const scene = read('src/factory/BuildScene.tsx');
  const flow = read('src/factory/EasyFlow.tsx');
  it('takes the scene colours from the theme, with no navy and no floating dots', () => {
    expect(glass).toContain('background: var(--bs-ground); color: var(--bs-ink);');
    expect(glass).not.toContain('#0f1c3a');
    expect(glass).not.toContain(":root[data-app-theme='dark'] .bscene {");
    expect(scene).not.toContain('bscene__sky');
  });
  it('makes the game button a flat onyx pill with a lime icon (no orange glass)', () => {
    expect(glass).toMatch(/\.bscene \.bscene__play \{[^}]*background: var\(--bs-ink\)/);
    expect(glass).not.toContain('#f5a524');
    expect(glass).toContain('.bscene__play-icon { display: grid; place-items: center; width: 30px; height: 30px; border-radius: 50%; background: var(--bs-lime);');
  });
  it('folds the log under "Show details", and the log box is onyx in both themes', () => {
    expect(flow).toContain('{run && showLog && <ActivityFeed events={events} live={Boolean(busy)} />}');
    expect(glass).toContain('.afeed { overflow: hidden; border: 1px solid rgba(255, 255, 255, .09); border-radius: 14px; background: #121214;');
    expect(glass).not.toMatch(/^\.afeed[^{]*\{[^}]*rgba\(64, 85, 232/m);
  });
});

describe('New build wizard redesign (one column, one question per screen, owner 2026-12-10)', () => {
  const flow = read('src/factory/EasyFlow.tsx');
  const glass = read('src/glass.css');
  it('shows the choices as one column of rows', () => {
    expect(flow).not.toContain('setup-choice grid gap-3 sm:grid-cols-2');
    expect(read('src/factory/QaChoice.tsx')).not.toContain('grid gap-3 sm:grid-cols-2');
    expect(glass).toContain('position: relative; display: grid; grid-template-columns: 40px minmax(0, 1fr); column-gap: 14px;');
  });
  it('keeps "I own this website" next to Start (the review screen)', () => {
    expect(read('src/factory/NewJobWizard.tsx')).toContain("I own this website, or have the owner's permission");
  });
});

