// Every fragile fact about Shopify's pages lives in this ONE file: URLs, CSS selectors, button
// texts and value shapes. When Shopify changes its Dev Dashboard, fix it here and nowhere else.
//
// Ported from server/factory/scripted-collector.ts (calibrated 2026-07-22, re-checked 2026-09-24/27
// against the live dev.shopify.com dashboard). Facts this file depends on — re-check these first:
//   • dev.shopify.com/dashboard redirects to /dashboard/{ORG_ID}/apps. EVERY dashboard path is
//     org-scoped, so the org id is read before anything else.
//   • The org that OWNS a store is read from that store's own admin: Settings → Apps → Develop apps
//     (/store/{handle}/settings/apps/development) links to dev.shopify.com/dashboard/{ORG_ID}.
//   • Create app: /dashboard/{ORG}/apps/new → "Start from Dev Dashboard": an "App name" box (0/30),
//     sometimes a "Scopes" box, and a "Create app" button. Sept 2026: Create opens a "Release
//     version" dialog; the app exists once its Release is pressed. Success lands on /apps/{APP_ID}/….
//   • The version editor (/apps/{APP_ID}/versions/new) has TWO scope textareas: required first,
//     then optional. Fill the first. A header "Release" button opens "Release this new version?"
//     whose own "Release" submit commits (name/message may stay blank).
//   • Settings tab: the Client ID is a readonly input holding 32 hex characters; a "Reveal client
//     secret" button turns the secret <input type=password> into a readable shpss_… value.
//   • Install picker: admin.shopify.com/?organization_id={ORG}&no_redirect=true&redirect=
//     /oauth/redirect_from_developer_dashboard?client_id={CLIENT_ID} lists every store of the org as
//     an oauth link carrying the store's real /store/{handle}/ path. Store display names lie
//     (renamed stores), the myshopify handle does not. Installing on a store of another org shows
//     "can only be installed on stores that are part of the same organization".
//   • "Install" is disabled when the store has no active plan.
//
// The content script receives this map as JSON (chrome.scripting args), so regular expressions are
// stored as { re, flags } objects and compiled with toRegExp() on either side.

/** A regular expression in JSON-safe form. */
export const rx = (re, flags = '') => Object.freeze({ re, flags });

/** Compile an rx() pattern (or pass a RegExp through). */
export function toRegExp(pattern) {
  if (pattern instanceof RegExp) return pattern;
  return new RegExp(pattern.re, pattern.flags);
}

export const HOSTS = Object.freeze({
  dashboard: 'dev.shopify.com',
  admin: 'admin.shopify.com',
});

export const SELECTORS = Object.freeze({
  // --- Where are we? (tested against the tab URL) ------------------------------------------------
  /** A sign-in page (accounts.shopify.com is not visible to the extension at all — no permission —
   *  so an unreadable tab URL is treated the same way). */
  loginUrl: rx('accounts\\.shopify\\.com|/login\\b|/identity\\b|/lookup\\b|/signin\\b', 'i'),
  /** A resolved, org-scoped dashboard URL: /dashboard/<digits>/… */
  dashboardOrgUrl: rx('^https://dev\\.shopify\\.com/dashboard/(\\d+)(?:[/?#]|$)', 'i'),
  /** An app's own pages: /apps/<digits>/… (not /apps/new). */
  appUrl: rx('/apps/(\\d+)(?:[/?#]|$)'),
  /** The version editor. */
  versionEditorUrl: rx('/versions/new(?:[/?#]|$)'),
  /** A store admin page: admin.shopify.com/store/<handle>/… */
  storeAdminUrl: rx('^https://admin\\.shopify\\.com/store/([a-z0-9][a-z0-9-]*)(?:[/?#]|$)', 'i'),

  // --- Store admin → which organization owns the store -------------------------------------------
  orgLink: 'a[href*="dev.shopify.com/dashboard/"]',
  orgFromHref: rx('dev\\.shopify\\.com/dashboard/(\\d+)'),
  noStoreAccessText: rx('doesn.t have permission|don.t have permission|do not have permission', 'i'),

  // --- Apps list ----------------------------------------------------------------------------------
  appLink: 'a[href*="/apps/"]',
  /** Something that proves the apps list has rendered, even when it is empty. */
  appsListReadyText: rx('^\\s*create (an )?app\\s*$', 'i'),

  // --- Create app ("Start from Dev Dashboard") ----------------------------------------------------
  appNameLabel: rx('app name', 'i'),
  appNameFallback: 'input[type="text"]',
  appNameMaxLength: 30,
  createScopesLabel: rx('^\\s*scopes\\s*$', 'i'),
  createButtonText: rx('^\\s*create( app)?\\s*$', 'i'),
  createButtonFallback: 'button[type="submit"]',
  firstReleaseDialogText: rx('release', 'i'),

  // --- Version editor -----------------------------------------------------------------------------
  scopesTextarea: 'textarea',
  releaseButtonText: rx('^\\s*release\\s*$', 'i'),
  releaseConfirmFallback: 'button[type="submit"]',

  // --- Settings tab (keys) ------------------------------------------------------------------------
  revealSecretButton: 'button[aria-label="Reveal client secret"]',
  revealSecretText: rx('reveal|show', 'i'),
  /** Value shapes, used to classify every input on the Settings page (order-independent). */
  clientIdValue: rx('^[0-9a-f]{32}$', 'i'),
  clientSecretValue: rx('^shpss_[A-Za-z0-9_-]+$'),
  clientIdInText: rx('\\b[0-9a-f]{32}\\b', 'i'),
  clientSecretInText: rx('\\bshpss_[A-Za-z0-9_-]+\\b'),

  // --- Install ------------------------------------------------------------------------------------
  installStoreLink: 'a[href*="/oauth/redirect_from_developer_dashboard"]',
  installButtonText: rx('^\\s*install( app)?\\s*$', 'i'),
  crossOrgText: rx('part of the same organization', 'i'),

  // --- Generic page parts -------------------------------------------------------------------------
  dialog: '[role="dialog"], [role="alertdialog"], dialog[open], [aria-modal="true"]',
  clickable: 'button, [role="button"], a[href], input[type="submit"], input[type="button"], s-button, s-clickable',
  pageError: '[role="alert"], [class*="error" i], [class*="critical" i]',
  label: 'label',
  field: 'input, textarea',
});

/** Dashboard and admin URLs the flow visits. The tab is only ever sent to these two hosts. */
export const URLS = Object.freeze({
  dashboard: () => 'https://dev.shopify.com/dashboard',
  apps: (org) => `https://dev.shopify.com/dashboard/${org}/apps`,
  appsNew: (org) => `https://dev.shopify.com/dashboard/${org}/apps/new`,
  versionsNew: (org, app) => `https://dev.shopify.com/dashboard/${org}/apps/${app}/versions/new`,
  settings: (org, app) => `https://dev.shopify.com/dashboard/${org}/apps/${app}/settings`,
  storeDevApps: (handle) => `https://admin.shopify.com/store/${handle}/settings/apps/development`,
  installPicker: (org, clientId) => `https://admin.shopify.com/?organization_id=${org}&no_redirect=true&redirect=${encodeURIComponent(`/oauth/redirect_from_developer_dashboard?client_id=${clientId}`)}`,
});

/** True for https URLs on the two Shopify hosts the extension may drive. */
export function isDriverUrl(url) {
  if (typeof url !== 'string') return false;
  try {
    const parsed = new URL(url);
    return parsed.protocol === 'https:' && (parsed.hostname === HOSTS.dashboard || parsed.hostname === HOSTS.admin);
  } catch { return false; }
}
