// Builds & usage (#admin/builds): per account, the stores and builds on the web app and the desktop
// app, what is queued and running now, AI tokens and cost, credits spent — so the owner can pick
// people for free gifts. "Top users" sorts the table; "Give credit" opens that customer's Credits tab
// (the existing add-credits form, no new money path); "Export CSV" saves every matching row.
// Data: GET /api/hosted/admin/insights/accounts and /queue (server/hosted/admin-insights.ts).
import { useCallback, useEffect, useRef, useState } from 'react';
import { ArrowDown, ArrowUp, Download, Gift, Hourglass, Layers, RotateCw } from 'lucide-react';
import { Button, Select } from '../../factory/ui';
import { Callout, Chips, Empty, Facts, LoadError, PageHeader, Pager, Panel, Pill, RowsSkeleton, SearchBox, Spin, TableScroll, agoText, centsText, dateTimeText, plural, usdText, useDebounced } from './parts';
import { CustomerLink, customerHref } from './words';
import { VERSION_WORD, aiUsdText, elapsedText, insightsApi, insightsCsvHref, scoreText, tokensText, type InsightPage, type InsightRow, type QueueAnswer } from './insights-api';
import './insights.css';

const PAGE = 50;
const CHIPS = [
  { id: 'all', label: 'All' }, { id: 'web', label: 'Web' }, { id: 'desktop', label: 'Desktop' }, { id: 'both', label: 'Both' },
  { id: 'active30', label: 'Active, 30 days' }, { id: 'building', label: 'Building now' }, { id: 'none', label: 'No builds' },
];
/** "Top users": three ways to rank people for gifts, plus the plain view. */
const TOP = [
  { id: '-last', label: 'Latest activity' },
  { id: '-builds', label: 'Top users: most builds' },
  { id: '-paid', label: 'Top users: most spent' },
  { id: '-active30', label: 'Top users: most active, 30 days' },
];

/** Every column, so phones (where the table turns into cards with no headers) can still sort by it. */
const COLUMNS = [
  { id: 'email', label: 'Account, A to Z' },
  { id: '-stores', label: 'Stores, most first' },
  { id: '-builds', label: 'Builds, most first' },
  { id: '-running', label: 'Running now, most first' },
  { id: '-last', label: 'Last build, newest first' },
  { id: '-tokens', label: 'AI tokens, most first' },
  { id: '-cost', label: 'AI cost, highest first' },
  { id: '-credits', label: 'Credits spent, most first' },
  { id: '-paid', label: 'Paid, most first' },
  { id: '-score', label: 'Best match first' },
];

export function BuildsPage() {
  const [q, setQ] = useState('');
  const query = useDebounced(q.trim(), 300);
  const [filter, setFilter] = useState('all');
  const [sort, setSort] = useState('-last');
  const [offset, setOffset] = useState(0);
  const [data, setData] = useState<InsightPage | null>(null);
  const [error, setError] = useState<unknown>(null);
  const [busy, setBusy] = useState(false);
  const seq = useRef(0);
  const load = useCallback(async (fresh = false) => {
    const id = ++seq.current;
    setBusy(true);
    try {
      const answer = await insightsApi.accounts({ q: query || undefined, filter, sort, limit: PAGE, offset, ...(fresh ? { fresh: 1 } : {}) });
      if (id === seq.current) { setData(answer); setError(null); }
    } catch (caught) { if (id === seq.current) setError(caught); }
    finally { if (id === seq.current) setBusy(false); }
  }, [query, filter, sort, offset]);
  useEffect(() => { void load(); }, [load]);
  useEffect(() => { setOffset(0); }, [query, filter, sort]);
  const sortBy = (key: string) => setSort((current) => (current === `-${key}` ? key : `-${key}`));
  // The menu shows the current sort when it is one of its rows; a reversed column sort shows "Sorted by a column".
  const top = TOP.some((entry) => entry.id === sort) || COLUMNS.some((entry) => entry.id === sort) ? sort : '';

  return (
    <div className="adm-page">
      <PageHeader title="Builds & usage" count={data ? data.totals.accounts : null}
        sentence="Per account: stores, builds, the build queue, AI tokens and what they spent, on the web app and the desktop app. Use it to pick people for a free gift."
        actions={<>
          <Button variant="outline" onClick={() => void load(true)} disabled={busy}>{busy ? <Spin /> : <RotateCw />} Refresh</Button>
          <Button variant="outline" disabled={!data?.total} onClick={() => { window.location.href = insightsCsvHref({ q: query || undefined, filter, sort }); }}><Download /> Export CSV</Button>
        </>} />
      {data && <TotalsStrip data={data} />}
      <QueuePanel />
      <Panel title="Accounts" sub="Sorted by the column you pick. Desktop AI runs on the customer's own AI account: those tokens and that cost are theirs, not ours.">
        <div className="adm-toolbar">
          <div className="adm-toolbar__row">
            <SearchBox value={q} onChange={setQ} placeholder="Search email, name or company" />
            <label className="ins-top"><span className="sr-only">Rank by</span>
              <Select value={top} onChange={(event) => setSort(event.target.value || '-last')} aria-label="Rank by">
                {!top && <option value="">Sorted by a column</option>}
                {TOP.map((entry) => <option key={entry.id} value={entry.id}>{entry.label}</option>)}
                <optgroup label="Sort by column">
                  {COLUMNS.filter((entry) => !TOP.some((t) => t.id === entry.id)).map((entry) => <option key={entry.id} value={entry.id}>{entry.label}</option>)}
                </optgroup>
              </Select>
            </label>
          </div>
          <Chips chips={CHIPS} value={filter} onChange={setFilter} counts={data?.counts} />
          <p className="adm-num" role="status">{!data ? 'Loading…' : `${plural(data.total, 'account')}${busy ? ' · loading…' : ''} · updated ${agoText(data.generatedAt)}`}</p>
        </div>
        {data?.cloudNote && <div className="mb-3"><Callout tone="warn" title="Some numbers are missing">{data.cloudNote}</Callout></div>}
        {error ? <LoadError what="Builds & usage" error={error} onRetry={() => void load()} />
          : !data ? <RowsSkeleton rows={8} label="Loading the accounts" />
          : data.items.length === 0 ? (
            query || filter !== 'all'
              ? <Empty title="No account matches" why={query ? `Nothing matches “${query}” here.` : 'Nobody is in this group right now.'} action={<Button size="sm" variant="outline" onClick={() => { setQ(''); setFilter('all'); }}>Show all accounts</Button>} />
              : <Empty icon={<Layers />} title="No accounts yet" why="Accounts show here with their builds after they sign up." />
          ) : (
            <>
              <AccountsTable data={data} sort={sort} onSort={sortBy} />
              <Pager page={Math.floor(data.offset / PAGE) + 1} pageSize={PAGE} total={data.total} onPage={(page) => setOffset((page - 1) * PAGE)} busy={busy} />
            </>
          )}
      </Panel>
    </div>
  );
}

function TotalsStrip({ data }: { data: InsightPage }) {
  const t = data.totals;
  return (
    <Facts cells={[
      { label: 'Accounts', value: t.accounts.toLocaleString('en-US'), sub: data.filter !== 'all' || data.total !== t.accounts ? 'in this view' : undefined },
      { label: 'Stores', value: (t.webStores + t.desktopStores).toLocaleString('en-US'), sub: `${t.webStores.toLocaleString('en-US')} web · ${data.desktopKnown ? t.desktopStores.toLocaleString('en-US') : '—'} desktop` },
      { label: 'Builds', value: t.builds.toLocaleString('en-US'), sub: `${t.finished.toLocaleString('en-US')} finished · ${t.failed.toLocaleString('en-US')} failed · ${t.running + t.queued} now` },
      { label: 'AI tokens', value: tokensText(t.tokensIn + t.tokensOut), sub: `${tokensText(t.tokensIn)} in · ${tokensText(t.tokensOut)} out` },
      { label: 'AI cost (web)', value: aiUsdText(t.aiCostUsd), sub: `Desktop, their own AI: ${data.desktopKnown ? aiUsdText(t.ownAiCostUsd) : '—'}` },
      { label: 'Credits spent', value: usdText(t.creditsSpentUsd), sub: `Paid ${centsText(t.paidCents)}` },
    ]} />
  );
}

function SortHead({ id, label, sort, onSort, num, title }: { id: string; label: string; sort: string; onSort: (key: string) => void; num?: boolean; title?: string }) {
  const active = sort.replace(/^-/, '') === id;
  const down = sort.startsWith('-');
  return (
    <th className={num ? 'is-num' : undefined} aria-sort={active ? (down ? 'descending' : 'ascending') : 'none'} title={title}>
      <button type="button" className="ins-sort" data-active={active || undefined} onClick={() => onSort(id)}>
        {label}{active ? (down ? <ArrowDown aria-hidden /> : <ArrowUp aria-hidden />) : null}
      </button>
    </th>
  );
}

function AccountsTable({ data, sort, onSort }: { data: InsightPage; sort: string; onSort: (key: string) => void }) {
  const t = data.totals;
  const head = (id: string, label: string, num = true, title?: string) => <SortHead id={id} label={label} sort={sort} onSort={onSort} num={num} title={title} />;
  return (
    <TableScroll stickyMenu>
      <table className="adm-table ins-table">
        <thead>
          <tr>
            {head('email', 'Account', false)}
            {head('stores', 'Stores', true, 'Web stores connected · desktop stores built')}
            {head('builds', 'Builds', true, 'All builds; finished and failed under it')}
            {head('running', 'Now', true, 'Running now · waiting in the queue')}
            {head('last', 'Last build', false)}
            {head('tokens', 'AI tokens in / out', true)}
            {head('cost', 'AI cost', true, 'Web: our AI cost. Desktop: their own AI account (estimated).')}
            {head('credits', 'Credits spent')}
            {head('paid', 'Paid')}
            {head('score', 'Best match')}
            <th className="adm-menu-col adm-menu-col--wide"><span className="sr-only">Give credit</span></th>
          </tr>
        </thead>
        <tbody>
          <tr className="ins-total">
            <td className="is-name">All {plural(t.accounts, 'account')}</td>
            <td className="is-num">{t.webStores} · {data.desktopKnown ? t.desktopStores : '—'}</td>
            <td className="is-num">{t.builds.toLocaleString('en-US')}<span className="is-sub">{t.finished.toLocaleString('en-US')} finished · {t.failed.toLocaleString('en-US')} failed</span></td>
            <td className="is-num">{t.running} running<span className="is-sub">{t.queued} queued</span></td>
            <td />
            <td className="is-num">{tokensText(t.tokensIn)} / {tokensText(t.tokensOut)}</td>
            <td className="is-num">{aiUsdText(t.aiCostUsd)}<span className="is-sub">{data.desktopKnown ? `${aiUsdText(t.ownAiCostUsd)} theirs` : '—'}</span></td>
            <td className="is-num">{usdText(t.creditsSpentUsd)}</td>
            <td className="is-num">{centsText(t.paidCents)}</td>
            <td />
            <td className="adm-menu-col adm-menu-col--wide" />
          </tr>
          {data.items.map((row) => <AccountRow key={row.id} row={row} desktopKnown={data.desktopKnown} />)}
        </tbody>
      </table>
    </TableScroll>
  );
}

function AccountRow({ row, desktopKnown }: { row: InsightRow; desktopKnown: boolean }) {
  const d = row.desktop;
  const hasDesktop = Boolean(d?.builds);
  // Desktop tokens: "—" when none of their builds sent them (an older desktop app).
  const ownCost = hasDesktop ? (d!.aiCostUsd == null ? '— their AI' : `${aiUsdText(d!.aiCostUsd)} their AI`) : null;
  return (
    <tr>
      <td className="is-name">
        <span className="ins-who"><CustomerLink id={row.id} tab="builds">{row.name || row.email}</CustomerLink><Pill tone={row.version === 'both' ? 'info' : 'neutral'}>{VERSION_WORD[row.version]}</Pill></span>
        <span className="is-sub">{[row.name ? row.email : null, row.company].filter(Boolean).join(' · ') || (row.createdAt ? `Joined ${agoText(row.createdAt)}` : '')}</span>
      </td>
      <td className="is-num">{row.stores.web} · {row.stores.desktop ?? '—'}</td>
      <td className="is-num"><span className="ins-strong">{row.builds.total}</span>{row.builds.total ? <span className="is-sub">{row.builds.finished} finished{row.builds.failed ? <> · <span style={{ color: 'var(--mm-red)' }}>{row.builds.failed} failed</span></> : null}</span> : null}</td>
      <td className="is-num">{row.builds.running ? <span className="ins-live">{row.builds.running} running</span> : row.builds.queued ? null : <span className="adm-muted">—</span>}{row.builds.queued ? <span className="is-sub">{row.builds.queued} queued</span> : null}</td>
      <td className="is-nowrap adm-num" title={row.lastBuildAt ?? undefined}>{agoText(row.lastBuildAt)}{row.active30 ? <span className="is-sub">{row.active30} in 30 days</span> : null}</td>
      <td className="is-num">{!row.web.builds && hasDesktop && d!.tokensIn == null ? '—' : <>{tokensText(row.tokensIn)} / {tokensText(row.tokensOut)}{hasDesktop && d!.tokensIn == null ? <span className="is-sub">desktop: —</span> : null}</>}</td>
      <td className="is-num">{row.web.builds ? aiUsdText(row.web.aiCostUsd) : '—'}{ownCost ? <span className="is-sub">{ownCost}</span> : !desktopKnown && row.version !== 'web' ? <span className="is-sub">desktop: —</span> : null}</td>
      <td className="is-num">{usdText(row.web.creditsSpentUsd)}</td>
      <td className="is-num">{centsText(row.paidCents)}</td>
      <td className="is-num">{scoreText(row.bestScore)}</td>
      <td className="adm-menu-col adm-menu-col--wide">
        <Button size="sm" variant="outline" className="ins-gift" title="Give credit (opens their Credits tab)" onClick={() => { window.location.hash = customerHref(row.id, 'credits'); }} aria-label={`Give credit to ${row.email}`}><Gift /><span className="ins-gift__word">Give credit</span></Button>
      </td>
    </tr>
  );
}

/** What is queued and running now, web and desktop. Refreshes every 15 seconds while the page is open. */
function QueuePanel() {
  const [data, setData] = useState<QueueAnswer | null>(null);
  const [error, setError] = useState<unknown>(null);
  const load = useCallback(async () => { try { setData(await insightsApi.queue()); setError(null); } catch (caught) { setError(caught); } }, []);
  useEffect(() => {
    void load();
    const timer = window.setInterval(() => { if (document.visibilityState === 'visible') void load(); }, 15_000);
    return () => window.clearInterval(timer);
  }, [load]);
  const items = data?.items ?? [];
  const running = items.filter((item) => item.state === 'running').length;
  return (
    <Panel title="Build queue now" sub={data ? `${running} running · ${items.length - running} waiting. Updates every 15 seconds (last ${dateTimeText(data.generatedAt)}).` : 'Updates every 15 seconds.'}>
      {data?.cloudNote && <div className="mb-3"><Callout tone="info">{data.cloudNote}</Callout></div>}
      {error ? <LoadError what="The build queue" error={error} onRetry={() => void load()} />
        : !data ? <RowsSkeleton rows={3} label="Loading the queue" />
        : items.length === 0 ? <Empty icon={<Hourglass />} title="Nothing is queued or running" why="Web builds waiting for a free slot and builds running on the web or the desktop app show here." />
        : (
          <TableScroll>
            <table className="adm-table">
              <thead><tr><th>Account</th><th>Build</th><th>Stage</th><th>Started</th><th className="is-num">Elapsed</th><th className="is-num">AI cost so far</th></tr></thead>
              <tbody>{items.map((item) => (
                <tr key={`${item.kind}-${item.id}`}>
                  <td className="is-name"><CustomerLink id={item.accountId} tab="builds">{item.email ?? item.accountId}</CustomerLink><span className="is-sub">{item.kind === 'web' ? 'Web' : 'Desktop'}</span></td>
                  <td className="is-name">{item.build}<span className="is-sub">{item.store ?? 'No store'}</span></td>
                  <td className="ins-stage">
                    <Pill tone={item.state === 'running' ? 'ok' : 'info'}>{item.state === 'running' ? 'Running' : `Waiting${item.position ? ` · #${item.position}` : ''}`}</Pill>
                    <span className="is-sub">{item.stage}{item.detail ? ` · ${item.detail}` : ''}</span>
                  </td>
                  <td className="is-nowrap adm-num">{dateTimeText(item.startedAt)}</td>
                  <td className="is-num">{item.state === 'running' ? elapsedText(item.elapsedSec) : '—'}</td>
                  <td className="is-num">{aiUsdText(item.aiCostUsd)}{item.ownAccount ? <span className="is-sub">their AI</span> : null}</td>
                </tr>
              ))}</tbody>
            </table>
          </TableScroll>
        )}
    </Panel>
  );
}
