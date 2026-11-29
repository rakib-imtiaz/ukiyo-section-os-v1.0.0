// Hosted settings: the build engine (always Manasites Engine online, shown as "the Manasites AI engine"),
// "Budget per build", and the account's credits with their history.
import { useEffect, useState } from 'react';
import { Bot, Coins, Gauge, Save, Wallet } from 'lucide-react';
import { Badge, Button, Card, CardContent, CardDescription, CardHeader, CardTitle, Field, Input, Spinner, useToast } from '../factory/ui';
import { hostedApi, type CreditRequest, type HostedCredits, type HostedSettings, type LedgerEntry } from './api';
import { RequestCreditsForm, budgetWorthText, holdText, requestText } from './CreditsPill';
import { money } from './mode';

const KIND_LABEL: Record<string, string> = { grant: 'Added by Manasites', adjust: 'Adjusted by Manasites', signup: 'Welcome credits', purchase: 'Credit pack', refund: 'Credit pack refunded', charge: 'Build' };

export function HostedSettingsPage({ onChanged }: { onChanged: () => void }) {
  const toast = useToast();
  const [settings, setSettings] = useState<HostedSettings | null>(null);
  const [budget, setBudget] = useState('');
  const [credits, setCredits] = useState<HostedCredits | null>(null);
  const [ledger, setLedger] = useState<LedgerEntry[]>([]);
  const [saving, setSaving] = useState(false);
  const [holds, setHolds] = useState<{ count: number; usd: number } | null>(null);
  const [requests, setRequests] = useState<CreditRequest[] | null>(null);
  const loadRequests = () => { void hostedApi.creditRequests().then((value) => setRequests(value.requests)).catch(() => {}); };

  useEffect(() => {
    void hostedApi.settings().then((value) => { setSettings(value); setBudget(value.budgetUsd.toFixed(2)); }).catch(() => {});
    void hostedApi.credits().then((value) => { setCredits(value.credits); setLedger(value.ledger); }).catch(() => {});
    void hostedApi.me().then((value) => setHolds(value.holds ?? null)).catch(() => {});
    loadRequests();
  }, []);

  const amount = Number(budget);
  const valid = Number.isFinite(amount) && amount >= 1 && amount <= (settings?.maxBudgetUsd ?? 500);
  const save = async () => {
    if (!valid) return;
    setSaving(true);
    try { const next = await hostedApi.saveSettings(Math.round(amount * 100) / 100); setSettings(next); setBudget(next.budgetUsd.toFixed(2)); toast.push({ title: 'Saved', detail: `Each build can use up to ${money(next.budgetUsd)} of credits.`, variant: 'success' }); onChanged(); }
    catch (error) { toast.push({ title: 'Could not save', detail: error instanceof Error ? error.message : undefined, variant: 'destructive' }); }
    finally { setSaving(false); }
  };

  if (!settings) return <div className="flex justify-center py-20"><Spinner className="size-7" /></div>;
  const worth = valid ? budgetWorthText(amount, settings.markup) : null;
  const held = holdText(holds, credits?.heldUsd);
  const waiting = requests?.some((entry) => entry.status === 'open') ?? false;

  return (
    <div className="mx-auto flex w-full max-w-2xl flex-col gap-5 pb-16">
      <Card className="rise-in">
        <CardHeader>
          <CardTitle className="flex items-center gap-2"><Bot className="size-5" /> Build engine</CardTitle>
          <CardDescription>Every build runs on the Manasites AI engine. You don’t need an AI account of your own; builds are paid with credits.</CardDescription>
        </CardHeader>
        <CardContent>
          <div className="flex items-center justify-between gap-4 rounded-xl border border-border bg-muted/40 p-4">
            <div><p className="text-[14.5px] font-bold">Manasites AI engine</p><p className="text-[12.5px] font-medium text-muted-foreground">Built in. There is nothing to set up.</p></div>
            <Badge variant="success" className="shrink-0 whitespace-nowrap">In use</Badge>
          </div>
        </CardContent>
      </Card>

      <Card className="rise-in">
        <CardHeader>
          <CardTitle className="flex items-center gap-2"><Gauge className="size-5" /> Budget per build</CardTitle>
          <CardDescription>The most one build may use, in credits. While a build runs, its whole budget is held. When it ends, it is charged only what it used and the rest is free again. A build that reaches its budget stops and keeps everything it built.</CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-4">
          <Field label="Budget per build (USD)" error={!valid ? `Between $1 and ${money(settings.maxBudgetUsd)}.` : null} help={worth ? `${worth}.` : undefined}>
            <Input type="number" min={1} max={settings.maxBudgetUsd} step={0.5} value={budget} onChange={(event) => setBudget(event.target.value)} aria-label="Budget per build" />
          </Field>
          <div><Button onClick={() => void save()} disabled={saving || !valid || Math.abs(amount - settings.budgetUsd) < 0.005}>{saving ? <Spinner className="text-primary-foreground" /> : <Save />} Save</Button></div>
        </CardContent>
      </Card>

      <Card className="rise-in">
        <CardHeader>
          <CardTitle className="flex items-center gap-2"><Wallet className="size-5" /> Credits</CardTitle>
          <CardDescription>Credits pay for builds. You can’t buy credits in the app yet: ask for more below and Manasites adds them. A lower “Budget per build” (above) needs less free credit to start a build.</CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-4">
          {credits ? (
            <div className="grid grid-cols-3 gap-3">
              {[['Balance', credits.balanceUsd], ['In use by running builds', credits.heldUsd], ['Free to start builds', credits.availableUsd]].map(([labelText, value]) => (
                <div key={String(labelText)} className="rounded-xl border border-border bg-card p-3.5">
                  <p className="text-[11.5px] font-bold uppercase tracking-[0.08em] text-muted-foreground">{labelText}</p>
                  <p className="mt-1.5 text-2xl font-bold tabular-nums">{money(Number(value))}</p>
                </div>
              ))}
            </div>
          ) : <Spinner />}
          {held && <p className="text-[13.5px] font-semibold">{held}</p>}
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
          {ledger.length > 0 && (
            <ul className="flex flex-col divide-y divide-border rounded-xl border border-border" aria-label="Credit history">
              {ledger.map((entry) => (
                <li key={entry.id} className="flex items-center justify-between gap-3 px-4 py-2.5 text-[13px]">
                  <span className="flex min-w-0 items-center gap-2"><Coins className="size-4 shrink-0 text-muted-foreground" /><span className="truncate font-semibold">{entry.kind === 'charge' ? `Build: ${entry.note ?? ''}` : entry.note ?? KIND_LABEL[entry.kind] ?? entry.kind}</span></span>
                  <span className="flex shrink-0 items-center gap-3"><span className="text-muted-foreground">{entry.at ? new Date(entry.at).toLocaleDateString() : ''}</span><b className={`tabular-nums ${entry.amountUsd < 0 ? '' : 'text-success'}`}>{entry.amountUsd < 0 ? `−${money(-entry.amountUsd)}` : `+${money(entry.amountUsd)}`}</b></span>
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
