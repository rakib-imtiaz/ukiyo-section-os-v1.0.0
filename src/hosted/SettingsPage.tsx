// Hosted settings: the account's credits with their history. Since 2026-12-08 there is no "Budget per
// build" card (each build gets its own budget in the "Cost and budget" pop-up, BudgetDialog.tsx) and no
// "Build engine" card (nothing to set): one line shows the starting budget for new builds. "Add credits" (card payment) comes
// back here from Stripe with ?topup=<session id> (or ?topup=cancelled); this page confirms it once,
// and offers "Back to your build" when "Add credits" was pressed on a build or the new-build review.
// Auto-recharge and "Manage billing" (Stripe's customer portal, which returns here) are in Credits.
// Stripe test-mode entries carry a "Test" badge in the credit history.
// Owner notes 2026-12-13: the same topic list as the desktop app's Settings (settings/SettingsLayout.tsx):
// Credits (web only) and General (look and animations, as on the desktop). No keys, no AI prices here.
import { useEffect, useState } from 'react';
import { ArrowLeft, Coins, Settings2, Wallet } from 'lucide-react';
import { Badge, Button, Spinner, useToast } from '../factory/ui';
import { AnimationsRow, Group, LookRow, SettingsLayout, TopicHead, type Look, type SettingsTopic } from '../settings/SettingsLayout';
import { hostedApi, type CreditRequest, type HostedCredits, type HostedSettings, type LedgerEntry } from './api';
import { AddCreditsForm, RequestCreditsForm, holdText, refreshTopupOptions, requestText, takeTopupReturn, useTopupOptions } from './CreditsPill';
import { AutoRechargeCard, ManageBilling } from './AutoRecharge';
import { money } from './mode';

const KIND_LABEL: Record<string, string> = { grant: 'Added by Manasites', adjust: 'Adjusted by Manasites', signup: 'Welcome credits', purchase: 'Credits bought', refund: 'Credits refunded', charge: 'Build' };

/** The ?topup= value Stripe sent the buyer back with (a Checkout Session id, or "cancelled"), once. */
export function topupReturn(search: string): string | null {
  const value = new URLSearchParams(search).get('topup');
  return value && (value === 'cancelled' || /^cs_(test|live)_[A-Za-z0-9_]{1,200}$/.test(value)) ? value : null;
}

type TopicId = 'credits' | 'general';
export const HOSTED_SETTINGS_TOPICS: Array<SettingsTopic<TopicId>> = [
  { id: 'credits', label: 'Credits', icon: <Wallet /> },
  { id: 'general', label: 'General', icon: <Settings2 /> },
];

/** look: the White / Dark switch (HostedApp owns the theme). */
export function HostedSettingsPage({ onChanged, look }: { onChanged: () => void; look?: Look }) {
  const toast = useToast();
  const [topic, setTopic] = useState<TopicId>('credits');
  const [settings, setSettings] = useState<HostedSettings | null>(null);
  const [credits, setCredits] = useState<HostedCredits | null>(null);
  const [ledger, setLedger] = useState<LedgerEntry[]>([]);
  const [holds, setHolds] = useState<{ count: number; usd: number } | null>(null);
  const [requests, setRequests] = useState<CreditRequest[] | null>(null);
  const [topupVersion, setTopupVersion] = useState(0);
  const topups = useTopupOptions(topupVersion);
  // Back from Stripe after "Add credits" on a build: the way back to it (read once).
  const [backTo, setBackTo] = useState<string | null>(() => (topupReturn(window.location.search) ? takeTopupReturn() : null));
  const loadRequests = () => { void hostedApi.creditRequests().then((value) => setRequests(value.requests)).catch(() => {}); };
  const loadCredits = () => { void hostedApi.credits().then((value) => { setCredits(value.credits); setLedger(value.ledger); }).catch(() => {}); };

  useEffect(() => {
    void hostedApi.settings().then(setSettings).catch(() => {});
    loadCredits();
    void hostedApi.me().then((value) => setHolds(value.holds ?? null)).catch(() => {});
    loadRequests();
    // Back from Stripe: confirm the payment once, then take ?topup= out of the address.
    const back = topupReturn(window.location.search);
    if (!back) return;
    window.history.replaceState(null, '', `${window.location.pathname}${window.location.hash || '#settings'}`);
    if (back === 'cancelled') { toast.push({ title: 'Payment cancelled', detail: 'Nothing was charged.', variant: 'default' }); return; }
    void hostedApi.confirmTopup(back).then((answer) => {
      if (answer.status === 'paid' && answer.applied) toast.push({ title: 'Credits added', detail: `${money(answer.creditsUsd ?? 0)} of credits are on your account now.`, variant: 'success' });
      else if (answer.status === 'pending') toast.push({ title: 'Payment in progress', detail: 'Your bank is still confirming it. The credits appear here when it is done.', variant: 'warning' });
      else if (answer.status === 'expired') toast.push({ title: 'Payment not finished', detail: 'The payment page closed before paying. Nothing was charged.', variant: 'default' });
      setCredits(answer.credits);
      loadCredits();
      refreshTopupOptions(); setTopupVersion((value) => value + 1); // test credits bought, "Manage billing"
      onChanged();
    }).catch((error) => toast.push({ title: 'Could not check the payment', detail: error instanceof Error ? error.message : undefined, variant: 'destructive' }));
  // eslint-disable-next-line react-hooks/exhaustive-deps -- once, on open
  }, []);

  if (!settings) return <div className="flex justify-center py-20"><Spinner className="size-7" /></div>;
  const held = holdText(holds, credits?.heldUsd);
  const waiting = requests?.some((entry) => entry.status === 'open') ?? false;

  return (
    <div className="flex w-full flex-col gap-5 pb-16">
      {backTo && (
        <div role="status" className="rise-in flex flex-wrap items-center justify-between gap-3 rounded-xl border border-primary/30 bg-primary/5 p-4 text-[13.5px] font-semibold">
          {/* A build's page (#builds/<id>) or the new-build wizard (#new): "your build". Anywhere else: "where you were". */}
          <span>{/^#(builds\/|new)/.test(backTo) ? 'Your build is waiting. Go back to it to start or resume it.' : 'Credits added. Go back to where you were.'}</span>
          <span className="flex gap-2">
            <Button size="sm" onClick={() => { const target = backTo; setBackTo(null); window.location.hash = target; }}><ArrowLeft /> {/^#(builds\/|new)/.test(backTo) ? 'Back to your build' : 'Go back'}</Button>
            <Button size="sm" variant="ghost" onClick={() => setBackTo(null)}>Stay here</Button>
          </span>
        </div>
      )}
      <SettingsLayout topics={HOSTED_SETTINGS_TOPICS} value={topic} onChange={setTopic}>
      {topic === 'general' && (<>
        <TopicHead icon={<Settings2 />} title="General" intro="How Manasites looks." />
        <Group>
          {look && <LookRow look={look} />}
          <AnimationsRow />
        </Group>
      </>)}
      {topic === 'credits' && (<>
        <TopicHead icon={<Wallet />} title="Credits" intro={topups
          ? 'Credits pay for builds. Buy more below by card. You choose each build’s budget when you start it, and it is charged only what it uses.'
          : 'Credits pay for builds. Ask for more below and Manasites adds them. You choose each build’s budget when you start it, and it is charged only what it uses.'} />
        <div className="st-credits flex flex-col gap-4">
          {credits ? (
            <dl className="st-stats">
              {[['Balance', credits.balanceUsd], ['In use by running builds', credits.heldUsd], ['Free to start builds', credits.availableUsd]].map(([labelText, value]) => (
                <div key={String(labelText)}>
                  <dt>{labelText}</dt>
                  <dd>{money(Number(value))}</dd>
                </div>
              ))}
            </dl>
          ) : <Spinner />}
          {held && <p className="text-[13.5px] font-semibold">{held}</p>}
          <p className="text-[13px] font-medium text-muted-foreground" data-testid="starting-budget">
            Starting budget for new builds: <b className="text-foreground tabular-nums">{money(settings.budgetUsd)}</b>. You change it when you start a build: tick “Use as my starting budget” in the budget pop-up.
          </p>
          {topups && (
            <div className="flex flex-col gap-2 rounded-xl border border-border p-4">
              <p className="text-[14px] font-bold">Add credits</p>
              <AddCreditsForm options={topups} />
            </div>
          )}
          {topups && <AutoRechargeCard />}
          {topups && <ManageBilling options={topups} />}
          {topups === null && (
          <div className="flex flex-col gap-2 rounded-xl border border-border p-4">
            <p className="text-[14px] font-bold">Request credits</p>
            {waiting
              ? <p className="text-[13px] font-medium text-muted-foreground">Your request is waiting for an answer. You can ask again once it is answered.</p>
              : <RequestCreditsForm onSent={() => { loadRequests(); onChanged(); }} />}
            {requests && requests.length > 0 && (
              <ul className="mt-1 flex flex-col gap-1.5" aria-label="Your credit requests">
                {requests.slice(0, 5).map((entry) => <li key={entry.id} className="text-[13px] font-medium"><span className="text-muted-foreground">{new Date(entry.createdAt).toLocaleDateString()} · </span>{requestText(entry)}</li>)}
              </ul>
            )}
          </div>
          )}
          {ledger.length > 0 && (
            <ul className="m-0 flex list-none flex-col divide-y divide-border rounded-xl border border-border p-0" aria-label="Credit history">
              {ledger.map((entry) => (
                <li key={entry.id} className="flex items-center justify-between gap-3 px-4 py-2.5 text-[13px]">
                  {/* On a phone the date goes under the line, so the line itself has room. */}
                  <span className="flex min-w-0 items-center gap-2">
                    <Coins className="size-4 shrink-0 text-muted-foreground" />
                    <span className="flex min-w-0 flex-col">
                      <span className="flex min-w-0 items-center gap-2"><span className="truncate font-semibold">{entry.kind === 'charge' ? `Build: ${entry.note ?? ''}` : entry.note ?? KIND_LABEL[entry.kind] ?? entry.kind}</span>{entry.test && <Badge variant="warning" className="shrink-0">Test</Badge>}</span>
                      <span className="text-[12px] text-muted-foreground sm:hidden">{entry.at ? new Date(entry.at).toLocaleDateString() : ''}</span>
                    </span>
                  </span>
                  <span className="flex shrink-0 items-center gap-3"><span className="hidden text-muted-foreground sm:inline">{entry.at ? new Date(entry.at).toLocaleDateString() : ''}</span><b className={`tabular-nums ${entry.amountUsd < 0 ? '' : 'text-success'}`}>{entry.amountUsd < 0 ? `−${money(-entry.amountUsd)}` : `+${money(entry.amountUsd)}`}</b></span>
                </li>
              ))}
            </ul>
          )}
        </div>
      </>)}
      </SettingsLayout>
    </div>
  );
}
