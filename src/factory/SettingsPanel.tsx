// The desktop app's Settings (owner notes 2026-12-13: "too many things shown at once … distribute it, make
// it organized"). A topic list on the left, one topic on screen (src/settings/SettingsLayout.tsx, the same
// parts as the web Settings). Each topic opens with 1–3 main choices; the exact values sit under a closed
// "Fine-tune". Which AI and model does the work, the build engine and "Budget per build" moved to the AI
// engine page (src/engine/EnginePage.tsx). The store bot's "Store setup (AI helper)" model is gone with the
// bot (2026-12-11). Changes wait in "Unsaved changes" until Save; Look and Animations apply at once.
import { useEffect, useState, type ReactNode } from 'react';
import { CheckCircle2, ChevronDown, Cpu, FlaskConical, Gauge, RefreshCw, Settings2, ShieldCheck, Target, TimerReset, TriangleAlert, Wrench, XCircle } from 'lucide-react';
import { ConfirmDialog, Field, Slider, Spinner, Switch, useToast } from './ui';
import { api } from './api';
import type { FactorySettings, Job, QaSelftestResult, SettingsResponse } from './types';
import { isManasitesEngine } from './types';
import { AnimationsRow, FineTune, Group, LookRow, Presets, Row, SaveBar, SettingsLayout, TopicHead, WeightBar, type PresetOption, type SettingsTopic } from '../settings/SettingsLayout';

export type TopicId = 'general' | 'speed' | 'quality' | 'limits' | 'privacy' | 'system' | 'danger';
export const SETTINGS_TOPICS: Array<SettingsTopic<TopicId> & { intro: string }> = [
  { id: 'general', label: 'General', icon: <Settings2 />, intro: 'How Manasites looks, and where your builds are saved.' },
  { id: 'speed', label: 'AI & speed', icon: <Gauge />, intro: 'How much is built at the same time.' },
  { id: 'quality', label: 'Quality', icon: <Target />, intro: 'How closely the store must match your website before a build is done.' },
  { id: 'limits', label: 'Time limits', icon: <TimerReset />, intro: 'When a step that runs too long is stopped. You can press Retry to carry on.' },
  { id: 'privacy', label: 'Privacy & storage', icon: <ShieldCheck />, intro: 'What is kept on this computer, and what is hidden.' },
  { id: 'system', label: 'System', icon: <Wrench />, intro: 'Checks that everything Manasites needs is installed on this computer.' },
  { id: 'danger', label: 'Danger zone', icon: <TriangleAlert />, intro: 'Actions that stop builds or reset settings. Each one asks you first.', danger: true },
];
export const TOPIC_KEY = 'manasites-settings-topic';

/** The recommended values ("Reset this section", "Reset all settings"). */
export const SETTINGS_DEFAULTS = {
  cloneModel: 'opus', concurrency: 2, pageConcurrency: 2, launchStaggerSec: 90, inactivityTimeoutMin: 20, cloneTimeoutMin: 240, fixTimeoutMin: 60, qaTimeoutMin: 30,
  defaultMaxIterations: 5, defaultScoreThreshold: 0.92, scoreWeights: { presence: 0.5, text: 0.3, interaction: 0.2 }, noProgressEpsilon: 0.01, earlyStopOnNoProgress: true,
  pauseQueueOnUsageLimit: true, keepIterations: 3, secretScrub: true, extraAllow: [] as string[],
} satisfies Partial<FactorySettings>;

/** The settings each topic owns (what its "Reset this section" puts back). */
export const TOPIC_FIELDS: Record<TopicId, Array<keyof typeof SETTINGS_DEFAULTS>> = {
  general: [], danger: [],
  speed: ['concurrency', 'pageConcurrency', 'launchStaggerSec', 'pauseQueueOnUsageLimit'],
  quality: ['defaultScoreThreshold', 'defaultMaxIterations', 'earlyStopOnNoProgress', 'noProgressEpsilon', 'scoreWeights'],
  limits: ['inactivityTimeoutMin', 'cloneTimeoutMin', 'fixTimeoutMin', 'qaTimeoutMin'],
  privacy: ['secretScrub', 'keepIterations'],
  system: ['extraAllow'],
};

type Preset<T extends string> = PresetOption<T> & { values: Partial<FactorySettings> };
export const SPEED_PRESETS: Array<Preset<'steady' | 'balanced' | 'fastest'>> = [
  { id: 'steady', label: 'Steady', detail: '1 store and 1 page at a time. Easy on your AI plan.', values: { concurrency: 1, pageConcurrency: 1, launchStaggerSec: 120 } },
  { id: 'balanced', label: 'Balanced', tag: 'Recommended', detail: '2 stores, 2 pages each.', values: { concurrency: 2, pageConcurrency: 2, launchStaggerSec: 90 } },
  { id: 'fastest', label: 'Fastest', detail: '3 stores, 3 pages each. Uses your AI plan fastest.', values: { concurrency: 3, pageConcurrency: 3, launchStaggerSec: 30 } },
];
export const QUALITY_PRESETS: Array<Preset<'standard' | 'strict' | 'quick'>> = [
  { id: 'standard', label: 'Standard', tag: 'Recommended', detail: '92% match, up to 5 fix rounds.', values: { defaultScoreThreshold: 0.92, defaultMaxIterations: 5 } },
  { id: 'strict', label: 'Strict', detail: '97% match, up to 8 fix rounds. Longer builds.', values: { defaultScoreThreshold: 0.97, defaultMaxIterations: 8 } },
  { id: 'quick', label: 'Quick', detail: '85% match, up to 3 fix rounds. Done sooner.', values: { defaultScoreThreshold: 0.85, defaultMaxIterations: 3 } },
];
export const LIMIT_PRESETS: Array<Preset<'short' | 'standard' | 'long'>> = [
  { id: 'short', label: 'Short', detail: 'First build up to 2 h. Stops a frozen step after 10 min.', values: { inactivityTimeoutMin: 10, cloneTimeoutMin: 120, fixTimeoutMin: 30, qaTimeoutMin: 15 } },
  { id: 'standard', label: 'Standard', tag: 'Recommended', detail: 'First build up to 4 h. Stops a frozen step after 20 min.', values: { inactivityTimeoutMin: 20, cloneTimeoutMin: 240, fixTimeoutMin: 60, qaTimeoutMin: 30 } },
  { id: 'long', label: 'Big sites', detail: 'First build up to 8 h. Stops a frozen step after 40 min.', values: { inactivityTimeoutMin: 40, cloneTimeoutMin: 480, fixTimeoutMin: 120, qaTimeoutMin: 60 } },
];
export const STORAGE_PRESETS: Array<Preset<'least' | 'standard' | 'more'>> = [
  { id: 'least', label: 'Least disk', detail: 'Keeps the last check’s screenshots.', values: { keepIterations: 1 } },
  { id: 'standard', label: 'Standard', tag: 'Recommended', detail: 'Keeps the last 3 checks.', values: { keepIterations: 3 } },
  { id: 'more', label: 'Keep more', detail: 'Keeps the last 10 checks.', values: { keepIterations: 10 } },
];

const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);
/** The preset whose values all match the settings; null = "Custom". */
export function presetOf<T extends string>(settings: Partial<FactorySettings>, presets: Array<Preset<T>>): T | null {
  return presets.find((preset) => Object.entries(preset.values).every(([key, value]) => same(settings[key as keyof FactorySettings], value)))?.id ?? null;
}
const minutes = (value: number) => (value >= 60 && value % 60 === 0 ? `${value / 60} h` : value >= 60 ? `${Math.floor(value / 60)} h ${value % 60} min` : `${value} min`);
const MODEL_NAME: Record<string, string> = { opus: 'Best quality', sonnet: 'Balanced', haiku: 'Fastest' };

/** One path the System check looks at, with its own Check button. */
function PathCheck({ label, value, kind }: { label: string; value: string; kind: string }) {
  const [state, setState] = useState<{ ok: boolean; detail?: string } | null>(null);
  const [checking, setChecking] = useState(false);
  const check = async () => {
    setChecking(true);
    try { setState(await api.validate(kind, value)); } catch { setState({ ok: false, detail: 'Check failed' }); } finally { setChecking(false); }
  };
  return (
    <Row title={label} help={<span className="st-row__value" title={value}>{value || 'Not set'}</span>}
      control={<button type="button" className="st-btn" onClick={check} disabled={checking}>{checking ? <Spinner /> : state == null ? <RefreshCw /> : state.ok ? <CheckCircle2 /> : <XCircle />} Check</button>}>
      {state?.detail && <p className={`st-row__note ${state.ok ? 'is-ok' : 'is-bad'}`}>{state.detail}</p>}
    </Row>
  );
}

function BrowserStatus() {
  const toast = useToast();
  const [status, setStatus] = useState<{ ready: boolean; hasChromium: boolean; installing: boolean } | null>(null);
  const refresh = () => api.browserStatus().then(setStatus).catch(() => setStatus(null));
  useEffect(() => { void refresh(); }, []);
  return (
    <Row title="Checking browser (Chromium)" info="The browser Manasites uses to compare your store with your website. Without it, the AI engine uses Chrome or Edge."
      help={status == null ? 'Checking…' : status.ready ? 'Installed. Builds can check their pages.' : 'Not installed. Install it so builds can check their pages.'}
      control={status && !status.ready
        ? <button type="button" className="st-btn" disabled={status.installing} onClick={async () => { await api.installBrowser(); setStatus({ ...status, installing: true }); toast.push({ title: 'Installing the checking browser…', variant: 'default' }); }}>{status.installing ? <Spinner /> : <RefreshCw />} {status.installing ? 'Installing…' : 'Install'}</button>
        : <button type="button" className="st-btn" onClick={refresh}><RefreshCw /> Check again</button>} />
  );
}

/** Runs the match scoring against its known-good sample (POST /api/factory/qa-selftest). */
function QaSelfTest() {
  const [running, setRunning] = useState(false);
  const [result, setResult] = useState<QaSelftestResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [showLog, setShowLog] = useState(false);
  const run = async () => {
    setRunning(true); setResult(null); setError(null); setShowLog(false);
    try { setResult(await api.qaSelftest()); }
    catch (caught) { setError(caught instanceof Error ? caught.message : 'Self-test request failed.'); }
    finally { setRunning(false); }
  };
  const pct = (value: number | null | undefined) => (value == null ? '—' : `${Math.round(value * 100)}%`);
  return (
    <Row title="Match check self-test" info="Scores a known-good sample through the full check: browser, page parts, alignment and scoring. Leave this page open while it runs."
      help="Checks that match scoring works on this computer. Takes up to 5 minutes."
      control={<button type="button" className="st-btn" onClick={run} disabled={running}>{running ? <Spinner /> : <FlaskConical />} {running ? 'Running…' : 'Run self-test'}</button>}>
      {error && <p className="st-row__note is-bad">{error}</p>}
      {result && (
        <div className="st-row__note">
          <p className={`st-selftest ${result.ok ? 'is-ok' : 'is-bad'}`}>
            {result.ok ? <CheckCircle2 aria-hidden /> : <XCircle aria-hidden />}
            {result.ok ? 'Match checks work on this computer' : 'The self-test failed'}{result.score != null && <span> · score {pct(result.score)}</span>}
          </p>
          {!result.ok && result.error && <p className="st-row__note is-bad">{result.error}</p>}
          {result.subscores && <p>{(['presence', 'text', 'interaction'] as const).map((key) => `${key} ${pct(result.subscores?.[key])}`).join(' · ')}</p>}
          {result.log && (
            <>
              <button type="button" className="st-linkbtn" onClick={() => setShowLog((value) => !value)} aria-expanded={showLog}><ChevronDown className={showLog ? 'is-up' : ''} aria-hidden /> {showLog ? 'Hide log' : 'Show log'}</button>
              {showLog && <pre className="st-log">{result.log}</pre>}
            </>
          )}
        </div>
      )}
    </Row>
  );
}

export interface SettingsViewProps {
  response: SettingsResponse;
  draft: FactorySettings;
  /** Puts values in the unsaved changes. */
  change: (patch: Partial<FactorySettings>) => void;
  topic: TopicId;
  onTopic: (topic: TopicId) => void;
  jobs: Job[];
  general?: ReactNode;
  look?: { dark: boolean; onChange: (dark: boolean) => void };
  onDanger: (kind: 'killAll' | 'clearQueue' | 'reset') => void;
}

/** Everything on screen, from plain data (the server render tests use this). */
export function SettingsView({ response, draft, change, topic, onTopic, jobs, general, look, onDanger }: SettingsViewProps) {
  const locked = response.locked;
  const lockNote = (field: string) => (locked[field] ? 'Locked: set by an environment variable.' : undefined);
  const anyLocked = (preset: Preset<string>) => Object.keys(preset.values).some((key) => locked[key]);
  const meta = SETTINGS_TOPICS.find((entry) => entry.id === topic) ?? SETTINGS_TOPICS[0];
  const fields = TOPIC_FIELDS[meta.id];
  const atDefaults = fields.every((key) => same(draft[key], SETTINGS_DEFAULTS[key]));
  const reset = fields.length ? () => change(Object.fromEntries(fields.filter((key) => !locked[key]).map((key) => [key, SETTINGS_DEFAULTS[key]])) as Partial<FactorySettings>) : undefined;
  const choose = <T extends string>(presets: Array<Preset<T>>) => (id: T) => { const preset = presets.find((entry) => entry.id === id); if (preset) change(preset.values); };
  const activeJobs = jobs.filter((job) => ['scaffolding', 'cloning', 'qa_running', 'fixing'].includes(job.status) || job.running);
  const queuedJobs = jobs.filter((job) => job.status === 'queued');
  const engineName = isManasitesEngine(draft.buildEngine) ? 'Manasites Engine' : 'Claude Code';
  const weights = draft.scoreWeights;

  return (
    <SettingsLayout topics={SETTINGS_TOPICS} value={meta.id} onChange={onTopic}>
      <TopicHead icon={meta.icon} title={meta.label} intro={meta.intro} danger={meta.danger} onReset={reset} resetDisabled={atDefaults} />

      {meta.id === 'general' && (<>
        <Group>
          {look && <LookRow look={look} />}
          <AnimationsRow />
        </Group>
        {general}
      </>)}

      {meta.id === 'speed' && (<>
        <Group>
          <Row title="AI engine" help={<>{engineName} · {MODEL_NAME[draft.cloneModel] ?? draft.cloneModel}. Change the engine, model and budget on the AI engine page.</>}
            control={<button type="button" className="st-btn" onClick={() => { window.location.hash = 'engine'; }}><Cpu /> Open AI engine</button>} />
          <Presets label="How much runs at once" help="More at once finishes sooner, but uses up your AI plan faster."
            info="Stores built at the same time, and pages built side by side inside one store. Fine-tune also sets the wait between starting builds."
            options={SPEED_PRESETS} value={presetOf(draft, SPEED_PRESETS)} onChange={choose(SPEED_PRESETS)} disabled={SPEED_PRESETS.some(anyLocked)}
            note={SPEED_PRESETS.some(anyLocked) ? 'Some of these values are locked by an environment variable.' : undefined} />
          <Row title="Pause when my AI usage limit is reached" help="Waiting builds hold instead of starting and failing one after another. A stopped build goes on by itself when the limit opens again."
            control={<Switch checked={draft.pauseQueueOnUsageLimit} onCheckedChange={(value) => change({ pauseQueueOnUsageLimit: value })} aria-label="Pause when my AI usage limit is reached" />} />
          <FineTune summary={`${draft.concurrency} at once · ${draft.pageConcurrency ?? 2} pages each · ${draft.launchStaggerSec}s apart`}>
            <Field label="Stores built at the same time" help={lockNote('concurrency') ?? '2 is a good balance. More than 3 uses up your AI plan quickly.'}>
              <Slider value={draft.concurrency} onValueChange={(value) => change({ concurrency: value })} min={1} max={5} disabled={locked.concurrency} />
            </Field>
            <Field label="Pages built at once (new builds)" help="Inside one store, how many pages the AI engine works on side by side. Change a running build on its card: “Speed”.">
              <Slider value={draft.pageConcurrency ?? 2} onValueChange={(value) => change({ pageConcurrency: value })} min={1} max={4} />
            </Field>
            <Field label="Wait between starting builds" help={lockNote('launchStaggerSec') ?? 'Spaces out new builds so they don’t all start at the same moment.'}>
              <Slider value={draft.launchStaggerSec} onValueChange={(value) => change({ launchStaggerSec: value })} min={0} max={600} step={10} format={(value) => `${value}s`} disabled={locked.launchStaggerSec} />
            </Field>
          </FineTune>
        </Group>
      </>)}

      {meta.id === 'quality' && (
        <Group>
          <Presets label="Match needed to finish" help="Manasites compares the store with your website and fixes differences until it is this close."
            info="100% is rarely reachable: fonts and images render a little differently on every site. Fine-tune sets the exact match and the number of fix rounds."
            options={QUALITY_PRESETS} value={presetOf(draft, QUALITY_PRESETS)} onChange={choose(QUALITY_PRESETS)} />
          <Row title="Stop early if it isn't improving" help="Ends the fix rounds when two in a row barely improve the match."
            info={`“Barely” means by less than ${(draft.noProgressEpsilon * 100).toFixed(1)}%. Fine-tune changes this.`}
            control={<Switch checked={draft.earlyStopOnNoProgress} onCheckedChange={(value) => change({ earlyStopOnNoProgress: value })} aria-label="Stop early if it isn't improving" />} />
          <FineTune summary={`${Math.round(draft.defaultScoreThreshold * 100)}% · ${draft.defaultMaxIterations} rounds`}>
            <Field label="Match needed to finish" help="92% is recommended.">
              <Slider value={draft.defaultScoreThreshold} onValueChange={(value) => change({ defaultScoreThreshold: value })} min={0.5} max={1} step={0.01} format={(value) => `${Math.round(value * 100)}%`} />
            </Field>
            <Field label="Most fix rounds per build" help="More rounds can mean a closer match, but a longer build.">
              <Slider value={draft.defaultMaxIterations} onValueChange={(value) => change({ defaultMaxIterations: value })} min={1} max={10} />
            </Field>
            {draft.earlyStopOnNoProgress && (
              <Field label="Smallest improvement that counts" help="Below this, a round counts as “not improving”.">
                <Slider value={draft.noProgressEpsilon} onValueChange={(value) => change({ noProgressEpsilon: value })} min={0} max={0.2} step={0.005} format={(value) => `${(value * 100).toFixed(1)}%`} />
              </Field>
            )}
            <WeightBar label="What the match score looks at" onChange={(values) => change({ scoreWeights: { presence: values.presence, text: values.text, interaction: values.interaction } })}
              parts={[{ key: 'presence', label: 'Every section is there', value: weights.presence }, { key: 'text', label: 'Same words', value: weights.text }, { key: 'interaction', label: 'Buttons and menus work', value: weights.interaction }]} />
          </FineTune>
        </Group>
      )}

      {meta.id === 'limits' && (
        <Group>
          <Presets label="How long a step may run" help="A step that runs longer is stopped, and the build is marked “Needs you”."
            options={LIMIT_PRESETS} value={presetOf(draft, LIMIT_PRESETS)} onChange={choose(LIMIT_PRESETS)} disabled={LIMIT_PRESETS.some(anyLocked)}
            note={LIMIT_PRESETS.some(anyLocked) ? 'Some of these values are locked by an environment variable.' : undefined} />
          <FineTune summary={`First build ${minutes(draft.cloneTimeoutMin)} · frozen after ${minutes(draft.inactivityTimeoutMin)}`}>
            <Field label="Stop if nothing happens for" help={lockNote('inactivityTimeoutMin') ?? 'Catches a build that has frozen.'}>
              <Slider value={draft.inactivityTimeoutMin} onValueChange={(value) => change({ inactivityTimeoutMin: value })} min={5} max={120} format={(value) => `${value}m`} disabled={locked.inactivityTimeoutMin} />
            </Field>
            <Field label="Longest first build" help={lockNote('cloneTimeoutMin') ?? 'The first full build of a store.'}>
              <Slider value={draft.cloneTimeoutMin} onValueChange={(value) => change({ cloneTimeoutMin: value })} min={30} max={720} step={10} format={(value) => `${value}m`} disabled={locked.cloneTimeoutMin} />
            </Field>
            <Field label="Longest fix round" help={lockNote('fixTimeoutMin') ?? 'One round of fixing what doesn’t match.'}>
              <Slider value={draft.fixTimeoutMin} onValueChange={(value) => change({ fixTimeoutMin: value })} min={10} max={240} step={5} format={(value) => `${value}m`} disabled={locked.fixTimeoutMin} />
            </Field>
            <Field label="Longest check" help={lockNote('qaTimeoutMin') ?? 'Comparing the store with your website.'}>
              <Slider value={draft.qaTimeoutMin} onValueChange={(value) => change({ qaTimeoutMin: value })} min={5} max={120} step={5} format={(value) => `${value}m`} disabled={locked.qaTimeoutMin} />
            </Field>
          </FineTune>
        </Group>
      )}

      {meta.id === 'privacy' && (
        <Group>
          <Row title="Hide store keys in logs" help="Keep this on." info="Store passwords and access keys are replaced with *** before anything is saved to a log."
            control={<Switch checked={draft.secretScrub} onCheckedChange={(value) => change({ secretScrub: value })} aria-label="Hide store keys in logs" />} />
          <Presets label="Screenshots kept" help="Older comparison screenshots are cleaned up to save disk space."
            options={STORAGE_PRESETS} value={presetOf(draft, STORAGE_PRESETS)} onChange={choose(STORAGE_PRESETS)} />
          <FineTune summary={`Last ${draft.keepIterations} check${draft.keepIterations === 1 ? '' : 's'}`}>
            <Field label="Checks to keep screenshots of" help="From 1 to 20.">
              <Slider value={draft.keepIterations} onValueChange={(value) => change({ keepIterations: value })} min={1} max={20} />
            </Field>
          </FineTune>
        </Group>
      )}

      {meta.id === 'system' && (<>
        <Group title="System check">
          <PathCheck label="Builds folder" value={response.paths?.workspaceRoot ?? ''} kind="workspace" />
          <PathCheck label="AI engine program" value={response.paths?.claudePath ?? ''} kind="claude" />
          <PathCheck label="Browser tools" value={response.paths?.playwrightRoot ?? ''} kind="playwright" />
          <BrowserStatus />
          <QaSelfTest />
        </Group>
        <Group>
          <FineTune label="Developer options" summary={draft.extraAllow.length ? `${draft.extraAllow.length} extra command${draft.extraAllow.length === 1 ? '' : 's'}` : 'Only change these if you know what they do'}>
            <Field label="Extra allowed commands" help="One per line, for example Bash(python:*). Added to what each build may run. The defaults already cover node, npm and curl.">
              <textarea value={draft.extraAllow.join('\n')} rows={3} spellCheck={false} className="st-textarea"
                onChange={(event) => change({ extraAllow: event.target.value.split('\n').map((entry) => entry.trim()).filter(Boolean) })} />
            </Field>
          </FineTune>
        </Group>
      </>)}

      {meta.id === 'danger' && (
        <Group>
          <Row title="Stop all builds" help="Every running build stops where it is. You can carry on later with Retry."
            control={<button type="button" className="st-btn st-btn--danger" onClick={() => onDanger('killAll')} disabled={!activeJobs.length}>Stop all ({activeJobs.length})</button>} />
          <Row title="Cancel waiting builds" help="Builds that haven't started yet are canceled. Their files stay on this computer."
            control={<button type="button" className="st-btn st-btn--danger" onClick={() => onDanger('clearQueue')} disabled={!queuedJobs.length}>Cancel waiting ({queuedJobs.length})</button>} />
          <Row title="Reset all settings" help="Every setting goes back to its recommended value. Your accounts and builds are not affected."
            control={<button type="button" className="st-btn st-btn--danger" onClick={() => onDanger('reset')}>Reset all</button>} />
        </Group>
      )}
    </SettingsLayout>
  );
}

const savedTopic = (): TopicId => {
  try { const saved = localStorage.getItem(TOPIC_KEY); return SETTINGS_TOPICS.some((entry) => entry.id === saved) ? saved as TopicId : 'general'; } catch { return 'general'; }
};

/** general: shown in the first topic (the desktop app's "This computer" card, src/BuildFolderCard.tsx).
 *  look: the White / Dark switch (the app shell owns the theme). */
export function SettingsPanel({ jobs, refreshFleet, general, look }: { jobs: Job[]; refreshFleet: () => void; general?: ReactNode; look?: { dark: boolean; onChange: (dark: boolean) => void } }) {
  const toast = useToast();
  const [response, setResponse] = useState<SettingsResponse | null>(null);
  const [draft, setDraft] = useState<FactorySettings | null>(null);
  const [saving, setSaving] = useState(false);
  const [danger, setDanger] = useState<'killAll' | 'clearQueue' | 'reset' | null>(null);
  const [topic, setTopic] = useState<TopicId>(savedTopic);
  const chooseTopic = (next: TopicId) => { setTopic(next); try { localStorage.setItem(TOPIC_KEY, next); } catch { /* this visit only */ } };

  useEffect(() => { void api.settings().then((data) => { setResponse(data); setDraft(data.settings); }); }, []);
  if (!response || !draft) return <div className="flex justify-center py-20"><Spinner className="size-7" /></div>;

  const dirty = !same(draft, response.settings);
  const save = async () => {
    setSaving(true);
    try {
      // Only what changed: the AI engine page saves its own fields (engine, model, budget).
      const patch = Object.fromEntries(Object.entries(draft).filter(([key, value]) => !same(value, response.settings[key as keyof FactorySettings])));
      const saved = await api.saveSettings(patch);
      setResponse((current) => (current ? { ...current, settings: saved.settings } : current));
      setDraft(saved.settings);
      toast.push({ title: 'Settings saved', detail: 'They apply straight away.', variant: 'success' });
    } catch (error) { toast.push({ title: 'Save failed', detail: error instanceof Error ? error.message : undefined, variant: 'destructive' }); }
    finally { setSaving(false); }
  };
  const activeJobs = jobs.filter((job) => ['scaffolding', 'cloning', 'qa_running', 'fixing'].includes(job.status) || job.running);
  const queuedJobs = jobs.filter((job) => job.status === 'queued');

  return (
    <div className="flex w-full flex-col pb-10">
      <SettingsView response={response} draft={draft} change={(patch) => setDraft((current) => (current ? { ...current, ...patch } : current))}
        topic={topic} onTopic={chooseTopic} jobs={jobs} general={general} look={look} onDanger={setDanger} />
      <SaveBar dirty={dirty} saving={saving} onSave={() => void save()} onUndo={() => setDraft(response.settings)} />

      <ConfirmDialog
        open={danger === 'killAll'} destructive title={`Stop ${activeJobs.length} running build(s)?`}
        description="Every running build stops where it is. You can carry on later with Retry."
        confirmLabel="Stop all"
        onCancel={() => setDanger(null)}
        onConfirm={async () => { setDanger(null); for (const job of activeJobs) await api.pause(job.id).catch(() => {}); toast.push({ title: 'All running builds stopped', variant: 'warning' }); refreshFleet(); }}
      />
      <ConfirmDialog
        open={danger === 'clearQueue'} destructive title={`Cancel ${queuedJobs.length} waiting build(s)?`}
        description="Builds that haven't started yet are canceled. Their files stay on this computer, and running builds carry on."
        confirmLabel="Cancel them"
        onCancel={() => setDanger(null)}
        onConfirm={async () => { setDanger(null); for (const job of queuedJobs) await api.cancel(job.id).catch(() => {}); toast.push({ title: 'Waiting builds canceled', variant: 'warning' }); refreshFleet(); }}
      />
      <ConfirmDialog
        open={danger === 'reset'} destructive title="Reset all settings?"
        description="Every setting goes back to its recommended value. Your accounts and builds are not affected."
        confirmLabel="Reset"
        onCancel={() => setDanger(null)}
        onConfirm={async () => {
          setDanger(null);
          const saved = await api.saveSettings(SETTINGS_DEFAULTS as Partial<FactorySettings>);
          setResponse((current) => (current ? { ...current, settings: saved.settings } : current));
          setDraft(saved.settings);
          toast.push({ title: 'Settings reset to defaults', variant: 'default' });
        }}
      />
    </div>
  );
}
