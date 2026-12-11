// Admin settings: one place for the desktop app (agency plans) and the web app (cloud).
// Cards, in order: Team (who may use the Admin console), Desktop app (agencies), Web app (cloud),
// Plans & payments, Downloads, Email. Super admin only (admins never load this page).
// Data: GET/POST /api/hosted/admin/settings (the Cloud: sign-up, credits, markup, minimum version,
// the Stripe catalog and status as words, mail sender, timings), GET/PUT /api/hosted/admin/app-settings
// and PUT /api/hosted/admin/limits (this web app server: AI caps, default budget, builds at the same
// time), GET/PUT /api/hosted/admin/downloads. Nothing here ever shows a secret.
import { useCallback, useEffect, useState, type FormEvent, type ReactNode } from 'react';
import { ExternalLink, Save } from 'lucide-react';
import { Button, Field, Input } from '../../factory/ui';
import { adminApi, downloadsOf, planLabel, type AdminSettings, type AppSettings, type CatalogEntry, type Downloads, type EstimateCalibration, type SettingsChange, type SignupMode } from './api';
import { TeamPanel } from './TeamPanel';
import { STATUS_META, type JobStatus } from '../../factory/types';
import { Callout, CopyButton, Empty, Facts, LoadError, PageHeader, Panel, Pill, RowsSkeleton, Spin, TableScroll, agoText, plural, usdText, useConfirm, useRun, type Tone } from './parts';

const PLATFORMS = [
  { key: 'windows', label: 'Windows', hint: 'https://…/Manasites-Setup-1.4.0.exe' },
  { key: 'macArm', label: 'Mac, Apple silicon (M1 or newer)', hint: 'https://…/Manasites-1.4.0-arm64.dmg' },
  { key: 'macIntel', label: 'Mac, Intel', hint: 'https://…/Manasites-1.4.0-x64.dmg' },
] as const;

export const SIGNUP_MODES: Array<{ id: SignupMode; label: string; line: string }> = [
  { id: 'open', label: 'Open', line: 'Anyone can create a web account with their email address.' },
  { id: 'invite', label: 'Invite only', line: 'A new web account needs a valid invite code. Existing customers sign in as usual.' },
  { id: 'closed', label: 'Closed', line: 'No new web accounts, not even with an invite code. Existing customers sign in as usual.' },
];

/** "Subscription" / "One-time, 365 days" / "Credit pack". */
export function billingText(entry: Pick<CatalogEntry, 'kind' | 'days'>) {
  if (entry.kind === 'subscription') return 'Subscription (renews in Stripe)';
  if (entry.kind === 'license') return entry.days ? `One-time, ${plural(entry.days, 'day')}` : 'One-time';
  if (entry.kind === 'credits') return 'One-time credit pack';
  return entry.kind;
}

/** What one catalog item gives the buyer, in owner words. */
export function givesText(entry: CatalogEntry) {
  if (entry.kind === 'credits') return `${usdText(entry.creditsUsd)} of web credits`;
  const who = `${planLabel(entry.plan)} plan, ${plural(entry.seats ?? 1, 'user')}`;
  return entry.kind === 'license' && entry.days ? `${who}, ${plural(entry.days, 'day')}` : `${who}, while the subscription is paid`;
}

const SOURCE_WORD = { env: 'Server default', admin: 'Set here' } as const;
const SourceNote = ({ source }: { source?: 'env' | 'admin' }) => (source ? <span className="adm-muted text-[12.5px]">{SOURCE_WORD[source]}</span> : null);

export function AdminSettingsPage() {
  const [settings, setSettings] = useState<AdminSettings | null>(null);
  const [error, setError] = useState<unknown>(null);
  const load = useCallback(async () => {
    try { setSettings(await adminApi.settings()); setError(null); } catch (caught) { setError(caught); }
  }, []);
  useEffect(() => { void load(); }, [load]);
  const cloud = { settings, error, reload: () => void load(), update: setSettings };
  return (
    <div className="adm-page">
      <PageHeader title="Settings" sentence="The desktop app for agencies and the web app, in one place. Changes apply to every customer at their next check." />
      <TeamPanel />
      <DesktopPanel cloud={cloud} />
      <WebPanel cloud={cloud} />
      <EstimatePanel />
      <PaymentsPanel cloud={cloud} />
      <DownloadsPanel />
      <EmailPanel cloud={cloud} />
    </div>
  );
}

interface CloudState { settings: AdminSettings | null; error: unknown; reload: () => void; update: (settings: AdminSettings) => void }

/** The card's frame while the Cloud's settings load or fail. */
function CloudGate({ title, sub, cloud, children }: { title: string; sub?: ReactNode; cloud: CloudState; children: (settings: AdminSettings) => ReactNode }) {
  if (cloud.error) return <Panel title={title} sub={sub}><LoadError what="The settings" error={cloud.error} onRetry={cloud.reload} /></Panel>;
  if (!cloud.settings) return <Panel title={title} sub={sub}><RowsSkeleton rows={3} /></Panel>;
  return <Panel title={title} sub={sub}>{children(cloud.settings)}</Panel>;
}

/* ---------- Desktop app (agencies) ---------- */

function DesktopPanel({ cloud }: { cloud: CloudState }) {
  return (
    <CloudGate title="Desktop app (agencies)" sub="The app agencies install. Plans come from the Stripe catalog." cloud={cloud}>
      {(settings) => <DesktopForm settings={settings} onSaved={cloud.update} />}
    </CloudGate>
  );
}

function DesktopForm({ settings, onSaved }: { settings: AdminSettings; onSaved: (settings: AdminSettings) => void }) {
  const [version, setVersion] = useState(settings.minAppVersion ?? '');
  const { busy, run } = useRun();
  const versionOk = /^\d+\.\d+\.\d+$/.test(version.trim());
  const dirty = version.trim() !== (settings.minAppVersion ?? '');
  const save = async (event: FormEvent) => {
    event.preventDefault();
    if (!versionOk || !dirty) return;
    const answer = await run('desktop', () => adminApi.saveSettings({ minAppVersion: version.trim() }), 'Minimum app version saved');
    if (answer) onSaved({ ...settings, ...answer });
  };
  const plans = (settings.catalog ?? []).filter((entry) => entry.kind !== 'credits');
  const timings = settings.timings;
  return (
    <div className="flex flex-col gap-5">
      <form className="flex flex-col gap-2" onSubmit={(event) => void save(event)}>
        <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
          <div className="sm:w-[280px]">
            <Field label="Minimum app version" error={version.trim() === '' || versionOk ? null : 'Like 1.4.0.'}>
              <Input value={version} onChange={(event) => setVersion(event.target.value)} placeholder="1.4.0" spellCheck={false} aria-label="Minimum app version" />
            </Field>
          </div>
          <div className="flex items-center gap-3">
            <Button type="submit" disabled={!dirty || !versionOk || busy === 'desktop'}>{busy === 'desktop' ? <Spin /> : <Save />} Save</Button>
            <SourceNote source={settings.minAppVersionSource} />
          </div>
        </div>
        <p className="adm-muted text-[13px]">Older desktop apps must update before they sign in.</p>
      </form>
      <div>
        <p className="adm-label mb-2">Plans</p>
        {plans.length === 0
          ? <Empty title="No desktop plans yet" why="Add plans to the Stripe catalog (STRIPE_CATALOG on the account service). They show here." />
          : (
            <TableScroll>
              <table className="adm-table">
                <thead><tr><th>Plan</th><th className="is-num">Users</th><th>Billing</th><th>Catalog key</th></tr></thead>
                <tbody>{plans.map((entry) => (
                  <tr key={entry.key}>
                    <td className="is-name"><b className="font-semibold">{planLabel(entry.plan)}</b></td>
                    <td className="is-num adm-num">{entry.seats ?? '—'}</td>
                    <td className="is-nowrap">{billingText(entry)}</td>
                    <td className="is-nowrap"><span className="mm-mono text-[12.5px]">{entry.key}</span></td>
                  </tr>
                ))}</tbody>
              </table>
            </TableScroll>
          )}
      </div>
      {timings && (
        <Facts cells={[
          { label: 'App checks in', value: `Every ${timings.heartbeatMinutes} min`, sub: 'Fixed in the app' },
          { label: 'Pass lasts', value: `${timings.passMinutes} min`, sub: 'Works offline this long' },
          { label: 'Seat freed after', value: `${timings.seatReleaseMinutes} min`, sub: 'With no check-in' },
        ]} />
      )}
    </div>
  );
}

/* ---------- Web app (cloud) ---------- */

function WebPanel({ cloud }: { cloud: CloudState }) {
  const [app, setApp] = useState<AppSettings | null>(null);
  const [appError, setAppError] = useState<unknown>(null);
  const loadApp = useCallback(async () => {
    try { setApp(await adminApi.appSettings()); setAppError(null); } catch (caught) { setAppError(caught); }
  }, []);
  useEffect(() => { void loadApp(); }, [loadApp]);
  const title = 'Web app (cloud)';
  const sub = 'Who can sign up online, what new accounts get, and what builds may cost.';
  if (cloud.error) return <Panel title={title} sub={sub}><LoadError what="The settings" error={cloud.error} onRetry={cloud.reload} /></Panel>;
  if (appError) return <Panel title={title} sub={sub}><LoadError what="The web app settings" error={appError} onRetry={() => void loadApp()} /></Panel>;
  if (!cloud.settings || !app) return <Panel title={title} sub={sub}><RowsSkeleton rows={5} /></Panel>;
  return <Panel title={title} sub={sub}><WebForm settings={cloud.settings} app={app} onSaved={(settings, nextApp) => { cloud.update(settings); setApp(nextApp); }} /></Panel>;
}

const text = (value: number | null | undefined) => (value == null ? '' : String(value));
/** '' → null (no cap); otherwise a positive number up to 100,000, else undefined (invalid). */
const capOf = (value: string): number | null | undefined => {
  if (value.trim() === '') return null;
  const amount = Number(value);
  return Number.isFinite(amount) && amount > 0 && amount <= 100_000 ? amount : undefined;
};

function WebForm({ settings, app, onSaved }: { settings: AdminSettings; app: AppSettings; onSaved: (settings: AdminSettings, app: AppSettings) => void }) {
  const initial = () => ({
    mode: (settings.webSignup ?? 'open') as SignupMode,
    credits: text(settings.signupCreditsUsd ?? null),
    markup: text(settings.creditMarkup ?? null),
    budget: text(app.defaultBudgetUsd),
    daily: text(app.limits.dailyUsd),
    monthly: text(app.limits.monthlyUsd),
  });
  const [form, setForm] = useState(initial);
  const [saved, setSaved] = useState(initial);
  const { busy, run } = useRun();
  // An older account service doesn't report the sign-up fields; they can't be changed from here then.
  const signupEditable = settings.webSignupSource !== undefined;
  const set = (key: keyof typeof form) => (event: { target: { value: string } }) => setForm((current) => ({ ...current, [key]: event.target.value }));

  const credits = Number(form.credits);
  const creditsOk = !signupEditable || (form.credits.trim() !== '' && Number.isFinite(credits) && credits >= 0 && credits <= 100);
  const markup = Number(form.markup);
  const markupOk = form.markup.trim() !== '' && Number.isFinite(markup) && markup >= 1 && markup <= 20;
  const budget = Number(form.budget);
  const budgetOk = form.budget.trim() !== '' && Number.isFinite(budget) && budget >= 1 && budget <= app.maxBudgetUsd;
  const daily = capOf(form.daily);
  const monthly = capOf(form.monthly);
  const valid = creditsOk && markupOk && budgetOk && daily !== undefined && monthly !== undefined;
  const dirty = JSON.stringify(form) !== JSON.stringify(saved);

  const save = async (event: FormEvent) => {
    event.preventDefault();
    if (!valid || !dirty) return;
    const answer = await run('web', async () => {
      let nextSettings = settings;
      let nextApp = app;
      const change: SettingsChange = {};
      if (signupEditable && form.mode !== saved.mode) change.webSignup = form.mode;
      if (signupEditable && form.credits !== saved.credits) change.signupCreditsUsd = credits;
      if (form.markup !== saved.markup) change.creditMarkup = markup;
      if (Object.keys(change).length) nextSettings = { ...settings, ...await adminApi.saveSettings(change) };
      if (form.budget !== saved.budget) nextApp = await adminApi.saveAppSettings({ defaultBudgetUsd: budget });
      if (form.daily !== saved.daily || form.monthly !== saved.monthly) {
        const limits = (await adminApi.saveLimits({ dailyUsd: daily ?? null, monthlyUsd: monthly ?? null })).limits;
        nextApp = { ...nextApp, limits: { ...nextApp.limits, ...limits, source: 'admin' } };
      }
      return { nextSettings, nextApp };
    }, 'Web app settings saved');
    if (answer) {
      setSaved(form);
      onSaved(answer.nextSettings, answer.nextApp);
    }
  };

  const mode = SIGNUP_MODES.find((entry) => entry.id === form.mode) ?? SIGNUP_MODES[0];
  return (
    <form className="flex flex-col gap-5" onSubmit={(event) => void save(event)}>
      <div className="flex flex-col gap-2">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
          <span className="adm-field-label">Sign-up</span>
          <SourceNote source={settings.webSignupSource} />
        </div>
        <div className="adm-seg self-start" role="radiogroup" aria-label="Sign-up">
          {SIGNUP_MODES.map((entry) => (
            <button key={entry.id} type="button" role="radio" aria-checked={form.mode === entry.id} aria-pressed={form.mode === entry.id} disabled={!signupEditable}
              onClick={() => setForm((current) => ({ ...current, mode: entry.id }))}>{entry.label}</button>
          ))}
        </div>
        <p className="adm-body-text">{mode.line}</p>
        {!signupEditable && <p className="adm-muted text-[13px]">Changing this here needs the newest account service. Until then it is set on the server (CLOUD_WEB_SIGNUP).</p>}
      </div>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <Field label="Free credits for new web accounts" help="Dollars of credits a new web account starts with (0 to 100)." error={creditsOk ? null : 'A number from 0 to 100.'}>
          <Input type="number" min={0} max={100} step={1} value={form.credits} onChange={set('credits')} disabled={!signupEditable} aria-label="Free credits for new web accounts" />
        </Field>
        <Field label="Credit markup" help="A web build charges the AI engine's cost times this (1 to 20)." error={markupOk ? null : 'A number from 1 to 20.'}>
          <Input type="number" min={1} max={20} step={0.1} value={form.markup} onChange={set('markup')} aria-label="Credit markup" />
        </Field>
        <Field label="Default budget per build" help={`Credits one build may use, for accounts that never changed it ($1 to $${app.maxBudgetUsd}).`} error={budgetOk ? null : `A number from 1 to ${app.maxBudgetUsd}.`}>
          <Input type="number" min={1} max={app.maxBudgetUsd} step={1} value={form.budget} onChange={set('budget')} aria-label="Default budget per build" />
        </Field>
      </div>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <Field label="AI cap per day" help="Your AI cost for all web builds. When it's reached, no new build starts until tomorrow (UTC). Empty = no cap." error={daily === undefined ? 'A positive number, or empty.' : null}>
          <Input type="number" min={0} step={1} value={form.daily} onChange={set('daily')} placeholder="No cap" aria-label="AI cap per day" />
        </Field>
        <Field label="AI cap per month" help="The same for this month (UTC). Empty = no cap." error={monthly === undefined ? 'A positive number, or empty.' : null}>
          <Input type="number" min={0} step={1} value={form.monthly} onChange={set('monthly')} placeholder="No cap" aria-label="AI cap per month" />
        </Field>
        <div className="flex flex-col gap-1.5">
          <span className="adm-field-label">Builds at the same time</span>
          <p className="adm-facts__value adm-num" style={{ fontSize: 20 }}>{app.concurrency}</p>
          <p className="adm-muted text-[12.5px]">For the whole server. More builds wait in a queue. Change it, and the number per plan, on <a className="adm-link" href="#admin/ai-engine">AI engine</a>.</p>
        </div>
      </div>
      <div className="flex flex-wrap items-center gap-3">
        <Button type="submit" disabled={!dirty || !valid || busy === 'web'}>{busy === 'web' ? <Spin /> : <Save />} Save</Button>
        {dirty && <span className="adm-muted text-[13px]">Unsaved changes</span>}
      </div>
    </form>
  );
}

/* ---------- Cost estimate (server/hosted/estimate.ts, estimate-flow.ts, calibration.ts) ---------- */

type EstimateKey = 'autoBudget' | 'promise';
const ESTIMATE_SWITCHES: Array<{ key: EstimateKey; label: string; on: string; off: string; ask: string }> = [
  {
    key: 'autoBudget', label: 'Budget from the estimate',
    off: 'Customers pick a budget in the “Cost and budget” pop-up. The estimate is shown as a guide.',
    on: 'A new build holds its own “at most” and customers pick no budget. If the plan shows a bigger site than the upload, the build asks once before it goes on.',
    ask: 'New web builds then hold their estimate’s “at most” instead of a budget the customer picks. A customer with fewer free credits than the “at most” is asked to add credits first.',
  },
  {
    key: 'promise', label: '“At most” is a promise',
    off: 'A build stops at its budget. The customer can raise it and go on.',
    on: 'A customer never pays more than the “at most”. When a build needs more, Manasites pays the AI engine (up to 90% of the held credits), then the build pauses for your check.',
    ask: 'Customers then never pay more than the “at most” shown. A build that costs more uses your margin: the AI engine may spend up to 90% of the held credits before the build pauses.',
  },
];
const ratioText = (value: number | null) => (value == null ? '—' : `${value.toFixed(2)}×`);
const shareText = (value: number | null) => (value == null ? '—' : `${Math.round(value * 100)}%`);

function EstimatePanel() {
  const [app, setApp] = useState<AppSettings | null>(null);
  const [data, setData] = useState<EstimateCalibration | null>(null);
  const [error, setError] = useState<unknown>(null);
  const { busy, run } = useRun();
  const confirm = useConfirm();
  const [allRows, setAllRows] = useState(false);
  const load = useCallback(async () => {
    try { const [nextApp, nextData] = await Promise.all([adminApi.appSettings(), adminApi.estimates()]); setApp(nextApp); setData(nextData); setError(null); } catch (caught) { setError(caught); }
  }, []);
  useEffect(() => { void load(); }, [load]);
  const title = 'Cost estimate';
  const sub = 'What a web build will cost in credits, “about” and “at most”, and how close past estimates came.';
  if (error) return <Panel title={title} sub={sub}><LoadError what="The cost estimate" error={error} onRetry={() => void load()} /></Panel>;
  if (!app || !data) return <Panel title={title} sub={sub}><RowsSkeleton rows={4} /></Panel>;
  const modes = app.estimate ?? { autoBudget: false, promise: false };

  const flip = async (key: EstimateKey, value: boolean) => {
    const entry = ESTIMATE_SWITCHES.find((item) => item.key === key)!;
    if (value && !(await confirm({ title: `Turn on “${entry.label}”?`, body: entry.ask, confirmLabel: 'Turn on' }))) return;
    const next = await run(`estimate-${key}`, () => adminApi.saveAppSettings({ estimate: { [key]: value } }), value ? `${entry.label}: on` : `${entry.label}: off`);
    if (next) setApp(next);
  };

  const shownRows = allRows ? data.rows : data.rows.slice(0, ESTIMATE_ROWS);
  return (
    <Panel title={title} sub={sub}>
      <div className="flex flex-col gap-5">
        {ESTIMATE_SWITCHES.map((entry) => {
          const value = modes[entry.key];
          const locked = entry.key === 'promise' && !modes.autoBudget;
          return (
            <div key={entry.key} className="flex flex-col gap-2">
              <span className="adm-field-label">{entry.label}</span>
              <div className="adm-seg self-start" role="radiogroup" aria-label={entry.label}>
                {[false, true].map((option) => (
                  <button key={String(option)} type="button" role="radio" aria-checked={value === option} aria-pressed={value === option}
                    disabled={locked || busy === `estimate-${entry.key}`} onClick={() => { if (value !== option) void flip(entry.key, option); }}>{option ? 'On' : 'Off'}</button>
                ))}
              </div>
              <p className="adm-body-text">{value ? entry.on : entry.off}</p>
              {locked && <p className="adm-muted text-[13px]">Turn on “Budget from the estimate” first: the promise is the amount the build holds.</p>}
            </div>
          );
        })}
        {data.drift && (
          <Callout tone="warn" title={`The last ${plural(data.drift.builds, 'build')} cost ${ratioText(data.drift.middleRatio)} the estimate`}>
            A recipe, AI model or price change may have moved the cost. The estimate adjusts itself once enough sites finish; check the builds below.
          </Callout>
        )}
        <Facts cells={[
          { label: 'Builds measured', value: data.builds.toLocaleString('en-US'), sub: plural(data.sites, 'site') },
          { label: 'Real ÷ estimate', value: ratioText(data.middleRatio), sub: `after planning ${ratioText(data.middlePlanRatio)}` },
          { label: 'Off by', value: shareText(data.meanError), sub: `after planning ${shareText(data.meanPlanError)}` },
          { label: 'Above “at most”', value: shareText(data.aboveShare), sub: 'of finished builds' },
          { label: 'Correction', value: data.factors ? ratioText(data.factors.about) : 'Fixed', sub: data.factors ? `at most ${ratioText(data.factors.atMost)}, from finished sites` : `from ${MIN_SITES_FOR_CORRECTION} sites on` },
        ]} />
        {data.rows.length === 0
          ? <Empty title="No measured builds yet" why="Each web build started from now on adds a line here when its run ends: the estimate it showed and what it really used." />
          : (
            <TableScroll>
              <table className="adm-table">
                <thead><tr><th>Build</th><th>About</th><th>At most</th><th>After planning</th><th>Real</th><th>Real ÷ about</th></tr></thead>
                <tbody>
                  {shownRows.map((row) => (
                    <tr key={row.job}>
                      <td data-label="Build"><b className="adm-num">{row.job.slice(0, 8)}</b><br /><small className="text-muted-foreground">{agoText(row.at)}{row.status ? ` · ${STATUS_META[row.status as JobStatus]?.label ?? row.status}` : ''}</small></td>
                      <td data-label="About" className="adm-num">{usdText(row.aboutUsd)}</td>
                      <td data-label="At most" className="adm-num">{usdText(row.atMostUsd)}</td>
                      <td data-label="After planning" className="adm-num">{usdText(row.planAboutUsd)}</td>
                      {/* No run has ended yet: nothing real to show. */}
                      <td data-label="Real" className="adm-num">{row.status ? usdText(row.realUsd) : '—'}</td>
                      <td data-label="Real ÷ about"><span className="adm-num">{ratioText(row.ratio)}</span>{row.above && <> <Pill tone="danger">above at most</Pill></>}{row.atLimit && <> <Pill tone="warn">hit the limit</Pill></>}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </TableScroll>
          )}
        {data.rows.length > ESTIMATE_ROWS && (
          <Button type="button" variant="outline" className="self-start" onClick={() => setAllRows((value) => !value)}>
            {allRows ? `Show the last ${ESTIMATE_ROWS}` : `Show all ${data.rows.length} builds`}
          </Button>
        )}
        {data.alerts.length > 0 && (
          <div className="flex flex-col gap-2">
            <span className="adm-field-label">Alerts</span>
            {data.alerts.slice(0, 5).map((alert) => (
              <Callout key={`${alert.job}-${alert.alert}`} tone={alert.alert === 'above-at-most' ? 'danger' : 'warn'} title={`${alert.job.slice(0, 8)} · ${agoText(alert.at)}`}>{alert.detail}</Callout>
            ))}
          </div>
        )}
      </div>
    </Panel>
  );
}
/** calibration.ts MIN_SITES_ABOUT: the estimate corrects itself from this many finished sites. */
const MIN_SITES_FOR_CORRECTION = 5;
/** Rows shown before "Show all" (the server sends the last 50). */
const ESTIMATE_ROWS = 10;

/* ---------- Plans & payments ---------- */

const KEY_WORD: Record<string, { word: string; tone: Tone }> = {
  test: { word: 'Test mode', tone: 'warn' }, live: { word: 'Live', tone: 'ok' }, missing: { word: 'Missing', tone: 'danger' }, invalid: { word: 'Not a Stripe key', tone: 'danger' },
};

function PaymentsPanel({ cloud }: { cloud: CloudState }) {
  const status = cloud.settings?.stripeStatus;
  const stripeUrl = status?.secretKey === 'test' ? 'https://dashboard.stripe.com/test/products' : status?.secretKey === 'live' ? 'https://dashboard.stripe.com/products' : null;
  const right = stripeUrl ? <a className="adm-link inline-flex items-center gap-1 text-[13.5px]" href={stripeUrl} target="_blank" rel="noreferrer">Open Stripe <ExternalLink className="size-3.5" aria-hidden /></a> : undefined;
  if (cloud.error) return <Panel title="Plans & payments"><LoadError what="The settings" error={cloud.error} onRetry={cloud.reload} /></Panel>;
  if (!cloud.settings) return <Panel title="Plans & payments"><RowsSkeleton rows={4} /></Panel>;
  const catalog = cloud.settings.catalog ?? [];
  const key = status ? KEY_WORD[status.secretKey] ?? { word: status.secretKey, tone: 'neutral' as Tone } : null;
  return (
    <section className="adm-panel">
      <div className="adm-panel__head">
        <div className="min-w-0">
          <h2 className="adm-h2">Plans & payments</h2>
          <p className="adm-panel__sub">Card payments run through Stripe. Prices and keys are set on the account service; this shows what is in force.</p>
        </div>
        {right}
      </div>
      <div className="flex flex-col gap-5">
        {status ? (
          <div className="flex flex-wrap items-center gap-x-6 gap-y-3">
            <span className="flex items-center gap-2"><span className="adm-field-label">Stripe key</span>{key && <Pill tone={key.tone}>{key.word}</Pill>}</span>
            <span className="flex items-center gap-2"><span className="adm-field-label">Webhook</span><Pill tone={status.webhookSecret === 'set' ? 'ok' : 'danger'}>{status.webhookSecret === 'set' ? 'Set' : 'Missing'}</Pill></span>
            <span className="flex items-center gap-2"><span className="adm-field-label">Test payments</span><Pill tone={status.allowTestMode ? 'warn' : 'neutral'}>{status.allowTestMode ? 'Accepted' : 'Ignored'}</Pill></span>
          </div>
        ) : <p className="adm-muted text-[13.5px]">The Stripe status shows once the account service is updated.</p>}
        {status?.secretKey === 'test' && <Callout tone="warn" title="Stripe is in test mode">Checkouts take no real money. Switch to a live key on the account service before launch.</Callout>}
        {catalog.length === 0
          ? <Empty title="The catalog is empty" why="Nothing can be bought until the Stripe catalog lists price ids (STRIPE_CATALOG on the account service)." />
          : (
            <TableScroll>
              <table className="adm-table">
                <thead><tr><th>Key</th><th>What it gives</th><th>Billing</th><th>Stripe price id</th></tr></thead>
                <tbody>{catalog.map((entry) => (
                  <tr key={entry.key}>
                    <td className="is-nowrap"><span className="mm-mono text-[12.5px]">{entry.key}</span></td>
                    <td className="is-name">{givesText(entry)}</td>
                    <td className="is-nowrap">{billingText(entry)}</td>
                    <td className="is-nowrap"><span className="inline-flex items-center gap-2"><span className="mm-mono text-[12.5px]">{entry.priceId}</span><CopyButton text={entry.priceId} label="Copy" /></span></td>
                  </tr>
                ))}</tbody>
              </table>
            </TableScroll>
          )}
      </div>
    </section>
  );
}

/* ---------- Downloads ---------- */

const validUrl = (url: string) => url.trim() === '' || /^https:\/\/[^\s]+$/.test(url.trim());

function DownloadsPanel() {
  const [form, setForm] = useState<Downloads | null>(null);
  const [saved, setSaved] = useState<string>('');
  const [error, setError] = useState<unknown>(null);
  const { busy, run } = useRun();
  const load = useCallback(async () => {
    try { const value = downloadsOf(await adminApi.downloads()); setForm(value); setSaved(JSON.stringify(value)); setError(null); } catch (caught) { setError(caught); }
  }, []);
  useEffect(() => { void load(); }, [load]);
  if (error) return <Panel title="Downloads"><LoadError what="The download links" error={error} onRetry={() => void load()} /></Panel>;
  if (!form) return <Panel title="Downloads"><RowsSkeleton rows={3} /></Panel>;
  const setLink = (key: 'windows' | 'macArm' | 'macIntel', part: 'url' | 'version') => (event: { target: { value: string } }) => setForm((current) => current && ({ ...current, [key]: { ...current[key], [part]: event.target.value } }));
  const valid = PLATFORMS.every((platform) => validUrl(form[platform.key].url));
  const dirty = JSON.stringify(form) !== saved;
  const save = async (event: FormEvent) => {
    event.preventDefault();
    if (!valid) return;
    const clean: Downloads = { ...form, windows: { url: form.windows.url.trim(), version: form.windows.version.trim() }, macArm: { url: form.macArm.url.trim(), version: form.macArm.version.trim() }, macIntel: { url: form.macIntel.url.trim(), version: form.macIntel.version.trim() }, note: form.note.trim() };
    if (await run('downloads', () => adminApi.saveDownloads(clean), 'Download links saved')) { setForm(clean); setSaved(JSON.stringify(clean)); }
  };
  return (
    <Panel title="Downloads" sub="Paste the installer links (https). Each customer's page turns them into a message you can copy and send.">
      <form className="flex flex-col gap-4" onSubmit={(event) => void save(event)}>
        {PLATFORMS.map((platform) => (
          <div key={platform.key} className="grid grid-cols-1 gap-3 sm:grid-cols-[1fr_140px]">
            <Field label={platform.label} error={validUrl(form[platform.key].url) ? null : 'A full https:// link, or empty.'}><Input value={form[platform.key].url} onChange={setLink(platform.key, 'url')} placeholder={platform.hint} inputMode="url" spellCheck={false} /></Field>
            <Field label="Version"><Input value={form[platform.key].version} onChange={setLink(platform.key, 'version')} placeholder="1.4.0" spellCheck={false} /></Field>
          </div>
        ))}
        <Field label="Extra line for the message (optional)" help="Added to every installers message, for example how to open the app on a Mac the first time."><Input value={form.note} onChange={(event) => setForm({ ...form, note: event.target.value })} maxLength={400} /></Field>
        <div><Button type="submit" disabled={!dirty || !valid || busy === 'downloads'}>{busy === 'downloads' ? <Spin /> : <Save />} Save links</Button></div>
      </form>
    </Panel>
  );
}

/* ---------- Email ---------- */

function EmailPanel({ cloud }: { cloud: CloudState }) {
  return (
    <CloudGate title="Email" sub="Sign-in codes and customer emails come from this address." cloud={cloud}>
      {(settings) => {
        const mail = settings.mail;
        if (!mail) return <p className="adm-muted text-[13.5px]">The sender shows once the account service is updated.</p>;
        return (
          <div className="flex flex-col gap-4">
            <Facts cells={[
              { label: 'Sender', value: <span className="text-[15px] break-all">{mail.from}</span>, sub: 'Set on the account service (MAIL_FROM)' },
              { label: 'Sending', value: mail.sending === 'email' ? 'By email (Resend)' : 'Not sent', sub: mail.sending === 'email' ? 'Codes go to the inbox' : 'Codes are printed in the server log (local only)' },
            ]} />
            <p className="adm-body-text">A sender at @manasites.com works only after the manasites.com domain is verified in Resend.</p>
          </div>
        );
      }}
    </CloudGate>
  );
}
