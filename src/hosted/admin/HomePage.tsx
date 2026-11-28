// Admin Home: what needs the owner now, four numbers (customers, active, revenue in the last 30
// days, open invite codes) and the latest activity. Data: GET /api/hosted/admin/overview.
import { useCallback, useEffect, useState } from 'react';
import { AlertTriangle, CalendarClock, CheckCircle2, CreditCard, Sparkles, Ticket, UserPlus } from 'lucide-react';
import { Button } from '../../factory/ui';
import { adminApi, type Overview } from './api';
import { Empty, Facts, LoadError, PageHeader, Panel, RowsSkeleton, centsText, dateTimeText } from './parts';
import { adminHash } from './route';
import { actionWord, customerHref } from './words';
import { NewCustomerDialog } from './CustomersPage';

const KIND_ICON: Record<string, React.ReactNode> = {
  billing_conflict: <AlertTriangle className="size-4" style={{ color: 'var(--mm-amber)' }} />,
  expiring_7d: <CalendarClock className="size-4" style={{ color: 'var(--mm-amber)' }} />,
  payment_failed: <CreditCard className="size-4" style={{ color: 'var(--mm-red)' }} />,
  invite_used_today: <Ticket className="size-4" style={{ color: 'var(--mm-blue)' }} />,
  new_signup_today: <Sparkles className="size-4" style={{ color: 'var(--mm-blue)' }} />,
};

export function HomePage() {
  const [data, setData] = useState<Overview | null>(null);
  const [error, setError] = useState<unknown>(null);
  const [creating, setCreating] = useState(false);
  const load = useCallback(async () => { try { setData(await adminApi.overview()); setError(null); } catch (caught) { setError(caught); } }, []);
  useEffect(() => { void load(); }, [load]);

  return (
    <div className="adm-page">
      <PageHeader title="Admin" sentence="Your customers, what they bought, invite codes and the installers. Only the owner accounts see this."
        actions={<Button onClick={() => setCreating(true)}><UserPlus /> New customer</Button>} />
      {error ? <LoadError what="The overview" error={error} onRetry={() => void load()} /> : !data ? <RowsSkeleton rows={6} label="Loading the overview" /> : (
        <>
          <Panel title="Needs you" sub={data.needsYou.length ? 'Each line opens the customer it is about.' : undefined}>
            {data.needsYou.length === 0 ? <Empty icon={<CheckCircle2 />} title="Nothing needs you right now." why="Billing problems, access that ends this week and new sign-ups show here." /> : (
              <div className="adm-rows">
                {data.needsYou.map((row, index) => (
                  <div key={`${row.kind}-${row.accountId ?? index}`}>
                    <span aria-hidden className="flex-none">{KIND_ICON[row.kind] ?? <AlertTriangle className="size-4" />}</span>
                    <span className="min-w-0 flex-1 text-[14px]">{row.text}</span>
                    {row.accountId && <a className="adm-link text-[13.5px]" href={customerHref(row.accountId)} title={row.email ?? undefined}>{row.email ?? 'Open'}</a>}
                  </div>
                ))}
              </div>
            )}
          </Panel>
          <div className="adm-facts--kpi">
            <Facts cells={[
              { label: 'Customers', value: data.counts.customers.toLocaleString('en-US'), sub: <a className="adm-link" href={adminHash({ page: 'customers' })}>See all</a> },
              { label: 'Active', value: data.counts.active.toLocaleString('en-US'), sub: `${data.counts.trial.toLocaleString('en-US')} on trial · ${data.counts.expiringSoon.toLocaleString('en-US')} end within 7 days` },
              { label: 'Revenue, last 30 days', value: centsText(data.revenue.last30Cents, data.revenue.currency), sub: data.revenue.mrrCents != null ? `${centsText(data.revenue.mrrCents, data.revenue.currency)} a month in subscriptions` : undefined },
              { label: 'Open invite codes', value: data.counts.openInvites.toLocaleString('en-US'), sub: <a className="adm-link" href={adminHash({ page: 'invites' })}>Invite codes</a> },
            ]} />
          </div>
          <Panel title="Latest activity" right={<a className="adm-link text-[13.5px]" href={adminHash({ page: 'activity' })}>All activity</a>}>
            {data.latest.length === 0 ? <Empty title="No activity yet" why="Sign-ups, payments, invite codes and your own changes show here." /> : (
              <div className="adm-rows">
                {data.latest.map((row) => {
                  const accountId = row.accountId ?? row.account ?? null;
                  return (
                    <div key={row.id}>
                      <span className="adm-when w-32">{dateTimeText(row.at)}</span>
                      <span className="min-w-0 flex-1 text-[14px] font-semibold">{actionWord(row.action)}</span>
                      {accountId && <a className="adm-link text-[13.5px]" href={customerHref(accountId)} title={row.email ?? undefined}>{row.email ?? 'Customer'}</a>}
                    </div>
                  );
                })}
              </div>
            )}
          </Panel>
        </>
      )}
      <NewCustomerDialog open={creating} onClose={() => setCreating(false)} />
    </div>
  );
}
