// Manasites Connect — service worker. Listens ONLY to the Manasites web app (externally_connectable
// in manifest.json, re-checked here by isAllowedSender), runs one connect flow at a time, and hands
// the two keys back to the page that asked — nowhere else. Nothing is stored and nothing is
// logged: the keys live in memory for the few milliseconds it takes to post them.
import { ERROR_CODES as E, FlowError, isAllowedSender, isOurPortName, validateRequest, errorResult, successResult } from './lib/protocol.js';
import { createProgress } from './lib/progress.js';
import { runConnectFlow } from './lib/flow.js';
import { createChromeBrowser } from './lib/chrome-browser.js';
import { REQUIRED_SCOPES } from './lib/scopes.js';
import { redact } from './lib/keys.js';

const VERSION = chrome.runtime.getManifest().version;

/** The one run in progress: { controller, tabId, port } or null. */
let active = null;

function cancelActive(message) {
  if (active && !active.controller.signal.aborted) active.controller.abort(new FlowError(E.CANCELLED, message));
}

/**
 * Run a connect flow for an allowed page.
 * channel.emit(event) gets progress events (port only); channel.finish(result) gets the one answer.
 */
async function runSession(request, sender, channel) {
  if (active) {
    channel.finish(errorResult(E.BUSY, 'Manasites Connect is already connecting a store. Finish or cancel that one first.'));
    return;
  }
  const session = { controller: new AbortController(), tabId: null, port: channel.port ?? null };
  active = session;
  const browser = createChromeBrowser();
  const progress = createProgress((event) => channel.emit?.(event));
  let result = null;
  try {
    const keys = await runConnectFlow(
      { shop: request.shop, appName: request.appName, scopes: REQUIRED_SCOPES },
      { browser, progress, signal: session.controller.signal, onTab: (tabId) => { session.tabId = tabId; } },
    );
    result = successResult(keys);
    // Success: close the Shopify tab we opened.
    if (session.tabId !== null) await browser.closeTab(session.tabId);
  } catch (error) {
    // Failure: leave the Shopify tab open so the user can see where it stopped.
    result = error instanceof FlowError
      ? errorResult(error.code, redact(error.message), error.step ? { step: error.step } : {})
      : errorResult(E.INTERNAL, 'Something went wrong inside Manasites Connect. The Shopify tab is still open so you can see where it stopped.');
  } finally {
    if (active === session) active = null;
  }
  // Bring the Manasites page back to the front: it shows the outcome.
  if (sender.tab?.id !== undefined) await browser.focusTab(sender.tab.id).catch(() => {});
  channel.finish(result);
  result = null;
}

// --- One-shot messages: chrome.runtime.sendMessage(EXTENSION_ID, message, callback) -------------
chrome.runtime.onMessageExternal.addListener((message, sender, sendResponse) => {
  if (!isAllowedSender(sender)) {
    sendResponse(errorResult(E.FORBIDDEN, 'This page is not allowed to use Manasites Connect.'));
    return false;
  }
  const checked = validateRequest(message);
  if (!checked.ok) { sendResponse(checked.error); return false; }
  const request = checked.value;
  if (request.type === 'ping') { sendResponse({ ok: true, version: VERSION }); return false; }
  if (request.type === 'cancel') { cancelActive('Cancelled from Manasites.'); sendResponse({ ok: true }); return false; }
  // connect without progress events: answer once, when done.
  void runSession(request, sender, { finish: (result) => { try { sendResponse(result); } catch { /* page gone */ } } });
  return true; // keep sendResponse open
});

// --- Long-lived port with progress: chrome.runtime.connect(EXTENSION_ID, { name: PORT_NAME }) ---
// PORT_NAME is "manasites-connect"; the old "vibeport-connect" (web app pages from before 2026-12-06)
// is answered too (PORT_NAMES in lib/protocol.js).
chrome.runtime.onConnectExternal.addListener((port) => {
  if (!isOurPortName(port.name) || !isAllowedSender(port.sender)) { port.disconnect(); return; }
  let started = false;
  let open = true;
  const post = (message) => { if (!open) return; try { port.postMessage(message); } catch { open = false; } };

  port.onDisconnect.addListener(() => {
    open = false;
    if (active && active.port === port) cancelActive('The Manasites page was closed or reloaded, so connecting stopped.');
  });

  port.onMessage.addListener((message) => {
    const checked = validateRequest(message);
    if (!checked.ok) { post({ type: 'error', ...checked.error }); return; }
    const request = checked.value;
    if (request.type === 'ping') { post({ type: 'pong', ok: true, version: VERSION }); return; }
    if (request.type === 'cancel') { if (active && active.port === port) cancelActive('Cancelled from Manasites.'); return; }
    if (started) { post({ type: 'error', ...errorResult(E.BAD_REQUEST, 'This connection already ran. Open a new one to connect again.') }); return; }
    started = true;
    void runSession(request, port.sender, {
      port,
      emit: (event) => post(event),
      finish: (result) => { post({ type: 'result', ...result }); if (open) { open = false; try { port.disconnect(); } catch { /* already gone */ } } },
    });
  });
});

// The user closed the Shopify tab mid-run.
chrome.tabs.onRemoved.addListener((tabId) => {
  if (active && active.tabId === tabId) cancelActive('The Shopify tab was closed before connecting finished.');
});

// The popup asks whether a run is in progress (no details, no keys).
chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (sender.id !== chrome.runtime.id || message?.type !== 'status') return false;
  sendResponse({ busy: Boolean(active), version: VERSION });
  return false;
});
