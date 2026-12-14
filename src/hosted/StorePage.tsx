// "Connect your store": the store's myshopify.com address plus the custom app's Client ID and
// Client Secret — the same keys the build factory already uses. Saved per account, encrypted on the
// server; the secret is never sent back to the browser, and the Client ID only as its last 4 characters.
//
// The page is three short steps under the 2-minute setup video: 1. create the app in Shopify (Dev
// Dashboard link, "Copy permissions"; the detailed how-to and the "Grab keys" bookmark fold away),
// 2. paste the two keys, 3. Test & connect — a connection test with Shopify BEFORE the keys are saved.
// "Test only", the storefront password and the name sit under "More options".
// With the Manasites Connect extension installed (Chrome on a computer), "Connect automatically" lets
// the extension do the Dev Dashboard steps in this browser and bring the keys back (extensionConnect.ts).
import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { Bookmark, CheckCircle2, ChevronDown, Circle, ClipboardPaste, Copy, ExternalLink, KeyRound, Link2, Plug, ShieldCheck, Sparkles, Store, Trash2, XCircle } from 'lucide-react';
import { Badge, Button, Card, CardContent, CardDescription, CardHeader, CardTitle, ConfirmDialog, Field, Input, Spinner, useToast } from '../factory/ui';
import { WatchVideoCard } from '../SetupVideo';
import { api } from '../factory/api';
import { BOOKMARKLET_HREF, parsePastedKeys } from '../factory/bookmarklet';
import { SCOPES } from '../factory/StoreKeysGuide';
import type { CredCheckResult, FactoryStore } from '../factory/types';
import { isHostedDemo } from './mode';
import { CONNECT_STEPS, ERROR_HINTS, ExtensionConnectError, browserCanUseExtension, connectWithExtension, detectExtension, type ConnectProgress } from './extensionConnect';
import { copyText } from '../copy-text';
import { announceStoreCount } from '../rail/account';

/** wild-sacred, wild-sacred.myshopify.com, https://admin.shopify.com/store/wild-sacred/… → wild-sacred.myshopify.com */
export function normalizeStoreInput(value: string) {
  const stripped = value.trim().replace(/^https?:\/\//i, '');
  const admin = stripped.match(/^admin\.shopify\.com\/store\/([a-z0-9][a-z0-9-]*)/i);
  if (admin) return `${admin[1].toLowerCase()}.myshopify.com`;
  const host = stripped.replace(/\/.*$/, '').toLowerCase();
  return /^[a-z0-9][a-z0-9-]*$/.test(host) ? `${host}.myshopify.com` : host;
}

const DASHBOARD = 'https://dev.shopify.com/dashboard';

/** A connect test that failed because the store shows a password page (the shop's storefront is locked). */
export function mentionsPasswordPage(result: CredCheckResult | null) {
  return Boolean(result && !result.ok && /password/i.test(result.detail ?? ''));
}

/** One of the three numbered steps of the connect card. */
function Step({ number, title, line, children }: { number: number; title: string; line?: string; children: ReactNode }) {
  return (
    <section className="store-step flex min-w-0 gap-3 sm:gap-4" aria-label={`Step ${number}: ${title}`}>
      <span className="mt-0.5 flex size-7 shrink-0 items-center justify-center rounded-full bg-primary text-[13px] font-bold tabular-nums text-primary-foreground" aria-hidden>{number}</span>
      <div className="flex min-w-0 flex-1 flex-col gap-3">
        <div>
          <h3 className="text-[15.5px] font-bold leading-snug">{title}</h3>
          {line && <p className="mt-0.5 text-[13.5px] font-medium leading-relaxed text-muted-foreground">{line}</p>}
        </div>
        {children}
      </div>
    </section>
  );
}

/** A fold-away part of the card ("Show the detailed steps", "More options"). */
function Disclosure({ open, onToggle, label, hint, children }: { open: boolean; onToggle: () => void; label: string; hint?: string; children: ReactNode }) {
  return (
    <div className="rounded-xl border border-border bg-muted/30">
      <button type="button" className="flex w-full items-center justify-between gap-3 px-3 py-3 text-left sm:px-4" onClick={onToggle} aria-expanded={open}>
        <span className="min-w-0">
          <span className="block text-[14px] font-bold">{label}</span>
          {hint && <span className="mt-0.5 block text-[12.5px] font-medium text-muted-foreground">{hint}</span>}
        </span>
        <ChevronDown className={`size-4 shrink-0 transition-transform ${open ? 'rotate-180' : ''}`} />
      </button>
      {open && <div className="border-t border-border px-3 py-4 sm:px-4">{children}</div>}
    </div>
  );
}

/** The "Grab keys" bookmark. React 19 refuses `javascript:` hrefs, so the link gets its href after
 *  mount, outside React — dragging it to the bookmarks bar then saves the real bookmarklet. */
function GrabKeysLink() {
  const ref = useRef<HTMLAnchorElement>(null);
  useEffect(() => { ref.current?.setAttribute('href', BOOKMARKLET_HREF); }, []);
  return (
    <a ref={ref} onClick={(event) => event.preventDefault()} draggable className="mx-0.5 inline-flex cursor-grab items-center gap-1.5 rounded-lg border border-border bg-card px-2.5 py-0.5 align-middle text-[12.5px] font-bold text-foreground" title="Drag me to your bookmarks bar">
      <Bookmark className="size-3.5" /> Grab keys → Manasites
    </a>
  );
}

function CopyButton({ text, label, done }: { text: string; label: string; done: string }) {
  const [copied, setCopied] = useState(false);
  const copy = () => {
    void copyText(text).then((ok) => { if (ok) { setCopied(true); window.setTimeout(() => setCopied(false), 1800); } });
  };
  return <Button type="button" size="sm" variant="outline" onClick={copy}>{copied ? <CheckCircle2 /> : <Copy />} {copied ? done : label}</Button>;
}

/** Step-by-step: getting the two keys from Shopify's Dev Dashboard (calibrated with the desktop bot). */
function KeysGuide() {
  const steps: Array<{ title: string; body: React.ReactNode }> = [
    {
      title: 'Open Shopify’s Dev Dashboard',
      body: <>Sign in with the Shopify account that owns your store. <a className="inline-flex items-center gap-1 font-bold text-primary underline" href={DASHBOARD} target="_blank" rel="noreferrer">dev.shopify.com <ExternalLink className="size-3.5" /></a></>,
    },
    {
      title: 'Create an app',
      body: <>Apps → <b>Create app</b> → <b>Start from Dev Dashboard</b>. Name it <b>Manasites</b>, then Create.</>,
    },
    {
      title: 'Give it the permissions it needs',
      body: <div className="flex flex-col gap-2"><span>In the new version, paste this list into <b>Access scopes</b> (the first box). Themes, pages, menus, blog, files and products — what a full rebuild sets up.</span><div><CopyButton text={SCOPES} label="Copy permissions" done="Copied — paste it in Shopify" /></div></div>,
    },
    {
      title: 'Release it',
      body: <>Click <b>Release</b>, then <b>Release</b> again in the box that opens (the version name can stay empty).</>,
    },
    {
      title: 'Install it on your store',
      body: <>App <b>Overview</b> → <b>Install app</b> → pick your store → Install. <span className="text-muted-foreground">Install greyed out? The store needs an active plan — a development store works.</span></>,
    },
    {
      title: 'Copy the two keys',
      body: (
        <div className="flex flex-col gap-2">
          <span>App → <b>Settings</b>: copy the <b>Client ID</b>, click <b>Reveal client secret</b> and copy the secret. Then paste both below.</span>
          <span className="leading-[2] text-muted-foreground">Faster: drag <GrabKeysLink /> to your bookmarks bar once. On the app’s Settings page, click it — it copies both keys — then press <b className="text-foreground">Paste keys</b> below.</span>
        </div>
      ),
    },
  ];
  return (
    <ol className="flex flex-col gap-3" aria-label="How to get the two keys">
      {steps.map((step, index) => (
        <li key={step.title} className="flex gap-3">
          <span className="mt-0.5 flex size-6 shrink-0 items-center justify-center rounded-full bg-muted text-[12px] font-bold tabular-nums" aria-hidden>{index + 1}</span>
          <div className="min-w-0 text-[13.5px] leading-relaxed"><p className="font-bold">{step.title}</p><div className="font-medium text-foreground/85">{step.body}</div></div>
        </li>
      ))}
    </ol>
  );
}

/** The extension's steps, ticked off as it reports them. */
function AutoProgress({ progress }: { progress: ConnectProgress }) {
  const steps = CONNECT_STEPS.filter((step) => step.id !== 'done');
  return (
    <div className="flex flex-col gap-1.5" role="status" aria-live="polite">
      <ol className="flex flex-col gap-1">
        {steps.map((step, index) => {
          const state = index < progress.index || progress.step === 'done' ? 'done' : index === progress.index ? 'now' : 'later';
          return (
            <li key={step.id} className={`flex items-center gap-2 text-[13px] ${state === 'later' ? 'font-medium text-muted-foreground' : 'font-semibold'}`}>
              {state === 'done' ? <CheckCircle2 className="size-4 shrink-0 text-success" /> : state === 'now' ? <Spinner className="size-4 shrink-0" /> : <Circle className="size-4 shrink-0 text-muted-foreground" />}
              {step.label}
            </li>
          );
        })}
      </ol>
      {progress.status === 'waiting' && <p className="text-[13px] font-semibold text-warning">{progress.message || 'Waiting for you in the Shopify tab.'}</p>}
    </div>
  );
}

function CheckResult({ result }: { result: CredCheckResult }) {
  const missing = result.scopes?.required.filter((entry) => !entry.granted).map((entry) => entry.scope) ?? [];
  return (
    <div className={`flex flex-col gap-1.5 rounded-xl border p-3.5 text-[13px] font-semibold ${result.ok ? 'border-success/40 bg-success/10' : 'border-warning/50 bg-warning/10'}`} role="status">
      <p className="flex items-center gap-2 [overflow-wrap:anywhere]">{result.ok ? <CheckCircle2 className="size-4 shrink-0 text-success" /> : <XCircle className="size-4 shrink-0 text-warning" />}{result.ok ? `Connected${result.shopName ? ` to “${result.shopName}”` : ''} — Manasites can build themes in this store.` : result.detail ?? 'The keys did not work.'}</p>
      {!result.ok && missing.length > 0 && <p className="font-medium text-muted-foreground">Add the missing permissions in the Shopify app (Copy permissions in step 1), release a new version, then test again.</p>}
      {!result.ok && missing.length === 0 && /mint|HTTP 4/i.test(result.detail ?? '') && <p className="font-medium text-muted-foreground">Check that the app is installed on this store and that both keys come from that app’s Settings page.</p>}
    </div>
  );
}

export function StorePage({ onBuild }: { onBuild: () => void }) {
  const toast = useToast();
  const [stores, setStores] = useState<FactoryStore[] | null>(null);
  const [label, setLabel] = useState('');
  const [storeUrl, setStoreUrl] = useState('');
  const [clientId, setClientId] = useState('');
  const [clientSecret, setClientSecret] = useState('');
  const [password, setPassword] = useState('');
  const [pasteBox, setPasteBox] = useState(false);
  const [pasteText, setPasteText] = useState('');
  const [attempted, setAttempted] = useState(false);
  const [saving, setSaving] = useState(false);
  const [checking, setChecking] = useState(false);
  const [check, setCheck] = useState<CredCheckResult | null>(null);
  const [guideOpen, setGuideOpen] = useState(false);
  const [moreOpen, setMoreOpen] = useState(false);
  const passwordRef = useRef<HTMLDivElement>(null);
  const [removing, setRemoving] = useState<FactoryStore | null>(null);
  const [testing, setTesting] = useState<string | null>(null);
  const [results, setResults] = useState<Record<string, CredCheckResult>>({});
  const demo = isHostedDemo();
  const [extension, setExtension] = useState<{ installed: boolean; version?: string } | null>(null);
  const [autoProgress, setAutoProgress] = useState<ConnectProgress | null>(null);
  const [autoBusy, setAutoBusy] = useState(false);
  useEffect(() => { if (browserCanUseExtension()) void detectExtension().then(setExtension).catch(() => setExtension({ installed: false })); }, []);

  // The rail's "Stores 3" follows this list at once (rail/account.ts).
  const load = () => api.listStores().then((answer) => { setStores(answer.stores); announceStoreCount(answer.stores.length); }).catch(() => setStores([]));
  useEffect(() => { void load(); }, []);
  // The detailed how-to starts folded: the video and the three steps cover it.
  const showGuide = guideOpen;
  // A test that hit the store's password page: open More options and point at the password field.
  const passwordPage = mentionsPasswordPage(check);
  useEffect(() => {
    if (!passwordPage) return;
    setMoreOpen(true);
    window.setTimeout(() => {
      const input = passwordRef.current?.querySelector('input');
      input?.scrollIntoView({ block: 'center', behavior: 'smooth' });
      input?.focus({ preventScroll: true });
    }, 60);
  }, [passwordPage]);

  const shop = normalizeStoreInput(storeUrl);
  const shopOk = /^[a-z0-9][a-z0-9-]*\.myshopify\.com$/.test(shop);
  const idOk = /^[0-9a-f]{32}$/i.test(clientId.trim());
  const secretOk = /^shpss_/.test(clientSecret.trim());
  const ready = shopOk && idOk && secretOk;
  // Any change to the store or keys makes an earlier test result stale.
  useEffect(() => { setCheck(null); }, [shop, clientId, clientSecret]);

  const applyKeys = (text: string) => {
    const keys = parsePastedKeys(text);
    if (!keys.clientId && !keys.clientSecret) { toast.push({ title: 'No keys found', detail: 'Copy the Client ID and secret from the app’s Settings page (or use the Grab keys bookmark), then try again.', variant: 'destructive' }); return false; }
    if (keys.clientId) setClientId(keys.clientId);
    if (keys.clientSecret) setClientSecret(keys.clientSecret);
    toast.push({ title: keys.clientId && keys.clientSecret ? 'Both keys pasted' : keys.clientId ? 'Client ID pasted — the secret is still missing' : 'Secret pasted — the Client ID is still missing', variant: keys.clientId && keys.clientSecret ? 'success' : 'default' });
    return true;
  };
  const pasteKeys = async () => {
    try {
      const text = await navigator.clipboard.readText();
      if (applyKeys(text)) setPasteBox(false);
    } catch { setPasteBox(true); } // clipboard access refused: paste by hand instead
  };

  const runCheck = async (): Promise<CredCheckResult | null> => {
    if (!ready) { setAttempted(true); return null; }
    setChecking(true);
    try {
      const result = await api.validateCreds(shop, clientId.trim(), clientSecret.trim());
      setCheck(result);
      return result;
    } catch (error) {
      const result = { ok: false, detail: error instanceof Error ? error.message : 'The test could not run.' };
      setCheck(result);
      return result;
    } finally { setChecking(false); }
  };

  /** Manasites Connect: the extension creates the app in this browser's Shopify session and returns the keys. */
  const connectAutomatically = async () => {
    if (!shopOk) { setAttempted(true); return; }
    setAutoBusy(true);
    setAutoProgress({ step: 'open_dashboard', index: 0, total: CONNECT_STEPS.length, label: CONNECT_STEPS[0].label, status: 'active', message: '' });
    try {
      const keys = await connectWithExtension(shop, setAutoProgress);
      setClientId(keys.clientId);
      setClientSecret(keys.clientSecret);
      toast.push({ title: 'Keys received from Shopify', detail: demo ? 'Press Test & connect to save the store.' : 'Testing them with Shopify now.', variant: 'success' });
      if (!demo) {
        setChecking(true);
        try { setCheck(await api.validateCreds(shop, keys.clientId, keys.clientSecret)); }
        catch (error) { setCheck({ ok: false, detail: error instanceof Error ? error.message : 'The test could not run.' }); }
        finally { setChecking(false); }
      }
    } catch (error) {
      const known = error instanceof ExtensionConnectError ? error : null;
      toast.push({ title: 'Could not connect automatically', detail: known ? `${known.message} ${ERROR_HINTS[known.code] ?? ''}`.trim() : error instanceof Error ? error.message : undefined, variant: 'destructive' });
      setGuideOpen(true);
    } finally { setAutoBusy(false); setAutoProgress(null); }
  };

  const save = async (event: FormEvent) => {
    event.preventDefault();
    if (!ready) { setAttempted(true); return; }
    // Test with Shopify first (the local demo never contacts Shopify, so it saves straight away).
    if (!demo) {
      const result = check ?? await runCheck();
      if (!result?.ok) return;
    }
    setSaving(true);
    try {
      await api.saveStore({ label: label.trim() || undefined, storeUrl: shop, clientId: clientId.trim(), clientSecret: clientSecret.trim(), storefrontPassword: password || undefined });
      setClientSecret(''); setPassword(''); setClientId(''); setStoreUrl(''); setLabel(''); setAttempted(false); setCheck(null);
      toast.push({ title: 'Store connected', detail: `${shop} is ready for your builds.`, variant: 'success' });
      setGuideOpen(false);
      await load();
    } catch (error) { toast.push({ title: 'Could not connect the store', detail: error instanceof Error ? error.message : undefined, variant: 'destructive' }); }
    finally { setSaving(false); }
  };

  const test = async (store: FactoryStore) => {
    setTesting(store.id);
    try { const result = await api.testStore(store.id); setResults((current) => ({ ...current, [store.id]: result })); }
    catch (error) { setResults((current) => ({ ...current, [store.id]: { ok: false, detail: error instanceof Error ? error.message : 'Test failed' } })); }
    finally { setTesting(null); }
  };

  const remove = async () => {
    if (!removing) return;
    try { await api.deleteStore(removing.id); toast.push({ title: 'Store removed', detail: `Manasites forgot the keys for ${removing.shop_domain}.`, variant: 'default' }); await load(); }
    catch (error) { toast.push({ title: 'Could not remove the store', detail: error instanceof Error ? error.message : undefined, variant: 'destructive' }); }
    finally { setRemoving(null); }
  };

  return (
    <div className="mx-auto flex w-full max-w-2xl flex-col gap-5 pb-16">
      <Card className="rise-in">
        <CardHeader>
          <CardTitle>Connect your store (optional)</CardTitle>
          <CardDescription>With a connected store, Manasites builds your new theme right in your store as a draft, and sets up the pages, menus and products for you. Without one, you download the theme zip. Your current theme stays live until you publish. Setup takes about 3 minutes, once per store.</CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-7">
          <WatchVideoCard
            className="store-video"
            eyebrow="Video guide · start here"
            title="Watch the 2-minute setup"
            text="See every step in Shopify, from creating the app to copying the two keys."
            label="Watch the 2-minute setup"
          />

          <Step number={1} title="Create the Manasites app in Shopify" line="Make a small app in Shopify’s Dev Dashboard and give it these permissions.">
            <div className="flex flex-wrap items-center gap-2">
              <a className="inline-flex h-9 items-center justify-center gap-2 whitespace-nowrap rounded-md bg-primary px-3.5 text-sm font-semibold text-primary-foreground shadow-sm transition-all hover:bg-primary/85 [&_svg]:size-4 [&_svg]:shrink-0" href={DASHBOARD} target="_blank" rel="noreferrer"><ExternalLink /> Open Shopify Dev Dashboard</a>
              <CopyButton text={SCOPES} label="Copy permissions" done="Copied — paste it in Shopify" />
            </div>
            <Disclosure open={showGuide} onToggle={() => setGuideOpen(!showGuide)} label="Show the detailed steps" hint="Six short steps, plus a bookmark that copies both keys for you.">
              <KeysGuide />
            </Disclosure>
          </Step>

          <form className="flex flex-col gap-7" onSubmit={(event) => void save(event)} aria-label="Connect your store">
            <Step number={2} title="Paste the two keys" line="In Shopify, open the app’s Settings page. Copy the Client ID and the Client secret.">
              <Field label="Store address" icon={<Store />} error={attempted && !shopOk ? 'Paste the store address — it looks like something.myshopify.com' : null} ok={shopOk ? `Connecting ${shop}` : null}>
                <Input value={storeUrl} onChange={(event) => setStoreUrl(event.target.value)} placeholder="wild-sacred.myshopify.com" aria-label="Store address" autoComplete="off" />
              </Field>

              {extension?.installed && (
                <div className="flex flex-col gap-3 rounded-xl border border-primary/30 bg-primary/5 p-4">
                  <p className="flex items-center gap-2 text-[14px] font-bold"><Sparkles className="size-4 text-primary" /> Connect automatically</p>
                  <p className="text-[13px] font-medium leading-relaxed text-foreground/85">Manasites Connect is installed in this browser. It opens Shopify’s Dev Dashboard in a new tab, creates the app, installs it on the store above and brings both keys back here. If Shopify asks you to sign in, do that in the new tab — it waits for you.</p>
                  {autoProgress ? <AutoProgress progress={autoProgress} /> : (
                    <div><Button type="button" onClick={() => void connectAutomatically()} disabled={autoBusy || !shopOk}><Plug /> Connect automatically</Button>{!shopOk && <span className="ml-3 text-[12.5px] font-medium text-muted-foreground">Type the store address first.</span>}</div>
                  )}
                </div>
              )}

              <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
                <Button type="button" variant="outline" onClick={() => void pasteKeys()}><ClipboardPaste /> Paste keys</Button>
                <span className="min-w-0 text-[12.5px] font-medium text-muted-foreground">Fills both keys from what you copied.</span>
              </div>
              {pasteBox && (
                <Field label="Paste the copied keys here" help="Your browser didn’t allow reading the clipboard — paste with Ctrl+V / ⌘V instead.">
                  <Input value={pasteText} onChange={(event) => { setPasteText(event.target.value); if (applyKeys(event.target.value)) { setPasteBox(false); setPasteText(''); } }} placeholder="Paste here" spellCheck={false} autoComplete="off" aria-label="Paste the copied keys" />
                </Field>
              )}

              <Field label="Client ID" icon={<KeyRound />} error={attempted && !idOk ? 'A Client ID is 32 letters and numbers.' : null}>
                <Input value={clientId} onChange={(event) => setClientId(event.target.value)} placeholder="186c0a1b…" spellCheck={false} autoComplete="off" aria-label="Client ID" />
              </Field>
              <Field label="Client Secret" icon={<ShieldCheck />} error={attempted && !secretOk ? 'The Client Secret starts with shpss_' : null} help="Stored encrypted. Manasites never shows it again — not even to you.">
                <Input type="password" value={clientSecret} onChange={(event) => setClientSecret(event.target.value)} placeholder="shpss_…" spellCheck={false} autoComplete="off" aria-label="Client Secret" />
              </Field>
            </Step>

            <Step number={3} title="Connect" line="Manasites tests the keys with Shopify, then saves them.">
              {check && <CheckResult result={check} />}

              <div className="flex flex-wrap items-center gap-2">
                <Button type="submit" disabled={saving || checking}>{saving || checking ? <Spinner className="text-primary-foreground" /> : <Plug />} {checking ? 'Testing with Shopify…' : 'Test & connect'}</Button>
                {demo && <span className="text-[12.5px] font-medium text-muted-foreground">Local demo: the keys aren’t tested with Shopify.</span>}
              </div>

              <Disclosure open={moreOpen} onToggle={() => setMoreOpen(!moreOpen)} label="More options" hint="Storefront password (development stores need it), a name, or a test without saving.">
                <div className="flex flex-col gap-5">
                  <div ref={passwordRef} className="flex flex-col gap-2">
                    {passwordPage && <p className="rounded-lg border border-warning/50 bg-warning/10 px-3 py-2 text-[13px] font-semibold" role="status">Your store shows a password page. Type the storefront password here, then press Test &amp; connect again.</p>}
                    <Field label="Storefront password" help="Needed when your store shows a password page — development stores always do (Online Store → Preferences). Manasites uses it only to check the rebuilt pages.">
                      <Input type="password" value={password} onChange={(event) => setPassword(event.target.value)} placeholder="•••••" autoComplete="off" aria-label="Storefront password" />
                    </Field>
                  </div>
                  <Field label="Name (optional)" help="How the store shows in your lists.">
                    <Input value={label} onChange={(event) => setLabel(event.target.value)} placeholder="My store" aria-label="Store name" />
                  </Field>
                  {!demo && <div><Button type="button" variant="outline" onClick={() => void runCheck()} disabled={checking || saving}>{checking ? <Spinner /> : <ShieldCheck />} Test only</Button><p className="mt-2 text-[12.5px] font-medium text-muted-foreground">Checks the keys with Shopify without saving them.</p></div>}
                </div>
              </Disclosure>
            </Step>
          </form>
        </CardContent>
      </Card>

      <Card className="rise-in">
        <CardHeader>
          <CardTitle>Your stores</CardTitle>
          <CardDescription>Pick one of these when you start a build.</CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-3">
          {stores === null && <div className="flex justify-center py-6"><Spinner className="size-6" /></div>}
          {stores?.length === 0 && <p className="text-[13.5px] font-medium text-muted-foreground">No store connected yet.</p>}
          {stores?.map((store) => {
            const result = results[store.id];
            return (
              <div key={store.id} className="hosted-store rounded-xl border border-border bg-card p-4" data-store={store.shop_domain}>
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="min-w-0">
                    <p className="flex items-center gap-2 text-[15px] font-bold [overflow-wrap:anywhere]"><Link2 className="size-4 shrink-0 text-muted-foreground" /> {store.label}</p>
                    <p className="mt-0.5 text-[13px] font-medium text-muted-foreground [overflow-wrap:anywhere]">{store.shop_domain} · Client ID {store.client_id} · secret saved{store.has_storefront_password ? ' · storefront password saved' : ''}</p>
                  </div>
                  <div className="flex items-center gap-2">
                    {/* The badge follows the latest Test of this store. */}
                    {result && !result.ok ? <Badge variant="warning">Test failed</Badge> : <Badge variant="success">Connected</Badge>}
                    <Button size="sm" variant="outline" onClick={() => void test(store)} disabled={testing === store.id} title={demo ? 'The local demo never contacts Shopify' : 'Checks the keys with Shopify'}>{testing === store.id ? <Spinner /> : <ShieldCheck />} Test</Button>
                    <Button size="sm" variant="ghost" onClick={() => setRemoving(store)} aria-label={`Remove ${store.shop_domain}`}><Trash2 /></Button>
                  </div>
                </div>
                {result && <div className="mt-3"><CheckResult result={result} /></div>}
              </div>
            );
          })}
          {Boolean(stores?.length) && <div><Button variant="outline" onClick={onBuild}>Start a build</Button></div>}
        </CardContent>
      </Card>

      <ConfirmDialog
        open={Boolean(removing)}
        title={`Remove ${removing?.shop_domain ?? 'this store'}?`}
        description="Manasites forgets this store's keys. Builds that already run keep their own copy; new builds can't use the store until you connect it again."
        confirmLabel="Remove store" destructive
        onCancel={() => setRemoving(null)}
        onConfirm={() => void remove()}
      />
    </div>
  );
}
