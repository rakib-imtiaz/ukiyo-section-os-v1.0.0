// Image links for the theme zip: make every image "snap in" after the user uploads the setup pack's
// images/ folder to Content → Files.
//
// A build shows images through an image picker (`image`) with a text fallback (`image_url`) that holds
// the build store's CDN address. The picker is usually empty. Shopify resolves a picker value
// `shopify://shop_images/<file name>` against the Files of the store the theme runs in (checked on
// chhgad-mu 2026-11-28: the upload keeps the value; an empty picker falls back to the URL). So the
// export fills each empty picker with the file name of its fallback image: once the user uploads the
// images, the picker finds them, and they are normal, editable Shopify images. Until then the fallback
// URL keeps the page looking right.
import type { ThemeFile } from './theme-export';
import { imageFileName, type SetupImage } from './setup-pack';

type Setting = { type?: string; id?: string; default?: unknown };
type Schema = { settings?: Setting[]; blocks?: Array<{ type?: string; settings?: Setting[] }> };
type Instance = { type?: string; settings?: Record<string, unknown>; blocks?: Record<string, Instance> };

/** A Shopify Files address (…/files/<name>), the only kind a shop_images link can stand for. */
const filesUrl = (value: unknown): string | null => (typeof value === 'string' && /^(https?:)?\/\/[^/]*(cdn\.shopify\.com|\/cdn\/shop)\b.*\/files\/[^/?#]+/.test(value) ? value : null);

/** `{% schema %}` JSON of a section or theme block file (null when there is none or it does not parse). */
export function schemaOf(liquid: string): Schema | null {
  const match = /{%-?\s*schema\s*-?%}([\s\S]*?){%-?\s*endschema\s*-?%}/.exec(liquid);
  if (!match) return null;
  try { return JSON.parse(match[1]) as Schema; } catch { return null; }
}

/** The text setting that holds an image picker's fallback address: `<id>_url`, or `image_url` for `image`. */
const fallbackIds = (pickerId: string) => [`${pickerId}_url`, ...(pickerId === 'image' ? ['image_url'] : [])];

/** Fill the empty pickers of one section or block instance; returns the file names it linked. */
function linkInstance(instance: Instance, settings: Setting[] | undefined, found: Map<string, string>): number {
  let linked = 0;
  if (!settings?.length) return 0;
  instance.settings ??= {};
  for (const setting of settings) {
    if (setting.type !== 'image_picker' || !setting.id) continue;
    if (instance.settings[setting.id]) continue;   // the build (or the owner) already picked an image
    for (const id of fallbackIds(setting.id)) {
      const fallback = filesUrl(instance.settings[id]) ?? filesUrl(settings.find((candidate) => candidate.id === id)?.default);
      const name = fallback ? imageFileName(fallback.startsWith('//') ? `https:${fallback}` : fallback) : null;
      if (!fallback || !name) continue;
      instance.settings[setting.id] = `shopify://shop_images/${name}`;
      found.set(name, fallback.startsWith('//') ? `https:${fallback}` : fallback);
      linked += 1;
      break;
    }
  }
  return linked;
}

/** JSON templates and section groups may start with Shopify's comment header; keep it. */
function splitHeader(text: string): { header: string; body: string } {
  const match = /^\s*\/\*[\s\S]*?\*\/\s*/.exec(text);
  return match ? { header: match[0], body: text.slice(match[0].length) } : { header: '', body: text };
}

/** Link every empty image picker in the theme's JSON templates and section groups to its fallback
 *  image's file name. Returns the changed files and the images the user must upload. */
export function linkShopImages(files: ThemeFile[]): { files: ThemeFile[]; images: SetupImage[]; linked: number } {
  const schemas = new Map<string, Schema>();
  const blockSchemas = new Map<string, Schema>();
  for (const file of files) {
    const [folder, name] = [file.key.split('/')[0], file.key.split('/').pop() ?? ''];
    if (!name.endsWith('.liquid') || (folder !== 'sections' && folder !== 'blocks')) continue;
    const schema = schemaOf(file.data.toString('utf8'));
    if (schema) (folder === 'sections' ? schemas : blockSchemas).set(name.replace(/\.liquid$/, ''), schema);
  }
  const found = new Map<string, string>();
  let linked = 0;
  const out = files.map((file) => {
    const isTemplate = /^templates\/.+\.json$/.test(file.key) || /^sections\/.+\.json$/.test(file.key);
    if (!isTemplate) return file;
    const { header, body } = splitHeader(file.data.toString('utf8'));
    let doc: { sections?: Record<string, Instance> };
    try { doc = JSON.parse(body) as typeof doc; } catch { return file; }
    let changed = 0;
    for (const section of Object.values(doc.sections ?? {})) {
      const schema = section.type ? schemas.get(section.type) : undefined;
      if (!schema) continue;
      changed += linkInstance(section, schema.settings, found);
      for (const block of Object.values(section.blocks ?? {})) {
        const blockSettings = schema.blocks?.find((entry) => entry.type === block.type)?.settings ?? (block.type ? blockSchemas.get(block.type)?.settings : undefined);
        changed += linkInstance(block, blockSettings, found);
      }
    }
    if (!changed) return file;
    linked += changed;
    return { key: file.key, data: Buffer.from(`${header}${JSON.stringify(doc, null, 2)}\n`, 'utf8') };
  });
  return { files: out, images: [...found].map(([name, url]) => ({ name, url })), linked };
}
