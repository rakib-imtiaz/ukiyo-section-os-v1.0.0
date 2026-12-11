import { useState } from 'react';
import { Check, ChevronDown, Copy, ExternalLink, TriangleAlert } from 'lucide-react';
import './store-keys-guide.css';

/** The access scopes a build needs (admin + unauthenticated Storefront scopes), plus the navigation
 *  pair Test connection checks for. Keep in sync with AUTOPILOT_SCOPES in server/factory/routes.ts. */
export const SCOPES = 'read_files,write_files,read_locales,write_locales,read_metaobject_definitions,write_metaobject_definitions,read_metaobjects,write_metaobjects,read_online_store_pages,write_online_store_pages,read_products,write_products,read_content,write_content,write_theme_code,read_themes,write_themes,read_translations,write_translations,read_online_store_navigation,write_online_store_navigation';

const DEV_DASHBOARD = 'https://dev.shopify.com';

/**
 * "How to get the two keys" (owner 2026-12-11): the store is always connected by hand, with the
 * Client ID and Client Secret of an app the user makes once in Shopify's Dev Dashboard. No bot, no
 * browser window of our own: six plain steps, the scope list to copy, and the two problems people
 * hit (no plan → "Install app" greyed out; another store → the same app and keys).
 */
export function StoreKeysGuide({ shop }: { shop?: string }) {
  const [open, setOpen] = useState(true);
  const [copied, setCopied] = useState(false);
  const copyScopes = async () => {
    try { await navigator.clipboard.writeText(SCOPES); } catch { /* clipboard blocked: the list is selectable below */ }
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1800);
  };
  const store = shop && /\.myshopify\.com$/i.test(shop) ? shop : 'your store';

  return (
    <section className="keys-guide" aria-label="How to get the two keys">
      <button type="button" className="keys-guide__head" aria-expanded={open} onClick={() => setOpen((value) => !value)}>
        <span className="keys-guide__title">How to get the two keys</span>
        <span className="keys-guide__sub">About 3 minutes, once per store</span>
        <ChevronDown className={`keys-guide__chev${open ? ' is-open' : ''}`} aria-hidden />
      </button>
      {open && (
        <div className="keys-guide__body">
          <ol className="keys-guide__steps">
            <li>
              <b>Open the Shopify Dev Dashboard</b> and sign in with the Shopify account that owns {store}.{' '}
              <a href={DEV_DASHBOARD} target="_blank" rel="noreferrer">dev.shopify.com <ExternalLink aria-hidden /></a>
            </li>
            <li><b>Create an app:</b> Apps → Create app → Start from Dev Dashboard. Name it, for example, “Manasites”.</li>
            <li>
              <b>Give it permissions:</b> open the app → Versions → New version → Access scopes. Paste the list, then press Release.
              <span className="keys-guide__copy">
                <button type="button" onClick={() => void copyScopes()}>{copied ? <Check aria-hidden /> : <Copy aria-hidden />}{copied ? 'Copied' : 'Copy the list'}</button>
                <code title={SCOPES}>{SCOPES}</code>
              </span>
            </li>
            <li><b>Install it on your store:</b> the app’s Overview → Install app → choose {store} → Install.</li>
            <li><b>Copy the two keys:</b> the app’s Settings → Client ID and Client Secret. Paste them in the boxes below.</li>
            <li><b>Press Test connection.</b> Manasites checks the keys and the permissions.</li>
          </ol>
          <p className="keys-guide__note is-warn"><TriangleAlert aria-hidden /> Is “Install app” greyed out? The store has no Shopify plan yet. Pick a plan (the $1 starter is enough), then try again.</p>
          <p className="keys-guide__note">Another store you own? Install the same app on it (step 4) and use the same two keys.</p>
        </div>
      )}
    </section>
  );
}
