// The AI engine page (desktop app; owner 2026-12-13: "no pop-up at all … make a separate page for this AI
// engine with slick UI and professional design"). The rail's "AI engine" item opens it (#engine; a section:
// #engine/keys, #engine/budget …).
//   Top: the engine in use as one status card (name, Connected / Not connected, the account or key in use,
//   one main button).
//   Then one page of sections, with a small section list that never moves (sticky; a row of chips on
//   narrow screens): Engine · Sign-in & keys · Models · Budget (Manasites Engine only) · Usage.
// Moved here: the old pop-up (EngineCard.tsx) and, from Settings, "Build engine", "Which AI does the work"
// and "Budget per build". The UI says "AI engine"; a provider's name shows only as a name (the "Claude
// Code" engine, the sign-in and key rows). Styles: engine.css (prefix ae-) + settings/settings.css.
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { BrainCircuit, ChartColumn, CircleDollarSign, Cpu, KeyRound, LoaderCircle } from 'lucide-react';
import { api } from '../factory/api';
import { Slider, ToastProvider, useToast } from '../factory/ui';
import { isManasitesEngine, type BotModel, type FactorySettings } from '../factory/types';
import { FineTune, Presets, scrollBehavior, useStickyTop } from '../settings/SettingsLayout';
import { engineSummary, post, reloadEngines, setBuildEngine, useEngines, type EngineState, type KeyProvider } from './engineData';
import { AccountRow, EngineLogo, KeyRow } from './providers';
import { UsageSection } from './UsageSection';
import './engine.css';

export type SectionId = 'engine' | 'keys' | 'models' | 'budget' | 'usage';
export const ENGINE_SECTIONS: Array<{ id: SectionId; label: string; icon: ReactNode }> = [
  { id: 'engine', label: 'Engine', icon: <Cpu /> },
  { id: 'keys', label: 'Sign-in & keys', icon: <KeyRound /> },
  { id: 'models', label: 'Models', icon: <BrainCircuit /> },
  { id: 'budget', label: 'Budget', icon: <CircleDollarSign /> },
  { id: 'usage', label: 'Usage', icon: <ChartColumn /> },
];
export const isSection = (value: string | null | undefined): value is SectionId => ENGINE_SECTIONS.some((section) => section.id === value);

export const MODEL_OPTIONS: Array<{ id: BotModel; label: string; detail: string; tag?: string }> = [
  { id: 'opus', label: 'Best quality', tag: 'Default', detail: 'Opus. Slower, but makes the fewest mistakes.' },
  { id: 'sonnet', label: 'Balanced', detail: 'Sonnet. About 2–3× faster.' },
  { id: 'haiku', label: 'Fastest', detail: 'Haiku. Quickest, and the least careful.' },
];
export const ENGINE_OPTIONS = [
  { id: 'claude-code', label: 'Claude Code', tag: 'Default', detail: 'Runs on your own AI plan. You sign in with your account.' },
  { id: 'manasites', label: 'Manasites Engine', detail: 'Pay per use with an API key, with a cap per build.' },
] as const;
const BUDGETS = [10, 25, 50];

function SectionHead({ title, intro }: { title: string; intro: string }) {
  return <header className="ae-sec__head"><h3>{title}</h3><p>{intro}</p></header>;
}

export interface EngineViewProps {
  state: EngineState;
  settings: FactorySettings | null;
  locked: Record<string, boolean>;
  section: SectionId;
  onSection: (id: SectionId) => void;
  onEngine: (id: 'claude-code' | 'manasites') => void;
  onModel: (id: BotModel) => void;
  onBudget: (usd: number) => void;
  onMain: () => void;
  mainBusy?: boolean;
  /** Ask the key row of this provider to open its form (the status card's "Add API key"). */
  openKey?: { provider: KeyProvider; n: number } | null;
  usage: ReactNode;
  saving?: string | null;
}

/** Everything on screen, from plain data (the server render tests use this). */
export function EnginePageView({ state, settings, locked, section, onSection, onEngine, onModel, onBudget, onMain, mainBusy, openKey, usage, saving }: EngineViewProps) {
  const summary = engineSummary(state);
  const data = state.data;
  const manasites = isManasitesEngine(settings?.buildEngine ?? state.buildEngine);
  const sections = ENGINE_SECTIONS.filter((entry) => entry.id !== 'budget' || manasites);
  const [budget, setBudget] = useState<number | null>(null);
  const savedBudget = settings?.engineBudgetUsd ?? 25;
  const shownBudget = budget ?? savedBudget;
  const main = summary.tone === 'unknown'
    ? (state.failed ? 'Try again' : null)
    : summary.tone === 'off' ? (summary.manasites ? 'Add API key' : 'Sign in') : 'See usage';
  const otherAccounts = data?.accounts.filter((account) => account.provider !== 'claude') ?? [];
  const otherKeys = data?.keys.filter((key) => key.provider !== 'anthropic') ?? [];
  const soon = data?.engines.filter((engine) => engine.id !== data.active) ?? [];

  return (
    <>
      <div className="glass-heading"><div><h2>AI engine</h2><p>Which AI builds your themes, how it signs in, and what it has used.</p></div></div>

      <section className={`ae-card is-${summary.tone}`} aria-label="Engine in use">
        <span className="ae-card__icon" aria-hidden><Cpu /><i /></span>
        <div className="ae-card__main">
          <p className="ae-kicker">Engine in use</p>
          <h3><span>{summary.name}</span><span className={`ae-status is-${summary.tone === 'paused' ? 'warn' : summary.tone === 'unknown' ? 'idle' : summary.tone}`}><i aria-hidden />{summary.word}</span></h3>
          {summary.detail && <p className="ae-card__detail" title={summary.detail}>{summary.detail}</p>}
        </div>
        {main && <button type="button" className={`st-btn${summary.tone === 'off' || state.failed ? ' st-btn--main' : ''} ae-card__btn`} onClick={onMain} disabled={mainBusy}>{mainBusy ? <LoaderCircle className="spin" /> : null}{main}</button>}
      </section>

      <div className="ae-body">
        <nav className="ae-toc" aria-label="AI engine sections">
          <ul>
            {sections.map((entry) => (
              <li key={entry.id}>
                <a href={`#engine/${entry.id}`} aria-current={section === entry.id ? 'true' : undefined} onClick={(event) => { event.preventDefault(); onSection(entry.id); }}>
                  <span aria-hidden>{entry.icon}</span>{entry.label}
                </a>
              </li>
            ))}
          </ul>
        </nav>

        <div className="ae-secs">
          <section className="ae-sec" id="ae-engine" data-section="engine">
            <SectionHead title="Engine" intro="What runs your builds." />
            <Presets label="Which engine runs your builds" value={manasites ? 'manasites' : 'claude-code'} disabled={!settings || locked.buildEngine || saving === 'engine'}
              onChange={(id) => onEngine(id)} options={ENGINE_OPTIONS.map((option) => ({ ...option }))}
              note={locked.buildEngine ? 'Locked: set by MANASITES_BUILD_ENGINE.' : undefined} />
            {soon.length > 0 && (
              <FineTune label="Other AI providers" summary={soon.every((engine) => !engine.available) ? 'Coming soon' : undefined}>
                <ul className="ae-soon">
                  {soon.map((engine) => (
                    <li key={engine.id}><EngineLogo id={engine.id} /><span><b>{engine.name}</b><small>{engine.maker}</small></span><em>{engine.available ? 'Ready' : engine.note ?? 'Coming soon'}</em></li>
                  ))}
                </ul>
              </FineTune>
            )}
          </section>

          <section className="ae-sec" id="ae-keys" data-section="keys">
            <SectionHead title="Sign-in & keys" intro={manasites ? 'Manasites Engine uses your Anthropic API key. It is checked with the provider, then saved encrypted on this computer.' : 'Claude Code signs in with your own account. Manasites never sees your password.'} />
            {!data ? <p className="ae-note">{state.failed ? 'Could not reach Manasites. Try again in a moment.' : 'Checking…'}</p> : (<>
              <div className="ae-provs" aria-label="Sign-ins">
                {data.accounts.filter((account) => account.provider === 'claude').map((account) => <AccountRow key={account.provider} status={account} onChange={() => void reloadEngines()} />)}
                {data.keys.filter((key) => key.provider === 'anthropic').map((key) => <KeyRow key={key.provider} status={key} onChange={() => void reloadEngines()} open={openKey?.provider === key.provider ? openKey.n : 0} />)}
              </div>
              <p className="ae-note">Manasites only notices when a provider’s own app is signed in on this computer, and uses that sign-in when you say so. Keys are never shown again in full.</p>
              {(otherAccounts.length > 0 || otherKeys.length > 0) && (
                <FineTune label="Other providers" summary={`${otherKeys.filter((key) => key.hasKey).length + otherAccounts.filter((account) => account.linked).length} connected`}>
                  <div className="ae-provs">
                    {otherAccounts.map((account) => <AccountRow key={account.provider} status={account} onChange={() => void reloadEngines()} />)}
                    {otherKeys.map((key) => <KeyRow key={key.provider} status={key} onChange={() => void reloadEngines()} open={openKey?.provider === key.provider ? openKey.n : 0} />)}
                  </div>
                </FineTune>
              )}
            </>)}
          </section>

          <section className="ae-sec" id="ae-models" data-section="models">
            <SectionHead title="Models" intro="Which model builds your theme and fixes what doesn’t match." />
            <Presets label="Which AI does the work" value={settings?.cloneModel ?? null} disabled={!settings || saving === 'model'} onChange={onModel}
              options={MODEL_OPTIONS} help="Applies to the next step of every build." />
          </section>

          {manasites && (
            <section className="ae-sec" id="ae-budget" data-section="budget">
              <SectionHead title="Budget" intro="The most one build may spend on the AI engine, across all its sessions." />
              <Presets label="Budget per build" value={BUDGETS.includes(savedBudget) ? (String(savedBudget) as `${number}`) : null} disabled={!settings || locked.engineBudgetUsd || saving === 'budget'}
                onChange={(id) => { setBudget(null); onBudget(Number(id)); }}
                help="When a build reaches it, the build stops and nothing is lost. Raise it, then press Resume."
                options={BUDGETS.map((usd) => ({ id: String(usd) as `${number}`, label: `$${usd}`, detail: usd === 10 ? 'Small sites.' : usd === 25 ? 'Most sites.' : 'Big sites, many pages.', tag: usd === 25 ? 'Default' : undefined }))}
                note={locked.engineBudgetUsd ? 'Locked: set by an environment variable.' : undefined} />
              <FineTune summary={`$${savedBudget} per build`}>
                <div className="ae-budget">
                  <Slider value={shownBudget} onValueChange={setBudget} min={1} max={200} step={1} format={(value) => `$${value}`} disabled={!settings || locked.engineBudgetUsd} aria-label="Budget per build" />
                  <button type="button" className="st-btn st-btn--main" disabled={budget == null || budget === savedBudget || saving === 'budget'} onClick={() => { onBudget(shownBudget); setBudget(null); }}>Save</button>
                </div>
              </FineTune>
            </section>
          )}

          <section className="ae-sec" id="ae-usage" data-section="usage">
            <SectionHead title="Usage" intro="What Manasites’ builds used, day by day." />
            {data ? usage : <p className="ae-note">{state.failed ? 'Could not reach Manasites. Try again in a moment.' : 'Checking…'}</p>}
          </section>
        </div>
      </div>
    </>
  );
}

function EnginePageInner({ initialSection }: { initialSection?: string | null }) {
  const toast = useToast();
  const state = useEngines();
  const [settings, setSettings] = useState<FactorySettings | null>(null);
  const [locked, setLocked] = useState<Record<string, boolean>>({});
  const [section, setSection] = useState<SectionId>(isSection(initialSection) ? initialSection : 'engine');
  const [saving, setSaving] = useState<string | null>(null);
  const [mainBusy, setMainBusy] = useState(false);
  const [openKey, setOpenKey] = useState<{ provider: KeyProvider; n: number } | null>(null);
  const [usageVersion, setUsageVersion] = useState(0);
  const root = useRef<HTMLDivElement>(null);
  useStickyTop(root);
  const spyPaused = useRef(0);

  useEffect(() => { void api.settings().then((response) => { setSettings(response.settings); setLocked(response.locked); }).catch(() => {}); }, []);
  // The usage numbers again whenever the shared data reloads (every minute, on focus).
  useEffect(() => { if (state.data) setUsageVersion((value) => value + 1); }, [state.data]);

  const box = () => root.current?.closest<HTMLElement>('.glass-main') ?? null;
  const go = useCallback((id: SectionId, smooth = true) => {
    setSection(id);
    window.history.replaceState(null, '', `#engine/${id}`);
    spyPaused.current = Date.now() + 900;
    root.current?.querySelector(`[data-section="${id}"]`)?.scrollIntoView({ behavior: smooth ? scrollBehavior() : 'auto', block: 'start' });
  }, []);
  // Opened at a section (#engine/budget): there, once the page has its parts.
  const opened = useRef(false);
  useEffect(() => {
    if (opened.current || !state.data || !settings || !isSection(initialSection) || initialSection === 'engine') return;
    opened.current = true;
    requestAnimationFrame(() => go(initialSection, false));
  }, [state.data, settings, initialSection, go]);
  // The section list follows the scrolling: the last section whose top has passed the top of the page.
  useEffect(() => {
    const scroller = box();
    if (!scroller) return;
    let frame = 0;
    const measure = () => {
      if (Date.now() < spyPaused.current) return;
      const top = scroller.getBoundingClientRect().top + (scroller.querySelector<HTMLElement>('.glass-topbar')?.offsetHeight ?? 0) + 120;
      const parts = [...(root.current?.querySelectorAll<HTMLElement>('[data-section]') ?? [])];
      if (!parts.length) return;
      const atEnd = scroller.scrollTop + scroller.clientHeight >= scroller.scrollHeight - 4;
      const current = atEnd && scroller.scrollTop > 0 ? parts[parts.length - 1] : parts.filter((part) => part.getBoundingClientRect().top <= top).pop() ?? parts[0];
      const id = current.dataset.section as SectionId;
      setSection((previous) => (previous === id ? previous : id));
    };
    const onScroll = () => { cancelAnimationFrame(frame); frame = requestAnimationFrame(measure); };
    scroller.addEventListener('scroll', onScroll, { passive: true });
    return () => { scroller.removeEventListener('scroll', onScroll); cancelAnimationFrame(frame); };
  }, []);

  // Narrow screens: the section list is a row of chips; the current one stays in view.
  useEffect(() => {
    const list = root.current?.querySelector<HTMLElement>('.ae-toc ul');
    const chip = list?.querySelector<HTMLElement>('[aria-current="true"]');
    if (!list || !chip || list.scrollWidth <= list.clientWidth) return;
    const left = chip.getBoundingClientRect().left - list.getBoundingClientRect().left + list.scrollLeft;
    if (left < list.scrollLeft || left + chip.offsetWidth > list.scrollLeft + list.clientWidth) list.scrollLeft = Math.max(0, left - 16);
  }, [section]);

  const save = async (what: string, patch: Partial<FactorySettings>, done: string) => {
    setSaving(what);
    try {
      const saved = await api.saveSettings(patch);
      setSettings(saved.settings);
      if (patch.buildEngine) setBuildEngine(saved.settings.buildEngine ?? patch.buildEngine);
      toast.push({ title: done, variant: 'success' });
      void reloadEngines();
    } catch (error) { toast.push({ title: 'Could not save', detail: error instanceof Error ? error.message : undefined, variant: 'destructive' }); }
    finally { setSaving(null); }
  };

  const summary = engineSummary(state);
  const onMain = async () => {
    if (summary.tone === 'unknown') { void reloadEngines(); return; }
    if (summary.tone === 'off' && summary.manasites) { go('keys'); setOpenKey((current) => ({ provider: 'anthropic', n: (current?.n ?? 0) + 1 })); return; }
    if (summary.tone === 'off') {
      setMainBusy(true);
      try { await post('/api/claude/login'); await reloadEngines(); }
      catch (error) { toast.push({ title: 'Could not start the sign-in', detail: error instanceof Error ? error.message : undefined, variant: 'destructive' }); }
      finally { setMainBusy(false); }
      return;
    }
    go('usage');
  };

  return (
    <div className="glass-page ae-page" ref={root}>
      <EnginePageView state={state} settings={settings} locked={locked} section={section} onSection={(id) => go(id)} saving={saving} mainBusy={mainBusy} openKey={openKey}
        onEngine={(id) => void save('engine', { buildEngine: id }, id === 'manasites' ? 'Manasites Engine runs your builds now' : 'Claude Code runs your builds now')}
        onModel={(id) => void save('model', { cloneModel: id }, 'Model changed')}
        onBudget={(usd) => void save('budget', { engineBudgetUsd: usd }, `Budget per build: $${usd}`)}
        onMain={() => void onMain()}
        usage={state.data ? <UsageSection usage={state.data.usage} version={usageVersion} /> : null} />
    </div>
  );
}

/** section: the part to open at (#engine/<section>). */
export function EnginePage({ section }: { section?: string | null }) {
  const theme = typeof localStorage !== 'undefined' && localStorage.getItem('factory-theme') === 'dark' ? 'dark' : 'light';
  return (
    <div className="factory-root" data-theme={theme}>
      <ToastProvider>
        <EnginePageInner initialSection={section} />
      </ToastProvider>
    </div>
  );
}
