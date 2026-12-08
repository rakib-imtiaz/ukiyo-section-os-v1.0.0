// The "Is this your website?" picture in hosted mode: a throw-away headless Chromium per picture.
// The desktop's managed browser keeps a persistent profile (the operator's own sign-ins) — a
// customer's link must never be opened in it.
//
// SEC-08 (2026-12-06): the browser sends every request through a filtering proxy (safe-net.ts). The
// proxy checks each request and each redirect after DNS resolution, and refuses private addresses.
// `allowHosts` lets the browser reach the local server of an uploaded site ("127.0.0.1:port").
import { hostedConfig } from './config';
import { startSafeProxy, type NetRules, type SafeProxy } from './safe-net';

export interface ProbeResult { finalUrl: string; title: string; screenshot: Buffer | null; loginForm: boolean; blocked?: string[] }

/** Chromium switches that keep traffic on the proxy: WebRTC may not send UDP past it, no QUIC. */
export const PROBE_BROWSER_ARGS = ['--force-webrtc-ip-handling-policy=disable_non_proxied_udp', '--webrtc-ip-handling-policy=disable_non_proxied_udp', '--disable-quic'];

export async function isolatedProbe(url: string, opts: { timeoutMs?: number; screenshot?: boolean; settleMs?: number; allowHosts?: string[]; rules?: NetRules } = {}): Promise<ProbeResult> {
  const { chromium } = await import('playwright');
  // Local demos and tests (allowPrivateUrls) open sites on this computer: no proxy there.
  const proxy: SafeProxy | null = hostedConfig.allowPrivateUrls ? null : await startSafeProxy({ ...opts.rules, allowHosts: opts.allowHosts });
  try {
    // Playwright adds "<-loopback>" to the bypass list, so requests to loopback addresses go through the proxy too.
    const browser = await chromium.launch({ headless: true, args: PROBE_BROWSER_ARGS, ...(proxy ? { proxy: { server: proxy.url } } : {}) });
    try {
      const context = await browser.newContext({ viewport: { width: 1280, height: 800 }, serviceWorkers: 'block', acceptDownloads: false });
      const page = await context.newPage();
      try { await page.goto(url, { waitUntil: 'load', timeout: opts.timeoutMs ?? 30_000 }); } catch { /* keep whatever loaded */ }
      try { await page.waitForLoadState('networkidle', { timeout: 6000 }); } catch { /* fine — a SPA still polling */ }
      if (opts.settleMs) await page.waitForTimeout(opts.settleMs);
      const screenshot = opts.screenshot ? await page.screenshot({ type: 'png', fullPage: false }).catch(() => null) : null;
      return { finalUrl: page.url(), title: await page.title().catch(() => ''), screenshot, loginForm: false, ...(proxy?.blocked.length ? { blocked: [...proxy.blocked] } : {}) };
    } finally {
      await browser.close().catch(() => { /* already gone */ });
    }
  } finally {
    await proxy?.close();
  }
}
