import { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowLeft, ArrowRight, Check, CheckCircle2, ChevronDown, Eye, EyeOff, Rocket, ShieldCheck, XCircle } from 'lucide-react';
import { Badge, Button, Card, CardContent, CardDescription, CardHeader, CardTitle, ConfirmDialog, Field, Input, Select, Separator, Slider, Spinner, Switch, useToast } from './ui';
import { api, errorField } from './api';
import { StoreKeysGuide, useKeysGuide } from './StoreKeysGuide';
import { useSteadyClick } from './steadyClick';
import { EasyFlow, WizardStepper, clearEasyDraft, getEasyDraft, wizardPhase, type Delivery, type ManualHandoff } from './EasyFlow';
import { QaChoice } from './QaChoice';
import { WatchVideoButton } from '../SetupVideo';
import { chromeSetupNeeded, type CredCheckResult, type FactorySettings, type FactoryStore, type QaEngine } from './types';
import { brand, isHosted, isHostedDemo, money } from '../hosted/mode';
import { hostedApi, intakeIdOf, type HostedSettings } from '../hosted/api';
import { ReviewSummary } from './ReviewSummary';
import { SpeedPicker } from './SpeedChip';
import { BudgetDialog, dollars } from '../hosted/BudgetDialog';
import { AddCreditsPrompt } from '../hosted/CreditsPill';

const slugify = (name: string) => name.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '').slice(0, 40);
const derivePrefix = (name: string) => {
  const words = name.toLowerCase().replace(/[^a-z0-9\s]/g, ' ').split(/\s+/).filter(Boolean);
  // A prefix must start with a letter: "3d furniture" gave "3ff", which the form then refused.
  const raw = (words.length >= 2 ? words.slice(0, 4).map((word) => word[0]).join('') : (words[0] ?? '')).replace(/^[0-9]+/, '');
  return raw.padEnd(2, 'x').slice(0, 3);
};
/** Accepts every way users actually paste a store: the *.myshopify.com domain, a full admin URL
 *  (https://admin.shopify.com/store/<handle>/...), a storefront URL, or just the bare handle. */
const normalizeShopInput = (value: string) => {
  const stripped = value.trim().replace(/^https?:\/\//i, '');
  const adminMatch = stripped.match(/^admin\.shopify\.com\/store\/([a-z0-9][a-z0-9-]*)/i);
  if (adminMatch) return `${adminMatch[1].toLowerCase()}.myshopify.com`;
  const host = stripped.replace(/\/.*$/, '');
  if (/^[a-z0-9][a-z0-9-]*$/i.test(host)) return `${host.toLowerCase()}.myshopify.com`; // bare handle
  return host;
};

const isWebUrl = (value: string) => { try { return /^https?:$/.test(new URL(value).protocol); } catch { return false; } };
const isShopDomain = (value: string) => /^[a-z0-9][a-z0-9-]*\.myshopify\.com$/i.test(value);
const isClientId = (value: string) => /^[0-9a-f]{32}$/i.test(value.trim());
const isClientSecret = (value: string) => /^shpss_/.test(value.trim());
const isPrefix = (value: string) => /^[a-z][a-z0-9]{1,2}$/.test(value);

/** What the build form has filled in (the store fields stay empty for a theme-zip build). */
export interface JobForm {
  name: string; reactUrl: string; reactFilesPath: string;
  storeUrl: string; clientId: string; clientSecret: string; savedStoreId: string | null; storefrontPassword: string;
  prefix: string; devThemeName: string; autoswap: boolean; autoQa: boolean; qaMode: string; qaEngine: QaEngine;
  maxIterations: number; threshold: number; rightsConfirmed: boolean;
}

/** Which screens are complete. A theme-zip build (online, delivery 'download') needs no store and no
 *  keys: the server runs it on a Manasites build store. `filesOk`: the local source folder check. */
export function wizardReady(form: JobForm, opts: { delivery?: Delivery; hosted: boolean; filesOk: boolean }) {
  const download = opts.hosted && opts.delivery === 'download';
  // A link, or the project's files (no live site: the build serves the files itself), or both.
  const source = form.reactUrl.trim() ? isWebUrl(form.reactUrl) : Boolean(form.reactFilesPath);
  const website = form.name.trim().length > 0 && source && (!form.reactFilesPath || opts.hosted || opts.filesOk);
  return {
    step1Ready: website && (download || isShopDomain(normalizeShopInput(form.storeUrl))),
    // A picked saved store already holds a validated secret server-side — nothing more to type.
    step2Ready: download || (form.savedStoreId ? true : isClientId(form.clientId) && isClientSecret(form.clientSecret)),
    step3Ready: isPrefix(form.prefix) && form.devThemeName.trim().length > 0,
  };
}

/** The POST /api/factory/jobs body. A theme-zip build sends `delivery: 'download'` and no store fields
 *  at all (no store address, keys, saved store or storefront password), and never publishes by itself. A
 *  store build sends exactly what it always did (no `delivery`: the server's default is 'store'). */
export function jobRequest(form: JobForm, delivery: Delivery = 'store'): Record<string, unknown> {
  const common = {
    // No link: the server compares against the files (reactFilesPath) instead.
    name: form.name.trim(), reactUrl: form.reactUrl.trim() || undefined, reactFilesPath: form.reactFilesPath || undefined,
    prefix: form.prefix, devThemeName: form.devThemeName.trim(), autoQa: form.autoQa, qaMode: form.qaMode, qaEngine: form.qaEngine,
    maxIterations: form.maxIterations, scoreThreshold: form.threshold, rightsConfirmed: form.rightsConfirmed,
  };
  if (delivery === 'download') return { ...common, delivery: 'download', autoswap: false };
  return {
    ...common,
    storeUrl: normalizeShopInput(form.storeUrl),
    clientId: form.clientId.trim(), clientSecret: form.savedStoreId ? '' : form.clientSecret.trim(),
    savedStoreId: form.savedStoreId ?? undefined,
    storefrontPassword: form.storefrontPassword || undefined,
    autoswap: form.autoswap,
  };
}

// ---------------------------------------------------------------------------------------------
// One flow for everyone (EasyFlow): website first, then the user chooses how the store is set up.
// Choosing "I'll do it manually" renders ExpertFlow below in embedded mode, with the website
// details carried over. MODE_KEY is legacy (the old up-front mode picker) and only cleared.
// ---------------------------------------------------------------------------------------------
const MODE_KEY = 'factory-wizard-mode';

/** Expert draft persisted to localStorage so tab switches / reloads don't lose entries.
 *  Secrets (clientSecret, storefrontPassword) are intentionally NEVER persisted —
 *  savedStoreId is safe to persist: it's only a reference, the secret stays server-side. */
const DRAFT_KEY = 'factory-wizard-draft';
type WizardDraft = {
  step: number; name: string; reactUrl: string; storeUrl: string; reactFilesPath: string; clientId: string;
  savedStoreId: string | null;
  prefix: string; prefixTouched: boolean; devThemeName: string; devThemeTouched: boolean; autoswap: boolean;
  autoQa: boolean; qaMode: string; qaEngine: string; maxIterations: number; threshold: number;
};
const loadDraft = (): Partial<WizardDraft> | null => {
  try { const raw = localStorage.getItem(DRAFT_KEY); return raw ? JSON.parse(raw) as Partial<WizardDraft> : null; } catch { return null; }
};

/** Dashboard resume-card support: summary of any meaningful in-progress draft (null when empty), with
 *  `step` as the stepper counts it (1 to `total`: 4, or 3 for a theme-zip build). The easy draft is
 *  checked first; this file's own draft adds which store screen it reached. */
export function getWizardDraft(): { name: string; step: number; total: number } | null {
  const draft = loadDraft();
  const easy = getEasyDraft();
  if (easy) return { name: easy.name, step: wizardPhase(easy.step, easy.manual, draft?.step ?? 0, easy.download) + 1, total: easy.download ? 3 : 4 };
  if (draft) {
    const meaningful = [draft.name, draft.reactUrl, draft.storeUrl, draft.clientId].some((value) => (value ?? '').trim());
    if (meaningful) return { name: (draft.name ?? '').trim() || 'Untitled clone', step: wizardPhase(3, true, draft.step ?? 0) + 1, total: 4 };
  }
  return null;
}
export function clearWizardDraft() { localStorage.removeItem(DRAFT_KEY); clearEasyDraft(); localStorage.removeItem(MODE_KEY); }

export function NewJobWizard({ defaults, onCreated, onCancel, onOpenBrowser }: { defaults: FactorySettings | null; onCreated: () => void; onCancel?: () => void; onOpenBrowser?: () => void }) {
  useEffect(() => { localStorage.removeItem(MODE_KEY); }, []);
  // Cancel (or "Throw it away") on any screen clears both drafts, so no "Draft in progress" card is left.
  const cancel = () => { clearWizardDraft(); onCancel?.(); };
  return (
    <EasyFlow
      onCreated={onCreated}
      onCancel={cancel}
      onOpenBrowser={onOpenBrowser}
      renderManual={(handoff) => <ExpertFlow defaults={defaults} onCreated={() => { clearEasyDraft(); onCreated(); }} onCancel={cancel} embedded={handoff} />}
    />
  );
}

// ---------------------------------------------------------------------------------------------

/** The stepper when this flow runs on its own (not embedded in the one flow). */
const STEPS = ['Your store', 'Store connection', 'Review & start'];

/** The review step's credit line online. Since 2026-12-08 each build gets its own budget in the "Cost
 *  and budget" pop-up that Start building opens (src/hosted/BudgetDialog.tsx); this line says so, or
 *  says at once that the free credit is too low for any build. */
export function HostedBudgetLine({ settings }: { settings: HostedSettings | null }) {
  const usable = settings?.buildBudgetUsd ?? settings?.budgetUsd ?? null;
  if (settings?.budgetLimitedByCredits && usable != null && usable < (settings.minRunUsd ?? 1)) {
    return <li className="text-destructive"><XCircle aria-hidden /><span className="flex flex-col gap-1.5"><span>You have <b>{money(settings.availableUsd)}</b> of free credit. A build needs at least <b>{money(settings.minRunUsd ?? 1)}</b> to start.</span><AddCreditsPrompt /></span></li>;
  }
  return <li><Check aria-hidden /><span>You choose this build’s budget when you press <b>Start building</b>. You are charged only what it uses.</span></li>;
}

/** The manual store + keys + review steps. `embedded` = shown as step 4 of the one flow: the
 *  website details come from step 1 (and are not asked again), Back on its first screen returns
 *  to the store-setup choice. Online, a theme-zip build (embedded.delivery 'download') shows only
 *  the review: no store, no keys, nothing published by itself. */
function ExpertFlow({ defaults, onCreated, onCancel, embedded }: { defaults: FactorySettings | null; onCreated: () => void; onCancel?: () => void; embedded?: ManualHandoff }) {
  const toast = useToast();
  // Online (hosted mode): stores come from "Your store", no Chrome helpers or bots, no local folders.
  // The local demo of it never contacts a store, so checking against the site is off there.
  const hosted = isHosted();
  // Pages at the same time for this build (desktop; null until the Settings default is read).
  const [speedPages, setSpeedPages] = useState<number | null>(null);
  const demo = isHostedDemo();
  const download = hosted && embedded?.delivery === 'download';
  const [stored] = useState(loadDraft);
  // (An older draft can sit on the keys screen with a saved store picked: online that screen is skipped.
  // A theme-zip build has only the review screen.)
  // The Client Secret is never kept in a draft, so a draft with typed keys (no saved store) that sat on
  // the review screen reopens on the keys screen, with a note to paste it again (owner 2026-12-15: after
  // the app restarted for an update, Start building did nothing: the secret was empty).
  const secretAgain = !download && Boolean(stored?.clientId) && !stored?.savedStoreId && (stored?.step ?? 0) >= 1;
  const [step, setStep] = useState(() => (download ? 2 : hosted && stored?.savedStoreId && stored.step === 1 ? 0 : secretAgain ? 1 : stored?.step ?? 0));
  useEffect(() => { if (download && step < 2) setStep(2); }, [download, step]);
  const [busy, setBusy] = useState(false);
  const [startError, setStartError] = useState<string | null>(null);
  useEffect(() => { setStartError(null); }, [step]);
  const [manualStore, setManualStore] = useState(false);
  // "Budget per build", and what one build may really use: never more than the free credits (the
  // server limits the hold the same way, server/hosted/billing.ts).
  const [hostedBudget, setHostedBudget] = useState<HostedSettings | null>(null);
  useEffect(() => { if (hosted) void hostedApi.settings().then(setHostedBudget).catch(() => {}); }, [hosted]);
  const [attempted, setAttempted] = useState(false);
  const [budgetOpen, setBudgetOpen] = useState(false);
  const [discardConfirm, setDiscardConfirm] = useState(false);
  const [advancedOpen, setAdvancedOpen] = useState(false);

  // Step 1 — sources
  const [name, setName] = useState(embedded?.name || stored?.name || '');
  // Embedded: only what step 1 gave (no link there = the files are compared against, never an old draft's link).
  const [reactUrl, setReactUrl] = useState(embedded ? embedded.reactUrl : stored?.reactUrl || '');
  const [storeUrl, setStoreUrl] = useState(stored?.storeUrl ?? '');
  const [storefrontPassword, setStorefrontPassword] = useState('');
  // 2026-12-13: a locked store with no password is refused (422, field 'storefrontPassword'): the
  // reason shows next to this input on the Store screen, and goes away as soon as the owner types.
  const [passwordError, setPasswordError] = useState<string | null>(null);
  // Once refused for it, the label says this store needs the password (it no longer says "optional").
  const [passwordNeeded, setPasswordNeeded] = useState(false);
  const passwordBox = useRef<HTMLDivElement>(null);
  const secretBox = useRef<HTMLDivElement>(null);
  const [reactFilesPath, setReactFilesPath] = useState(embedded ? embedded.reactFilesPath : stored?.reactFilesPath ?? '');
  // Fields already answered in step 1 of the one flow are not asked again.
  const givenName = Boolean(embedded?.name);
  const givenUrl = Boolean(embedded?.reactUrl);
  const givenFiles = Boolean(embedded?.reactFilesPath);
  const [reactFilesCheck, setReactFilesCheck] = useState<{ ok: boolean; detail?: string } | null>(null);

  // Step 2 — credentials
  const [clientId, setClientId] = useState(stored?.clientId ?? '');
  const [clientSecret, setClientSecret] = useState('');
  const [showSecret, setShowSecret] = useState(false);
  const [testing, setTesting] = useState<'conn' | 'push' | null>(null);
  const [credCheck, setCredCheck] = useState<CredCheckResult | null>(null);
  // Saved stores (lazy onboarding): enter credentials once, pick from the list forever after.
  const [stores, setStores] = useState<FactoryStore[]>([]);
  const [savedStoreId, setSavedStoreId] = useState<string | null>(stored?.savedStoreId ?? null);
  const [rememberStore, setRememberStore] = useState(true);
  // Bot-delivery success screen + field highlight, and the keys-everywhere purge flow.

  // Step 3 — options
  const [prefix, setPrefix] = useState(stored?.prefix ?? '');
  const [prefixTouched, setPrefixTouched] = useState(stored?.prefixTouched ?? false);
  const [devThemeName, setDevThemeName] = useState(stored?.devThemeName ?? '');
  // Auto-derived from the project name until the user edits it by hand (otherwise the first
  // keystroke of the name would lock in "E (Manasites draft)"). Customers see it in Shopify's themes.
  const [devThemeTouched, setDevThemeTouched] = useState(stored?.devThemeTouched ?? false);
  const [autoswap, setAutoswap] = useState(demo || download ? false : stored?.autoswap ?? false);
  const [autoswapConfirm, setAutoswapConfirm] = useState(false);
  const [autoQa, setAutoQa] = useState(demo ? false : stored?.autoQa ?? true);
  const [qaMode, setQaMode] = useState(stored?.qaMode ?? 'both');
  const [qaEngine, setQaEngine] = useState<QaEngine>((['playwright', 'headed', 'chrome'].includes(stored?.qaEngine ?? '') ? stored?.qaEngine : 'playwright') as QaEngine);
  const [settings, setSettings] = useState<FactorySettings | null>(defaults);
  useEffect(() => { if (defaults && !settings) setSettings(defaults); }, [defaults, settings]);
  // The one-time Claude-in-Chrome setup only matters on Claude Code — Manasites Engine has its own browser.
  const chromeSetupMissing = autoQa && qaEngine === 'chrome' && chromeSetupNeeded(settings);
  const [browser, setBrowser] = useState<{ ready: boolean; hasChromium: boolean; installing: boolean } | null>(null);
  const [maxIterations, setMaxIterations] = useState(stored?.maxIterations ?? defaults?.defaultMaxIterations ?? 5);
  const [threshold, setThreshold] = useState(stored?.threshold ?? defaults?.defaultScoreThreshold ?? 0.92);

  // Persist the draft on every change (cleared on successful queue or explicit discard).
  useEffect(() => {
    const draft: WizardDraft = { step, name, reactUrl, storeUrl, reactFilesPath, clientId, savedStoreId, prefix, prefixTouched, devThemeName, devThemeTouched, autoswap, autoQa, qaMode, qaEngine, maxIterations, threshold };
    localStorage.setItem(DRAFT_KEY, JSON.stringify(draft));
  }, [step, name, reactUrl, storeUrl, reactFilesPath, clientId, savedStoreId, prefix, prefixTouched, devThemeName, devThemeTouched, autoswap, autoQa, qaMode, qaEngine, maxIterations, threshold]);

  useEffect(() => { if (!prefixTouched) setPrefix(derivePrefix(name)); }, [name, prefixTouched]);
  // Shopify takes theme names of 50 characters at most (the server shortens longer ones the same way).
  useEffect(() => {
    if (devThemeTouched) return;
    const ending = ` (${brand()} draft)`;
    setDevThemeName(name.trim() ? `${name.trim().slice(0, 50 - ending.length).trimEnd()}${ending}` : '');
  }, [name, devThemeTouched]);
  // (Online the checking browser lives on the server — nothing to install here.)
  useEffect(() => { if (autoQa && !hosted) void api.browserStatus().then((status) => setBrowser(status)).catch(() => setBrowser(null)); }, [autoQa, step, hosted]);
  useEffect(() => { void api.listStores().then((result) => setStores(result.stores)).catch(() => setStores([])); }, []);

  // Debounced react_files existence check (online the upload is checked when the build is created)
  useEffect(() => {
    if (!reactFilesPath || hosted) { setReactFilesCheck(null); return; }
    const timer = setTimeout(() => { void api.validate('reactFiles', reactFilesPath).then(setReactFilesCheck).catch(() => setReactFilesCheck(null)); }, 500);
    return () => clearTimeout(timer);
  }, [reactFilesPath]);

  const normalizedShop = useMemo(() => normalizeShopInput(storeUrl), [storeUrl]);
  // The keys screen's guide, one step at a time (owner 2026-12-13); its ticks are kept per store.
  const keysGuide = useKeysGuide(normalizedShop);
  const testButton = useRef<HTMLButtonElement>(null);
  const savedStore = useMemo(() => (savedStoreId ? stores.find((store) => store.id === savedStoreId) ?? null : null), [savedStoreId, stores]);
  const urlValid = useMemo(() => isWebUrl(reactUrl), [reactUrl]);
  const shopValid = isShopDomain(normalizedShop);
  const idValid = isClientId(clientId);
  const secretValid = isClientSecret(clientSecret);
  const prefixValid = isPrefix(prefix);

  const [rightsOk, setRightsOk] = useState(false);
  // Start building pressed without the tick: the box is marked and gets the cursor (it used to be a
  // greyed-out button that said nothing; owner 2026-12-15: "take me there to fill it").
  const [rightsAsk, setRightsAsk] = useState(false);
  const rightsBox = useRef<HTMLInputElement>(null);
  // A refusal shows above the sticky Start bar: bring the whole box into view (scroll-margin keeps it
  // clear of the bar, review-step.css).
  const startErrorBox = useRef<HTMLDivElement>(null);
  useEffect(() => { if (startError) window.requestAnimationFrame(() => startErrorBox.current?.scrollIntoView({ block: 'nearest', behavior: 'smooth' })); }, [startError]);
  // The review's Options card is folded into one line until opened (owner 2026-12-09: too much to read).
  const [optionsOpen, setOptionsOpen] = useState(false);
  const form: JobForm = { name, reactUrl, reactFilesPath, storeUrl, clientId, clientSecret, savedStoreId, storefrontPassword, prefix, devThemeName, autoswap, autoQa, qaMode, qaEngine, maxIterations, threshold, rightsConfirmed: rightsOk };
  const { step1Ready, step2Ready, step3Ready } = wizardReady(form, { delivery: embedded?.delivery, hosted, filesOk: reactFilesCheck?.ok === true });

  const pickSavedStore = (id: string) => {
    setSavedStoreId(id || null);
    setCredCheck(null);
    if (!id) return;
    const store = stores.find((entry) => entry.id === id);
    if (store) { setStoreUrl(store.shop_domain); setClientId(store.client_id); setClientSecret(''); }
  };

  // Editing the store URL away from the picked saved store detaches it (the saved secret
  // would no longer match the target — the server rejects that mismatch anyway).
  const changeStoreUrl = (value: string) => {
    setStoreUrl(value);
    if (savedStore && normalizeShopInput(value).toLowerCase() !== savedStore.shop_domain) setSavedStoreId(null);
  };

  // canary=true additionally proves write access end-to-end (writes + deletes a harmless
  // snippet on the main theme). With a saved store the secret is used server-side.
  const testConnection = async (canary: boolean) => {
    setTesting(canary ? 'push' : 'conn');
    try {
      const result = savedStoreId
        ? await api.testStore(savedStoreId, canary)
        : await api.validateCreds(normalizedShop, clientId.trim(), clientSecret.trim(), canary);
      setCredCheck(result);
    } catch (error) { setCredCheck({ ok: false, detail: error instanceof Error ? error.message : 'Request failed' }); }
    finally { setTesting(null); }
  };

  // Online, a store picked from "Your store" already has its keys saved: the keys screen is skipped.
  const skipKeys = hosted && Boolean(savedStoreId);
  // The two key boxes show from step 5 of the guide, after its skip, or for a saved store.
  const keysShown = keysGuide.keysShown || Boolean(savedStoreId);
  // Both keys pasted: the guide closes by itself and Test connection is next (owner 2026-12-13).
  const bothKeys = !savedStoreId && idValid && secretValid;
  const hadBothKeys = useRef(bothKeys);
  useEffect(() => {
    if (bothKeys && !hadBothKeys.current && step === 1) {
      keysGuide.finish();
      window.requestAnimationFrame(() => testButton.current?.focus());
    }
    hadBothKeys.current = bothKeys;
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [bothKeys]);
  // The refused start sent the owner back to the Store screen: the password box gets the focus.
  useEffect(() => {
    if (step === 0 && passwordError) window.requestAnimationFrame(() => passwordBox.current?.querySelector('input')?.focus());
  }, [step, passwordError]);
  // On the keys screen with the secret to paste (a restored draft, or Start building sent you here): show
  // the two boxes and put the cursor in the secret box.
  const wantSecret = step === 1 && !savedStoreId && !clientSecret && (secretAgain || attempted);
  useEffect(() => {
    if (wantSecret) keysGuide.showKeys();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once per arrival on the screen
  }, [wantSecret]);
  // The boxes render after showKeys, so the cursor goes in once they are there.
  useEffect(() => {
    if (wantSecret && keysGuide.keysShown) window.requestAnimationFrame(() => secretBox.current?.querySelector('input')?.focus());
  }, [wantSecret, keysGuide.keysShown]);
  // Next/Queue never fail silently: an invalid attempt flags empty required fields inline.
  const goNext = () => {
    if (step === 0 ? !step1Ready : !step2Ready) { setAttempted(true); if (step === 1) keysGuide.showKeys(); return; }
    setAttempted(false);
    setStep((value) => (value === 0 && skipKeys ? 2 : value + 1));
  };
  const goBack = () => {
    if (embedded && (step === 0 || download)) embedded.onBack();
    else setStep((value) => (value === 2 && skipKeys ? 0 : Math.max(0, value - 1)));
  };
  const trySubmit = () => {
    // Never silent (owner 2026-12-15): go to the screen that needs something, mark it, and say what.
    if (!step1Ready && reactFilesPath && !hosted && reactFilesCheck?.ok !== true) {
      toast.push(reactFilesCheck
        ? { title: 'The website files have a problem', detail: `${reactFilesCheck.detail ?? 'Manasites cannot read them.'} Go back to the first screen and pick them again.`, variant: 'warning' }
        : { title: 'Still checking the website files', detail: 'Press Start building again in a moment.', variant: 'warning' });
      return;
    }
    if (!step1Ready) { setAttempted(true); setStep(0); toast.push({ title: 'Check the store details', detail: 'The box that needs something is marked in red.', variant: 'warning' }); return; }
    if (!step2Ready) {
      setAttempted(true); keysGuide.showKeys(); setStep(1);
      toast.push(!form.clientSecret.trim() && form.clientId.trim()
        ? { title: 'Paste the Client Secret again', detail: 'Manasites never keeps it in a saved form, so it is empty after the app restarts.', variant: 'warning' }
        : { title: 'Check the app keys', detail: 'The key that needs something is marked in red.', variant: 'warning' });
      return;
    }
    if (!step3Ready) {
      setAttempted(true); setAdvancedOpen(true); setOptionsOpen(true);
      toast.push({ title: 'Check the build options', detail: 'The box that needs something is marked in red.', variant: 'warning' });
      return;
    }
    if (!rightsOk) { setRightsAsk(true); rightsBox.current?.focus(); return; }
    if (chromeSetupMissing) { toast.push({ title: 'Finish the one-time Chrome setup', detail: 'Or pick the quiet automatic check instead.', variant: 'warning' }); return; }
    // Online: the "Cost and budget" pop-up comes first; its button creates the build. With the budget
    // from the estimate (Admin → Settings), there is no budget to pick: the build holds its "at most".
    if (hosted && hostedBudget?.estimateMode?.autoBudget !== true) { setStartError(null); setBudgetOpen(true); return; }
    void submit();
  };

  // The options stay open while something in them needs fixing.
  const optionsShown = optionsOpen || (attempted && !step3Ready);
  const reviewBox = useRef<HTMLDivElement>(null);
  const [startClick, pageChanged] = useSteadyClick(trySubmit, reviewBox, step === 2);
  const cancelClick = () => { if (dirty) setDiscardConfirm(true); else { resetWizard(); onCancel?.(); } };

  const dirty = !!(name || reactUrl || storeUrl || storefrontPassword || reactFilesPath || clientId || clientSecret || devThemeName || prefixTouched || autoswap || autoQa !== true || step > 0);
  const resetWizard = () => {
    clearWizardDraft(); // both drafts (the easy flow keeps its own), or the Builds draft card stays
    setStep(0); setAttempted(false);
    setName(''); setReactUrl(''); setStoreUrl(''); setStorefrontPassword(''); setPasswordError(null); setPasswordNeeded(false); setReactFilesPath(''); setReactFilesCheck(null);
    setClientId(''); setClientSecret(''); setCredCheck(null); setSavedStoreId(null);
    setPrefix(''); setPrefixTouched(false); setDevThemeName(''); setDevThemeTouched(false); setAutoswap(false);
    setAutoQa(!demo); setQaMode('both'); setQaEngine('playwright'); setManualStore(false);
    setMaxIterations(defaults?.defaultMaxIterations ?? 5); setThreshold(defaults?.defaultScoreThreshold ?? 0.92);
  };

  /** Creates the build (throws on refusal). Online, `budget` comes from the "Cost and budget" pop-up. */
  const create = async (budget?: { usd: number; remember: boolean }) => {
    // Lazy onboarding: stash the store's credentials (encrypted) so the next job is a
    // dropdown pick. Best-effort — a failed save must never block the clone itself.
    if (!download && rememberStore && !savedStoreId) {
      try { await api.saveStore({ storeUrl: normalizedShop, clientId: clientId.trim(), clientSecret: clientSecret.trim(), storefrontPassword: storefrontPassword || undefined }); }
      catch { /* non-fatal by design */ }
    }
    await api.createJob({ ...jobRequest(form, download ? 'download' : 'store'), ...(budget ? { budgetUsd: budget.usd, rememberBudget: budget.remember } : {}), ...(!hosted && speedPages ? { pageConcurrency: speedPages } : {}) });
    localStorage.removeItem(DRAFT_KEY);
    setClientId(''); setClientSecret(''); setStorefrontPassword(''); // never keep secrets in form state
    toast.push({ title: 'Build started', detail: `"${name.trim()}" begins as soon as a slot is free.`, variant: 'success' });
    setBudgetOpen(false);
    onCreated();
  };
  /** A refusal about the store's password (a locked store, no password): back to the Store screen, with
   *  the reason next to the password box. True when it was that. */
  const passwordRefusal = (error: unknown) => {
    if (errorField(error) !== 'storefrontPassword') return false;
    setBudgetOpen(false); setOptionsOpen(false);
    setPasswordError(error instanceof Error ? error.message : 'This store asks visitors for a password. Enter it here.');
    setPasswordNeeded(true);
    setStep(0);
    return true;
  };
  const submit = async () => {
    setBusy(true); setStartError(null);
    try {
      await create();
    } catch (error) {
      // Shown next to Start (not a passing toast): it usually needs the user to change something.
      if (!passwordRefusal(error)) setStartError(error instanceof Error ? error.message : 'Something went wrong. Try again in a moment.');
    } finally { setBusy(false); }
  };


  return (
    <div className={embedded ? 'relative flex w-full flex-col gap-6' : 'relative mx-auto flex w-full max-w-2xl flex-col gap-6'}>
      {!embedded && (
        <div className="rise-in">
          <h2 className="text-2xl font-bold tracking-tight">Use my own store</h2>
          <p className="mt-1 text-[14.5px] font-medium leading-relaxed text-muted-foreground">Tell Manasites which website to copy and which Shopify store to build it in. It builds the theme, compares it with your website, and fixes the differences.</p>
          <div className="mt-4"><WatchVideoButton label="Watch the 2-minute setup video" /></div>
        </div>
      )}

      {/* Embedded, this is the one flow's stepper: the store screens (pick, keys) are one phase, review the next. */}
      {embedded
        ? <WizardStepper step={wizardPhase(3, true, step, download)} labels={embedded.steps} minJump={1} onJump={(index) => { if (download) embedded.onBack(); else setStep(index >= 2 && !skipKeys ? 1 : 0); }} />
        : <WizardStepper step={step} labels={STEPS} onJump={setStep} />}

      {step === 0 && (
        <Card key="step-0" className="rise-in">
          <CardHeader>
            <CardTitle>{embedded ? 'Which store should the theme go in?' : 'Which website, and which store?'}</CardTitle>
            <CardDescription>{embedded
              ? 'The new theme is added to this store as a draft theme — your current theme stays live until you publish. A build also adds the pages, menus and blog posts your site needs (and its products, if it shows any).'
              : `The website is what ${brand()} copies. The store is where the new theme goes — it is added as a draft theme, and your current theme stays live until you publish.`}</CardDescription>
          </CardHeader>
          <CardContent className="flex flex-col gap-5">
            {!givenName && <Field label="Name this project" error={attempted && !name.trim() ? 'Please give the project a name.' : null} help={name ? `Project folder: ${slugify(name) || '—'}` : 'Any name you like — it is used for the project folder and the draft theme.'}>
              <Input value={name} onChange={(event) => setName(event.target.value)} placeholder="Wild & Sacred" autoFocus aria-invalid={attempted && !name.trim() || undefined} />
            </Field>}
            {/* Files from step 1 and no link: the build compares against the files, so no link is asked. */}
            {!givenUrl && !(embedded && givenFiles) && <Field label={reactFilesPath ? 'Link to the website to copy (optional)' : 'Link to the website to copy'} error={reactUrl && !urlValid ? 'That does not look like a web address — it should start with https://' : attempted && !reactUrl.trim() && !reactFilesPath ? 'Please paste the website address, or give its source folder below.' : null}>
              <Input value={reactUrl} onChange={(event) => setReactUrl(event.target.value)} placeholder="https://wild-sacred.vercel.app" inputMode="url" aria-invalid={(attempted && !reactUrl.trim() && !reactFilesPath) || (!!reactUrl && !urlValid) || undefined} />
            </Field>}
            {hosted && stores.length > 0 && !manualStore ? (
              <Field label="Your Shopify store" error={attempted && !savedStoreId ? 'Pick the store to build in.' : null} ok={savedStore ? `Building in ${savedStore.shop_domain}` : null} help="The stores you connected on the Stores page.">
                <Select value={savedStoreId ?? ''} onChange={(event) => { if (event.target.value === '__other') { setManualStore(true); pickSavedStore(''); setStoreUrl(''); } else pickSavedStore(event.target.value); }} aria-label="Your Shopify store">
                  <option value="">Pick a store…</option>
                  {stores.map((store) => <option key={store.id} value={store.id}>{store.label === store.shop_domain ? store.shop_domain : `${store.label} (${store.shop_domain})`}</option>)}
                  <option value="__other">Another store…</option>
                </Select>
              </Field>
            ) : (
              <div className="flex flex-col gap-2">
                <Field label="Your Shopify store" error={storeUrl && !shopValid ? 'Paste the store address — it looks like something.myshopify.com' : attempted && !storeUrl.trim() ? 'Please paste your store address.' : null} ok={shopValid ? `Building in ${normalizedShop}` : null} help={hosted && !stores.length ? 'Tip: connect the store once on the Stores page and just pick it here next time.' : "Paste the address from your Shopify admin, or just the store's myshopify.com address."}>
                  <Input value={storeUrl} onChange={(event) => changeStoreUrl(event.target.value)} placeholder="wild-sacred.myshopify.com" aria-invalid={(attempted && !storeUrl.trim()) || (!!storeUrl && !shopValid) || undefined} />
                </Field>
                {/* "Another store…" is not a one-way door: back to the list of connected stores. */}
                {hosted && manualStore && stores.length > 0 && (
                  <button type="button" onClick={() => { setManualStore(false); setStoreUrl(''); setCredCheck(null); setAttempted(false); }} className="self-start text-[12.5px] font-bold text-muted-foreground underline-offset-2 hover:text-foreground hover:underline">
                    <ArrowLeft className="mr-1 inline size-3.5" />Pick one of your connected stores instead
                  </button>
                )}
              </div>
            )}
            <Field label={passwordNeeded ? 'Store password (this store needs it)' : 'Storefront password (optional)'} error={passwordError} help={savedStore?.has_storefront_password ? 'A storefront password is already saved with this store — leave blank to reuse it.' : `Only needed if visitors need a password to see your store (new stores usually do). ${brand()} uses it to check its work.`}>
              <div ref={passwordBox}><Input type="password" value={storefrontPassword} onChange={(event) => { setStorefrontPassword(event.target.value); setPasswordError(null); }} placeholder="•••••" autoComplete="off" aria-invalid={Boolean(passwordError) || undefined} /></div>
            </Field>
            {!givenFiles && !embedded && <Field
              label="Website source folder (optional)"
              error={reactFilesPath && reactFilesCheck && !reactFilesCheck.ok ? reactFilesCheck.detail ?? 'Folder not found' : null}
              ok={reactFilesPath && reactFilesCheck?.ok ? reactFilesCheck.detail ?? 'Looks good' : null}
              help="If you have the website's source code on this computer (a folder or a .zip), point Manasites at it for a more exact copy."
            >
              <Input value={reactFilesPath} onChange={(event) => setReactFilesPath(event.target.value)} placeholder="C:\intake\wild-sacred" spellCheck={false} />
            </Field>}
          </CardContent>
        </Card>
      )}

      {step === 1 && (
        <Card key="step-1" className="rise-in">
          <CardHeader>
            <CardTitle>Connect {brand()} to your store</CardTitle>
            <CardDescription>{hosted
              ? "Manasites needs the two keys from the app you created for this store in Shopify's Dev Dashboard (your app → Settings). Manasites stores them encrypted and never shows them again."
              : "Manasites needs the two keys from the app you created for this store in Shopify's Dev Dashboard (your app → Settings). They are stored encrypted on this computer and never leave it."}</CardDescription>
          </CardHeader>
          <CardContent className="flex flex-col gap-5">
            {/* A store connected before: nothing to paste, so it comes first. */}
            {stores.length > 0 && (
              <Field label="Stores you connected before" help="Pick one and you do not need to paste anything.">
                <Select value={savedStoreId ?? ''} onChange={(event) => pickSavedStore(event.target.value)} aria-label="Saved stores">
                  <option value="">Enter new keys…</option>
                  {stores.map((store) => <option key={store.id} value={store.id}>{store.label} ({store.shop_domain})</option>)}
                </Select>
              </Field>
            )}
            {/* Owner 2026-12-11: no key-fetching bot. Six plain steps, one at a time (2026-12-13); the two
                boxes show from step 5 on, or after "I already have the keys: skip". */}
            {!savedStoreId && <StoreKeysGuide shop={normalizedShop} guide={keysGuide} />}
            {keysShown && <div className="rise-in flex flex-col gap-5">
            {/* A saved store's Client ID can arrive masked (hosted mode: ••••last4); the server uses the saved keys, so only check what was typed. */}
            <Field label="Client ID" error={!savedStoreId && clientId && !idValid ? 'A Client ID is 32 letters and numbers — check what you pasted.' : attempted && !clientId.trim() && !savedStoreId ? 'Please paste the Client ID.' : null}>
              <Input id="wizard-client-id" value={clientId} onChange={(event) => { setClientId(event.target.value); setCredCheck(null); }} placeholder="186c0a1b…" spellCheck={false} autoComplete="off" disabled={!!savedStoreId} aria-invalid={(attempted && !clientId.trim() && !savedStoreId) || (!savedStoreId && !!clientId && !idValid) || undefined} />
            </Field>
            {savedStoreId ? (
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-success/30 bg-success/5 p-3.5">
                <p className="text-[13px] font-medium leading-relaxed text-muted-foreground">
                  <span className="font-bold text-foreground">Client Secret already saved.</span>
                  {' '}Nothing to paste.{savedStore?.has_storefront_password ? ' A storefront password is saved with this store too.' : ''}
                </p>
                <Button variant="ghost" size="sm" onClick={() => pickSavedStore('')}>Use different keys</Button>
              </div>
            ) : (
              <Field label="Client Secret" error={clientSecret && !secretValid ? 'The Client Secret starts with shpss_ — check what you pasted.' : attempted && !clientSecret.trim() ? 'Please paste the Client Secret again. Manasites never keeps it in a saved form.' : null} help={secretAgain && !clientSecret ? 'Paste it again: Manasites never keeps the secret in a saved form, so it is empty after the app restarts.' : undefined}>
                <div className="relative" ref={secretBox}>
                  <Input type={showSecret ? 'text' : 'password'} value={clientSecret} onChange={(event) => { setClientSecret(event.target.value); setCredCheck(null); }} placeholder="shpss_…" spellCheck={false} autoComplete="off" className="pr-11" aria-invalid={(attempted && !clientSecret.trim()) || (!!clientSecret && !secretValid) || undefined} />
                  <button
                    type="button" onClick={() => setShowSecret((value) => !value)}
                    className="absolute right-2 top-1/2 -translate-y-1/2 rounded-md p-1.5 text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
                    aria-label={showSecret ? 'Hide secret' : 'Show secret'}
                  >
                    {showSecret ? <EyeOff className="size-4.5" /> : <Eye className="size-4.5" />}
                  </button>
                </div>
              </Field>
            )}
            <div className="flex flex-wrap gap-2">
              <Button ref={testButton} variant="outline" onClick={() => void testConnection(false)} disabled={!step2Ready || testing !== null}>
                {testing === 'conn' ? <Spinner /> : <ShieldCheck />} Test connection
              </Button>
            </div>
            </div>}
            {credCheck && (
              <div className={`rise-in rounded-xl border p-4 ${credCheck.ok ? 'border-success/30 bg-success/5' : 'border-destructive/30 bg-destructive/5'}`}>
                <p className="flex items-center gap-2 text-[14px] font-bold">
                  {credCheck.ok ? <CheckCircle2 className="size-4.5 shrink-0 text-success" /> : <XCircle className="size-4.5 shrink-0 text-destructive" />}
                  {credCheck.ok ? `Connected${credCheck.shopName ? ` to "${credCheck.shopName}"` : ''} — ${brand()} is allowed to edit themes` : credCheck.detail ?? 'Connection failed'}
                </p>
                {credCheck.scopes && (
                  <div className="mt-3 flex flex-wrap gap-1.5">
                    {credCheck.scopes.required.map((entry) => <Badge key={entry.scope} variant={entry.granted ? 'success' : 'destructive'}>{entry.granted ? '✓' : '✗'} {entry.scope}</Badge>)}
                    {credCheck.scopes.recommended.map((entry) => <Badge key={entry.scope} variant={entry.granted ? 'success' : 'warning'}>{entry.granted ? '✓' : '~'} {entry.scope}</Badge>)}
                  </div>
                )}
                {credCheck.push && (
                  <p className={`mt-3 flex items-center gap-2 text-[13px] font-bold ${credCheck.push.ok ? 'text-success' : 'text-destructive'}`}>
                    {credCheck.push.ok ? <CheckCircle2 className="size-4 shrink-0" /> : <XCircle className="size-4 shrink-0" />}
                    Edit test: {credCheck.push.detail}
                  </p>
                )}
                {credCheck.scopes?.recommended.some((entry) => !entry.granted) && (
                  <p className="mt-3 text-[13px] font-medium leading-relaxed text-muted-foreground">The amber permissions are optional but recommended: without them {brand()} may not be able to set up menus, pages, or blog posts. You can add them in the Dev Dashboard and reinstall the app.</p>
                )}
              </div>
            )}
            {!savedStoreId && credCheck?.ok && (
              <div className="rise-in flex items-center justify-between gap-4 rounded-xl bg-muted/60 p-3.5">
                <p className="text-[13px] font-medium leading-relaxed text-muted-foreground">
                  <span className="font-bold text-foreground">Remember this store.</span> Next time you will not have to paste the keys again.
                </p>
                <Switch checked={rememberStore} onCheckedChange={setRememberStore} aria-label="Remember this store for future builds" />
              </div>
            )}
          </CardContent>
        </Card>
      )}

      {step === 2 && (
        <div key="step-2" ref={reviewBox} className="mm-review rise-in">
          {/* Owner 2026-12-13: the picture left, one summary list right ("bland" before). The options open
              inside its "Check and fix" row and grow in place: no card dropped in between ("it shook the
              whole earth"). */}
          <ReviewSummary name={name} siteUrl={reactUrl} fromFiles={Boolean(reactFilesPath)} previewId={embedded?.previewId} previewBusy={embedded?.previewBusy} pages={embedded?.pages ?? []} intakeId={hosted ? intakeIdOf(reactFilesPath) : null}
            hosted={hosted} download={download} shop={normalizedShop} autoQa={autoQa} threshold={threshold} maxIterations={maxIterations} autoswap={autoswap}
            qaEngine={qaEngine} settings={hostedBudget} optionsOpen={optionsShown} onToggleOptions={() => { pageChanged(); setOptionsOpen((value) => !value); }}
            options={<>
            <p className="text-[12.5px] font-medium leading-relaxed text-muted-foreground">Everything here is a sensible default. Change it only if you know why.</p>
            {demo ? (
            <p className="rounded-xl border border-border bg-muted/40 p-4 text-[13px] font-medium leading-relaxed text-muted-foreground"><b className="text-foreground">Local demo:</b> checking the result against your website needs a real Shopify store, so it is off here — the build runs on a scripted stand-in for the AI.</p>
          ) : (
            <div className="flex items-center justify-between gap-4">
              <div>
                <p className="text-[15px] font-bold">Check and fix automatically</p>
                <p className="mt-0.5 text-[13px] font-medium leading-relaxed text-muted-foreground">After the copy, compare both sites and fix differences until they match. Recommended.</p>
              </div>
              <Switch checked={autoQa} onCheckedChange={setAutoQa} aria-label="Check and fix automatically" />
            </div>
          )}
          {autoQa && browser && !browser.ready && (
            <div className="rounded-xl border border-warning/30 bg-warning/5 p-4">
              <p className="text-[14px] font-bold text-warning">One-time download needed</p>
              <p className="mt-1 text-[13px] font-medium leading-relaxed text-muted-foreground">The checking step needs a small browser (about 150 MB) that is not installed yet. Install it once and you are set.</p>
              <Button size="sm" variant="outline" className="mt-3" disabled={browser.installing} onClick={async () => { await api.installBrowser(); setBrowser({ ...browser, installing: true }); toast.push({ title: 'Installing…', detail: 'Downloading in the background — you can keep going.', variant: 'default' }); }}>
                {browser.installing ? <Spinner /> : <ShieldCheck />} {browser.installing ? 'Installing…' : 'Install now'}
              </Button>
            </div>
          )}
          {autoQa && browser?.ready && <p className="flex items-center gap-2 text-[13px] font-bold text-success"><CheckCircle2 className="size-4" /> Checking is ready to run</p>}
          {autoQa && <QaChoice value={qaEngine} onChange={setQaEngine} settings={settings} onSettingsChange={setSettings} />}

          {/* A theme-zip build is never published by Manasites: the customer imports and publishes it. */}
          {!demo && !download && <div className="flex items-center justify-between gap-4">
            <div>
              <p className="text-[15px] font-bold">Publish live when it passes</p>
              <p className="mt-0.5 text-[13px] font-medium leading-relaxed text-muted-foreground">Off means the result stays a draft theme for you to review first. Keep it off unless you are sure.</p>
            </div>
            <Switch checked={autoswap} onCheckedChange={(value) => value ? setAutoswapConfirm(true) : setAutoswap(false)} aria-label="Publish live when it passes" />
          </div>}

          <Separator />
          <button type="button" onClick={() => setAdvancedOpen((value) => !value)} aria-expanded={advancedOpen} className="flex w-full items-center gap-2 text-left text-[14px] font-bold text-foreground">
            <ChevronDown className={`size-4.5 text-muted-foreground transition-transform duration-300 ${advancedOpen ? 'rotate-180' : ''}`} />
            Advanced settings
            <span className="text-[12.5px] font-medium text-muted-foreground">— for developers</span>
            {attempted && !step3Ready && <Badge variant="destructive">needs attention</Badge>}
          </button>
          <div className={`collapse-panel${advancedOpen ? ' is-open' : ''}`} aria-hidden={!advancedOpen}>
            <div className="collapse-panel__inner">
              <div className="flex flex-col gap-5 pt-1">
                <div className="grid gap-5 sm:grid-cols-2">
                  <Field label="Section prefix (2-3 chars)" error={prefix && !prefixValid ? 'Lowercase, 2-3 chars, starts with a letter.' : attempted && !prefix.trim() ? 'Required' : null}>
                    <Input value={prefix} onChange={(event) => { setPrefix(event.target.value.toLowerCase()); setPrefixTouched(true); }} maxLength={3} spellCheck={false} aria-invalid={(attempted && !prefix.trim()) || (!!prefix && !prefixValid) || undefined} />
                  </Field>
                  <Field label="Draft theme name" error={attempted && !devThemeName.trim() ? 'Required' : null}>
                    <Input value={devThemeName} onChange={(event) => { setDevThemeName(event.target.value); setDevThemeTouched(true); }} maxLength={50} aria-invalid={attempted && !devThemeName.trim() || undefined} />
                  </Field>
                </div>
                {autoQa && (
                  <>
                    <Field label="What to check">
                      <Select value={qaMode} onChange={(event) => setQaMode(event.target.value)}>
                        <option value="both">Layout + clickable things (recommended)</option>
                        <option value="sections">Layout only</option>
                        <option value="interactions">Clickable things only</option>
                      </Select>
                    </Field>
                    <Field label="Maximum fix rounds">
                      <Slider value={maxIterations} onValueChange={setMaxIterations} min={1} max={10} />
                    </Field>
                    <Field label="Good enough when the match reaches" help="Checking stops once the sites match at least this closely.">
                      <Slider value={threshold} onValueChange={setThreshold} min={0.5} max={1} step={0.01} format={(value) => `${Math.round(value * 100)}%`} />
                    </Field>
                  </>
                )}
              </div>
            </div>
          </div>
            </>} />
        </div>
      )}

      {/* Desktop: this build's speed, chosen here and changed later on its card (SpeedChip.tsx). */}
      {step === 2 && !hosted && <SpeedPicker value={speedPages} onChange={(pages) => { pageChanged(); setSpeedPages(pages); }} />}

      {step === 2 && startError && (
        <div ref={startErrorBox} role="alert" className="rv-start-error rise-in flex items-start gap-3 rounded-xl border border-destructive/30 bg-destructive/5 p-4">
          <XCircle className="mt-0.5 size-4.5 shrink-0 text-destructive" />
          <div className="min-w-0 text-[13.5px] leading-relaxed">
            <p className="font-bold text-foreground">Could not start the build</p>
            <p className="mt-0.5 font-medium text-muted-foreground">{startError}</p>
            {/* Short of credits: "Add credits" right here (Stripe brings the buyer back to Settings,
                with a link back; the draft is kept). Budget: Settings is where it is set. */}
            {hosted && /credit/i.test(startError) && <div className="mt-2"><AddCreditsPrompt /></div>}
            {hosted && /credit|budget per build/i.test(startError) && (
              <a href="#settings" className="mt-2 inline-flex items-center gap-1 font-bold text-primary underline-offset-2 hover:underline">Open Settings <ArrowRight className="size-3.5" /></a>
            )}
          </div>
        </div>
      )}

      {step < 2 ? (
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Button variant="ghost" onClick={cancelClick} disabled={busy}>Cancel</Button>
            <Button variant="ghost" onClick={goBack} disabled={(step === 0 && !embedded) || busy}><ArrowLeft /> Back</Button>
          </div>
          <Button onClick={goNext}>Next <ArrowRight /></Button>
        </div>
      ) : (
        // Sticks to the bottom of the window (review-step.css rv-actions), so it never runs away from the
        // pointer; Start building reacts only to a steady click on itself (steadyClick.ts).
        <div className="rv-actions">
          <label className={`rv-rights${rightsAsk && !rightsOk ? ' is-ask' : ''}`} title={`${brand()} copies the site's design and content into a Shopify theme. Only build sites you have the rights to.`}>
            <input ref={rightsBox} type="checkbox" checked={rightsOk} onChange={(event) => { setRightsOk(event.target.checked); setRightsAsk(false); }}
              aria-invalid={rightsAsk && !rightsOk ? true : undefined} aria-describedby={rightsAsk && !rightsOk ? 'rv-rights-ask' : undefined} />
            <ShieldCheck aria-hidden /> I own this website, or have the owner's permission
          </label>
          {rightsAsk && !rightsOk && <p id="rv-rights-ask" className="rv-rights__ask" role="alert">Tick this box to start the build.</p>}
          <div className="rv-actions__row">
            <div className="rv-actions__left">
              <Button variant="ghost" onClick={goBack} disabled={busy}><ArrowLeft /> Back</Button>
              <Button variant="ghost" onClick={cancelClick} disabled={busy}>Cancel</Button>
            </div>
            <Button size="lg" className="bd-go" {...startClick} disabled={busy}>{busy ? <Spinner className="text-primary-foreground" /> : <Rocket />} Start building</Button>
          </div>
        </div>
      )}

      <ConfirmDialog
        open={discardConfirm}
        title="Throw away what you entered?"
        description="Everything on these steps is cleared and the saved draft is removed."
        confirmLabel="Throw it away" destructive
        onCancel={() => setDiscardConfirm(false)}
        onConfirm={() => { setDiscardConfirm(false); resetWizard(); onCancel?.(); }}
      />

      {hosted && (
        <BudgetDialog
          open={budgetOpen}
          onClose={() => setBudgetOpen(false)}
          subtitle={`${name.trim() || 'New build'} · ${reactUrl.trim().replace(/^https?:\/\//, '').replace(/\/$/, '') || 'your files'} → ${download ? 'theme zip' : normalizedShop || 'your store'}`}
          pages={embedded?.pages?.length ?? 0}
          intakeId={intakeIdOf(reactFilesPath)}
          confirmLabel={(usd, cap) => `Start build · up to ${dollars(cap ?? usd)}`}
          onConfirm={async (usd, remember) => { try { await create({ usd, remember }); } catch (error) { if (!passwordRefusal(error)) throw error; } }}
        />
      )}

      <ConfirmDialog
        open={autoswapConfirm}
        title="Publish the new theme live automatically?"
        description="When the build passes its checks, the new theme replaces your store's live theme right away — customers see it immediately, without you reviewing it first. Keep this off if you want to look before it goes live."
        confirmLabel="Yes, publish automatically" destructive
        onCancel={() => { setAutoswapConfirm(false); setAutoswap(false); }}
        onConfirm={() => { setAutoswapConfirm(false); setAutoswap(true); }}
      />


    </div>
  );
}
