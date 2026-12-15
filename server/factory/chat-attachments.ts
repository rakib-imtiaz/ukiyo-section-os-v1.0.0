// Pictures for the build chat (chat workspace v2, plan F5). The browser makes a picture smaller
// (longest side 1,568 px) and sends the raw bytes. This file checks them: the type comes from the
// first bytes, never from the name, and the size from the file header (no image library). PNG, JPEG
// and WebP only: SVG can hold script, and GIF, HEIC and PDF are refused. The state records and the
// files live in chat.ts (the chat's own folder, outside the build folder).
import { basename } from 'node:path';

export type PictureType = 'image/png' | 'image/jpeg' | 'image/webp';
export interface PictureInfo { type: PictureType; width: number; height: number }

/** File endings on disk and in the run's folder (chat-input/<plan>/1.png). */
export const PICTURE_EXT: Record<PictureType, string> = { 'image/png': 'png', 'image/jpeg': 'jpg', 'image/webp': 'webp' };

/** The type and size of a picture from its first bytes, or null when it is not a PNG, JPEG or WebP. */
export function sniffPicture(data: Buffer): PictureInfo | null {
  if (data.length >= 24 && data.readUInt32BE(0) === 0x89504e47 && data.readUInt32BE(4) === 0x0d0a1a0a && data.toString('ascii', 12, 16) === 'IHDR') {
    return sized('image/png', data.readUInt32BE(16), data.readUInt32BE(20));
  }
  if (data.length >= 4 && data[0] === 0xff && data[1] === 0xd8 && data[2] === 0xff) {
    const size = jpegSize(data);
    return size ? sized('image/jpeg', size.width, size.height) : null;
  }
  if (data.length >= 30 && data.toString('ascii', 0, 4) === 'RIFF' && data.toString('ascii', 8, 12) === 'WEBP') {
    const size = webpSize(data);
    return size ? sized('image/webp', size.width, size.height) : null;
  }
  return null;
}

const sized = (type: PictureType, width: number, height: number): PictureInfo | null => (width > 0 && height > 0 ? { type, width, height } : null);

/** A JPEG's size: the first frame header (SOF0 to SOF15, not DHT, JPG or DAC). */
function jpegSize(data: Buffer): { width: number; height: number } | null {
  let at = 2;
  while (at + 4 <= data.length) {
    if (data[at] !== 0xff) return null;
    const marker = data[at + 1];
    if (marker === 0xff) { at += 1; continue; }   // fill byte
    at += 2;
    if (marker === 0x01 || (marker >= 0xd0 && marker <= 0xd8)) continue;   // no length
    if (marker === 0xd9 || marker === 0xda) return null;   // end, or a scan before any frame header
    if (at + 2 > data.length) return null;
    const length = data.readUInt16BE(at);
    if (length < 2) return null;
    if (marker >= 0xc0 && marker <= 0xcf && marker !== 0xc4 && marker !== 0xc8 && marker !== 0xcc) {
      if (at + 7 > data.length) return null;
      return { height: data.readUInt16BE(at + 3), width: data.readUInt16BE(at + 5) };
    }
    at += length;
  }
  return null;
}

/** A WebP's size: lossy (VP8), lossless (VP8L) or extended (VP8X). */
function webpSize(data: Buffer): { width: number; height: number } | null {
  const chunk = data.toString('ascii', 12, 16);
  if (chunk === 'VP8 ') {
    if (data[23] !== 0x9d || data[24] !== 0x01 || data[25] !== 0x2a) return null;
    return { width: data.readUInt16LE(26) & 0x3fff, height: data.readUInt16LE(28) & 0x3fff };
  }
  if (chunk === 'VP8L') {
    if (data[20] !== 0x2f) return null;
    const bits = data.readUInt32LE(21);
    return { width: (bits & 0x3fff) + 1, height: ((bits >>> 14) & 0x3fff) + 1 };
  }
  if (chunk === 'VP8X') return { width: 1 + data.readUIntLE(24, 3), height: 1 + data.readUIntLE(27, 3) };
  return null;
}

/** The file name the browser sent, as plain text for the chip (no folders, at most 120 characters).
 *  null: no name (a pasted screenshot). The name is never used on disk. */
export function pictureName(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  // eslint-disable-next-line no-control-regex
  const clean = basename(raw.replace(/\\/g, '/')).replace(/[\u0000-\u001f\u007f]/g, '').replace(/\s+/g, ' ').trim().slice(0, 120);
  return clean || null;
}

/** A body larger than its limit (HTTP 413). */
export class PictureTooLarge extends Error {
  constructor() { super('The picture is too large.'); this.name = 'PictureTooLarge'; }
}

/** Reads a raw request body into memory, at most `maxBytes`. On a refusal the request is left open
 *  (not read further), so the route can still answer 413 and close it. */
export async function readPictureBody(request: NodeJS.ReadableStream & { iterator?: (options?: { destroyOnReturn?: boolean }) => AsyncIterableIterator<unknown> }, maxBytes: number): Promise<Buffer> {
  const chunks: Buffer[] = [];
  let bytes = 0;
  const source = typeof request.iterator === 'function' ? request.iterator({ destroyOnReturn: false }) : (request as AsyncIterable<unknown>);
  for await (const raw of source) {
    const chunk = Buffer.isBuffer(raw) ? raw : Buffer.from(String(raw));
    bytes += chunk.length;
    if (bytes > maxBytes) throw new PictureTooLarge();
    chunks.push(chunk);
  }
  if (!bytes) throw new Error('No picture received.');
  return Buffer.concat(chunks);
}

/**
 * A count per key in a sliding time window, kept in memory (a restart starts again: a guard against
 * floods, not a bill). `take` counts one and answers true, or answers false when the key is at its limit.
 */
export function rateWindow(limit: number, windowMs: number) {
  const seen = new Map<string, number[]>();
  return {
    take(key: string, now = Date.now()): boolean {
      const recent = (seen.get(key) ?? []).filter((at) => now - at < windowMs);
      if (recent.length >= limit) { seen.set(key, recent); return false; }
      recent.push(now);
      seen.set(key, recent);
      return true;
    },
    reset() { seen.clear(); },
  };
}

/** Web app: 30 picture uploads per 10 minutes per account (plan F5). */
export const PICTURE_UPLOADS = { limit: 30, windowMs: 10 * 60_000 };
export const pictureUploads = rateWindow(PICTURE_UPLOADS.limit, PICTURE_UPLOADS.windowMs);
