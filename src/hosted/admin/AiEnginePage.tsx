// Admin → AI engine (server/hosted/admin-ai.ts): the AI keys (paste, test, replace, remove; shown only
// masked), who does what (which tier each role runs on, which model each tier slot runs), OpenRouter
// routing, and money (default budget, today's AI cost per provider, the price of each model).
// Changes apply to the next build session that starts. Keys never come back from the server.
import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import { KeyRound, Plus, RotateCw, Save, ShieldCheck, Trash2 } from 'lucide-react';
import { Button, Field, Input, Select } from '../../factory/ui';
import { adminApi, type AiEnginePageData, type AiKeyCheck, type AiKeyRow, type AiRolesChange, type BuildSlots, type Effort, type SlotPlan, type SlotsChange, type Tier } from './api';
import { Callout, Empty, Facts, LoadError, PageHeader, Panel, Pill, RowsSkeleton, Spin, TableScroll, dateTimeText, useConfirm, useRun } from './parts';

const TIER_NAMES: Record<Tier, string> = { opus: 'Opus slot', sonnet: 'Sonnet slot', haiku: 'Haiku slot' };
const TIER_WORD: Record<Tier, string> = { opus: 'Opus', sonnet: 'Sonnet', haiku: 'Haiku' };
const SOURCE_WORD: Record<string, string> = { admin: 'Set here', env: 'Server setting', default: 'Built-in default', fixed: 'Fixed' };
const perMillion = (usd: number) => `$${usd < 1 ? usd.toFixed(3).replace(/0$/, '') : usd.toFixed(2)}`;
const cost = (usd: number) => `$${usd.toFixed(usd > 0 && usd < 1 ? 4 : 2)}`;

/** "fireworks, google-vertex" → ['fireworks', 'google-vertex']; '' → null (server default); 'any' → []. */
export function hostsFromText(text: string): string[] | null {
  const value = text.trim().toLowerCase();
  if (!value) return null;
  if (value === 'any') return [];
  return value.split(/[\s,]+/).map((slug) => slug.trim()).filter(Boolean);
}

interface Form {
  orchestrator: Tier | '';
  fixes: Tier | '';
  tiers: Record<Tier, { model: string; effort: Effort | '' }>;
  hosts: string;
}
const formOf = (page: AiEnginePageData): Form => {
  const role = (id: string) => (page.roles.find((entry) => entry.id === id)?.source === 'admin' ? page.roles.find((entry) => entry.id === id)?.tier ?? '' : '') as Tier | '';
  const slot = (tier: Tier) => (page.tiers[tier].source === 'admin' ? { model: page.tiers[tier].model, effort: (page.tiers[tier].effort && page.tiers[tier].effort !== page.tiers[tier].defaultEffort ? page.tiers[tier].effort : '') as Effort | '' } : { model: '', effort: '' as const });
  return {
    orchestrator: role('orchestrator'), fixes: role('fixes'),
    tiers: { opus: slot('opus'), sonnet: slot('sonnet'), haiku: slot('haiku') },
    hosts: page.routing.source === 'admin' ? (page.routing.providers.length ? page.routing.providers.join(', ') : 'any') : '',
  };
};

/** The PUT /ai/roles body for what changed between two forms ('' = back to the server default). */
export function rolesChange(saved: Form, next: Form): AiRolesChange {
  const change: AiRolesChange = {};
  if (next.orchestrator !== saved.orchestrator) change.orchestrator = next.orchestrator || null;
  if (next.fixes !== saved.fixes) change.fixes = next.fixes || null;
  for (const tier of ['opus', 'sonnet', 'haiku'] as Tier[]) {
    const a = saved.tiers[tier]; const b = next.tiers[tier];
    if (a.model === b.model && a.effort === b.effort) continue;
    change.tiers = { ...change.tiers, [tier]: b.model ? { model: b.model, effort: b.model === 'claude' ? b.effort || null : null } : null };
  }
  if (next.hosts.trim().toLowerCase() !== saved.hosts.trim().toLowerCase()) change.providers = hostsFromText(next.hosts);
  return change;
}

export function AiEnginePage() {
  const [page, setPage] = useState<AiEnginePageData | null>(null);
  const [error, setError] = useState<unknown>(null);
  const load = useCallback(async () => {
    try { setPage(await adminApi.ai()); setError(null); } catch (caught) { setError(caught); }
  }, []);
  useEffect(() => { void load(); }, [load]);
  return (
    <div className="adm-page">
      <PageHeader title="AI engine" sentence="Your AI keys, which model does what, and what it costs. Changes apply to the next build session that starts." />
      {error ? <Panel><LoadError what="The AI engine settings" error={error} onRetry={() => void load()} /></Panel>
        : !page ? <Panel><RowsSkeleton rows={6} /></Panel>
          : <AiEngineBody page={page} onPage={setPage} />}
    </div>
  );
}

function AiEngineBody({ page, onPage }: { page: AiEnginePageData; onPage: (page: AiEnginePageData) => void }) {
  return (
    <>
      {page.warnings.map((warning) => <Callout key={warning} tone="warn" role="alert">{warning}</Callout>)}
      <Panel title="Keys" sub="Paste a key once. It is checked with the provider, then stored encrypted. Only the first and last characters are ever shown. A key saved here wins over the server’s key.">
        <div className="flex flex-col gap-4">{page.keys.map((row) => <KeyCard key={row.provider} row={row} onPage={onPage} />)}</div>
      </Panel>
      <RolesForm page={page} onPage={onPage} />
      <SlotsForm page={page} onPage={onPage} />
      <MoneyPanel page={page} />
      <Panel title="Changes" sub="Every change to keys and models on this page. Keys are never written here.">
        {page.history.length === 0 ? <Empty title="No changes yet" why="Saving a key or a model choice adds a line here." /> : (
          <ul className="flex flex-col divide-y divide-border">
            {page.history.map((line) => (
              <li key={`${line.at}-${line.action}`} className="flex flex-col gap-0.5 py-2.5 sm:flex-row sm:items-baseline sm:gap-4">
                <span className="adm-muted shrink-0 text-[12.5px] sm:w-40">{dateTimeText(line.at)}</span>
                <span className="adm-body-text min-w-0 flex-1">{line.detail}</span>
                <span className="adm-muted shrink-0 text-[12.5px]">{line.by ?? 'owner'}</span>
              </li>
            ))}
          </ul>
        )}
      </Panel>
    </>
  );
}

/* ---------- Keys ---------- */

function KeyCard({ row, onPage }: { row: AiKeyRow; onPage: (page: AiEnginePageData) => void }) {
  const { busy, run } = useRun();
  const confirm = useConfirm();
  const [editing, setEditing] = useState(false);
  const [value, setValue] = useState('');
  const [check, setCheck] = useState<AiKeyCheck | null>(null);
  const looksRight = value.trim().startsWith(row.prefix) && value.trim().length >= 20 && !/\s/.test(value.trim());
  const save = async (event: FormEvent) => {
    event.preventDefault();
    if (!looksRight) return;
    const answer = await run('save', () => adminApi.saveAiKey(row.provider, value.trim()), `${row.name} key saved`);
    setValue('');
    if (answer) { setCheck(answer.check); setEditing(false); onPage(answer.page); }
  };
  const test = async () => {
    const answer = await run('test', () => adminApi.testAiKey(row.provider));
    if (answer) { setCheck(answer.check); onPage(answer.page); }
  };
  const remove = async () => {
    const ok = await confirm({ title: `Remove the ${row.name} key?`, body: row.server ? 'Builds go back to the key set on the server.' : 'No key is left: builds that need it stop until you add one.', confirmLabel: 'Remove key', destructive: true });
    if (!ok) return;
    const answer = await run('remove', () => adminApi.removeAiKey(row.provider), `${row.name} key removed`);
    if (answer) { setCheck(null); onPage(answer.page); }
  };
  const status = row.inUse === 'admin' ? { tone: 'ok' as const, word: 'Saved here' } : row.inUse === 'env' ? { tone: 'info' as const, word: 'Server key' } : { tone: 'danger' as const, word: 'Not set' };
  return (
    <div className="rounded-xl border border-border p-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2"><KeyRound className="size-4" aria-hidden /><b className="text-[15px]">{row.name}</b><Pill tone={status.tone}>{status.word}</Pill></div>
          <p className="adm-body-text mt-1.5">
            {row.saved ? <>In use: <span className="mm-mono">{row.saved.masked}</span>, saved {dateTimeText(row.saved.savedAt)}{row.saved.savedBy ? ` by ${row.saved.savedBy}` : ''}.</>
              : row.server ? <>In use: the server’s key <span className="mm-mono">{row.server.masked}</span> ({row.envName}).</>
                : <>No key yet. Get one at {row.provider === 'anthropic' ? 'console.anthropic.com → API keys' : 'openrouter.ai → Keys'}.</>}
          </p>
          {row.saved && row.server && <p className="adm-muted text-[12.5px]">If you remove this key, builds use the server’s key <span className="mm-mono">{row.server.masked}</span> again.</p>}
          {row.unreadable && <p className="adm-muted text-[12.5px]">A saved key can’t be read (the server’s encryption key changed). Paste it again.</p>}
        </div>
        <div className="flex flex-wrap gap-2">
          {row.inUse && <Button size="sm" variant="outline" onClick={() => void test()} disabled={busy !== null}>{busy === 'test' ? <Spin /> : <ShieldCheck />} Test key</Button>}
          <Button size="sm" variant="outline" onClick={() => { setEditing((open) => !open); setValue(''); }} disabled={busy !== null}>{row.saved ? <RotateCw /> : <Plus />} {row.saved ? 'Replace' : 'Add key'}</Button>
          {row.saved && <Button size="sm" variant="outline" onClick={() => void remove()} disabled={busy !== null}>{busy === 'remove' ? <Spin /> : <Trash2 />} Remove</Button>}
        </div>
      </div>
      {check && (
        <p className="adm-body-text mt-3" role="status">
          <Pill tone={check.ok === true ? 'ok' : check.ok === false ? 'danger' : 'warn'}>{check.ok === true ? 'Works' : check.ok === false ? 'Refused' : 'Not checked'}</Pill>{' '}{check.message}
          {check.usageUsd != null && <span className="adm-muted"> Used so far: ${check.usageUsd.toFixed(2)}.</span>}
        </p>
      )}
      {editing && (
        <form className="mt-3 flex flex-col gap-3 sm:flex-row sm:items-end" onSubmit={(event) => void save(event)}>
          <div className="min-w-0 flex-1">
            <Field label={`${row.name} key`} error={value && !looksRight ? `It starts with ${row.prefix} and has no spaces.` : null}>
              <Input type="password" value={value} onChange={(event) => setValue(event.target.value)} placeholder={`${row.prefix}…`} autoComplete="off" spellCheck={false} aria-label={`${row.name} key`} />
            </Field>
          </div>
          <div className="flex gap-2">
            <Button type="submit" disabled={!looksRight || busy !== null}>{busy === 'save' ? <Spin /> : <Save />} Check and save</Button>
            <Button type="button" variant="outline" onClick={() => { setEditing(false); setValue(''); }}>Cancel</Button>
          </div>
        </form>
      )}
    </div>
  );
}

/* ---------- Who does what, model slots, routing ---------- */

function RolesForm({ page, onPage }: { page: AiEnginePageData; onPage: (page: AiEnginePageData) => void }) {
  const saved = useMemo(() => formOf(page), [page]);
  const [form, setForm] = useState<Form>(saved);
  useEffect(() => { setForm(saved); }, [saved]);
  const { busy, run } = useRun();
  const change = rolesChange(saved, form);
  const dirty = Object.keys(change).length > 0;
  const hosts = hostsFromText(form.hosts);
  const hostsOk = hosts === null || hosts.every((slug) => /^[a-z0-9][a-z0-9._-]{0,40}$/.test(slug));
  const save = async (event: FormEvent) => {
    event.preventDefault();
    if (!dirty || !hostsOk) return;
    const answer = await run('roles', () => adminApi.saveAiRoles(change), 'Saved. The next build session uses it.');
    if (answer) onPage(answer.page);
  };
  const setTier = (tier: Tier, patch: Partial<Form['tiers'][Tier]>) => setForm((current) => ({ ...current, tiers: { ...current.tiers, [tier]: { ...current.tiers[tier], ...patch } } }));
  const roleDefault = (id: string) => {
    const role = page.roles.find((entry) => entry.id === id);
    return role?.source === 'admin' ? null : role?.tier;
  };
  const unchecked = (hosts ?? page.routing.defaults).filter((slug) => !page.routing.zdrHosts.includes(slug));
  return (
    <form className="contents" onSubmit={(event) => void save(event)}>
      <Panel title="Who does what" sub="Each role runs on a tier slot. Set the Orchestrator and Fix rounds here; the other roles follow fixed rules for now.">
        <TableScroll>
          <table className="adm-table">
            {/* "Cheap first, then escalate to" is hidden until that feature is built: every row said "Not available yet" and the column ran past the card (owner 2026-12-10). */}
            <thead><tr><th>Role</th><th>What it does</th><th>Tier</th><th>Runs on now</th></tr></thead>
            <tbody>{page.roles.map((role) => (
              <tr key={role.id}>
                <td className="is-name"><b className="font-semibold">{role.label}</b></td>
                <td><span className="adm-body-text">{role.what}</span>{role.note && <p className="adm-muted text-[12.5px]">{role.note}</p>}</td>
                <td className="is-nowrap">
                  {role.settable ? (
                    <Select className="min-w-[170px]" value={role.id === 'orchestrator' ? form.orchestrator : form.fixes} aria-label={`${role.label} tier`}
                      onChange={(event) => { const value = event.target.value as Tier | ''; setForm((current) => (role.id === 'orchestrator' ? { ...current, orchestrator: value } : { ...current, fixes: value })); }}>
                      <option value="">Default ({TIER_WORD[(roleDefault(role.id) ?? (role.id === 'fixes' ? 'opus' : 'sonnet')) as Tier]})</option>
                      {(['opus', 'sonnet', 'haiku'] as Tier[]).map((tier) => <option key={tier} value={tier}>{TIER_WORD[tier]}</option>)}
                    </Select>
                  ) : <span className="adm-muted">{role.tier ? TIER_WORD[role.tier] : 'Can’t be set yet'}</span>}
                  {role.settable && <p className="adm-muted text-[12px]">{SOURCE_WORD[role.source]}{role.source === 'env' && role.envName ? ` (${role.envName})` : ''}</p>}
                </td>
                <td>{role.runsOn}</td>
              </tr>
            ))}</tbody>
          </table>
        </TableScroll>
      </Panel>

      <Panel title="Model slots" sub="What each tier runs on. A slot can use its own Claude model or an OpenRouter model. Effort applies to Claude models only.">
        <TableScroll>
          <table className="adm-table">
            <thead><tr><th>Slot</th><th>Model</th><th>Effort</th><th className="is-num">Price in / out (per 1M tokens)</th><th>Set by</th></tr></thead>
            <tbody>{(['opus', 'sonnet', 'haiku'] as Tier[]).map((tier) => {
              const current = page.tiers[tier];
              const choice = form.tiers[tier];
              const model = choice.model || (current.source === 'admin' ? '' : current.model);
              const claude = page.models.claude.find((entry) => entry.tier === tier)!;
              const priced = model === 'claude' || !model ? claude.rates : page.models.openRouter.find((entry) => entry.id === model)?.rates;
              return (
                <tr key={tier}>
                  <td className="is-name"><b className="font-semibold">{TIER_NAMES[tier]}</b></td>
                  <td className="is-nowrap">
                    <Select className="min-w-[230px]" value={choice.model} onChange={(event) => setTier(tier, { model: event.target.value, effort: event.target.value === 'claude' ? choice.effort : '' })} aria-label={`${TIER_NAMES[tier]} model`}>
                      <option value="">Default ({(current.source === 'admin' ? claude.name : current.name).replace(/^Claude /, '')})</option>
                      <option value="claude">{claude.name}</option>
                      {page.models.openRouter.map((entry) => <option key={entry.id} value={entry.id}>{entry.name} (OpenRouter)</option>)}
                    </Select>
                  </td>
                  <td className="is-nowrap">
                    <Select className="min-w-[150px]" value={choice.effort} disabled={choice.model !== 'claude'} onChange={(event) => setTier(tier, { effort: event.target.value as Effort | '' })} aria-label={`${TIER_NAMES[tier]} effort`}>
                      <option value="">{choice.model === 'claude' ? `Default (${claude.defaultEffort ?? 'none'})` : choice.model ? 'None' : `Default (${current.effort ?? 'none'})`}</option>
                      {page.models.efforts.map((effort) => <option key={effort} value={effort}>{effort}</option>)}
                    </Select>
                  </td>
                  <td className="is-num adm-num">{priced ? `${perMillion(priced.input)} / ${perMillion(priced.output)}` : '—'}</td>
                  <td className="is-nowrap"><span className="adm-muted">{SOURCE_WORD[current.source]}</span></td>
                </tr>
              );
            })}</tbody>
          </table>
        </TableScroll>
      </Panel>

      <Panel title="OpenRouter routing" sub="Used only when a slot runs an OpenRouter model. Every request asks OpenRouter for zero-data-retention hosts that do not train on prompts.">
        <div className="flex flex-col gap-3">
          <div className="sm:max-w-[460px]">
            <Field label="Host order" help={`Hosts tried first, in order. Empty = the server default (${page.routing.defaults.join(', ')}). “any” = any zero-retention host.`} error={hostsOk ? null : 'Use OpenRouter host names like fireworks, google-vertex.'}>
              <Input value={form.hosts} onChange={(event) => setForm((current) => ({ ...current, hosts: event.target.value }))} placeholder={page.routing.providers.length ? page.routing.providers.join(', ') : 'any'} spellCheck={false} aria-label="OpenRouter host order" />
            </Field>
          </div>
          <p className="adm-muted text-[13px]">In force now: {page.routing.providers.length ? page.routing.providers.join(' → ') : 'any zero-retention host'} ({SOURCE_WORD[page.routing.source]}).</p>
          {hosts !== null && hosts.length === 0 && <Callout tone="warn">“any” lets OpenRouter pick any zero-retention host. Customer code may go to hosts we have not checked one by one.</Callout>}
          {unchecked.length > 0 && <Callout tone="warn">{unchecked.join(', ')} {unchecked.length === 1 ? 'is' : 'are'} not on our checked list ({page.routing.zdrHosts.join(', ')}). A host that keeps data is skipped, but check its policy before you send customer code there.</Callout>}
        </div>
      </Panel>

      <div className="flex flex-wrap items-center gap-3">
        <Button type="submit" disabled={!dirty || !hostsOk || busy === 'roles'}>{busy === 'roles' ? <Spin /> : <Save />} Save models and routing</Button>
        {dirty && <span className="adm-muted text-[13px]">Unsaved changes</span>}
      </div>
    </form>
  );
}

/* ---------- Builds at the same time ---------- */

/** The form's text per field ('' = back to the default). */
type SlotsForm = { server: string; plans: Record<SlotPlan, string> };
const slotsFormOf = (slots: BuildSlots): SlotsForm => ({
  server: slots.server.source === 'admin' ? String(slots.server.value) : '',
  plans: Object.fromEntries(slots.plans.map((plan) => [plan.id, plan.source === 'admin' ? String(plan.value) : ''])) as Record<SlotPlan, string>,
});
const slotNumber = (text: string, max: number): number | null | undefined => {
  if (!text.trim()) return null;
  const value = Number(text);
  return Number.isInteger(value) && value >= 1 && value <= max ? value : undefined;
};
/** The PUT /ai/slots body for what changed (null = back to the default). */
export function slotsChange(saved: SlotsForm, next: SlotsForm, max: number): SlotsChange | null {
  const change: SlotsChange = {};
  if (next.server.trim() !== saved.server.trim()) { const value = slotNumber(next.server, max); if (value === undefined) return null; change.server = value; }
  for (const plan of Object.keys(next.plans) as SlotPlan[]) {
    if (next.plans[plan].trim() === saved.plans[plan].trim()) continue;
    const value = slotNumber(next.plans[plan], max);
    if (value === undefined) return null;
    change.plans = { ...change.plans, [plan]: value };
  }
  return change;
}

function SlotsForm({ page, onPage }: { page: AiEnginePageData; onPage: (page: AiEnginePageData) => void }) {
  const { slots } = page;
  const saved = useMemo(() => slotsFormOf(slots), [slots]);
  const [form, setForm] = useState<SlotsForm>(saved);
  useEffect(() => { setForm(saved); }, [saved]);
  const { busy, run } = useRun();
  const change = slotsChange(saved, form, slots.max);
  const dirty = JSON.stringify(form) !== JSON.stringify(saved);
  const bad = (text: string) => slotNumber(text, slots.max) === undefined;
  const save = async (event: FormEvent) => {
    event.preventDefault();
    if (!change || !dirty) return;
    const answer = await run('slots', () => adminApi.saveAiSlots(change), 'Saved. The queue uses it now.');
    if (answer) onPage(answer.page);
  };
  const stores = slots.buildStores;
  const serverValue = slotNumber(form.server, slots.max) ?? slots.server.defaultValue;
  return (
    <form className="contents" onSubmit={(event) => void save(event)}>
      <Panel title="Builds at the same time" sub="A build starts only when its account is under its number, the server has a free slot, and a build store is free. Other builds wait in the queue, and their card says why. A waiting build holds no credits.">
        <div className="flex flex-col gap-4">
          <div className="sm:max-w-[460px]">
            <Field label="Whole server" help={`Empty = ${slots.server.defaultValue} (${slots.server.source === 'env' ? `server setting ${slots.server.envName}` : 'built-in default'}). From 1 to ${slots.max}.`} error={bad(form.server) ? `A whole number from 1 to ${slots.max}.` : null}>
              <Input type="number" min={1} max={slots.max} step={1} value={form.server} placeholder={String(slots.server.defaultValue)} onChange={(event) => setForm((current) => ({ ...current, server: event.target.value }))} aria-label="Builds at the same time, whole server" />
            </Field>
          </div>
          {stores && stores.total === 0 && <Callout tone="warn">There are no build stores yet. Theme-download builds wait until you add one on <a className="adm-link" href="#admin/build-stores">Build stores</a>.</Callout>}
          {stores && stores.total > 0 && serverValue > stores.total && <Callout tone="warn">The server number is {serverValue}, but there {stores.total === 1 ? 'is 1 build store' : `are ${stores.total} build stores`}. Theme-download builds need a free build store, so at most {stores.total} of them run at the same time.</Callout>}
          <TableScroll>
            <table className="adm-table">
              <thead><tr><th>Plan</th><th>Builds at the same time</th><th>Set by</th></tr></thead>
              <tbody>{slots.plans.map((plan) => (
                <tr key={plan.id}>
                  <td className="is-name"><b className="font-semibold">{plan.label}</b>{plan.id === 'owner' && <p className="adm-muted text-[12px]">Accounts in the admin list</p>}{plan.id === 'web' && <p className="adm-muted text-[12px]">Web accounts that pay with credits</p>}</td>
                  <td className="is-nowrap">
                    <Input className="w-[110px]" type="number" min={1} max={slots.max} step={1} value={form.plans[plan.id]} placeholder={String(plan.defaultValue)}
                      onChange={(event) => setForm((current) => ({ ...current, plans: { ...current.plans, [plan.id]: event.target.value } }))} aria-label={`${plan.label}: builds at the same time`} aria-invalid={bad(form.plans[plan.id]) || undefined} />
                    {bad(form.plans[plan.id]) && <p className="text-[12px] text-destructive">1 to {slots.max}</p>}
                  </td>
                  <td className="is-nowrap"><span className="adm-muted">{plan.source === 'admin' ? 'Set here' : `Default (${plan.defaultValue})`}</span></td>
                </tr>
              ))}</tbody>
            </table>
          </TableScroll>
          <p className="adm-muted text-[12.5px]">In force now: {slots.server.value} for the whole server{stores ? `, ${stores.free} of ${stores.total} build stores free` : ''}. Running builds keep going when you lower a number; it applies to the next build that starts.</p>
          <div className="flex flex-wrap items-center gap-3">
            <Button type="submit" disabled={!dirty || !change || busy === 'slots'}>{busy === 'slots' ? <Spin /> : <Save />} Save builds at the same time</Button>
            {dirty && <span className="adm-muted text-[13px]">Unsaved changes</span>}
          </div>
        </div>
      </Panel>
    </form>
  );
}

/* ---------- Money ---------- */

function MoneyPanel({ page }: { page: AiEnginePageData }) {
  const { today } = page.money;
  return (
    <Panel title="Money" sub="What builds may cost and what the AI cost today. Prices come from the engine’s own price table.">
      <div className="flex flex-col gap-5">
        <Facts cells={[
          { label: 'Budget per build', value: `$${page.money.defaultBudgetUsd.toFixed(2)}`, sub: <>Default for new accounts. Change it in <a className="adm-link" href="#admin/settings">Settings</a>.</> },
          { label: 'Today: Anthropic', value: cost(today.anthropicUsd), sub: 'AI cost since 00:00 UTC' },
          { label: 'Today: OpenRouter', value: cost(today.openRouterUsd), sub: `${today.calls.toLocaleString('en-US')} AI calls in all` },
        ]} />
        <TableScroll>
          <table className="adm-table">
            <thead><tr><th>Model</th><th>Provider</th><th className="is-num">Input</th><th className="is-num">Output</th><th className="is-num">Cache read</th></tr></thead>
            <tbody>
              {page.models.claude.map((entry) => <tr key={entry.id}><td className="is-name"><b className="font-semibold">{entry.name}</b></td><td>Anthropic</td><td className="is-num adm-num">{perMillion(entry.rates.input)}</td><td className="is-num adm-num">{perMillion(entry.rates.output)}</td><td className="is-num adm-num">{perMillion(entry.rates.cacheRead)}</td></tr>)}
              {page.models.openRouter.map((entry) => <tr key={entry.id}><td className="is-name"><b className="font-semibold">{entry.name}</b><p className="adm-muted mm-mono text-[12px]">{entry.id}</p></td><td>OpenRouter</td><td className="is-num adm-num">{perMillion(entry.rates.input)}</td><td className="is-num adm-num">{perMillion(entry.rates.output)}</td><td className="is-num adm-num">{perMillion(entry.rates.cacheRead)}</td></tr>)}
            </tbody>
          </table>
        </TableScroll>
        <p className="adm-muted text-[12.5px]">Dollars per 1 million tokens. Customers pay credits: the AI cost times the credit markup.</p>
      </div>
    </Panel>
  );
}
