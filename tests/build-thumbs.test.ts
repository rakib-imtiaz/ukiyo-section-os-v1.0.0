// Build pictures for the Builds home (server/factory/thumbs.ts): which picture is used, and when no
// picture is made. No browser starts in these tests.
import { existsSync } from 'node:fs';
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

type Thumbs = typeof import('../server/factory/thumbs');
let thumbs: Thumbs;
let tmp = '';
let saved: string | undefined;

beforeAll(async () => {
  tmp = await mkdtemp(path.join(tmpdir(), 'thumbs-'));
  saved = process.env.FACTORY_WORKSPACE_ROOT;
  process.env.FACTORY_WORKSPACE_ROOT = path.join(tmp, 'root');
  thumbs = await import('../server/factory/thumbs');
});
afterAll(async () => {
  if (saved === undefined) delete process.env.FACTORY_WORKSPACE_ROOT; else process.env.FACTORY_WORKSPACE_ROOT = saved;
  await rm(tmp, { recursive: true, force: true });
});

/** A PNG header only (signature + IHDR with the size). */
function pngHeader(width: number, height: number) {
  const data = Buffer.alloc(33);
  data.writeUInt32BE(0x89504e47, 0); data.writeUInt32BE(0x0d0a1a0a, 4); data.writeUInt32BE(13, 8);
  data.write('IHDR', 12, 'ascii'); data.writeUInt32BE(width, 16); data.writeUInt32BE(height, 20);
  return data;
}

async function workspace(name: string, shots: Record<string, string[]> = {}) {
  const root = path.join(tmp, 'root', name);
  for (const [round, files] of Object.entries(shots)) {
    await mkdir(path.join(root, 'qa', 'screenshots', 'factory', round, '_home'), { recursive: true });
    for (const file of files) await writeFile(path.join(root, 'qa', 'screenshots', 'factory', round, '_home', file), pngHeader(1440, 5000));
  }
  await mkdir(root, { recursive: true });
  return root;
}

describe('build pictures', () => {
  it('reads the size from a PNG header, and refuses anything else', () => {
    expect(thumbs.pngSize(pngHeader(1440, 9000))).toEqual({ width: 1440, height: 9000 });
    expect(thumbs.pngSize(Buffer.from('not a picture at all, not even close'))).toBeNull();
  });

  it("uses the newest check round that has a picture of the website's home page", async () => {
    const root = await workspace('rounds', { 1: ['react-desktop.png'], 2: ['react-desktop.png', 'shopify-desktop.png'], 10: ['shopify-desktop.png'] });
    expect(await thumbs.checkHomeShot(root)).toBe(path.join(root, 'qa', 'screenshots', 'factory', '2', '_home', 'react-desktop.png'));
    expect(await thumbs.checkHomeShot(await workspace('never-checked'))).toBeNull();
  });

  it('makes no picture of an uploaded site before its first check, and does not try again for an hour', async () => {
    const job = { id: 'job_upload', workspace_path: await workspace('upload'), react_url: 'http://127.0.0.1:5173' };
    expect(await thumbs.buildThumb(job)).toBeNull();
    const fail = path.join(thumbs.thumbsDir(), 'job_upload.fail');
    expect(existsSync(fail)).toBe(true);
    expect(await thumbs.buildThumb(job)).toBeNull();
    await thumbs.forgetThumb(job.id);
    expect(existsSync(fail)).toBe(false);
  });

  it('a picture already made is sent as it is, and is gone when the build is deleted', async () => {
    const job = { id: 'job/../odd id', workspace_path: await workspace('made'), react_url: 'https://site.example.com' };
    const file = thumbs.thumbPath(job.id);
    expect(path.dirname(file)).toBe(thumbs.thumbsDir());
    await mkdir(thumbs.thumbsDir(), { recursive: true });
    await writeFile(file, 'jpeg');
    expect(await thumbs.buildThumb(job)).toBe(file);
    await thumbs.forgetThumb(job.id);
    expect(existsSync(file)).toBe(false);
  });
});
