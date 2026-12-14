import { Fragment, useEffect, useRef, useState, type ReactNode } from 'react';
import { Check, CheckCircle2, Copy, ExternalLink, TriangleAlert } from 'lucide-react';
import './store-keys-guide.css';
import { copyKeyHint, copyText, selectText } from '../copy-text';

/** The access scopes a build needs (admin + unauthenticated Storefront scopes), plus the navigation
 *  pair Test connection checks for. Keep in sync with AUTOPILOT_SCOPES in server/factory/routes.ts. */
// 2026-12-13 (store safety audit): no write access to languages, translations or metaobjects: no build
// step uses them, and a stray session could have changed the store's languages with them.
export const SCOPES = 'read_files,write_files,read_locales,read_metaobject_definitions,read_metaobjects,read_online_store_pages,write_online_store_pages,read_products,write_products,read_content,write_content,write_theme_code,read_themes,write_themes,read_translations,read_online_store_navigation,write_online_store_navigation';

const DEV_DASHBOARD = 'https://dev.shopify.com';

/** The six steps, by title (the closed lines). Their text is in StepBody. */
export const KEY_STEPS = [
  'Open the Shopify Dev Dashboard',
  'Create an app',
  'Give it permissions',
  'Install it on your store',
  'Copy the two keys',
  'Press Test connection',
] as const;
const LAST = KEY_STEPS.length - 1;
/** Step 5 ("Copy the two keys") is where the Client ID and Client Secret boxes appear. */
export const KEYS_STEP = 4;

/** What the guide remembers per store (owner 2026-12-13: coming back shows "All steps done" in one line). */
interface Saved { done: number[]; skipped?: boolean }
const STORE_KEY = 'manasites-keys-guide';
const readAll = (): Record<string, Saved> => { try { return JSON.parse(localStorage.getItem(STORE_KEY) ?? '{}') as Record<string, Saved>; } catch { return {}; } };
const storeId = (shop: string) => (/^[a-z0-9][a-z0-9-]*\.myshopify\.com$/i.test(shop) ? shop.toLowerCase() : '');
function load(shop: string): Saved {
  const saved = readAll()[storeId(shop)];
  return { done: Array.isArray(saved?.done) ? saved.done.filter((n) => Number.isInteger(n) && n >= 0 && n <= LAST) : [], skipped: Boolean(saved?.skipped) };
}
function save(shop: string, value: Saved) {
  try {
    const all = readAll();
    all[storeId(shop)] = value;
    // A few stores at most: keep the last 20.
    const entries = Object.entries(all).slice(-20);
    localStorage.setItem(STORE_KEY, JSON.stringify(Object.fromEntries(entries)));
  } catch { /* private mode: the guide just starts at step 1 next time */ }
}

/** The first step not ticked yet (null: all ticked). */
export function nextOpenStep(done: number[], after = -1): number | null {
  for (let index = after + 1; index <= LAST; index += 1) if (!done.includes(index)) return index;
  for (let index = 0; index <= after && index <= LAST; index += 1) if (!done.includes(index)) return index;
  return null;
}

export interface KeysGuide {
  /** The one open step (null: all closed). */
  open: number | null;
  done: number[];
  skipped: boolean;
  allDone: boolean;
  /** Folded to one line: all steps done, or the skip ("Show the steps" opens the list again). */
  folded: boolean;
  /** The Client ID / Client Secret boxes: hidden until step 5 is reached, or the skip. */
  keysShown: boolean;
  /** A click on a step's line: open it (the open one closes), or close it. */
  toggle: (index: number) => void;
  /** "Done, next step": tick it, close it, open the next one. */
  tick: (index: number) => void;
  /** "I already have the keys: skip". */
  skip: () => void;
  /** Both keys pasted: the guide closes by itself. */
  finish: () => void;
  /** "Show the steps" on the one-line state. */
  reopen: () => void;
  /** Show the boxes without changing the steps (Next pressed with no keys yet). */
  showKeys: () => void;
}

/** The guide's state, per store. NewJobWizard holds it, so the key boxes under the guide know when to show. */
export function useKeysGuide(shop: string): KeysGuide {
  const [state, setState] = useState(() => {
    const saved = load(shop);
    const allDone = saved.done.length > LAST;
    const open = allDone || saved.skipped ? null : nextOpenStep(saved.done);
    return { shop, done: saved.done, skipped: Boolean(saved.skipped), open, reached: Math.max(open ?? -1, ...saved.done), reveal: false, unfolded: false };
  });
  // Another store (Back, then a different address): its own ticks.
  useEffect(() => {
    if (state.shop === shop) return;
    const saved = load(shop);
    const allDone = saved.done.length > LAST;
    const open = allDone || saved.skipped ? null : nextOpenStep(saved.done);
    setState({ shop, done: saved.done, skipped: Boolean(saved.skipped), open, reached: Math.max(open ?? -1, ...saved.done), reveal: false, unfolded: false });
  }, [shop, state.shop]);

  const update = (change: (now: typeof state) => Partial<typeof state>) => setState((now) => {
    const next = { ...now, ...change(now) };
    next.reached = Math.max(next.reached, next.open ?? -1, ...next.done);
    if (next.done !== now.done || next.skipped !== now.skipped) save(shop, { done: next.done, skipped: next.skipped });
    return next;
  });
  const allDone = state.done.length > LAST;
  return {
    open: state.open, done: state.done, skipped: state.skipped, allDone,
    folded: !state.unfolded && (allDone || (state.skipped && state.open === null)),
    keysShown: state.skipped || allDone || state.reveal || state.reached >= KEYS_STEP,
    toggle: (index) => update((now) => ({ open: now.open === index ? null : index })),
    tick: (index) => update((now) => {
      const done = now.done.includes(index) ? now.done : [...now.done, index].sort((a, b) => a - b);
      return { done, open: nextOpenStep(done, index) };
    }),
    // The boxes stay once shown, also when the steps are opened again.
    skip: () => update(() => ({ skipped: true, open: null, unfolded: false, reveal: true })),
    finish: () => update(() => ({ done: KEY_STEPS.map((_, index) => index), open: null, unfolded: false })),
    // All ticked: the list shows with every step closed (a click on one opens it again).
    reopen: () => update((now) => ({ skipped: false, open: nextOpenStep(now.done), unfolded: true })),
    showKeys: () => update(() => ({ reveal: true })),
  };
}

/** One step's text. One left edge: the text, the amber note and the permission box all start where
 *  the step titles start (store-keys-guide.css). */
function StepBody({ index, store, scopes }: { index: number; store: ReactNode; scopes: ReactNode }) {
  switch (index) {
    case 0: return <p>Go to <a href={DEV_DASHBOARD} target="_blank" rel="noreferrer">dev.shopify.com<ExternalLink aria-hidden /></a> and sign in with the Shopify account that owns {store}.</p>;
    case 1: return <p>Apps → Create app → Start from Dev Dashboard. Name it, for example, “Manasites”.</p>;
    case 2: return <><p>Open the app → Versions → New version → Access scopes. Paste this list, then press Release.</p>{scopes}</>;
    case 3: return <>
      <p>The app’s Overview → Install app → choose {store} → Install.</p>
      <p className="keys-guide__note is-warn"><TriangleAlert aria-hidden /><span>Is “Install app” greyed out? The store has no Shopify plan yet. Pick a plan (the $1 starter is enough), then try again.</span></p>
    </>;
    case 4: return <p>The app’s Settings → Client ID and Client Secret. Paste them in the boxes below.</p>;
    default: return <p>Manasites checks the keys and the permissions.</p>;
  }
}

/**
 * "How to get the two keys" (owner 2026-12-11; one step at a time since 2026-12-13: "I'm seeing all the
 * instructions at once and so overwhelmed"). Only the current step is open, with "Done, next step"; the
 * others are numbered lines ("Step 2 of 6"). A ticked step opens again on a click. "I already have the
 * keys: skip" closes them all. The ticks are kept per store, so the next visit shows "All steps done".
 * No bot and no browser window of our own: the user makes the app once in Shopify's Dev Dashboard.
 */
export function StoreKeysGuide({ shop, guide }: { shop?: string; guide: KeysGuide }) {
  // 'copied' only when the list really reached the clipboard; 'failed': the list is selected, press Ctrl+C.
  const [copied, setCopied] = useState<'no' | 'copied' | 'failed'>('no');
  const listRef = useRef<HTMLElement>(null);
  const copyScopes = async () => {
    if (await copyText(SCOPES)) {
      setCopied('copied');
      window.setTimeout(() => setCopied('no'), 1800);
    } else {
      selectText(listRef.current);
      setCopied('failed');
    }
  };
  const store = shop && /\.myshopify\.com$/i.test(shop) ? <b className="keys-guide__store">{shop}</b> : 'your store';
  // The whole list, wrapped after each comma (it was cut to "write_metaobjec…"). The text is the list as is.
  const scopes = (
    <div className="keys-guide__scopes">
      <code ref={listRef}>{SCOPES.split(',').map((scope, index, all) => <Fragment key={scope}>{scope}{index < all.length - 1 ? ',' : ''}<wbr /></Fragment>)}</code>
      <button type="button" onClick={() => void copyScopes()}>{copied === 'copied' ? <Check aria-hidden /> : <Copy aria-hidden />}{copied === 'copied' ? 'Copied' : copied === 'failed' ? copyKeyHint() : 'Copy the list'}</button>
    </div>
  );
  if (guide.folded) {
    return (
      <section className="keys-guide is-folded" aria-label="How to get the two keys">
        <div className="keys-guide__line">
          <CheckCircle2 aria-hidden />
          <p>{guide.allDone ? 'All steps done' : 'You have the keys: paste them below'}</p>
          <button type="button" className="keys-guide__ghost" onClick={guide.reopen}>Show the steps</button>
        </div>
      </section>
    );
  }

  const sub = guide.open !== null ? `Step ${guide.open + 1} of ${KEY_STEPS.length} · about 3 minutes, once per store` : `${guide.done.length} of ${KEY_STEPS.length} done`;
  return (
    <section className="keys-guide" aria-label="How to get the two keys">
      <div className="keys-guide__head">
        <div className="keys-guide__intro">
          <p className="keys-guide__title">How to get the two keys</p>
          <p className="keys-guide__sub" aria-live="polite">{sub}</p>
        </div>
        <button type="button" className="keys-guide__ghost" onClick={guide.skip}>I already have the keys: skip</button>
      </div>
      <ol className="keys-guide__steps">
        {KEY_STEPS.map((title, index) => {
          const open = guide.open === index;
          const ticked = guide.done.includes(index);
          return (
            <li key={title} className={`keys-step${open ? ' is-open' : ''}${ticked ? ' is-done' : ''}`}>
              <button type="button" className="keys-step__line" aria-expanded={open} aria-controls={`keys-step-${index}`} onClick={() => guide.toggle(index)}>
                <span className="keys-step__num" aria-hidden>{ticked ? <Check /> : index + 1}</span>
                <span className="keys-step__title">{title}{ticked && <span className="sr-only"> (done)</span>}</span>
              </button>
              {/* Stays in the page while closed, so it opens and closes smoothly (none with Calm). */}
              <div id={`keys-step-${index}`} className="keys-step__fold" data-open={open} aria-hidden={!open} inert={!open}>
                <div className="keys-step__inner">
                  <div className="keys-step__body"><StepBody index={index} store={store} scopes={scopes} /></div>
                  <div className="keys-step__actions">
                    <button type="button" className="keys-step__done" onClick={() => guide.tick(index)}><Check aria-hidden />{index === LAST ? 'Done' : 'Done, next step'}</button>
                    {/* A short clip per step comes later (the owner decides on the videos): its ▶ button goes here. */}
                  </div>
                </div>
              </div>
            </li>
          );
        })}
      </ol>
      <p className="keys-guide__foot">Another store you own? Install the same app on it (step 4) and use the same two keys.</p>
    </section>
  );
}
