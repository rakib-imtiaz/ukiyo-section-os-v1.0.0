// Chat workspace v2 helpers (2026-12-16): the picture checks (server/factory/chat-attachments.ts), the
// model caps (chat-models.ts) and the desktop chat run's tool list (runner.ts `--tools`).
import { describe, expect, it } from 'vitest';
import { PictureTooLarge, pictureName, rateWindow, readPictureBody, sniffPicture } from '../server/factory/chat-attachments';
import { applyCapFor, chatModelOf, chatModelOptions, costFactor, planCapFor } from '../server/factory/chat-models';
import { SETTINGS_FLAG_REFUSED, chatClaudePermissions, chatToolArgs } from '../server/factory/runner';

const pngHeader = (width: number, height: number) => {
  const data = Buffer.alloc(33);
  Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]).copy(data, 0);
  data.writeUInt32BE(13, 8); data.write('IHDR', 12, 'ascii'); data.writeUInt32BE(width, 16); data.writeUInt32BE(height, 20);
  return data;
};
/** A JPEG start: SOI, an APP0 segment, then a baseline frame header (SOF0) with the size. */
const jpegHeader = (width: number, height: number) => {
  const app0 = Buffer.from([0xff, 0xe0, 0x00, 0x10, ...Buffer.from('JFIF\0'), 1, 1, 0, 0, 1, 0, 1, 0, 0]);
  const sof = Buffer.alloc(19);
  sof.writeUInt16BE(0xffc0, 0); sof.writeUInt16BE(17, 2); sof[4] = 8; sof.writeUInt16BE(height, 5); sof.writeUInt16BE(width, 7);
  return Buffer.concat([Buffer.from([0xff, 0xd8]), app0, sof]);
};
const webp = (chunk: 'VP8 ' | 'VP8L' | 'VP8X', width: number, height: number) => {
  const data = Buffer.alloc(40);
  data.write('RIFF', 0, 'ascii'); data.writeUInt32LE(32, 4); data.write('WEBP', 8, 'ascii'); data.write(chunk, 12, 'ascii');
  if (chunk === 'VP8 ') { data[23] = 0x9d; data[24] = 0x01; data[25] = 0x2a; data.writeUInt16LE(width, 26); data.writeUInt16LE(height, 28); }
  if (chunk === 'VP8L') { data[20] = 0x2f; data.writeUInt32LE(((width - 1) & 0x3fff) | (((height - 1) & 0x3fff) << 14), 21); }
  if (chunk === 'VP8X') { data.writeUIntLE(width - 1, 24, 3); data.writeUIntLE(height - 1, 27, 3); }
  return data;
};

describe('pictures', () => {
  it('reads the type and the size from the bytes, never from the name', () => {
    expect(sniffPicture(pngHeader(800, 600))).toEqual({ type: 'image/png', width: 800, height: 600 });
    expect(sniffPicture(jpegHeader(1568, 900))).toEqual({ type: 'image/jpeg', width: 1568, height: 900 });
    expect(sniffPicture(webp('VP8 ', 640, 480))).toEqual({ type: 'image/webp', width: 640, height: 480 });
    expect(sniffPicture(webp('VP8L', 320, 200))).toEqual({ type: 'image/webp', width: 320, height: 200 });
    expect(sniffPicture(webp('VP8X', 5000, 10))).toEqual({ type: 'image/webp', width: 5000, height: 10 });
    for (const other of ['GIF89a\u0001\u0000\u0001\u0000', '<svg xmlns="http://www.w3.org/2000/svg"/>', '%PDF-1.7', '\u0000\u0000\u0000\u0018ftypheic', '']) expect(sniffPicture(Buffer.from(other))).toBeNull();
    expect(sniffPicture(pngHeader(0, 10))).toBeNull();
  });

  it('keeps the file name as plain text for the chip only', () => {
    expect(pictureName('C:\\Users\\me\\Desktop\\shot 1.png')).toBe('shot 1.png');
    expect(pictureName('../../etc/passwd')).toBe('passwd');
    expect(pictureName('a\u0000b\nc.png')).toBe('abc.png');
    expect(pictureName('')).toBeNull();
    expect(pictureName(undefined)).toBeNull();
  });

  it('reads a body up to its limit and refuses a larger one', async () => {
    async function* body(...parts: string[]) { for (const part of parts) yield Buffer.from(part); }
    expect((await readPictureBody(body('ab', 'cd') as never, 4)).toString()).toBe('abcd');
    await expect(readPictureBody(body('abc', 'de') as never, 4)).rejects.toBeInstanceOf(PictureTooLarge);
  });

  it('counts uploads in a sliding window', () => {
    const window = rateWindow(2, 1000);
    expect([window.take('a', 0), window.take('a', 10), window.take('a', 20), window.take('b', 20), window.take('a', 1005)]).toEqual([true, true, false, true, true]);
  });
});

describe('models', () => {
  it('caps each model, adds a bit per picture, and refuses unknown ids', () => {
    expect([planCapFor('haiku'), planCapFor('sonnet'), planCapFor('opus')]).toEqual([0.05, 0.25, 0.5]);
    expect([applyCapFor('haiku'), applyCapFor('sonnet'), applyCapFor('opus')]).toEqual([0.25, 1, 2]);
    expect(planCapFor('sonnet', 2)).toBe(0.31);
    expect(costFactor('haiku')).toBe(0.2);
    expect(chatModelOf('opus')).toBe('opus');
    expect(chatModelOf('gpt-5')).toBeNull();
    expect(chatModelOptions().map((option) => option.id)).toEqual(['haiku', 'sonnet', 'opus']);
  });
});

describe('desktop chat run on Claude Code', () => {
  it('limits the tools: a plan reads, an apply also edits; an old AI program that refuses --tools is "out of date"', () => {
    expect(chatToolArgs({ allow: ['Read', 'Glob', 'Grep'], deny: [] })).toEqual(['--tools', 'Read,Glob,Grep']);
    expect(chatToolArgs({ allow: ['Read', 'Glob', 'Grep', 'Edit', 'Write'], deny: [], writePaths: ['sections/hero.liquid'] })).toEqual(['--tools', 'Read,Glob,Grep,Edit,Write']);
    expect(SETTINGS_FLAG_REFUSED.test("error: unknown option '--tools'")).toBe(true);
    expect(SETTINGS_FLAG_REFUSED.test("error: unknown option '--toolsx'")).toBe(false);
  });

  it('lets a run read its own pictures and never write chat-input', () => {
    const plan = chatClaudePermissions({ allow: ['Read', 'Glob', 'Grep'], deny: [], readPaths: ['sections', 'chat-input/p0123456789ab', 'chat-input/../x'] });
    expect(plan.allow).toEqual(['Read', 'Glob', 'Grep', 'Read(./chat-input/p0123456789ab/**)']);
    const apply = chatClaudePermissions({ allow: ['Read', 'Edit', 'Write'], deny: [], writePaths: ['sections/hero.liquid'] });
    expect(apply.deny).toEqual(expect.arrayContaining(['Edit(./chat-input/**)', 'Write(./chat-input/**)']));
  });
});
