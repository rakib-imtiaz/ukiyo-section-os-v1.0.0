// AI engine page → Usage: what Manasites' builds used, day by day (tokens, AI time or estimated cost),
// with totals, the builds and the models behind them. Built from the raw feed (GET
// /api/factory/engines/usage); a session saved in parts is counted once. Replaces the old "View all
// usage" pop-up (UsageDetails.tsx, gone 2026-12-13: no pop-ups for the AI engine any more).
import { useEffect, useMemo, useState } from 'react';
import { BarChart3, Download, TriangleAlert } from 'lucide-react';
import { ago, duration, money, tokens, type Usage } from './engineData';

interface ModelTokens { input: number; output: number; cacheRead: number; cacheWrite: number; estUsd?: number | null; reportedUsd?: number | null }
export interface SessionEntry {
  type: 'session'; at: number; kind?: string; jobId?: string | null; jobName?: string | null; sessionId?: string | null;
  inputTokens: number; outputTokens: number; cacheReadTokens: number; cacheWriteTokens: number;
  models?: Record<string, ModelTokens>; costUsd?: number | null; estUsd?: number | null; durationMs?: number | null; partial?: boolean;
}
export type Metric = 'tokens' | 'time' | 'cost';
export type Range = 7 | 30;

const total = (entry: SessionEntry) => entry.inputTokens + entry.outputTokens + entry.cacheReadTokens + entry.cacheWriteTokens;
const cost = (entry: { costUsd?: number | null; estUsd?: number | null }) => entry.costUsd ?? entry.estUsd ?? 0;
/** "opus 5.5" from "claude-opus-5-5-20260101": the model, without the provider's name. */
export const modelName = (id: string) => id.replace(/^claude-/, '').replace(/-\d{8}$/, '').replace(/-(\d+)-(\d+)$/, ' $1.$2').replace(/-(\d+)$/, ' $1');
const startOfDay = (at: number) => { const day = new Date(at); day.setHours(0, 0, 0, 0); return day.getTime(); };

export interface UsageDay { start: number; tokens: number; minutes: number; usd: number }
/** Everything the section shows, for the last `range` days up to `now`. */
export function usageView(entries: SessionEntry[], range: Range, now = Date.now()) {
  const first = startOfDay(now) - (range - 1) * 86_400_000;
  const list = entries.filter((entry) => entry.at >= first);
  // One session saved in several parts (running totals): one row, the longest time.
  const sessions = new Map<string, SessionEntry>();
  for (const entry of list) {
    const key = entry.sessionId ?? `at-${entry.at}`;
    const seen = sessions.get(key);
    if (!seen) { sessions.set(key, { ...entry }); continue; }
    seen.inputTokens += entry.inputTokens; seen.outputTokens += entry.outputTokens; seen.cacheReadTokens += entry.cacheReadTokens; seen.cacheWriteTokens += entry.cacheWriteTokens;
    seen.costUsd = seen.costUsd != null || entry.costUsd != null ? (seen.costUsd ?? 0) + (entry.costUsd ?? 0) : null;
    seen.estUsd = (seen.estUsd ?? 0) + (entry.estUsd ?? 0);
    seen.durationMs = Math.max(seen.durationMs ?? 0, entry.durationMs ?? 0); seen.at = Math.max(seen.at, entry.at);
  }
  const merged = [...sessions.values()];
  const days: UsageDay[] = Array.from({ length: range }, (_, index) => ({ start: first + index * 86_400_000, tokens: 0, minutes: 0, usd: 0 }));
  for (const session of merged) {
    const day = days[Math.min(range - 1, Math.floor((startOfDay(session.at) - first) / 86_400_000))];
    if (!day) continue;
    day.tokens += total(session); day.minutes += (session.durationMs ?? 0) / 60_000; day.usd += cost(session);
  }
  const builds = new Map<string, { name: string; sessions: number; tokens: number; usd: number; minutes: number; last: number }>();
  for (const session of merged) {
    const key = session.jobId ?? session.jobName ?? 'other';
    const row = builds.get(key) ?? { name: session.jobName ?? 'Other', sessions: 0, tokens: 0, usd: 0, minutes: 0, last: 0 };
    row.sessions += 1; row.tokens += total(session); row.usd += cost(session); row.minutes += (session.durationMs ?? 0) / 60_000; row.last = Math.max(row.last, session.at);
    builds.set(key, row);
  }
  const models = new Map<string, { read: number; written: number; usd: number }>();
  for (const entry of list) for (const [id, m] of Object.entries(entry.models ?? {})) {
    const name = modelName(id);
    const row = models.get(name) ?? { read: 0, written: 0, usd: 0 };
    row.read += m.input + m.cacheRead + m.cacheWrite; row.written += m.output; row.usd += m.reportedUsd ?? m.estUsd ?? 0;
    models.set(name, row);
  }
  return {
    days,
    totals: { tokens: days.reduce((sum, day) => sum + day.tokens, 0), minutes: days.reduce((sum, day) => sum + day.minutes, 0), usd: days.reduce((sum, day) => sum + day.usd, 0), sessions: merged.length },
    builds: [...builds.values()].sort((a, b) => b.last - a.last).slice(0, 8),
    buildCount: builds.size,
    models: [...models.entries()].sort((a, b) => b[1].usd - a[1].usd),
  };
}

const trim = (value: number) => String(+value.toFixed(1));
const METRIC: Record<Metric, { label: string; value: (day: UsageDay) => number; format: (value: number) => string; axis: (value: number) => string; unit: string }> = {
  tokens: { label: 'Tokens', value: (day) => day.tokens, format: tokens, axis: (value) => (value >= 1e6 ? `${trim(value / 1e6)}M` : value >= 1e3 ? `${trim(value / 1e3)}k` : String(Math.round(value))), unit: 'tokens' },
  time: { label: 'AI time', value: (day) => day.minutes, format: duration, axis: (value) => (value >= 60 ? `${trim(value / 60)}h` : `${trim(value)}m`), unit: 'of AI time' },
  cost: { label: 'Est. cost', value: (day) => day.usd, format: money, axis: (value) => (value >= 1000 ? `$${trim(value / 1000)}k` : value >= 1 || value === 0 ? `$${trim(value)}` : `$${value.toFixed(2)}`), unit: 'estimated' },
};
/** The scale: up to 3 round steps (1, 2, 2.5 or 5 × 10ⁿ) that cover the highest day. */
export function niceScale(peak: number, count = 3): { top: number; ticks: number[] } {
  if (!(peak > 0)) return { top: 1, ticks: [] };
  const raw = peak / count;
  const power = 10 ** Math.floor(Math.log10(raw));
  const step = ([1, 2, 2.5, 5, 10].find((size) => size * power >= raw * (1 - 1e-9)) ?? 10) * power;
  const steps = Math.max(1, Math.ceil(peak / step - 1e-9));
  return { top: step * steps, ticks: Array.from({ length: steps }, (_, index) => step * (index + 1)) };
}
const dayLabel = (start: number, long = false) => new Date(start).toLocaleDateString('en-US', long ? { weekday: 'short', month: 'short', day: 'numeric' } : { weekday: 'short' });

function Segmented<T extends string | number>({ label, options, value, onChange }: { label: string; options: Array<[T, string]>; value: T; onChange: (value: T) => void }) {
  return (
    <div className="ae-seg" role="radiogroup" aria-label={label}>
      {options.map(([id, text]) => <button key={String(id)} type="button" role="radio" aria-checked={value === id} onClick={() => onChange(id)}>{text}</button>)}
    </div>
  );
}

/** The per-day columns: one series, one axis, a readout on hover or keyboard focus. */
export function UsageChart({ days, metric, range }: { days: UsageDay[]; metric: Metric; range: Range }) {
  const [hover, setHover] = useState<number | null>(null);
  const spec = METRIC[metric];
  const values = days.map(spec.value);
  const peak = Math.max(...values);
  const { top, ticks } = niceScale(peak);
  const peakIndex = peak > 0 ? values.lastIndexOf(peak) : -1;
  const shown = hover ?? null;
  const edge = (index: number) => (index < days.length * 0.2 ? 'is-start' : index > days.length * 0.8 ? 'is-end' : '');
  return (
    <figure className="ae-chart" aria-label={`${spec.label} per day, last ${range} days`}>
      <div className="ae-chart__plot" onPointerLeave={() => setHover(null)}>
        <div className="ae-chart__grid" aria-hidden>
          {[...ticks].reverse().map((tick) => <span key={tick} style={{ bottom: `${(tick / top) * 100}%` }}><small>{spec.axis(tick)}</small></span>)}
          <span style={{ bottom: 0 }}><small>{spec.axis(0)}</small></span>
        </div>
        <div className="ae-chart__cols">
          {days.map((day, index) => {
            const value = values[index];
            return (
              <button key={day.start} type="button" className={`ae-chart__col${hover === index ? ' is-on' : ''}${hover != null && hover !== index ? ' is-dim' : ''}`}
                aria-label={`${dayLabel(day.start, true)}: ${spec.format(value)} ${spec.unit}`}
                onPointerEnter={() => setHover(index)} onFocus={() => setHover(index)} onBlur={() => setHover(null)}>
                <i style={{ height: value > 0 ? `max(3px, ${(value / top) * 100}%)` : '0' }} className={value > 0 ? '' : 'is-zero'} />
                {index === peakIndex && hover == null && <em className={edge(index)} style={{ bottom: `${(value / top) * 100}%` }}>{spec.format(value)}</em>}
              </button>
            );
          })}
        </div>
        {shown != null && (
          <div className={`ae-chart__tip ${edge(shown)}`} style={{ left: `${((shown + 0.5) / days.length) * 100}%` }} role="status">
            <b>{spec.format(values[shown])}</b><span>{dayLabel(days[shown].start, true)}</span>
          </div>
        )}
      </div>
      <div className="ae-chart__x" aria-hidden>
        {days.map((day, index) => <span key={day.start} className={index === days.length - 1 ? 'is-today' : ''}>{range === 7 ? dayLabel(day.start) : index % 5 === (days.length - 1) % 5 ? new Date(day.start).getDate() : ''}</span>)}
      </div>
      <table className="ae-sr">
        <caption>{spec.label} per day</caption>
        <tbody>{days.map((day, index) => <tr key={day.start}><th>{dayLabel(day.start, true)}</th><td>{spec.format(values[index])}</td></tr>)}</tbody>
      </table>
    </figure>
  );
}

export function UsageEmpty() {
  return (
    <div className="ae-empty">
      <span aria-hidden><BarChart3 /></span>
      <div><b>No usage yet</b><small>After your next build you’ll see tokens, AI time and cost here, day by day.</small></div>
    </div>
  );
}

/** The whole Usage section body. entries null: still loading. */
export function UsageBody({ entries, usage, now = Date.now(), initial }: { entries: SessionEntry[] | null; usage: Usage; now?: number; initial?: { range?: Range; metric?: Metric } }) {
  const [range, setRange] = useState<Range>(initial?.range ?? 7);
  const [metric, setMetric] = useState<Metric>(initial?.metric ?? 'tokens');
  const view = useMemo(() => usageView(entries ?? [], range, now), [entries, range, now]);
  const limitRecent = Boolean(usage.lastLimit && now - usage.lastLimit.at < 12 * 3_600_000);
  const limit = usage.lastLimit && (
    <p className={`ae-limit${limitRecent ? ' is-recent' : ''}`}><TriangleAlert aria-hidden />
      <span>Usage limit hit {ago(usage.lastLimit.at, now)}{usage.lastLimit.reset ? `. The AI engine said it resets ${usage.lastLimit.reset}` : ''}. Waiting builds pause until then.</span></p>
  );
  const note = <p className="ae-note">These numbers count only Manasites’ own use. Your plan’s full allowance is in your AI engine account. Costs are estimates at list prices.</p>;
  if (entries && !entries.length && !usage.trackedSince) return <>{limit}<UsageEmpty />{note}</>;
  return (
    <>
      {limit}
      <div className="ae-usage__tools">
        <Segmented label="Show" options={[['tokens', 'Tokens'], ['time', 'AI time'], ['cost', 'Est. cost']]} value={metric} onChange={setMetric} />
        <Segmented label="Range" options={[[7, '7 days'], [30, '30 days']]} value={range} onChange={setRange} />
        <a className="st-btn ae-csv" href="/api/factory/engines/usage.csv" download><Download aria-hidden /> CSV</a>
      </div>
      <dl className="ae-kpis">
        <div><dt>Tokens</dt><dd>{tokens(view.totals.tokens)}</dd></div>
        <div><dt>AI time</dt><dd>{duration(view.totals.minutes)}</dd></div>
        <div><dt>Est. cost</dt><dd>{money(view.totals.usd)}</dd></div>
        <div><dt>Sessions</dt><dd>{view.totals.sessions.toLocaleString('en-US')}</dd><small>{view.buildCount.toLocaleString('en-US')} build{view.buildCount === 1 ? '' : 's'}</small></div>
      </dl>
      {entries == null ? <div className="ae-chart ae-chart--loading" aria-busy="true" /> : <UsageChart days={view.days} metric={metric} range={range} />}
      {entries != null && view.totals.sessions === 0 && <p className="ae-note">Nothing in the last {range} days.</p>}
      {view.builds.length > 0 && (
        <div className="ae-tables">
          <table className="ae-table">
            <caption>By build</caption>
            <thead><tr><th>Build</th><th className="is-opt">Sessions</th><th className="is-opt">AI time</th><th>Tokens</th><th>Est. cost</th></tr></thead>
            <tbody>{view.builds.map((build) => <tr key={build.name + build.last}><td title={build.name}>{build.name}</td><td className="is-opt">{build.sessions}</td><td className="is-opt">{duration(build.minutes)}</td><td>{tokens(build.tokens)}</td><td>{money(build.usd)}</td></tr>)}</tbody>
          </table>
          {view.models.length > 0 && (
            <table className="ae-table">
              <caption>By model</caption>
              <thead><tr><th>Model</th><th>Read</th><th>Written</th><th>Est. cost</th></tr></thead>
              <tbody>{view.models.map(([name, row]) => <tr key={name}><td>{name}</td><td>{tokens(row.read)}</td><td>{tokens(row.written)}</td><td>{money(row.usd)}</td></tr>)}</tbody>
            </table>
          )}
        </div>
      )}
      {note}
    </>
  );
}

/** Loads the raw feed, then shows UsageBody. */
export function UsageSection({ usage, version }: { usage: Usage; version: number }) {
  const [entries, setEntries] = useState<SessionEntry[] | null>(null);
  useEffect(() => {
    let live = true;
    fetch('/api/factory/engines/usage').then((response) => response.json())
      .then((data: { entries?: Array<{ type: string }> }) => { if (live) setEntries((data.entries ?? []).filter((entry): entry is SessionEntry => entry.type === 'session')); })
      .catch(() => { if (live) setEntries([]); });
    return () => { live = false; };
  }, [version]);
  return <UsageBody entries={entries} usage={usage} />;
}
