// Build pictures for the web app's Builds home (owner, 2026-12-07: "why the cards doesn't have site
// image"). One small JPEG of the home page of the website a build copies, 720 px wide, at most
// 1,300 px tall (the top 2,600 px of the page at desktop width). Source, in this order:
//   1. The newest check's desktop picture of the website's home page
//      (qa/screenshots/factory/<round>/_home/react-desktop.png). No network.
//   2. Else one picture of the website itself, taken the way the "Is this your website?" picture is:
//      a throw-away browser behind the safe proxy (SEC-08, safe-net.ts). Never for an uploaded site.
// Cache: <workspaceRoot>/.factory/thumbs/<jobId>.jpg. A failed try is remembered for an hour, so a
// page that keeps asking does not keep opening a browser. One picture is made at a time.
import { existsSync } from 'node:fs';
import { mkdir, readdir, readFile, rm, stat, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { config } from '../config';
import type { FactoryJobRecord } from '../db';
import { hostedConfig } from '../hosted/config';
import { PROBE_BROWSER_ARGS } from '../hosted/probe';
import { startSafeProxy, type SafeProxy } from '../hosted/safe-net';
import { isLocalReferenceUrl } from './local-reference';

export const THUMB_WIDTH = 720;
/** CSS pixels of the page (at 1,440 wide) that the picture keeps. */
const PAGE_WIDTH = 1440;
const PAGE_HEIGHT = 2600;
const FAIL_RETRY_MS = 60 * 60 * 1000;

const safeId = (jobId: string) => jobId.replace(/[^A-Za-z0-9_-]/g, '_');
export const thumbsDir = () => path.join(config.factory.workspaceRoot, '.factory', 'thumbs');
export const thumbPath = (jobId: string) => path.join(thumbsDir(), `${safeId(jobId)}.jpg`);
const failPath = (jobId: string) => path.join(thumbsDir(), `${safeId(jobId)}.fail`);

/** The newest check round that has a desktop picture of the website's home page. */
export async function checkHomeShot(workspace: string): Promise<string | null> {
  const root = path.join(workspace, 'qa', 'screenshots', 'factory');
  let rounds: string[] = [];
  try { rounds = (await readdir(root)).filter((name) => /^\d+$/.test(name)).sort((a, b) => Number(b) - Number(a)); } catch { return null; }
  for (const round of rounds) {
    const file = path.join(root, round, '_home', 'react-desktop.png');
    if (existsSync(file)) return file;
  }
  return null;
}

/** Width and height from a PNG's header (no image library on the server). */
export function pngSize(data: Buffer): { width: number; height: number } | null {
  if (data.length < 24 || data.readUInt32BE(0) !== 0x89504e47 || data.toString('ascii', 12, 16) !== 'IHDR') return null;
  return { width: data.readUInt32BE(16), height: data.readUInt32BE(20) };
}

/** QA_BROWSER_CHANNEL as in the check: a dev PC without Playwright's own Chromium uses the installed Chrome. */
const channelOption = () => { const channel = process.env.QA_BROWSER_CHANNEL?.trim(); return channel ? { channel } : {}; };

type Browser = Awaited<ReturnType<typeof import('playwright')['chromium']['launch']>>;

/** Scales a full-width page picture down to THUMB_WIDTH and keeps the top part, as a JPEG. */
async function shrink(browser: Browser, png: Buffer): Promise<Buffer> {
  const size = pngSize(png);
  if (!size || !size.width) throw new Error('Not a PNG picture.');
  const scale = THUMB_WIDTH / size.width;
  const height = Math.max(200, Math.min(Math.round(PAGE_HEIGHT * (THUMB_WIDTH / PAGE_WIDTH)), Math.round(size.height * scale)));
  const context = await browser.newContext({ viewport: { width: THUMB_WIDTH, height }, deviceScaleFactor: 1, javaScriptEnabled: false });
  try {
    const page = await context.newPage();
    // Only the picture itself: nothing else may load.
    await page.route('**/*', (route) => route.abort());
    await page.setContent(`<!doctype html><html><body style="margin:0;background:#fff"><img src="data:image/png;base64,${png.toString('base64')}" style="display:block;width:${THUMB_WIDTH}px;height:auto"></body></html>`, { waitUntil: 'load', timeout: 20_000 });
    return await page.screenshot({ type: 'jpeg', quality: 72, clip: { x: 0, y: 0, width: THUMB_WIDTH, height } });
  } finally {
    await context.close().catch(() => {});
  }
}

/** One picture of the live website (top PAGE_HEIGHT px at desktop width), through the safe proxy. */
async function liveShot(url: string): Promise<Buffer> {
  const { chromium } = await import('playwright');
  const proxy: SafeProxy | null = hostedConfig.allowPrivateUrls ? null : await startSafeProxy();
  try {
    const browser = await chromium.launch({ headless: true, args: PROBE_BROWSER_ARGS, ...channelOption(), ...(proxy ? { proxy: { server: proxy.url } } : {}) });
    try {
      const context = await browser.newContext({ viewport: { width: PAGE_WIDTH, height: 900 }, serviceWorkers: 'block', acceptDownloads: false });
      const page = await context.newPage();
      try { await page.goto(url, { waitUntil: 'load', timeout: 30_000 }); } catch { /* keep whatever loaded */ }
      try { await page.waitForLoadState('networkidle', { timeout: 6000 }); } catch { /* a site that keeps polling */ }
      // Scroll once through the part we keep, so pictures that load on scroll are there.
      await page.evaluate(async (until) => {
        for (let y = 0; y < until; y += 700) { window.scrollTo(0, y); await new Promise((done) => setTimeout(done, 150)); }
        window.scrollTo(0, 0);
      }, PAGE_HEIGHT).catch(() => {});
      await page.waitForTimeout(800);
      const full = await page.evaluate(() => document.documentElement.scrollHeight).catch(() => 900);
      const png = await page.screenshot({ type: 'png', clip: { x: 0, y: 0, width: PAGE_WIDTH, height: Math.max(900, Math.min(PAGE_HEIGHT, full)) }, fullPage: true });
      return await shrink(browser, png);
    } finally {
      await browser.close().catch(() => {});
    }
  } finally {
    await proxy?.close();
  }
}

async function fromCheck(file: string): Promise<Buffer> {
  const { chromium } = await import('playwright');
  // No network at all here: the picture is a local file.
  const browser = await chromium.launch({ headless: true, ...channelOption() });
  try { return await shrink(browser, await readFile(file)); } finally { await browser.close().catch(() => {}); }
}

let queue: Promise<unknown> = Promise.resolve();
const making = new Map<string, Promise<string | null>>();

/**
 * The path of the build's picture, made now if needed (waits for the pictures in line before it).
 * null: no picture (an uploaded site with no check yet, or the website could not be opened).
 */
export function buildThumb(job: Pick<FactoryJobRecord, 'id' | 'workspace_path' | 'react_url'>): Promise<string | null> {
  const target = thumbPath(job.id);
  const running = making.get(job.id);
  if (running) return running;
  const work = (async () => {
    if (existsSync(target)) return target;
    const fail = failPath(job.id);
    const failedAt = await stat(fail).then((info) => info.mtimeMs).catch(() => null);
    if (failedAt != null && Date.now() - failedAt < FAIL_RETRY_MS) return null;
    const turn = queue.then(async () => {
      const shot = await checkHomeShot(job.workspace_path);
      if (shot) return fromCheck(shot);
      if (isLocalReferenceUrl(job.react_url) || !/^https?:\/\//i.test(job.react_url)) return null;
      return liveShot(job.react_url);
    });
    queue = turn.catch(() => {});
    try {
      const jpeg = await turn;
      await mkdir(thumbsDir(), { recursive: true });
      if (!jpeg) { await writeFile(fail, ''); return null; }
      await writeFile(target, jpeg);
      await rm(fail, { force: true });
      return target;
    } catch {
      await mkdir(thumbsDir(), { recursive: true }).catch(() => {});
      await writeFile(fail, '').catch(() => {});
      return null;
    }
  })().finally(() => making.delete(job.id));
  making.set(job.id, work);
  return work;
}

export async function forgetThumb(jobId: string): Promise<void> {
  await rm(thumbPath(jobId), { force: true }).catch(() => {});
  await rm(failPath(jobId), { force: true }).catch(() => {});
}
