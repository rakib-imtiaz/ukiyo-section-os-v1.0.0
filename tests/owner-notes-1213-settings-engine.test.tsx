// Owner's notes of 2026-12-13 (night): "Settings (Speed / Quality / Advanced) is overwhelming" and "AI engine
// window jumps when you switch tabs". Settings: a topic list on the left, one topic at a time, 1–3 main
// choices per topic with the exact values under a closed "Fine-tune", the three match weights as one bar,
// "Reset this section", no store-bot model. The AI engine: its own page (no pop-up) with a status card and
// the sections Engine · Sign-in & keys · Models · Budget (Manasites Engine only) · Usage.
// Server render and source checks, no browser.
import { createElement, type ReactElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
  LIMIT_PRESETS, QUALITY_PRESETS, SETTINGS_DEFAULTS, SETTINGS_TOPICS, SPEED_PRESETS, STORAGE_PRESETS, SettingsView, TOPIC_FIELDS, presetOf, type TopicId,
} from '../src/factory/SettingsPanel';
import { WeightBar, weightPercents } from '../src/settings/SettingsLayout';
import { HOSTED_SETTINGS_TOPICS } from '../src/hosted/SettingsPage';
import { ENGINE_SECTIONS, EnginePageView, type EngineViewProps } from '../src/engine/EnginePage';
import { EngineRailItem } from '../src/engine/EngineRailItem';
import { engineSummary, type EngineState, type EnginesResponse, type Totals } from '../src/engine/engineData';
import { UsageBody, modelName, niceScale, usageView, type SessionEntry } from '../src/engine/UsageSection';
import type { FactorySettings, SettingsResponse } from '../src/factory/types';

const read = (file: string) => readFileSync(file, 'utf8');
const html = (element: ReactElement) => renderToStaticMarkup(element).replace(/<!-- -->/g, '');
const noop = () => {};
const withoutComments = (source: string) => source.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '').replace(/\{\/\*[\s\S]*?\*\/\}/g, '');

// ── Settings ──────────────────────────────────────────────────────────────────────────────────────
const settings = { ...SETTINGS_DEFAULTS, buildEngine: 'claude-code', engineBudgetUsd: 25, collectorModel: 'opus', pageConcurrency: 2 } as unknown as FactorySettings;
const response: SettingsResponse = { settings, locked: {}, paths: { workspaceRoot: 'C:\\Users\\owner\\Manasites Builds', claudePath: 'claude', playwrightRoot: 'C:\\pw' } } as unknown as SettingsResponse;
const view = (topic: TopicId, draft: FactorySettings = settings) => html(createElement(SettingsView, {
  response, draft, change: noop, topic, onTopic: noop, jobs: [], general: createElement('p', null, 'GENERAL-SLOT'), look: { dark: false, onChange: noop }, onDanger: noop,
}));

describe('Settings: a topic list on the left, one topic at a time', () => {
  it('has the agreed topics, General first, each with its own icon', () => {
    expect(SETTINGS_TOPICS.map((topic) => topic.id)).toEqual(['general', 'speed', 'quality', 'limits', 'privacy', 'system', 'danger']);
    expect(SETTINGS_TOPICS.map((topic) => topic.label)).toEqual(['General', 'AI & speed', 'Quality', 'Time limits', 'Privacy & storage', 'System', 'Danger zone']);
    const icons = SETTINGS_TOPICS.map((topic) => html(topic.icon as ReactElement));
    expect(new Set(icons).size).toBe(icons.length);
  });
  it('renders the list with the open topic marked, and only that topic', () => {
    for (const topic of SETTINGS_TOPICS) {
      const markup = view(topic.id);
      expect(markup).toContain('<nav class="st-nav" aria-label="Settings topics">');
      expect(markup.match(/data-topic="/g)).toHaveLength(SETTINGS_TOPICS.length);
      expect(markup.match(/aria-current="true"/g)).toHaveLength(1);
      expect(markup).toContain(`data-topic="${topic.id}" class="st-nav__item${topic.danger ? ' is-danger' : ''}" aria-current="true"`);
      expect(markup.match(/<header class="st-head/g)).toHaveLength(1);
      expect(markup).toContain(`<h3>${topic.label.replace('&', '&amp;')}</h3>`);
    }
  });
  it('the old tabs are gone', () => {
    const source = read('src/factory/SettingsPanel.tsx');
    expect(source).not.toContain('<Tabs');
    expect(source).not.toMatch(/'building'|'quality' \| 'advanced'|TAB_KEY/);
  });
  it('General holds the look, animations and "This computer"', () => {
    const markup = view('general');
    expect(markup).toContain('Look');
    expect(markup).toContain('White');
    expect(markup).toContain('Dark');
    expect(markup).toContain('aria-label="Show animations"');
    expect(markup).toContain('GENERAL-SLOT');
  });
});

describe('Settings: main choices first, exact values under a closed Fine-tune', () => {
  it('the recommended values match a named choice in every topic that has choices', () => {
    expect(presetOf(settings, SPEED_PRESETS)).toBe('balanced');
    expect(presetOf(settings, QUALITY_PRESETS)).toBe('standard');
    expect(presetOf(settings, LIMIT_PRESETS)).toBe('standard');
    expect(presetOf(settings, STORAGE_PRESETS)).toBe('standard');
    expect(QUALITY_PRESETS.map((preset) => preset.label)).toEqual(['Standard', 'Strict', 'Quick']);
    expect(QUALITY_PRESETS.find((preset) => preset.id === 'standard')?.values.defaultScoreThreshold).toBe(0.92);
  });
  it('each choice topic shows 1–3 choices and a closed Fine-tune with no sliders on screen', () => {
    for (const topic of ['speed', 'quality', 'limits', 'privacy'] as const) {
      const markup = view(topic);
      const choices = markup.match(/class="st-preset"/g)?.length ?? 0;
      expect(choices).toBeGreaterThanOrEqual(1);
      expect(markup.match(/role="radiogroup"/g)).toHaveLength(1);
      expect(markup).toContain('class="st-fine__toggle" aria-expanded="false"');
      expect(markup).not.toContain('st-fine__body');
      expect(markup).not.toContain('st-weights');
    }
    expect(view('quality').match(/class="st-preset"/g)).toHaveLength(3);
  });
  it('a hand-set value shows "Custom" instead of a choice', () => {
    const custom = { ...settings, concurrency: 4 } as FactorySettings;
    expect(presetOf(custom, SPEED_PRESETS)).toBeNull();
    const markup = view('speed', custom);
    expect(markup).toContain('<span class="st-custom">Custom</span>');
    expect(markup).not.toContain('role="radio" aria-checked="true"');
  });
  it('every plain option row has one line of help', () => {
    for (const topic of ['speed', 'quality', 'privacy'] as const) {
      const rows = view(topic).split('<div class="st-row"').slice(1);
      expect(rows.length).toBeGreaterThan(0);
      for (const row of rows) expect(row.slice(0, 1600)).toContain('class="st-row__help"');
    }
  });
  it('"Reset this section" is there for topics with settings, and is off at the defaults', () => {
    for (const topic of SETTINGS_TOPICS) {
      const markup = view(topic.id);
      if (TOPIC_FIELDS[topic.id].length) expect(markup).toMatch(/class="st-btn st-reset" disabled="" title="Already on the defaults">[\s\S]*?Reset this section/);
      else expect(markup).not.toContain('Reset this section');
    }
    expect(view('speed', { ...settings, concurrency: 4 } as FactorySettings)).toMatch(/class="st-btn st-reset">[\s\S]*?Reset this section/);
  });
});

describe('the three match weights: one bar that adds up to 100%', () => {
  it('rounds to steps of 5 that always add up to 100', () => {
    for (const values of [[0.5, 0.3, 0.2], [0.34, 0.33, 0.33], [1, 1, 1], [0.7, 0.2, 0.1], [0, 0, 0], [0.01, 0.98, 0.01]]) {
      const parts = weightPercents(values);
      expect(parts.reduce((sum, value) => sum + value, 0)).toBe(100);
      for (const part of parts) expect(part % 5).toBe(0);
    }
    expect(weightPercents([0.5, 0.3, 0.2])).toEqual([50, 30, 20]);
  });
  it('renders one bar with two handles and a named legend', () => {
    const markup = html(createElement(WeightBar, { label: 'What the match score looks at', onChange: noop, parts: [{ key: 'presence', label: 'Every section is there', value: 0.5 }, { key: 'text', label: 'Same words', value: 0.3 }, { key: 'interaction', label: 'Buttons and menus work', value: 0.2 }] }));
    expect(markup.match(/class="st-weights__bar"/g)).toHaveLength(1);
    expect(markup.match(/role="slider"/g)).toHaveLength(2);
    expect(markup).toContain('<span>Every section is there</span><b>50%</b>');
    expect(markup).toContain('<span>Same words</span><b>30%</b>');
    expect(markup).toContain('<span>Buttons and menus work</span><b>20%</b>');
  });
  it('sits inside Quality’s Fine-tune, not as three sliders', () => {
    const source = read('src/factory/SettingsPanel.tsx');
    expect(source).toMatch(/<FineTune summary=\{`\$\{Math\.round\(draft\.defaultScoreThreshold \* 100\)\}%[\s\S]*?<WeightBar[\s\S]*?<\/FineTune>/);
    expect(source).not.toMatch(/scoreWeights: \{ \.\.\.draft\.scoreWeights, (presence|text|interaction): value/);
  });
});

describe('moved out of Settings, and the store bot’s leftover is gone', () => {
  it('no "Store setup (AI helper)" or collectorModel control anywhere in Settings', () => {
    const source = withoutComments(read('src/factory/SettingsPanel.tsx'));
    expect(source).not.toContain('Store setup');
    expect(source).not.toContain('collectorModel');
    for (const topic of SETTINGS_TOPICS) expect(view(topic.id)).not.toMatch(/Store setup|AI helper/);
  });
  it('"Which AI does the work", the build engine and "Budget per build" live on the AI engine page', () => {
    const source = withoutComments(read('src/factory/SettingsPanel.tsx'));
    expect(source).not.toMatch(/Which AI does the work|Budget per build|engineBudgetUsd|buildEngine: /);
    const page = read('src/engine/EnginePage.tsx');
    expect(page).toContain('label="Which AI does the work"');
    expect(page).toContain('label="Budget per build"');
    expect(page).toContain("onEngine={(id) => void save('engine', { buildEngine: id }");
  });
  it('AI & speed links to the AI engine page instead', () => {
    expect(view('speed')).toContain('Open AI engine');
    expect(read('src/factory/SettingsPanel.tsx')).toContain("window.location.hash = 'engine';");
  });
});

describe('web Settings: the same layout, Credits and General', () => {
  it('uses the shared topic list with Credits first and General (look and animations)', () => {
    expect(HOSTED_SETTINGS_TOPICS.map((topic) => topic.id)).toEqual(['credits', 'general']);
    const source = read('src/hosted/SettingsPage.tsx');
    expect(source).toContain('<SettingsLayout topics={HOSTED_SETTINGS_TOPICS}');
    expect(source).toContain('<LookRow look={look} />');
    expect(source).toContain('<AnimationsRow />');
    expect(read('src/hosted/HostedApp.tsx')).toContain('<HostedSettingsPage onChanged={() => void load()} look={{ dark, onChange:');
  });
  it('shows no keys, engines or AI prices', () => {
    const source = withoutComments(read('src/hosted/SettingsPage.tsx'));
    expect(source).not.toMatch(/\bClaude\b|API key|Opus|Sonnet|Haiku|markup|EnginePage|KeyRow/);
  });
});

// ── The AI engine page ────────────────────────────────────────────────────────────────────────────
const zero: Totals = { sessions: 0, tokens: 0, inputTokens: 0, outputTokens: 0, cacheReadTokens: 0, cacheWriteTokens: 0, costUsd: 0, estUsd: 0, minutes: 0, turns: 0 };
const engines = (over: Partial<EnginesResponse> = {}, connected = true): EnginesResponse => ({
  active: 'claude',
  engines: [{ id: 'claude', name: 'Claude Code', maker: 'Anthropic', available: true, connected, account: connected ? 'owner@manasites.test' : null, plan: connected ? 'Max' : null }],
  accounts: [], keys: [],
  usage: { today: zero, week: zero, days: [], builds: [], lastLimit: null, trackedSince: null },
  ...over,
});
const state = (data: EnginesResponse | null, buildEngine = 'claude-code', extra: Partial<EngineState> = {}): EngineState => ({ data, failed: false, building: false, buildEngine, ...extra });
const page = (props: Partial<EngineViewProps> & { state: EngineState }) => html(createElement(EnginePageView, {
  settings: { ...settings, buildEngine: props.state.buildEngine ?? 'claude-code' } as FactorySettings, locked: {}, section: 'engine', onSection: noop, onEngine: noop, onModel: noop, onBudget: noop, onMain: noop,
  usage: createElement('p', null, 'USAGE-SLOT'), ...props,
}));

describe('the AI engine is a page, not a pop-up', () => {
  it('the old pop-up files are gone and nothing opens a pop-up for it', () => {
    expect(existsSync('src/EngineCard.tsx')).toBe(false);
    expect(existsSync('src/UsageDetails.tsx')).toBe(false);
    for (const file of readdirSync('src/engine')) {
      const source = read(`src/engine/${file}`);
      expect(source).not.toMatch(/createPortal|role="dialog"|aria-modal/);
    }
    const app = read('src/App.tsx');
    expect(app).not.toContain('manasites:open-engines');
    expect(app).toContain("{view === 'engine' && <EnginePage section={window.location.hash.split('/')[1] ?? null} />}");
    expect(app).toContain("more={[stores, entry('engine', 'AI engine', Cpu), preferences, ...(account ? [entry('profile', 'Profile', UserRound)] : []), ...devEntries]}");
    expect(app).toContain('engine={engineEntry}');
    // The rail itself is unchanged apart from the item (the other agent's work stays).
    expect(app).toContain("{ label: 'Settings', entries: ['engine', preferences] },");
  });
  it('the rail item opens the page and is marked while the page is open', () => {
    const rail = read('src/DesktopRail.tsx');
    expect(rail).toContain('<EngineRailItem key="engine" tip={tip(\'AI engine\')} active={engine?.active} onSelect={engine?.onSelect} />');
    expect(rail).not.toContain('EngineCard');
    const on = html(createElement(EngineRailItem, { active: true, onSelect: noop }));
    expect(on).toContain('class="cs-rail__item cs-rail__eng" aria-current="page"');
    expect(on).toContain('<span>AI engine</span>');
    expect(html(createElement(EngineRailItem, { active: false }))).not.toContain('aria-current');
  });
  it('#engine/<section> keeps its part in the address, and the budget link goes there', () => {
    expect(read('src/App.tsx')).toContain("if (view === 'engine' && window.location.hash.startsWith('#engine/')) return;");
    expect(read('src/factory/CostMeter.tsx')).toContain("'#engine/budget'");
  });
});

describe('AI engine page: status card and sections', () => {
  it('Claude Code, signed in: the card says so, with one main button', () => {
    const markup = page({ state: state(engines()) });
    expect(markup).toContain('Engine in use');
    expect(markup).toContain('<span>Claude Code</span>');
    expect(markup).toContain('Connected');
    expect(markup).toContain('Signed in as owner@manasites.test · Max plan');
    expect(markup.match(/ae-card__btn/g)).toHaveLength(1);
    expect(markup).toContain('See usage');
  });
  it('the sections in order; Budget only with Manasites Engine', () => {
    const claude = page({ state: state(engines()) });
    const ids = [...claude.matchAll(/data-section="([a-z]+)"/g)].map((match) => match[1]);
    expect(ids).toEqual(['engine', 'keys', 'models', 'usage']);
    expect(claude).toContain('USAGE-SLOT');
    expect(claude).not.toContain('id="ae-budget"');
    const manasites = page({ state: state(engines(), 'manasites') });
    expect([...manasites.matchAll(/data-section="([a-z]+)"/g)].map((match) => match[1])).toEqual(['engine', 'keys', 'models', 'budget', 'usage']);
    expect(ENGINE_SECTIONS.map((section) => section.label)).toEqual(['Engine', 'Sign-in & keys', 'Models', 'Budget', 'Usage']);
  });
  it('the section list marks the current section', () => {
    const markup = page({ state: state(engines()), section: 'models' });
    expect(markup).toContain('<nav class="ae-toc" aria-label="AI engine sections">');
    expect(markup).toMatch(/href="#engine\/models" aria-current="true"/);
    expect(markup.match(/aria-current="true"/g)).toHaveLength(1);
  });
  it('empty states: not signed in, no key, no data yet', () => {
    const off = page({ state: state(engines({}, false)) });
    expect(off).toContain('Not connected');
    expect(off).toContain('Not signed in yet.');
    expect(off).toMatch(/class="st-btn st-btn--main ae-card__btn"[^>]*>Sign in</);
    const noKey = page({ state: state(engines({}, false), 'manasites') });
    expect(noKey).toContain('No API key yet. Add one under Sign-in &amp; keys.');
    expect(noKey).toContain('Add API key');
    const loading = page({ state: state(null) });
    expect(loading).toContain('Checking…');
    const failed = page({ state: state(null, 'claude-code', { failed: true }) });
    expect(failed).toContain('Status unknown');
    expect(failed).toContain('Try again');
  });
  it('a recent usage limit pauses the card until something runs again', () => {
    const now = Date.now();
    const limited = engines({ usage: { today: zero, week: zero, days: [], builds: [], lastLimit: { at: now - 3_600_000, reset: '5pm' }, trackedSince: now - 9e8 } });
    expect(engineSummary(state(limited), now).word).toBe('Paused: limit reached');
    expect(engineSummary(state(limited, 'claude-code', { building: true }), now).word).toBe('Connected');
  });
});

describe('AI engine page: Usage', () => {
  const day = 86_400_000;
  const now = new Date(2026, 11, 13, 15, 0, 0).getTime();
  const entry = (at: number, tokens: number, extra: Partial<SessionEntry> = {}): SessionEntry => ({
    type: 'session', at, inputTokens: tokens, outputTokens: 0, cacheReadTokens: 0, cacheWriteTokens: 0, costUsd: tokens / 1e6, durationMs: 600_000, jobId: 'a', jobName: 'Golden Crumb Bakery', sessionId: `s-${at}`, ...extra,
  });
  it('counts a session saved in parts once, and per day', () => {
    const entries = [entry(now - day, 1000, { sessionId: 'x' }), entry(now - day + 1000, 500, { sessionId: 'x', durationMs: 900_000 }), entry(now, 2000), entry(now - 40 * day, 99)];
    const result = usageView(entries, 7, now);
    expect(result.days).toHaveLength(7);
    expect(result.totals.sessions).toBe(2);
    expect(result.totals.tokens).toBe(3500);
    expect(result.days[5].tokens).toBe(1500);
    expect(result.days[5].minutes).toBe(15);
    expect(result.days[6].tokens).toBe(2000);
    expect(usageView(entries, 30, now).days).toHaveLength(30);
  });
  it('the chart: one column per day, a readable scale, a table for screen readers', () => {
    const entries = Array.from({ length: 7 }, (_, index) => entry(now - index * day, (index + 1) * 300_000));
    const markup = html(createElement(UsageBody, { entries, usage: engines().usage, now }));
    expect(markup.match(/class="ae-chart__col[ "]/g)).toHaveLength(7);
    expect(markup).toMatch(/aria-label="[A-Z][a-z]{2}, [A-Z][a-z]{2} \d+: [\d.]+[kM]? tokens"/);
    expect(markup).toContain('<table class="ae-sr">');
    expect(markup).toContain('href="/api/factory/engines/usage.csv"');
    expect(niceScale(2_140_000)).toEqual({ top: 3_000_000, ticks: [1_000_000, 2_000_000, 3_000_000] });
    expect(niceScale(0)).toEqual({ top: 1, ticks: [] });
  });
  it('a clean empty state', () => {
    const markup = html(createElement(UsageBody, { entries: [], usage: engines().usage, now }));
    expect(markup).toContain('No usage yet');
    expect(markup).not.toContain('ae-chart__cols');
  });
  it('model names without the provider’s name', () => {
    expect(modelName('claude-opus-5-5')).toBe('opus 5.5');
    expect(modelName('claude-haiku-5-5-20260101')).toBe('haiku 5.5');
  });
});

describe('wording: "AI engine", never "Claude", except the provider rows', () => {
  const allowed = (text: string) => text.replace(/Claude Code/g, '');
  it('the page shows no "Claude" outside the engine name (no provider rows rendered here)', () => {
    const now = Date.now();
    const usage = { today: zero, week: zero, days: [], builds: [], lastLimit: { at: now - 3_600_000, reset: '5pm' }, trackedSince: now };
    const markup = page({ state: state(engines({ usage })), usage: createElement(UsageBody, { entries: [{ type: 'session', at: now, inputTokens: 10, outputTokens: 0, cacheReadTokens: 0, cacheWriteTokens: 0, jobName: 'Bakery', models: { 'claude-opus-5-5': { input: 10, output: 0, cacheRead: 0, cacheWrite: 0, estUsd: 0.01 } } }], usage, now }) });
    expect(allowed(markup)).not.toMatch(/Claude/);
    expect(markup).toContain('Your plan’s full allowance is in your AI engine account.');
    expect(markup).toContain('The AI engine said it resets 5pm');
    for (const topic of SETTINGS_TOPICS) expect(allowed(view(topic.id))).not.toMatch(/Claude/);
  });
  it('the source names a provider only as a name', () => {
    for (const file of ['src/engine/EnginePage.tsx', 'src/engine/UsageSection.tsx', 'src/engine/EngineRailItem.tsx', 'src/engine/engineData.ts', 'src/settings/SettingsLayout.tsx', 'src/factory/SettingsPanel.tsx']) {
      expect(allowed(withoutComments(read(file))), file).not.toMatch(/\bClaude\b/);
    }
  });
});
