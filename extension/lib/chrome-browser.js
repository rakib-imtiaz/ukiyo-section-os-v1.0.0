// The real browser behind lib/flow.js: one tab driven with chrome.tabs + chrome.scripting.
// Without the "tabs" permission Chrome only shows us the URL of tabs on our two host_permissions
// (dev.shopify.com, admin.shopify.com). Any other page, accounts.shopify.com sign-in included,
// reads as url === undefined, which the flow treats as "waiting for the user".
import { SELECTORS, isDriverUrl } from './selectors.js';
import { TabClosedError, PageNotReadyError } from './flow.js';

const DRIVER_FILE = 'content/driver.js';
const LOAD_TIMEOUT_MS = 30_000;
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

const isNoTab = (error) => /no tab with id|tab.*(closed|removed)|cannot find tab/i.test(String(error?.message ?? error));

/** The function chrome.scripting runs in the page; must be self-contained. */
function callDriver(op, args, selectors) {
  const driver = globalThis.__manasitesDriver;
  return driver ? driver.run(op, args, selectors) : { __error: 'no-driver' };
}

export function createChromeBrowser() {
  const getTab = async (tabId) => {
    try { return await chrome.tabs.get(tabId); }
    catch (error) { if (isNoTab(error)) throw new TabClosedError(); throw error; }
  };

  return {
    async openTab(url) {
      if (!isDriverUrl(url)) throw new Error('refusing to open a non-Shopify URL');
      const tab = await chrome.tabs.create({ url, active: true });
      return tab.id;
    },

    /** Navigate and wait for the load to finish (best effort; the flow checks the URL itself). */
    async navigate(tabId, url) {
      if (!isDriverUrl(url)) throw new Error('refusing to open a non-Shopify URL');
      try { await chrome.tabs.update(tabId, { url }); }
      catch (error) { if (isNoTab(error)) throw new TabClosedError(); throw error; }
      const startedAt = Date.now();
      let sawLoading = false;
      while (Date.now() - startedAt < LOAD_TIMEOUT_MS) {
        await sleep(250);
        const tab = await getTab(tabId);
        if (tab.status === 'loading') sawLoading = true;
        // "complete" right after update() can still be the old page: wait to see it load first
        // (or give up on seeing that after 1.5 s — a fast load may finish between two checks).
        if (tab.status === 'complete' && (sawLoading || Date.now() - startedAt > 1500)) return;
      }
    },

    async getUrl(tabId) {
      const tab = await getTab(tabId);
      return typeof tab.url === 'string' && tab.url ? tab.url : null;
    },

    async run(tabId, op, args) {
      const tab = await getTab(tabId);
      if (!isDriverUrl(tab.url) || tab.status !== 'complete') throw new PageNotReadyError(tab.url ? 'loading' : 'off-host');
      try {
        await chrome.scripting.executeScript({ target: { tabId }, files: [DRIVER_FILE] });
        const [first] = await chrome.scripting.executeScript({ target: { tabId }, func: callDriver, args: [op, args ?? {}, SELECTORS] });
        const result = first?.result;
        if (result && typeof result === 'object' && result.__error) throw new PageNotReadyError(result.__error);
        return result ?? null;
      } catch (error) {
        if (error instanceof PageNotReadyError) throw error;
        if (isNoTab(error)) throw new TabClosedError();
        // Navigated mid-script, frame removed, or a page we may not script (error page…).
        throw new PageNotReadyError('script failed');
      }
    },

    async focusTab(tabId) {
      const tab = await chrome.tabs.update(tabId, { active: true });
      if (tab?.windowId !== undefined) await chrome.windows.update(tab.windowId, { focused: true }).catch(() => {});
    },

    async closeTab(tabId) {
      await chrome.tabs.remove(tabId).catch(() => {});
    },
  };
}
