// Security: accounts whose use doesn't look like one team on its own computers (shared sign-ins,
// too many networks or machines, a copied install). Nothing here blocks anyone; the owner looks,
// then turns access off on the customer's page if needed.
// Data: GET /api/hosted/admin/security/flags?hours= (the Cloud's /v1/admin/security/flags).
import { useCallback, useEffect, useState } from 'react';
import { RotateCw, ShieldCheck } from 'lucide-react';
import { Button } from '../../factory/ui';
import { adminApi, planLabel, type FlagSeverity, type SecurityFlags } from './api';
import { Chips, Empty, LoadError, PageHeader, Panel, Pill, RowsSkeleton, Spin, TableScroll, dateTimeText, plural, type Tone } from './parts';
import { CustomerLink } from './words';

const WINDOWS = [{ id: '24', label: 'Last 24 hours' }, { id: '168', label: 'Last 7 days' }, { id: '720', label: 'Last 30 days' }];
const SEVERITY: Record<FlagSeverity, { word: string; tone: Tone }> = { high: { word: 'High', tone: 'danger' }, medium: { word: 'Medium', tone: 'warn' }, low: { word: 'Low', tone: 'neutral' } };
const RANK: Record<FlagSeverity, number> = { high: 3, medium: 2, low: 1 };

/** The worst severity among an account's flags. */
export function worstSeverity(flags: Array<{ severity: FlagSeverity }>): FlagSeverity {
  return flags.reduce<FlagSeverity>((worst, flag) => (RANK[flag.severity] > RANK[worst] ? flag.severity : worst), 'low');
}

export function SecurityPage() {
  const [hours, setHours] = useState('24');
  const [report, setReport] = useState<SecurityFlags | null>(null);
  const [error, setError] = useState<unknown>(null);
  const [busy, setBusy] = useState(false);
  const load = useCallback(async (window: string) => {
    setBusy(true);
    try { setReport(await adminApi.securityFlags(Number(window))); setError(null); } catch (caught) { setError(caught); } finally { setBusy(false); }
  }, []);
  useEffect(() => { setReport(null); void load(hours); }, [hours, load]);
  const accounts = report?.accounts ?? [];
  const windowWord = WINDOWS.find((entry) => entry.id === hours)?.label.toLowerCase() ?? `last ${hours} hours`;
  return (
    <div className="adm-page">
      <PageHeader title="Security" count={report ? accounts.length : null} countTone={accounts.length ? 'warn' : 'neutral'}
        sentence="Accounts that look shared: more networks, computers or sign-ins than their seats explain. Nothing is blocked automatically."
        actions={<Button variant="outline" onClick={() => void load(hours)} disabled={busy}>{busy ? <Spin /> : <RotateCw />} Check again</Button>} />
      <Panel sub={report ? `Checked ${dateTimeText(report.generatedAt)}, covering the ${windowWord}.` : undefined}>
        <div className="adm-toolbar"><Chips chips={WINDOWS} value={hours} onChange={setHours} /></div>
        {error && !report ? <LoadError what="The security flags" error={error} onRetry={() => void load(hours)} />
          : report === null ? <RowsSkeleton />
          : accounts.length === 0 ? <Empty icon={<ShieldCheck />} title="Nothing looks shared" why={`No account was flagged in the ${windowWord}. Flags show here when one team's sign-in is used like several.`} />
          : (
            <TableScroll>
              <table className="adm-table">
                <thead><tr><th>Account</th><th>Level</th><th>What we saw</th><th>Plan</th><th>When</th></tr></thead>
                <tbody>{accounts.map((entry) => {
                  const level = SEVERITY[worstSeverity(entry.flags)];
                  return (
                    <tr key={entry.account.id}>
                      <td className="is-name"><CustomerLink id={entry.account.id}>{entry.account.email ?? entry.account.id}</CustomerLink></td>
                      <td className="is-nowrap"><Pill tone={level.tone}>{level.word}</Pill></td>
                      <td className="is-name">
                        <ul className="flex flex-col gap-1">
                          {entry.flags.map((flag) => <li key={flag.rule} className="text-[13.5px] leading-snug">{flag.message}</li>)}
                        </ul>
                      </td>
                      <td className="is-nowrap">{planLabel(entry.account.plan)} · {plural(entry.account.seats, 'user')}</td>
                      <td className="is-nowrap adm-num">{WINDOWS.find((item) => item.id === hours)?.label ?? `${hours} h`}</td>
                    </tr>
                  );
                })}</tbody>
              </table>
            </TableScroll>
          )}
      </Panel>
    </div>
  );
}
