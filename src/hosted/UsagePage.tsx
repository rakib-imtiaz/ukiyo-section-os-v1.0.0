// The owner's Usage page: every AI dollar the service spends — per build (with what the customer was
// charged and the margin), internal calls outside builds, per model and per customer — plus the
// server-wide daily / monthly spend limits. Data: GET /api/hosted/admin/usage (server/hosted/usage.ts).
import { Fragment, useCallback, useEffect, useMemo, useState } from 'react';
import { BarChart3, Boxes, ChevronDown, Cpu, Download, Gauge, RefreshCw, Save, ShieldAlert, Users, Wrench } from 'lucide-react';
import { Button, Card, CardContent, CardDescription, CardHeader, CardTitle, Field, Input, Spinner, useToast } from '../factory/ui';
import { STATUS_META, type JobStatus } from '../factory/types';
import { hostedApi, type UsageDashboard } from './api';

/** AI costs are often fractions of a cent: show 4 decimals below one cent. */
const cost = (usd: number | null | undefined) => (usd == null || !Number.isFinite(usd) ? '—' : usd !== 0 && Math.abs(usd) < 0.01 ? `$${usd.toFixed(4)}`
  : `${usd < 0 ? '-' : ''}$${Math.abs(usd).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`); // $123,456.78, not $123456.78
const int = (value: number) => value.toLocaleString();
const day = (iso: string) => new Date(`${iso}T00:00:00Z`).toLocaleDateString(undefined, { month: 'short', day: 'numeric', timeZone: 'UTC' });
const when = (iso: string) => new Date(iso).toLocaleString(undefined, { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' });
const isoDay = (ms: number) => new Date(ms).toISOString().slice(0, 10);
const shortModel = (id: string) => id.replace(/^claude-/, '').replace(/-(\d+)-(\d+)$/, ' $1.$2');
const PURPOSE: Record<string, string> = {
  build: 'Build', clone: 'Build', fix: 'Fix round', 'store-setup': 'Store setup', internal: 'Internal',
  // A build that runs in steps: one purpose per step kind.
  'build:preflight': 'Getting ready', 'build:inventory': 'Planning', 'build:bootstrap': 'Theme setup', 'build:store-setup': 'Store setup step',
  'build:page': 'Building pages', 'build:verify': 'Checking pages', 'build:final': 'Wrapping up',
  // A web build's fix round in short steps (server/factory/fix-steps.ts).
  'fix:all': 'Fix round, whole site', 'fix:pattern': 'Fix round, repeated differences', 'fix:pages': 'Fix round, pages', 'fix:shared': 'Fix round, shared parts',
};
/** "fix 2" (a fix round's own purpose) → "Fix round 2". */
const purposeLabel = (purpose: string) => PURPOSE[purpose] ?? purpose.replace(/^fix (\d+)$/, 'Fix round $1');
/** A build's status as the customer sees it ("Done", not "converged"). */
const statusLabel = (status: string | null) => (status ? STATUS_META[status as JobStatus]?.label ?? status.replace(/_/g, ' ') : '—');

const RANGES = [
  { id: '7', label: '7 days', days: 7 },
  { id: '30', label: '30 days', days: 30 },
  { id: '90', label: '90 days', days: 90 },
  { id: 'month', label: 'This month', days: 0 },
] as const;
type RangeId = typeof RANGES[number]['id'];

function windowOf(range: RangeId): { from: string; to: string } {
  const now = new Date();
  const to = isoDay(now.getTime());
  if (range === 'month') return { from: isoDay(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1)), to };
  const days = RANGES.find((item) => item.id === range)!.days;
  return { from: isoDay(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()) - (days - 1) * 86_400_000), to };
}

function Meter({ spent, limit }: { spent: number; limit: number | null }) {
  if (limit == null) return <p className="text-[12px] font-medium text-muted-foreground">No limit set</p>;
  const share = Math.min(1, spent / limit);
  const level = spent >= limit ? 'over' : share >= 0.8 ? 'warn' : 'ok';
  return (
    <div className="flex flex-col gap-1.5">
      <div className="u-meter" data-level={level} role="meter" aria-valuemin={0} aria-valuemax={limit} aria-valuenow={spent} aria-label="Share of the limit used"><i style={{ width: `${Math.max(2, share * 100)}%` }} /></div>
      <p className="text-[12px] font-medium text-muted-foreground">{cost(spent)} of {cost(limit)} limit{level === 'over' ? ' — new builds are paused' : ''}</p>
    </div>
  );
}

function Tile({ label, value, sub, children }: { label: string; value: string; sub?: string; children?: React.ReactNode }) {
  return (
    <div className="flex min-w-0 flex-col gap-2 rounded-xl border border-border bg-card p-3.5">
      <p className="text-[11.5px] font-bold uppercase tracking-[0.08em] text-muted-foreground">{label}</p>
      <p className="text-2xl font-bold tabular-nums">{value}</p>
      {sub && <p className="text-[12px] font-medium text-muted-foreground">{sub}</p>}
      {children}
    </div>
  );
}

/** Daily AI cost, stacked: builds (series 1) and internal calls (series 2). One y-axis, hover per day. */
function DailyChart({ data }: { data: UsageDashboard['byDay'] }) {
  const [hover, setHover] = useState<number | null>(null);
  const W = 760; const H = 220; const left = 48; const right = 8; const top = 10; const bottom = 26;
  const max = Math.max(0.01, ...data.map((d) => d.buildsUsd + d.internalUsd));
  const step = niceStep(max / 4);
  const yMax = Math.ceil(max / step) * step;
  const ticks = Array.from({ length: Math.round(yMax / step) + 1 }, (_, i) => i * step);
  const plotW = W - left - right; const plotH = H - top - bottom;
  const slot = plotW / Math.max(1, data.length);
  const barW = Math.max(3, Math.min(28, slot * 0.62));
  const y = (usd: number) => top + plotH - (usd / yMax) * plotH;
  const labelEvery = Math.ceil(data.length / 10);
  const total = data.reduce((sum, d) => sum + d.buildsUsd + d.internalUsd, 0);
  const hovered = hover == null ? null : data[hover];
  return (
    <div className="u-chart">
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`Daily AI cost over ${data.length} days, ${cost(total)} in total. Builds in blue, internal calls in orange.`}>
        {ticks.map((tick) => (
          <g key={tick}>
            <line x1={left} x2={W - right} y1={y(tick)} y2={y(tick)} stroke="var(--u-grid)" strokeWidth={1} />
            <text x={left - 8} y={y(tick)} dy="0.32em" textAnchor="end" fontSize={11} fill="var(--u-axis)">{cost(tick)}</text>
          </g>
        ))}
        {data.map((d, i) => {
          const cx = left + slot * i + slot / 2;
          const x = cx - barW / 2;
          const hB = (d.buildsUsd / yMax) * plotH;
          const hI = (d.internalUsd / yMax) * plotH;
          const gap = hB > 0 && hI > 0 ? 2 : 0;
          return (
            <g key={d.day}>
              {hB > 0 && <rect x={x} y={top + plotH - hB} width={barW} height={Math.max(1, hB)} rx={Math.min(4, barW / 2)} fill="var(--u-s1)" opacity={hover == null || hover === i ? 1 : 0.55} />}
              {hI > 0 && <rect x={x} y={top + plotH - hB - gap - hI} width={barW} height={Math.max(1, hI)} rx={Math.min(4, barW / 2)} fill="var(--u-s2)" opacity={hover == null || hover === i ? 1 : 0.55} />}
              {i % labelEvery === 0 && <text x={cx} y={H - 8} textAnchor="middle" fontSize={11} fill="var(--u-axis)">{day(d.day)}</text>}
              <rect className="u-bar-hit" x={left + slot * i} y={top} width={slot} height={plotH} onMouseEnter={() => setHover(i)} onMouseLeave={() => setHover(null)} />
            </g>
          );
        })}
        <line x1={left} x2={W - right} y1={top + plotH} y2={top + plotH} stroke="var(--u-axis)" strokeWidth={1} opacity={0.5} />
      </svg>
      {hovered && hover != null && (
        // Centred on its bar, except near the card's edges: there it grows inwards instead of past them.
        <div className="u-tip" style={{
          left: `${((left + slot * hover + slot / 2) / W) * 100}%`, top: `${(y(hovered.buildsUsd + hovered.internalUsd) / H) * 100}%`,
          ...(hover >= data.length * 0.75 ? { transform: 'translate(calc(-100% + 12px), calc(-100% - 10px))' } : hover < data.length * 0.25 ? { transform: 'translate(-12px, calc(-100% - 10px))' } : {}),
        }}>
          <b>{day(hovered.day)}</b>
          <div><span className="u-swatch u-s1" /> Builds {cost(hovered.buildsUsd)}</div>
          <div><span className="u-swatch u-s2" /> Internal {cost(hovered.internalUsd)}</div>
          <div>Total <b>{cost(hovered.buildsUsd + hovered.internalUsd)}</b> · {int(hovered.calls)} AI calls</div>
        </div>
      )}
    </div>
  );
}

function niceStep(raw: number) {
  const power = 10 ** Math.floor(Math.log10(Math.max(raw, 1e-6)));
  const scaled = raw / power;
  return (scaled <= 1 ? 1 : scaled <= 2 ? 2 : scaled <= 5 ? 5 : 10) * power;
}

export function UsagePage() {
  const toast = useToast();
  const [range, setRange] = useState<RangeId>('30');
  const [openBuild, setOpenBuild] = useState<string | null>(null); // the build whose cost breakdown is open
  const [data, setData] = useState<UsageDashboard | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [daily, setDaily] = useState('');
  const [monthly, setMonthly] = useState('');
  const [saving, setSaving] = useState(false);
  const window_ = useMemo(() => windowOf(range), [range]);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const next = await hostedApi.usage(window_.from, window_.to);
      setData(next); setError(null);
      setDaily((current) => current || (next.limits.dailyUsd == null ? '' : String(next.limits.dailyUsd)));
      setMonthly((current) => current || (next.limits.monthlyUsd == null ? '' : String(next.limits.monthlyUsd)));
    } catch (err) { setError(err instanceof Error ? err.message : 'Could not load usage.'); }
    finally { setLoading(false); }
  }, [window_]);
  useEffect(() => { void load(); }, [load]);
  // Builds spend while they run: refresh every 30 s while the page is visible.
  useEffect(() => { const timer = globalThis.setInterval(() => { if (!document.hidden) void load(); }, 30_000); return () => globalThis.clearInterval(timer); }, [load]);

  const limitValue = (text: string) => (text.trim() === '' ? null : Number(text));
  const limitsValid = [daily, monthly].every((text) => text.trim() === '' || (Number.isFinite(Number(text)) && Number(text) > 0));
  const saveLimits = async () => {
    if (!limitsValid) return;
    setSaving(true);
    try {
      const { limits } = await hostedApi.saveLimits(limitValue(daily), limitValue(monthly));
      setDaily(limits.dailyUsd == null ? '' : String(limits.dailyUsd)); setMonthly(limits.monthlyUsd == null ? '' : String(limits.monthlyUsd));
      toast.push({ title: 'Limits saved', detail: `Daily ${limits.dailyUsd == null ? 'none' : cost(limits.dailyUsd)} · monthly ${limits.monthlyUsd == null ? 'none' : cost(limits.monthlyUsd)}.`, variant: 'success' });
      void load();
    } catch (err) { toast.push({ title: 'Could not save', detail: err instanceof Error ? err.message : undefined, variant: 'destructive' }); }
    finally { setSaving(false); }
  };

  if (!data && !error) return <div className="flex justify-center py-20"><Spinner className="size-7" /></div>;
  if (!data) return <Card><CardContent className="py-8 text-center text-[14px] font-medium">{error}</CardContent></Card>;

  const charged = data.charged;
  const csvHref = `/api/hosted/admin/usage.csv?from=${window_.from}&to=${window_.to}`;

  return (
    <div className="usage-page mx-auto flex w-full max-w-6xl flex-col gap-5 pb-16">
      <div className="flex flex-wrap items-center gap-2">
        <div className="flex flex-wrap gap-1.5" role="group" aria-label="Time range">
          {RANGES.map((item) => (
            <Button key={item.id} size="sm" variant={range === item.id ? 'default' : 'outline'} onClick={() => setRange(item.id)} aria-pressed={range === item.id}>{item.label}</Button>
          ))}
        </div>
        <span className="ml-auto flex items-center gap-2">
          <span className="text-[12px] font-medium text-muted-foreground">Updated {when(data.generatedAt)} · UTC days</span>
          <Button size="sm" variant="outline" onClick={() => void load()} disabled={loading}>{loading ? <Spinner /> : <RefreshCw />} Refresh</Button>
          {/* The same button as Refresh (owner 2026-12-10: the CSV link was smaller); a link with `download` starts the file. */}
          <Button size="sm" variant="outline" onClick={() => { const link = document.createElement('a'); link.href = csvHref; link.download = ''; link.click(); }}><Download /> CSV</Button>
        </span>
      </div>

      {data.cloudError && <p className="flex items-center gap-2 rounded-xl border border-border bg-card p-3 text-[13px] font-medium"><ShieldAlert className="size-4 shrink-0" /> Charges couldn't be loaded from the account service ({data.cloudError}). AI costs below are complete.</p>}

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Tile label="Today (AI cost)" value={cost(data.totals.today.aiUsd)} sub={`${int(data.totals.today.calls)} AI calls`}><Meter spent={data.limits.todayUsd} limit={data.limits.dailyUsd} /></Tile>
        <Tile label="This month (AI cost)" value={cost(data.totals.month.aiUsd)} sub={`${int(data.totals.month.calls)} AI calls`}><Meter spent={data.limits.monthUsd} limit={data.limits.monthlyUsd} /></Tile>
        <Tile label="Charged to customers" value={cost(charged?.chargedUsd)} sub={charged ? `${int(charged.runs)} build runs in this range · ×${data.markup ?? '—'} markup${charged.untrackedRuns ? ` · ${charged.untrackedRuns} from before cost tracking` : ''}` : 'Not available'} />
        <Tile label="Margin" value={cost(charged?.marginUsd)} sub={charged && charged.untrackedRuns ? 'Charged minus AI cost, for runs whose AI cost was recorded' : charged && charged.chargedUsd > 0 ? `${Math.round((charged.marginUsd / charged.chargedUsd) * 100)}% of what was charged` : 'Charged minus AI cost'} />
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2"><BarChart3 className="size-5" /> AI cost per day</CardTitle>
          <CardDescription>
            {cost(data.totals.window.aiUsd)} in this range: <span className="u-swatch u-s1" /> builds {cost(data.totals.builds.aiUsd)} · <span className="u-swatch u-s2" /> internal calls {cost(data.totals.internal.aiUsd)} · all time {cost(data.totals.allTime.aiUsd)}
          </CardDescription>
        </CardHeader>
        <CardContent>
          {data.totals.window.calls === 0 ? <p className="py-6 text-center text-[13px] font-medium text-muted-foreground">No AI calls in this range yet. Every build, fix round and internal call will show up here.</p> : <DailyChart data={data.byDay} />}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2"><Boxes className="size-5" /> Builds</CardTitle>
          <CardDescription>What each build cost in AI, what the customer was charged, and the margin. Newest first.</CardDescription>
        </CardHeader>
        <CardContent>
          {data.builds.length === 0 ? <p className="py-4 text-center text-[13px] font-medium text-muted-foreground">No builds in this range.</p> : (
            <div className="u-table-wrap">
              <table>
                <thead><tr><th>Last activity</th><th>Build</th><th>Customer</th><th>Status</th><th className="num">Runs</th><th className="num">AI cost</th><th className="num">Charged</th><th className="num">Margin</th><th><span className="sr-only">Where the AI cost went</span></th></tr></thead>
                <tbody>
                  {/* One line per build; "Details" opens where its AI cost went in a row below (owner 2026-12-10:
                      the chips in their own column made every row ~190 px tall and pushed Margin off the card). */}
                  {data.builds.map((build) => {
                    const models = Object.entries(build.byModel).sort((a, b) => b[1] - a[1]);
                    const purposes = Object.entries(build.byPurpose).sort((a, b) => b[1] - a[1]);
                    const open = openBuild === build.jobId;
                    return (
                      <Fragment key={build.jobId}>
                        <tr className={open ? 'is-open' : undefined}>
                          <td>{when(build.last)}</td>
                          <td className="font-semibold u-cut"><span title={build.name}>{build.name}</span></td>
                          <td className="u-cut"><span title={build.account ?? undefined}>{build.account ?? '—'}</span></td>
                          <td title={build.status ?? undefined}>{statusLabel(build.status)}</td>
                          <td className="num">{build.runs || '—'}</td>
                          <td className="num font-semibold">{cost(build.aiUsd)}</td>
                          {build.ownerBuild && build.chargedUsd == null
                            ? <><td className="num text-muted-foreground"><span title="Your own build (an admin account): it skipped the credit check, so no credits were used">Owner build</span></td><td className="num">—</td></>
                            : <><td className="num">{cost(build.chargedUsd)}</td><td className="num">{cost(build.marginUsd)}</td></>}
                          <td className="u-more">
                            {models.length + purposes.length > 0 && (
                              <button type="button" className="u-more__btn" aria-expanded={open} onClick={() => setOpenBuild(open ? null : build.jobId)}>
                                Details <ChevronDown className="size-3.5" />
                              </button>
                            )}
                          </td>
                        </tr>
                        {open && (
                          <tr className="u-detail">
                            <td colSpan={9}>
                              <span className="u-detail__label">Where the AI cost went</span>
                              {models.map(([model, usd]) => <span key={model} className="u-chip">{shortModel(model)} {cost(usd)}</span>)}
                              {purposes.map(([purpose, usd]) => <span key={purpose} className="u-chip">{purposeLabel(purpose)} {cost(usd)}</span>)}
                            </td>
                          </tr>
                        )}
                      </Fragment>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>

      {/* One card per row: side by side, "By AI model" hid Cache read and Cost behind a sideways scroll (owner 2026-12-10). */}
      <div className="grid grid-cols-1 gap-5">
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2"><Cpu className="size-5" /> By AI model</CardTitle>
            <CardDescription>Tokens and cost per model in this range.</CardDescription>
          </CardHeader>
          <CardContent>
            {data.byModel.length === 0 ? <p className="text-[13px] font-medium text-muted-foreground">Nothing yet.</p> : (
              <div className="u-table-wrap"><table>
                <thead><tr><th>Model</th><th className="num">Calls</th><th className="num">Input</th><th className="num">Output</th><th className="num">Cache read</th><th className="num">Cost</th></tr></thead>
                <tbody>{data.byModel.map((row) => (
                  <tr key={row.model}><td className="font-semibold">{shortModel(row.model)}</td><td className="num">{int(row.calls)}</td><td className="num">{int(row.input + row.cacheWrite)}</td><td className="num">{int(row.output)}</td><td className="num">{int(row.cacheRead)}</td><td className="num font-semibold">{cost(row.aiUsd)}</td></tr>
                ))}</tbody>
              </table></div>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2"><Users className="size-5" /> By customer</CardTitle>
            <CardDescription>Build runs that finished in this range{Object.keys(data.creditsIn).length ? ` · credits added: ${Object.entries(data.creditsIn).map(([kind, usd]) => `${kind} ${cost(usd)}`).join(', ')}` : ''}.</CardDescription>
          </CardHeader>
          <CardContent>
            {data.byAccount.length === 0 ? <p className="text-[13px] font-medium text-muted-foreground">No finished build runs yet.</p> : (
              <div className="u-table-wrap"><table>
                <thead><tr><th>Customer</th><th className="num">Runs</th><th className="num">AI cost</th><th className="num">Charged</th><th className="num">Margin</th></tr></thead>
                <tbody>{data.byAccount.map((row) => (
                  <tr key={row.accountId}><td className="font-semibold">{row.email ?? row.accountId}</td><td className="num">{int(row.runs)}</td><td className="num">{row.untrackedRuns === row.runs ? '—' : cost(row.aiCostUsd)}</td><td className="num">{cost(row.chargedUsd)}</td><td className="num">{row.untrackedRuns === row.runs ? '—' : cost(row.marginUsd)}</td></tr>
                ))}</tbody>
              </table></div>
            )}
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2"><Wrench className="size-5" /> Internal AI calls</CardTitle>
          <CardDescription>AI used outside any customer build (service checks, maintenance). {cost(data.totals.internal.aiUsd)} in this range.</CardDescription>
        </CardHeader>
        <CardContent>
          {data.internal.length === 0 ? <p className="text-[13px] font-medium text-muted-foreground">None in this range.</p> : (
            <div className="u-table-wrap"><table>
              <thead><tr><th>When</th><th>What</th><th>Model</th><th className="num">Tokens</th><th className="num">Cost</th></tr></thead>
              <tbody>{data.internal.map((row, index) => (
                <tr key={`${row.session}-${index}`}><td>{when(row.at)}</td><td>{purposeLabel(row.purpose)}</td><td>{shortModel(row.model)}</td><td className="num">{int(row.tokens)}</td><td className="num font-semibold">{cost(row.usd)}</td></tr>
              ))}</tbody>
            </table></div>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2"><Gauge className="size-5" /> Spend limits</CardTitle>
          <CardDescription>The most AI cost the whole service may run up per UTC day and per month, across all customers. When a limit is reached, new builds can't start until the next day (month); builds already running finish within their own budget. Leave empty for no limit.</CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-4">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Field label="Daily limit (USD)" error={daily.trim() !== '' && !(Number(daily) > 0) ? 'A positive amount, or empty.' : null}>
              <Input type="number" min={1} step={1} value={daily} placeholder="No limit" onChange={(event) => setDaily(event.target.value)} aria-label="Daily AI spend limit" />
            </Field>
            <Field label="Monthly limit (USD)" error={monthly.trim() !== '' && !(Number(monthly) > 0) ? 'A positive amount, or empty.' : null}>
              <Input type="number" min={1} step={5} value={monthly} placeholder="No limit" onChange={(event) => setMonthly(event.target.value)} aria-label="Monthly AI spend limit" />
            </Field>
          </div>
          <div><Button onClick={() => void saveLimits()} disabled={saving || !limitsValid}>{saving ? <Spinner className="text-primary-foreground" /> : <Save />} Save limits</Button></div>
          <p className="text-[12px] font-medium text-muted-foreground">AI cost is worked out from each response's token counts at Anthropic's list prices; the Anthropic console stays the final bill. Set a spend limit on the API key there too.</p>
        </CardContent>
      </Card>
    </div>
  );
}
