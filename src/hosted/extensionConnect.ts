// Web-app side of the "Manasites Connect" Chrome extension (extension/ in this repo). The extension
// creates the custom app in the customer's own Shopify Dev Dashboard, in their signed-in browser,
// and hands back its Client ID + Client Secret. This module only talks to the extension; saving
// the keys stays with the Store page (api.validateCreds → api.saveStore).
//
// Protocol (see extension/README.md):
//   sendMessage(id, {type:'ping'})                → {ok:true, version}
//   connect(id, {name:'manasites-connect'}) + {type:'connect', shop, appName?}
//     (an extension from before 2026-12-06 answers only {name:'vibeport-connect'}: see PORT_NAMES)
//     ← {type:'progress', step, index, total, label, status, message} …
//     ← {type:'result', ok:true, clientId, clientSecret, shop} | {type:'result', ok:false, code, message, step?}
//   port.postMessage({type:'cancel'})             → ends the run with CANCELLED
//
// Extension id: DEV_EXTENSION_ID is the id of the unpacked extension, pinned by the "key" in
// extension/manifest.json. The Chrome Web Store gives the published extension its own id. Either
// set VITE_MANASITES_EXTENSION_ID to that id when building the web app, or (simpler) copy the Web
// Store item's public key into manifest.json "key" so unpacked and published share one id, and
// update DEV_EXTENSION_ID. The extension only answers app.manasites.com (and the old app.getvibeport.com) and the local demo
// (http://127.0.0.1:5187).

/** Id of the unpacked dev build (derived from the manifest "key"; `node extension/scripts/extension-id.mjs`). */
export const DEV_EXTENSION_ID = 'hdfobehjbhfbkhdcoocpfohgpecmlbim';
// Wire id shared with the extension (extension/lib/protocol.js): "manasites-connect" since 2026-12-06.
export const PORT_NAME = 'manasites-connect';
/** Port names to try, newest first. An extension installed before 2026-12-06 answers only the old
 *  "vibeport-connect": it closes a port with any other name at once, with no message and no error.
 *  Then the run is tried once more with the old name. The new extension answers both names. */
export const PORT_NAMES = [PORT_NAME, 'vibeport-connect'] as const;

const EXTENSION_ID_RE = /^[a-p]{32}$/;

/** The extension id this build talks to: VITE_MANASITES_EXTENSION_ID when set and valid, else the dev id. */
export function getExtensionId(): string {
  const fromEnv = import.meta.env?.VITE_MANASITES_EXTENSION_ID ?? import.meta.env?.VITE_VIBEPORT_EXTENSION_ID; // old name still works
  const trimmed = typeof fromEnv === 'string' ? fromEnv.trim() : '';
  return EXTENSION_ID_RE.test(trimmed) ? trimmed : DEV_EXTENSION_ID;
}

/** Chrome Web Store page for the extension (works once it is published under that id). */
export function extensionStoreUrl(extensionId = getExtensionId()): string {
  return `https://chromewebstore.google.com/detail/${extensionId}`;
}

/** The steps the extension reports, in order (mirrors extension/lib/progress.js STEPS). */
export const CONNECT_STEPS = [
  { id: 'open_dashboard', label: 'Opening the Shopify Dev Dashboard' },
  { id: 'create_app', label: 'Creating the app' },
  { id: 'set_permissions', label: 'Setting permissions' },
  { id: 'release', label: 'Releasing the app version' },
  { id: 'install', label: 'Installing on your store' },
  { id: 'read_keys', label: 'Reading the keys' },
  { id: 'done', label: 'Done' },
] as const;
export type ConnectStepId = (typeof CONNECT_STEPS)[number]['id'];

export interface ConnectProgress {
  step: ConnectStepId;
  index: number;
  total: number;
  label: string;
  /** 'waiting' = waiting for the user (e.g. to sign in to Shopify in the tab the extension opened). */
  status: 'active' | 'waiting' | 'done';
  message: string;
}

export interface ConnectResult { clientId: string; clientSecret: string; shop: string }

export type ExtensionErrorCode =
  // from the extension
  | 'NOT_SIGNED_IN' | 'STORE_NOT_IN_ORG' | 'NO_PLAN' | 'SELECTOR_CHANGED' | 'SHOPIFY_ERROR'
  | 'CANCELLED' | 'TIMEOUT' | 'BUSY' | 'BAD_REQUEST' | 'FORBIDDEN' | 'INTERNAL'
  // from this module
  | 'NOT_INSTALLED' | 'NOT_SUPPORTED' | 'DISCONNECTED' | 'BAD_RESPONSE';

const KNOWN_CODES: readonly ExtensionErrorCode[] = ['NOT_SIGNED_IN', 'STORE_NOT_IN_ORG', 'NO_PLAN', 'SELECTOR_CHANGED', 'SHOPIFY_ERROR', 'CANCELLED', 'TIMEOUT', 'BUSY', 'BAD_REQUEST', 'FORBIDDEN', 'INTERNAL', 'NOT_INSTALLED', 'NOT_SUPPORTED', 'DISCONNECTED', 'BAD_RESPONSE'];

export class ExtensionConnectError extends Error {
  readonly code: ExtensionErrorCode;
  /** The step the run stopped at, when the extension says. */
  readonly step: ConnectStepId | null;
  constructor(code: ExtensionErrorCode, message: string, step: ConnectStepId | null = null) {
    super(message);
    this.name = 'ExtensionConnectError';
    this.code = code;
    this.step = step;
  }
}

/** Short, customer-facing advice per error code (for a toast/banner next to error.message). */
export const ERROR_HINTS: Record<ExtensionErrorCode, string> = {
  NOT_SIGNED_IN: 'Sign in to Shopify in this browser, then try again.',
  STORE_NOT_IN_ORG: 'Sign in with the Shopify account that owns this store, or check the store address.',
  NO_PLAN: 'Pick a plan for the store in Shopify admin (the starter plan is enough), then try again.',
  SELECTOR_CHANGED: 'Shopify changed its pages. Use the manual steps below for now.',
  SHOPIFY_ERROR: 'Shopify refused a step. The message above says why.',
  CANCELLED: 'Connecting was stopped.',
  TIMEOUT: 'It took too long. Try again, or use the manual steps below.',
  BUSY: 'The extension is already connecting a store. Finish that first.',
  BAD_REQUEST: 'Check the store address: it looks like your-store.myshopify.com.',
  FORBIDDEN: 'This page is not allowed to use the extension.',
  INTERNAL: 'Something went wrong in the extension. Try again, or use the manual steps below.',
  NOT_INSTALLED: 'Install the Manasites Connect extension for Chrome, then try again.',
  NOT_SUPPORTED: 'Automatic connect needs Google Chrome on a computer. Use the manual steps below.',
  DISCONNECTED: 'The extension stopped answering. Reload this page and try again.',
  BAD_RESPONSE: 'The extension sent back something unexpected. Use the manual steps below.',
};

// --- The bits of the chrome.runtime API a web page gets (only when an installed extension lists
//     this page in externally_connectable). Typed locally: the app doesn't depend on @types/chrome.
interface RuntimePort {
  name: string;
  postMessage(message: unknown): void;
  disconnect(): void;
  onMessage: { addListener(callback: (message: unknown) => void): void };
  onDisconnect: { addListener(callback: () => void): void };
}
interface PageRuntime {
  lastError?: { message?: string };
  sendMessage(extensionId: string, message: unknown, callback: (response: unknown) => void): void;
  connect(extensionId: string, info: { name: string }): RuntimePort;
}

function pageRuntime(): PageRuntime | null {
  const runtime = (globalThis as { chrome?: { runtime?: Partial<PageRuntime> } }).chrome?.runtime;
  return runtime && typeof runtime.sendMessage === 'function' && typeof runtime.connect === 'function' ? runtime as PageRuntime : null;
}

/** Desktop Chrome (or a Chromium browser that installs Chrome Web Store extensions). */
export function browserCanUseExtension(): boolean {
  if (typeof navigator === 'undefined') return false;
  const ua = navigator.userAgent || '';
  if (/Android|iPhone|iPad|Mobile/i.test(ua)) return false;
  return /Chrome\/\d+/.test(ua) || /Edg\/\d+/.test(ua);
}

const SHOP_RE = /^[a-z0-9][a-z0-9-]*\.myshopify\.com$/;
/** acme / acme.myshopify.com / https://admin.shopify.com/store/acme → acme.myshopify.com, else null. */
export function normalizeShopDomain(value: string): string | null {
  const stripped = String(value ?? '').trim().replace(/^https?:\/\//i, '');
  const admin = stripped.match(/^admin\.shopify\.com\/store\/([a-z0-9][a-z0-9-]*)/i);
  const host = (admin ? `${admin[1]}.myshopify.com` : stripped.replace(/[/?#].*$/, '')).toLowerCase();
  const full = /^[a-z0-9][a-z0-9-]*$/.test(host) ? `${host}.myshopify.com` : host;
  return SHOP_RE.test(full) ? full : null;
}

/** Is the extension installed (and allowed to talk to this page)? Never throws. */
export function detectExtension(options: { extensionId?: string; timeoutMs?: number } = {}): Promise<{ installed: boolean; version?: string }> {
  const runtime = pageRuntime();
  if (!runtime) return Promise.resolve({ installed: false });
  const extensionId = options.extensionId ?? getExtensionId();
  return new Promise((resolve) => {
    let settled = false;
    const finish = (value: { installed: boolean; version?: string }) => { if (!settled) { settled = true; resolve(value); } };
    const timer = setTimeout(() => finish({ installed: false }), options.timeoutMs ?? 1500);
    try {
      runtime.sendMessage(extensionId, { type: 'ping' }, (response) => {
        clearTimeout(timer);
        const lastError = runtime.lastError; // read it, or Chrome logs "Unchecked runtime.lastError"
        const answer = response as { ok?: unknown; version?: unknown } | undefined;
        if (lastError || !answer || answer.ok !== true) { finish({ installed: false }); return; }
        finish({ installed: true, version: typeof answer.version === 'string' ? answer.version : undefined });
      });
    } catch {
      clearTimeout(timer);
      finish({ installed: false });
    }
  });
}

const isStep = (value: unknown): value is ConnectStepId => CONNECT_STEPS.some((s) => s.id === value);

function toProgress(message: Record<string, unknown>): ConnectProgress | null {
  if (!isStep(message.step)) return null;
  const status = message.status === 'waiting' || message.status === 'done' ? message.status : 'active';
  const fallback = CONNECT_STEPS.find((s) => s.id === message.step)!;
  return {
    step: message.step,
    index: typeof message.index === 'number' ? message.index : CONNECT_STEPS.findIndex((s) => s.id === message.step),
    total: typeof message.total === 'number' ? message.total : CONNECT_STEPS.length,
    label: typeof message.label === 'string' ? message.label : fallback.label,
    status,
    message: typeof message.message === 'string' ? message.message : fallback.label,
  };
}

/**
 * Run the extension's connect flow for `shop`. Resolves with the keys, or rejects with an
 * ExtensionConnectError (see its `code`). The keys are never logged or stored here.
 */
export function connectWithExtension(
  shop: string,
  onProgress?: (progress: ConnectProgress) => void,
  options: { appName?: string; signal?: AbortSignal; extensionId?: string; timeoutMs?: number } = {},
): Promise<ConnectResult> {
  const domain = normalizeShopDomain(shop);
  if (!domain) return Promise.reject(new ExtensionConnectError('BAD_REQUEST', 'The store address should look like your-store.myshopify.com.'));
  const runtime = pageRuntime();
  if (!runtime) {
    return Promise.reject(browserCanUseExtension()
      ? new ExtensionConnectError('NOT_INSTALLED', 'The Manasites Connect extension is not installed in this browser.')
      : new ExtensionConnectError('NOT_SUPPORTED', 'Automatic connect needs Google Chrome on a computer.'));
  }
  if (options.signal?.aborted) return Promise.reject(new ExtensionConnectError('CANCELLED', 'Connecting was cancelled.'));
  const extensionId = options.extensionId ?? getExtensionId();

  return new Promise<ConnectResult>((resolve, reject) => {
    let port: RuntimePort;
    let settled = false;
    let sawMessage = false;
    const cleanup = () => {
      clearTimeout(timer);
      options.signal?.removeEventListener('abort', onAbort);
    };
    const fail = (error: ExtensionConnectError) => {
      if (settled) return;
      settled = true;
      cleanup();
      try { port?.disconnect(); } catch { /* already closed */ }
      reject(error);
    };
    const onAbort = () => {
      try { port?.postMessage({ type: 'cancel' }); } catch { /* closed */ }
      fail(new ExtensionConnectError('CANCELLED', 'Connecting was cancelled.'));
    };
    // The extension enforces its own 20-minute limit; this is a safety net a little above it.
    const timer = setTimeout(() => fail(new ExtensionConnectError('TIMEOUT', 'The extension did not finish in time.')), options.timeoutMs ?? 22 * 60_000);
    options.signal?.addEventListener('abort', onAbort, { once: true });

    let attempt = 0;
    const open = () => {
      let thisPort: RuntimePort;
      try {
        thisPort = runtime.connect(extensionId, { name: PORT_NAMES[attempt] });
      } catch {
        fail(new ExtensionConnectError('NOT_INSTALLED', 'The Manasites Connect extension is not installed in this browser.'));
        return;
      }
      port = thisPort;
      listen(thisPort);
      thisPort.postMessage({ type: 'connect', shop: domain, ...(options.appName ? { appName: options.appName } : {}) });
    };

    const listen = (thisPort: RuntimePort) => {
      thisPort.onMessage.addListener((raw) => {
        if (settled || port !== thisPort || !raw || typeof raw !== 'object') return;
        sawMessage = true;
        const message = raw as Record<string, unknown>;
        if (message.type === 'progress') {
          const progress = toProgress(message);
          if (progress) { try { onProgress?.(progress); } catch { /* UI errors must not break the run */ } }
          return;
        }
        if (message.type !== 'result' && message.type !== 'error') return;
        if (message.ok === true && message.type === 'result') {
          const clientId = typeof message.clientId === 'string' ? message.clientId.trim() : '';
          const clientSecret = typeof message.clientSecret === 'string' ? message.clientSecret.trim() : '';
          const answeredShop = typeof message.shop === 'string' ? message.shop : '';
          if (!/^[0-9a-f]{32}$/i.test(clientId) || !/^shpss_[A-Za-z0-9_-]+$/.test(clientSecret) || answeredShop !== domain) {
            fail(new ExtensionConnectError('BAD_RESPONSE', 'The extension sent back keys in an unexpected format.'));
            return;
          }
          settled = true;
          cleanup();
          try { port.disconnect(); } catch { /* the extension already closed it */ }
          resolve({ clientId, clientSecret, shop: domain });
          return;
        }
        const code = KNOWN_CODES.includes(message.code as ExtensionErrorCode) ? message.code as ExtensionErrorCode : 'INTERNAL';
        const text = typeof message.message === 'string' && message.message ? message.message : ERROR_HINTS[code];
        fail(new ExtensionConnectError(code, text, isStep(message.step) ? message.step : null));
      });

      thisPort.onDisconnect.addListener(() => {
        const lastError = runtime.lastError; // read it so Chrome doesn't log it
        if (settled || port !== thisPort) return;
        // Closed at once, with no message and no error: an extension from before 2026-12-06 that
        // knows only the old port name. Try the next (older) name once.
        if (!sawMessage && !lastError && attempt + 1 < PORT_NAMES.length) { attempt += 1; open(); return; }
        fail(sawMessage || !lastError
          ? new ExtensionConnectError('DISCONNECTED', 'The extension closed the connection before it finished.')
          : new ExtensionConnectError('NOT_INSTALLED', 'The Manasites Connect extension is not installed in this browser.'));
      });
    };

    open();
  });
}
