// One customer's stores and builds, web and desktop, read-only: the top of the Builds tab on the
// customer page. Data: GET /api/hosted/admin/insights/accounts/:id (server/hosted/admin-insights.ts).
import { useCallback, useEffect, useState } from 'react';
import { Layers, Store } from 'lucide-react';
import { Callout, Empty, LoadError, Panel, Pill, RowsSkeleton, TableScroll, dateText, dateTimeText, usdText, type Tone } from './parts';
import { aiUsdText, insightsApi, scoreText, tokensText, type AccountBuildsAnswer } from './insights-api';
import './insights.css';

const DESKTOP_STATE: Record<string, { word: string; tone: Tone }> = {
  running: { word: 'Running', tone: 'ok' }, stopped: { word: 'Stopped (no news)', tone: 'neutral' }, done: { word: 'Finished', tone: 'ok' }, failed: { word: 'Stopped: needs attention', tone: 'danger' },
};
const webTone = (status: string): Tone => (['converged', 'exhausted', 'checked'].includes(status) ? 'ok' : ['blocked', 'aborted', 'failed'].includes(status) ? 'danger' : ['queued', 'scaffolding', 'cloning', 'qa_running', 'fixing'].includes(status) ? 'info' : 'neutral');

interface Line { key: string; at: string | null; version: 'Web' | 'Desktop'; name: string; store: string | null; status: { word: string; tone: Tone }; score: number | null; tokensIn: number | null; tokensOut: number | null; aiCostUsd: number | null; own: boolean; creditsUsd: number | null; detail?: string | null }

export function AccountBuilds({ accountId }: { accountId: string }) {
  const [data, setData] = useState<AccountBuildsAnswer | null>(null);
  const [error, setError] = useState<unknown>(null);
  const load = useCallback(async () => { try { setData(await insightsApi.account(accountId)); setError(null); } catch (caught) { setError(caught); } }, [accountId]);
  useEffect(() => { void load(); }, [load]);
  if (error) return <LoadError what="Stores and builds" error={error} onRetry={() => void load()} />;
  if (!data) return <RowsSkeleton rows={4} label="Loading stores and builds" />;

  const lines: Line[] = [
    ...data.web.builds.map((build): Line => ({ key: `w-${build.id}`, at: build.createdAt, version: 'Web', name: build.name, store: build.store, status: { word: build.statusWord, tone: webTone(build.status) }, score: build.score, tokensIn: build.tokensIn, tokensOut: build.tokensOut, aiCostUsd: build.aiCostUsd, own: false, creditsUsd: build.creditsUsd, detail: build.detail ?? null })),
    ...(data.desktop?.builds ?? []).map((build): Line => ({ key: `d-${build.id}`, at: build.createdAt, version: 'Desktop', name: build.name ?? 'Desktop build', store: build.store, status: DESKTOP_STATE[build.state] ?? { word: build.status, tone: 'neutral' }, score: build.bestScore, tokensIn: build.tokensIn == null ? null : build.tokensIn + (build.cacheRead ?? 0) + (build.cacheWrite ?? 0), tokensOut: build.tokensOut, aiCostUsd: build.aiCostUsd, own: true, creditsUsd: null })),
  ].sort((a, b) => String(b.at ?? '').localeCompare(String(a.at ?? '')));
  const stores = [
    ...data.web.stores.map((store) => ({ key: `w-${store.domain}`, domain: store.domain, version: 'Web', what: `Connected ${dateText(store.createdAt)}${store.label && store.label !== store.domain ? ` · ${store.label}` : ''}` })),
    ...(data.desktop?.stores ?? []).map((store) => ({ key: `d-${store.store}`, domain: store.store, version: 'Desktop', what: `${store.builds} ${store.builds === 1 ? 'build' : 'builds'} · last ${dateText(store.lastBuildAt)}` })),
  ];
  const more = data.desktop && data.desktop.total > data.desktop.builds.length ? data.desktop.total - data.desktop.builds.length : 0;

  return (
    <div className="flex flex-col gap-4">
      {data.cloudNote && <Callout tone="warn">{data.cloudNote}</Callout>}
      <div className="ins-split">
        <Panel title="Stores" sub="Web: stores they connected. Desktop: stores they built for.">
          {stores.length === 0 ? <Empty icon={<Store />} title="No stores yet" /> : (
            <div className="adm-rows">{stores.map((store) => (
              <div key={store.key}>
                <span className="min-w-0 flex-1"><span className="text-[14px] font-semibold" style={{ overflowWrap: 'anywhere' }}>{store.domain}</span><span className="block text-[12.5px] adm-muted">{store.what}</span></span>
                <Pill>{store.version}</Pill>
              </div>
            ))}</div>
          )}
        </Panel>
        <Panel title="All builds" sub={`Newest first. Desktop AI runs on their own AI account: "their AI" numbers are their spend (estimated), not ours. "—" = their app version didn't send it.${more ? ` Showing the newest 100 desktop builds of ${data.desktop!.total}.` : ''}`}>
          {lines.length === 0 ? <Empty icon={<Layers />} title="No builds yet" /> : (
            <TableScroll>
              <table className="adm-table">
                <thead><tr><th>Date</th><th>Build</th><th>Status</th><th className="is-num">Match</th><th className="is-num">Tokens in / out</th><th className="is-num">AI cost</th><th className="is-num">Credits</th></tr></thead>
                <tbody>{lines.map((line) => (
                  <tr key={line.key}>
                    <td className="is-nowrap adm-num">{dateTimeText(line.at)}</td>
                    <td className="is-name">{line.name}<span className="is-sub">{line.version} · {line.store ?? 'no store'}</span></td>
                    <td><Pill tone={line.status.tone}>{line.status.word}</Pill>{line.detail ? <span className="is-sub ins-stop" title={line.detail}>{line.detail}</span> : null}</td>
                    <td className="is-num">{scoreText(line.score)}</td>
                    <td className="is-num">{tokensText(line.tokensIn)} / {tokensText(line.tokensOut)}</td>
                    <td className="is-num">{aiUsdText(line.aiCostUsd)}{line.own ? <span className="is-sub">their AI</span> : null}</td>
                    <td className="is-num">{line.creditsUsd == null ? '—' : usdText(line.creditsUsd)}</td>
                  </tr>
                ))}</tbody>
              </table>
            </TableScroll>
          )}
        </Panel>
      </div>
    </div>
  );
}
