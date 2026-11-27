// The "Is this your website?" picture in hosted mode: a throw-away headless Chromium per picture.
// The desktop's managed browser keeps a persistent profile (the operator's own sign-ins) — a
// customer's link must never be opened in it.
export interface ProbeResult { finalUrl: string; title: string; screenshot: Buffer | null; loginForm: boolean }

export async function isolatedProbe(url: string, opts: { timeoutMs?: number; screenshot?: boolean; settleMs?: number } = {}): Promise<ProbeResult> {
  const { chromium } = await import('playwright');
  const browser = await chromium.launch({ headless: true });
  try {
    const context = await browser.newContext({ viewport: { width: 1280, height: 800 }, serviceWorkers: 'block', acceptDownloads: false });
    const page = await context.newPage();
    try { await page.goto(url, { waitUntil: 'load', timeout: opts.timeoutMs ?? 30_000 }); } catch { /* keep whatever loaded */ }
    try { await page.waitForLoadState('networkidle', { timeout: 6000 }); } catch { /* fine — a SPA still polling */ }
    if (opts.settleMs) await page.waitForTimeout(opts.settleMs);
    const screenshot = opts.screenshot ? await page.screenshot({ type: 'png', fullPage: false }).catch(() => null) : null;
    return { finalUrl: page.url(), title: await page.title().catch(() => ''), screenshot, loginForm: false };
  } finally {
    await browser.close().catch(() => { /* already gone */ });
  }
}
