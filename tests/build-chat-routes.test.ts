// Chat workspace v2 routes (server/factory/routes.ts, 2026-12-16) over HTTP, on the desktop app (no
// account, no credits) with the fake AI engine: the chat list, the free quick answer, Stop with
// nothing running, picture upload / read / remove, and the smaller page pictures (?w=, F16).
// The smaller copy needs a browser (Playwright's Chromium); without one the route sends the PNG.
import type { Server } from 'node:http';
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { crc32, deflateSync } from 'node:zlib';
import express from 'express';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

vi.mock('../server/factory/theme-sync', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../server/factory/theme-sync')>();
  return { ...actual, uploadToDraft: vi.fn(async (_job: unknown, options?: { only?: string[] }) => ({ uploaded: options?.only ?? [], failed: [] })), deleteFromDraft: vi.fn(async (_job: unknown, keys: string[]) => ({ uploaded: keys, failed: [] })) };
});
vi.mock('../server/hosted/chat-billing', () => ({
  chatMarkup: vi.fn(async () => 3),
  placeChatHold: vi.fn(async () => { throw new Error('no credit hold on the desktop'); }),
  settleChatHold: vi.fn(async () => 0),
}));

type Db = typeof import('../server/db');
let dbm: Db; let tmp: string; let server: Server; let base: string;
let sniff: typeof import('../server/factory/chat-attachments')['sniffPicture'];
const ENV = ['FACTORY_WORKSPACE_ROOT', 'MANASITES_CHAT_FAKE_AI', 'MANASITES_HOSTED', 'MANASITES_CLOUD_URL', 'DATABASE_URL'];
const saved: Record<string, string | undefined> = {};
const PORT = 8972;

function png(width: number, height: number): Buffer {
  const chunk = (type: string, data: Buffer) => {
    const length = Buffer.alloc(4); length.writeUInt32BE(data.length);
    const body = Buffer.concat([Buffer.from(type, 'ascii'), data]);
    const crc = Buffer.alloc(4); crc.writeUInt32BE(crc32(body) >>> 0);
    return Buffer.concat([length, body, crc]);
  };
  const header = Buffer.alloc(13);
  header.writeUInt32BE(width, 0); header.writeUInt32BE(height, 4); header[8] = 8; header[9] = 2;
  const row = Buffer.concat([Buffer.from([0]), Buffer.alloc(width * 3, 0x80)]);
  return Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), chunk('IHDR', header), chunk('IDAT', deflateSync(Buffer.concat(Array.from({ length: height }, () => row)))), chunk('IEND', Buffer.alloc(0))]);
}

async function newBuild(name: string) {
  const slug = name.toLowerCase().replace(/[^a-z0-9]+/g, '-');
  const workspace = path.join(tmp, 'root', slug);
  await mkdir(path.join(workspace, 'sections'), { recursive: true });
  await writeFile(path.join(workspace, 'sections', 'hero.liquid'), '<h1>Hi</h1>\n');
  const job = await dbm.db.createFactoryJob({
    name, slug, workspace_path: workspace, react_url: 'https://route-site.example.com', store_url: `https://${slug}.myshopify.com`,
    client_id_cipher: 'x', client_secret_cipher: 'x', storefront_password_cipher: null, prefix: 'en', dev_theme_name: `${name} (dev)`,
    autoswap: false, auto_qa: false, qa_mode: 'both', qa_engine: 'playwright', max_iterations: 3, score_threshold: 0.92,
  }, 'draft');
  return (await dbm.db.updateFactoryJob(job.id, { status: 'done' }))!;
}

const call = (route: string, init: RequestInit & { json?: unknown } = {}) => fetch(`${base}/api/factory${route}`, {
  ...init,
  ...(init.json !== undefined ? { body: JSON.stringify(init.json), headers: { 'Content-Type': 'application/json' } } : {}),
});

beforeAll(async () => {
  for (const key of ENV) saved[key] = process.env[key];
  tmp = await mkdtemp(path.join(tmpdir(), 'build-chat-routes-'));
  process.env.FACTORY_WORKSPACE_ROOT = path.join(tmp, 'root');
  process.env.MANASITES_CHAT_FAKE_AI = '1';
  process.env.DATABASE_URL = '';
  delete process.env.MANASITES_HOSTED; delete process.env.MANASITES_CLOUD_URL;
  vi.resetModules();
  dbm = await import('../server/db');
  sniff = (await import('../server/factory/chat-attachments')).sniffPicture;
  const { createFactoryRouter } = await import('../server/factory/routes');
  const app = express();
  app.use(express.json({ limit: '3mb' }));
  app.use('/api/factory', createFactoryRouter());
  await new Promise<void>((resolve) => { server = app.listen(PORT, '127.0.0.1', () => resolve()); });
  base = `http://127.0.0.1:${PORT}`;
}, 60_000);

afterAll(async () => {
  await new Promise((resolve) => server?.close(resolve));
  for (const key of ENV) { if (saved[key] === undefined) delete process.env[key]; else process.env[key] = saved[key]; }
  if (tmp) await rm(tmp, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
});

describe('chat v2 routes', () => {
  it('lists, creates, renames, opens and deletes chats; answers a greeting for free; Stop with nothing running is 409', async () => {
    const job = await newBuild('Route Chats');
    const list = await call(`/jobs/${job.id}/chats`);
    expect(list.status).toBe(200);
    const first = await list.json() as { chats: Array<{ id: string; title: string }>; lastChatId: string; runningChatId: string | null };
    expect(first).toMatchObject({ chats: [{ title: 'New chat' }], runningChatId: null });

    const hello = await call(`/jobs/${job.id}/chat/messages`, { method: 'POST', json: { text: 'hey', chatId: first.lastChatId } });
    expect(hello.status).toBe(202);
    expect((await hello.json()).messages.at(-1)).toMatchObject({ role: 'ai', free: true });

    const created = await call(`/jobs/${job.id}/chats`, { method: 'POST' });
    expect(created.status).toBe(201);
    const opened = await created.json() as { chatId: string; messages: unknown[] };
    expect(opened.messages).toEqual([]);
    const renamed = await call(`/jobs/${job.id}/chats/${opened.chatId}`, { method: 'POST', json: { title: 'Footer work', model: 'opus' } });
    expect((await renamed.json()).chats.find((chat: { id: string }) => chat.id === opened.chatId)).toMatchObject({ title: 'Footer work', model: 'opus' });
    const back = await call(`/jobs/${job.id}/chat?chat=${first.lastChatId}`);
    expect((await back.json()).chatId).toBe(first.lastChatId);
    expect((await call(`/jobs/${job.id}/chat/messages`, { method: 'POST', json: { text: 'Make it red', chatId: 'nope' } })).status).toBe(404);

    const removed = await call(`/jobs/${job.id}/chats/${opened.chatId}`, { method: 'DELETE' });
    expect(removed.status).toBe(200);
    expect((await removed.json()).chats.map((chat: { id: string }) => chat.id)).not.toContain(opened.chatId);
    expect((await call(`/jobs/${job.id}/chats/${opened.chatId}`, { method: 'DELETE' })).status).toBe(404);

    const stop = await call(`/jobs/${job.id}/chat/stop`, { method: 'POST' });
    expect(stop.status).toBe(409);
    expect(await stop.json()).toEqual({ error: 'Nothing is running.', code: 'NOT_RUNNING' });
    expect((await call(`/jobs/${job.id}/chat/messages/nope/feedback`, { method: 'POST', json: { vote: 'up' } })).status).toBe(404);
  });

  it('takes a raw picture, sends it back with its stored type, removes it; refuses other types and big bodies', async () => {
    const job = await newBuild('Route Pictures');
    const upload = await call(`/jobs/${job.id}/chat/attachments?name=${encodeURIComponent('shot.png')}`, { method: 'POST', body: Uint8Array.from(png(30, 20)), headers: { 'Content-Type': 'image/png' } });
    expect(upload.status).toBe(201);
    const picture = await upload.json() as { id: string; type: string; width: number; height: number; name: string };
    expect(picture).toMatchObject({ type: 'image/png', width: 30, height: 20, name: 'shot.png' });

    const read = await call(`/jobs/${job.id}/chat/attachments/${picture.id}`);
    expect(read.status).toBe(200);
    expect(read.headers.get('content-type')).toBe('image/png');
    expect(read.headers.get('x-content-type-options')).toBe('nosniff');
    expect(read.headers.get('cache-control')).toBe('private, max-age=31536000, immutable');
    expect(Buffer.from(await read.arrayBuffer()).equals(png(30, 20))).toBe(true);

    expect((await call(`/jobs/${job.id}/chat/attachments/${picture.id}`, { method: 'DELETE' })).status).toBe(204);
    expect((await call(`/jobs/${job.id}/chat/attachments/${picture.id}`)).status).toBe(404);

    // The type comes from the bytes: a GIF named .png is refused.
    const gif = await call(`/jobs/${job.id}/chat/attachments?name=x.png`, { method: 'POST', body: Uint8Array.from(Buffer.from('GIF89a\u0001\u0000\u0001\u0000\u0000\u0000')), headers: { 'Content-Type': 'image/png' } });
    expect(gif.status).toBe(415);
    const big = await call(`/jobs/${job.id}/chat/attachments`, { method: 'POST', body: new Uint8Array(2 * 1024 * 1024 + 10), headers: { 'Content-Type': 'image/png' } }).catch(() => null);
    // The server answers 413 and closes the connection; a client that is still sending may see the close first.
    if (big) expect(big.status).toBe(413);
    expect((await call(`/jobs/${job.id}/chat/attachments?chat=nope`, { method: 'POST', body: Uint8Array.from(png(2, 2)), headers: { 'Content-Type': 'image/png' } })).status).toBe(404);
  });

  it('sends a smaller JPEG copy of a page picture for ?w=, with a year-long cache when &v= is given; refuses other widths', async () => {
    const job = await newBuild('Route Shots');
    const folder = path.join(job.workspace_path, 'qa', 'screenshots', 'factory', '2', '_home');
    await mkdir(folder, { recursive: true });
    await writeFile(path.join(folder, 'shopify-desktop.png'), png(1440, 2400));
    await writeFile(path.join(folder, 'shopify-mobile.png'), png(390, 1200));
    const name = 'factory/2/_home/shopify-desktop.png';

    expect((await call(`/jobs/${job.id}/screenshots/${name}?w=500`)).status).toBe(400);
    const full = await call(`/jobs/${job.id}/screenshots/${name}`);
    expect(full.headers.get('content-type')).toBe('image/png');
    expect(full.headers.get('cache-control')).toBeNull();

    const small = await call(`/jobs/${job.id}/screenshots/${name}?w=960&v=1765843200000`);
    expect(small.status).toBe(200);
    expect(small.headers.get('cache-control')).toBe('private, max-age=31536000, immutable');
    const bytes = Buffer.from(await small.arrayBuffer());
    // thumbs.ts uses Playwright's Chromium (or QA_BROWSER_CHANNEL): when it starts here, the copy must be a JPEG.
    const { chromium } = await import('playwright');
    const browser = process.env.QA_BROWSER_CHANNEL ? null : await chromium.launch({ headless: true }).catch(() => null);
    await browser?.close();
    if (browser) expect(small.headers.get('content-type')).toBe('image/jpeg');
    if (small.headers.get('content-type') === 'image/jpeg') {
      expect(sniff(bytes)).toEqual({ type: 'image/jpeg', width: 960, height: 1600 });
      // The second answer comes from the cache: the same bytes.
      const again = Buffer.from(await (await call(`/jobs/${job.id}/screenshots/${name}?w=960&v=1765843200000`)).arrayBuffer());
      expect(again.equals(bytes)).toBe(true);
    } else {
      // No browser on this computer: the PNG as it is.
      expect(small.headers.get('content-type')).toBe('image/png');
    }
    // A picture no wider than the width asked: the PNG as it is.
    const narrow = await call(`/jobs/${job.id}/screenshots/factory/2/_home/shopify-mobile.png?w=480`);
    expect(narrow.headers.get('content-type')).toBe('image/png');
  }, 60_000);
});
