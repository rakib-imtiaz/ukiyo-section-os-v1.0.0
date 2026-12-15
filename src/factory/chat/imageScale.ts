// Pictures for the build chat are made smaller in the browser before the upload (chat workspace v2, F5).
// Longest side 1,568 px. A PNG under 1 MB that is already small enough goes as it is; every other
// picture becomes a JPEG (quality 0.9) on a white background. A picture is never made larger.
// The server checks the type by the first bytes, the size and the pixel size again.

export const MAX_SIDE = 1568;
/** A PNG under this size that needs no shrink is sent as it is. */
export const KEEP_PNG_BYTES = 1024 * 1024;
export const PICTURE_TYPES = ['image/png', 'image/jpeg', 'image/webp'] as const;
/** The chip picture: 64 px on screen, drawn at 2× for sharp screens. */
const THUMB_SIDE = 128;

export type PictureProblem = 'type' | 'unreadable' | 'large';
export class PictureError extends Error {
  constructor(public problem: PictureProblem) { super(problem); }
}

/** True for PNG, JPEG and WebP (by the type the browser gives; the server checks the bytes). */
export const isPictureType = (type: string) => (PICTURE_TYPES as readonly string[]).includes(type.toLowerCase());

/** The size after the shrink: the same ratio, the longest side at most `maxSide`, never larger, at least 1 px. */
export function fitSize(width: number, height: number, maxSide = MAX_SIDE): { width: number; height: number } {
  const longest = Math.max(width, height);
  if (!(longest > maxSide)) return { width: Math.max(1, Math.round(width)), height: Math.max(1, Math.round(height)) };
  const scale = maxSide / longest;
  return { width: Math.max(1, Math.round(width * scale)), height: Math.max(1, Math.round(height * scale)) };
}

/** A PNG under 1 MB that is already small enough is sent as it is. */
export const keepAsIs = (type: string, bytes: number, width: number, height: number, maxSide = MAX_SIDE) =>
  type.toLowerCase() === 'image/png' && bytes < KEEP_PNG_BYTES && Math.max(width, height) <= maxSide;

/** The square in the middle of a picture (for the chip). */
export function coverSquare(width: number, height: number): { x: number; y: number; side: number } {
  const side = Math.min(width, height);
  return { x: Math.round((width - side) / 2), y: Math.round((height - side) / 2), side };
}

export interface ScaledPicture {
  /** What is uploaded: the original (small PNG) or a new JPEG. */
  blob: Blob;
  width: number;
  height: number;
  /** A small data: URL for the chip (the page's content rules allow data: pictures). */
  thumb: string;
  /** False when the original is sent as it is. */
  scaled: boolean;
}

type Drawable = ImageBitmap | HTMLImageElement;

async function decode(blob: Blob): Promise<{ image: Drawable; width: number; height: number; close: () => void }> {
  if (typeof createImageBitmap === 'function') {
    try {
      const bitmap = await createImageBitmap(blob, { imageOrientation: 'from-image' } as ImageBitmapOptions);
      return { image: bitmap, width: bitmap.width, height: bitmap.height, close: () => bitmap.close() };
    } catch { /* fall back to an <img> */ }
  }
  const url = URL.createObjectURL(blob);
  try {
    const image = new Image();
    image.decoding = 'async';
    image.src = url;
    await image.decode();
    return { image, width: image.naturalWidth, height: image.naturalHeight, close: () => URL.revokeObjectURL(url) };
  } catch {
    URL.revokeObjectURL(url);
    throw new PictureError('unreadable');
  }
}

function canvas(width: number, height: number) {
  const element = document.createElement('canvas');
  element.width = width;
  element.height = height;
  const context = element.getContext('2d');
  if (!context) throw new PictureError('unreadable');
  context.imageSmoothingEnabled = true;
  context.imageSmoothingQuality = 'high';
  return { element, context };
}

const toBlob = (element: HTMLCanvasElement, type: string, quality: number) =>
  new Promise<Blob>((resolve, reject) => element.toBlob((blob) => (blob ? resolve(blob) : reject(new PictureError('unreadable'))), type, quality));

/**
 * Makes a picture ready for the upload. Throws PictureError: 'type' (not PNG, JPEG or WebP),
 * 'unreadable' (the browser cannot read it, e.g. a text file with a .png name), 'large' (still over
 * `maxBytes` after the shrink).
 */
export async function scalePicture(file: Blob, options: { maxSide?: number; maxBytes?: number } = {}): Promise<ScaledPicture> {
  const maxSide = options.maxSide ?? MAX_SIDE;
  if (!isPictureType(file.type)) throw new PictureError('type');
  const picture = await decode(file);
  try {
    if (!picture.width || !picture.height) throw new PictureError('unreadable');
    const size = fitSize(picture.width, picture.height, maxSide);
    let blob: Blob = file;
    let scaled = false;
    if (!keepAsIs(file.type, file.size, picture.width, picture.height, maxSide)) {
      const { element, context } = canvas(size.width, size.height);
      context.fillStyle = '#ffffff';
      context.fillRect(0, 0, size.width, size.height);
      context.drawImage(picture.image, 0, 0, size.width, size.height);
      blob = await toBlob(element, 'image/jpeg', 0.9);
      scaled = true;
    }
    if (options.maxBytes && blob.size > options.maxBytes) throw new PictureError('large');
    const square = coverSquare(picture.width, picture.height);
    const thumb = canvas(THUMB_SIDE, THUMB_SIDE);
    thumb.context.fillStyle = '#ffffff';
    thumb.context.fillRect(0, 0, THUMB_SIDE, THUMB_SIDE);
    thumb.context.drawImage(picture.image, square.x, square.y, square.side, square.side, 0, 0, THUMB_SIDE, THUMB_SIDE);
    return { blob, width: size.width, height: size.height, thumb: thumb.element.toDataURL('image/jpeg', 0.8), scaled };
  } finally {
    picture.close();
  }
}
