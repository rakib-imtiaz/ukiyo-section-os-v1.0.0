// The build panel's layout (src/factory/JobDetail.tsx), owner 2026-12-08: "the borders are not clear",
// the cost box and the match box took two rows above the tabs, the tabs jumped the panel on every
// click, and the chat's message box sat below the screen. Source checks: the panel needs the live API
// to render, so these pin the structure and the styles that carry the fix.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const read = (path: string) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');
const panel = read('src/factory/JobDetail.tsx');
const panelCss = read('src/factory/build-panel.css');
const clean = read('src/hosted/clean.css');

describe('build panel layout', () => {
  it('puts the credits and the match check in one bar under the header', () => {
    const bar = panel.slice(panel.indexOf('<div className="jd-bar">'), panel.indexOf('</div>', panel.indexOf('jd-bar__now')));
    expect(bar).toContain('<CostMeter');
    expect(bar).toContain('<CheckPanel');
    expect(bar).toContain('Building now');
    // The bar comes before the tabs; the progress card only renders inside Overview.
    expect(panel.indexOf('<div className="jd-bar">')).toBeLessThan(panel.indexOf('<Tabs className="job-tabs'));
    expect(panel).not.toMatch(/\{progressOnTop && progressCard\}/);
    // bodyTab: the tab shown, or under the Live code workspace the tab before it (chat v2, plan 5.9).
    expect(panel).toContain("{bodyTab === 'timeline' && progressOnTop && progressCard}");
    expect(panelCss).toMatch(/\.jd-bar \{[^}]*border: 1px solid/);
    expect(panelCss).toMatch(/\.mm-jd \.jd-bar > \* \+ \* \{ border-left: 1px solid/);
  });

  it('keeps the tab bar in place when a tab is clicked', () => {
    expect(panel).toMatch(/const switchTab = \(id: PanelTab\) => \{[\s\S]*?scrollAfterSwitch\.current = [\s\S]*?setTab\(id\);/);
    expect(panel).toMatch(/useLayoutEffect\(\(\) => \{[\s\S]*?scrollAfterSwitch\.current[\s\S]*?scroller\.scrollTop = target;[\s\S]*?\}, \[shownTab\]\);/);
    expect(clean).toMatch(/\.mm-jd > \.job-tabs \{ position: sticky; top: -24px;/);
    // The box is h-full, so only its scrollHeight holds the content height (offsetHeight did nothing).
    expect(panel).toContain('box.style.minHeight = `${box.scrollHeight}px`');
  });

  it('draws clearer lines in the panel and one ink line under the open tab', () => {
    expect(clean).toMatch(/:root\[data-ui='clean'\] \.mm-jd \{ --border: #d6d6d1; --mm-line: #d6d6d1;/);
    expect(clean).toMatch(/\[role='tablist'\] > span\[aria-hidden\] \{[^}]*background: var\(--mm-text\);/);
  });

  it('fits the chat on screen: Live code is a full-window workspace (2026-12-16)', () => {
    // The workspace covers the whole window, so the message box is always on screen.
    expect(read('src/factory/build-chat.css')).toMatch(/\.cw \{[^}]*position: fixed; inset: 0;/);
    expect(read('src/factory/build-chat.css')).toMatch(/\.cw-chat \{ display: flex; flex-direction: column;/);
    expect(panel).toContain("{shownTab === 'code' && (");
    expect(panel).toContain('<BuildChat');
  });
});

describe('side rail colour', () => {
  it('keeps the pop-ups from the black rail white, shows the whole e-mail, and has clear lines', () => {
    expect(clean).toMatch(/\.cs-rail :is\(\.hosted-credits-pop, \.cl-menu\) \{\s*--mm-bg: #ffffff;[^}]*--mm-text: #0c0c0d;/);
    expect(clean).toContain('--mm-line: #3a3a41; --mm-line-strong: #4d4d55;');
  });
  it("shows the folded logo in the rail's text colour (not .mm-mark's ink, which loads later)", () => {
    expect(clean).toMatch(/\n\.cs-rail \.cs-rail__mark \{ position: absolute;[^}]*color: var\(--mm-text\);/);
  });
  it('is black on the white theme, with the dark tokens inside it', () => {
    expect(clean).toMatch(/:root\[data-ui='clean'\]:not\(\[data-app-theme='dark'\]\) \.cs-rail \{\s*--cs-side: #0c0c0d;\s*--mm-text: #f3f3f1;/);
  });
});

describe('desktop look (vivid.css section 9)', () => {
  const vivid = read('src/vivid.css');
  it('brings the panel lines, the sticky tabs and the ink tab line to the desktop, not to the web', () => {
    expect(vivid).toContain(":root:not([data-ui='clean']) .mm-jd { --border: var(--mm-line-strong); --mm-line: var(--mm-line-strong); }");
    expect(vivid).toMatch(/:root:not\(\[data-ui='clean'\]\) \.mm-jd > \.job-tabs \{ position: sticky; top: -24px;[^}]*background: var\(--mm-bg\); \}/);
    expect(vivid).toMatch(/:root:not\(\[data-ui='clean'\]\) \.glass-main \[role='tablist'\] > span\[aria-hidden\] \{[^}]*background: var\(--mm-text\); \}/);
  });
  it('makes the desktop side rail black on the light theme, with the dark tokens inside it', () => {
    expect(vivid).toMatch(/:root:not\(\[data-ui='clean'\]\):not\(\[data-app-theme='dark'\]\) \.mm-side \{\s*--mm-bg: #0C0C0D;[^}]*--mm-text: var\(--mm-porcelain\);[^}]*--v-glass: #0C0C0D;/);
  });
});

