// Theme zip export: download the build's draft theme as a .zip that Shopify accepts in
// Online Store → Themes → Import → Upload zip file.
//
// The draft theme on the store is the complete copy (Shopify adds config/ and locales/ files that the
// workspace may not have), so the zip is made from the store, not from the workspace folder.
// SAFETY: only theme folders go into the zip. Workspace files (API.txt, job.json, .claude/, qa/, logs)
// are never read here. Reading the theme is allowed even when it was published (autoswap).
import { checkWorkspaceFile, readWorkspaceJson, writeWorkspaceFile } from './safe-files';
import path from 'node:path';
import archiver from 'archiver';
import { config } from '../config';
import type { FactoryJobRecord } from '../db';
import { THEME_DIRS, draftTheme, token } from './theme-sync';
import { buildSetupZip, collectSetupData, downloadImages, type SetupImage } from './setup-pack';
import { linkShopImages } from './image-links';

/** Shopify's limit for an uploaded theme package (compressed). */
export const SHOPIFY_ZIP_LIMIT = 50 * 1024 * 1024;

export interface ThemeFile { key: string; data: Buffer }

export interface ExportResult {
  file: string;          // absolute path of the saved zip
  bytes: number;
  files: number;
  themeId: number;
  themeName: string;
  warnings: string[];
  exportedAt: number;
  /** The setup pack (SETUP.html, products.csv, images/); null when it could not be made. */
  setup: SetupSummary | null;
  setupError?: string;
  /** True when the build had not finished (stopped, blocked, out of budget): "what was built so far". */
  partial?: boolean;
}

export interface SetupSummary { bytes: number; pages: number; menus: number; products: number; posts: number; images: number; missingImages: string[] }

export type ExportState =
  | { state: 'idle' }
  | { state: 'running'; startedAt: number; done: number }
  | { state: 'done'; result: ExportResult }
  | { state: 'error'; error: string; at: number };

/** A theme file key the zip may hold: `<theme folder>/<name>`, no traversal, no hidden files. */
export function isThemeKey(key: string): boolean {
  const parts = key.split('/');
  if (parts.length < 2 || !THEME_DIRS.includes(parts[0])) return false;
  return parts.slice(1).every((part) => part.length > 0 && part !== '.' && part !== '..' && !part.startsWith('.') && !/[\\:*?"<>|]/.test(part));
}

/** The files Shopify needs to accept an upload, when the store copy has none. */
export function requiredDefaults(themeName: string): ThemeFile[] {
  const json = (value: unknown) => Buffer.from(`${JSON.stringify(value, null, 2)}\n`, 'utf8');
  return [
    { key: 'config/settings_schema.json', data: json([{ name: 'theme_info', theme_name: themeName, theme_version: '1.0.0', theme_author: 'Manasites', theme_documentation_url: 'https://manasites.com', theme_support_url: 'https://manasites.com' }]) },
    { key: 'config/settings_data.json', data: json({ current: {} }) },
    { key: 'locales/en.default.json', data: json({}) },
  ];
}

/** Zip the theme files at the root of the archive (no wrapper folder). Pure: no store, no disk. */
export async function buildThemeZip(input: ThemeFile[], themeName: string): Promise<{ zip: Buffer; keys: string[]; warnings: string[] }> {
  const warnings: string[] = [];
  const byKey = new Map<string, Buffer>();
  for (const file of input) {
    if (isThemeKey(file.key)) byKey.set(file.key, file.data);
    else warnings.push(`Left out ${file.key} (not a theme file).`);
  }
  if (!byKey.has('layout/theme.liquid')) throw new Error('The theme has no layout/theme.liquid yet, so Shopify would refuse it. Let the build finish first.');
  for (const file of requiredDefaults(themeName)) if (!byKey.has(file.key)) { byKey.set(file.key, file.data); warnings.push(`Added a default ${file.key}.`); }

  const keys = [...byKey.keys()].sort();
  const zip = archiver('zip', { zlib: { level: 9 } });
  const chunks: Buffer[] = [];
  zip.on('data', (chunk: Buffer) => chunks.push(chunk));
  const finished = new Promise<void>((resolve, reject) => { zip.on('end', () => resolve()); zip.on('error', reject); zip.on('warning', reject); });
  for (const key of keys) zip.append(byKey.get(key)!, { name: key, date: new Date('2026-01-01T00:00:00Z') });
  await zip.finalize();
  await finished;
  const buffer = Buffer.concat(chunks);
  if (buffer.length > SHOPIFY_ZIP_LIMIT) warnings.push(`The zip is ${(buffer.length / 1024 / 1024).toFixed(1)} MB. Shopify accepts up to 50 MB, so move large images out of assets/ before you upload it.`);
  return { zip: buffer, keys, warnings };
}

// --- Reading the theme from the store ------------------------------------------------------------

const FILES_QUERY = `query ThemeFiles($id: ID!, $after: String) {
  theme(id: $id) {
    files(first: 50, after: $after) {
      nodes { filename body { __typename ... on OnlineStoreThemeFileBodyText { content } ... on OnlineStoreThemeFileBodyBase64 { contentBase64 } ... on OnlineStoreThemeFileBodyUrl { url } } }
      pageInfo { hasNextPage endCursor }
    }
  }
}`;

type FileNode = { filename: string; body: { __typename: string; content?: string; contentBase64?: string; url?: string } };
type FilesPage = { data?: { theme: { files: { nodes: FileNode[]; pageInfo: { hasNextPage: boolean; endCursor: string | null } } } | null }; errors?: Array<{ message: string; extensions?: { code?: string } }> };

const pause = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/** Every file of one theme, read with the Admin GraphQL API (needs read_themes). */
export async function fetchThemeFiles(shop: string, accessToken: string, themeId: number, onProgress: (done: number) => void = () => {}): Promise<ThemeFile[]> {
  const files: ThemeFile[] = [];
  let after: string | null = null;
  for (let page = 0; page < 400; page += 1) {
    let body: FilesPage | null = null;
    for (let attempt = 0; attempt < 6; attempt += 1) {
      const response = await fetch(`https://${shop}/admin/api/${config.shopify.apiVersion}/graphql.json`, {
        method: 'POST', headers: { 'X-Shopify-Access-Token': accessToken, 'Content-Type': 'application/json' },
        body: JSON.stringify({ query: FILES_QUERY, variables: { id: `gid://shopify/OnlineStoreTheme/${themeId}`, after } }),
      });
      if (response.status === 429) { await pause(2000 * (attempt + 1)); continue; }
      if (!response.ok) throw new Error(`Could not read the theme's files (HTTP ${response.status}).`);
      body = (await response.json()) as FilesPage;
      if (body.errors?.some((error) => error.extensions?.code === 'THROTTLED')) { body = null; await pause(2000 * (attempt + 1)); continue; }
      break;
    }
    if (!body) throw new Error('Shopify kept asking us to slow down. Try the download again in a minute.');
    if (body.errors?.length) throw new Error(`Shopify refused to list the theme's files: ${body.errors[0].message}`);
    const connection = body.data?.theme?.files;
    if (!connection) throw new Error('The draft theme could not be found on the store.');
    for (const node of connection.nodes) {
      if (!isThemeKey(node.filename)) continue;
      if (typeof node.body.content === 'string') files.push({ key: node.filename, data: Buffer.from(node.body.content, 'utf8') });
      else if (typeof node.body.contentBase64 === 'string') files.push({ key: node.filename, data: Buffer.from(node.body.contentBase64, 'base64') });
      else if (node.body.url) {
        const download = await fetch(node.body.url);
        if (!download.ok) throw new Error(`Could not download ${node.filename} (HTTP ${download.status}).`);
        files.push({ key: node.filename, data: Buffer.from(await download.arrayBuffer()) });
      }
    }
    onProgress(files.length);
    if (!connection.pageInfo.hasNextPage) return files;
    after = connection.pageInfo.endCursor;
  }
  throw new Error('The theme has too many files to export.');
}

// --- Export per job ------------------------------------------------------------------------------

/** Where a job's last export is kept (survives a store reset). */
export function exportDir(job: FactoryJobRecord) { return path.join(job.workspace_path, 'export'); }
const zipPath = (job: FactoryJobRecord) => path.join(exportDir(job), 'theme.zip');
/** The saved setup pack next to the theme zip. */
export const setupZipPath = (job: FactoryJobRecord) => path.join(exportDir(job), 'setup.zip');
/** The setup pack as data (pages, menus, posts, products, images). */
export const setupDataPath = (job: FactoryJobRecord) => path.join(exportDir(job), 'setup.json');

/** Build the setup pack from the build's store and save it; returns its summary. */
async function exportSetupPack(job: FactoryJobRecord, shop: string, accessToken: string, linkedImages: SetupImage[] = []): Promise<SetupSummary> {
  const data = await collectSetupData(job, shop, accessToken, downloadName(job));
  // Every image the theme links by file name must be in images/, or it never snaps in.
  for (const image of linkedImages) if (!data.images.some((known) => known.name === image.name)) data.images.push(image);
  // Kept as data too: a download build that moves to another build store is set up again from it.
  // SEC-06: the export folder is inside the workspace, so it is written without following links.
  await writeWorkspaceFile(job.workspace_path, 'export/setup.json', JSON.stringify(data, null, 2));
  const { bytes, missing } = await downloadImages(data.images);
  const zip = await buildSetupZip(data, bytes);
  await writeWorkspaceFile(job.workspace_path, 'export/setup.zip', zip);
  return { bytes: zip.length, pages: data.pages.length, menus: data.menus.length, products: data.products.length, posts: data.blogs.reduce((sum, blog) => sum + blog.articles.length, 0), images: bytes.size, missingImages: missing };
}

/** The file name the user's browser saves: "<project name>-theme.zip". */
export function downloadName(job: FactoryJobRecord) {
  const base = job.name.toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60) || 'manasites';
  return `${base}-theme.zip`;
}

const states = new Map<string, ExportState>();

/** The last saved export of this job, if any. SEC-06: a manifest or zip that is a link counts as none. */
export async function savedExport(job: FactoryJobRecord): Promise<ExportResult | null> {
  try {
    const result = await readWorkspaceJson<ExportResult>(job.workspace_path, 'export/theme.json');
    if (!result || typeof result !== 'object') return null;
    await checkWorkspaceFile(job.workspace_path, 'export/theme.zip');
    return { ...result, file: zipPath(job) };
  } catch { return null; }
}

/** Current export state: running / error from memory, else the saved export on disk. */
export async function exportState(job: FactoryJobRecord): Promise<ExportState> {
  const live = states.get(job.id);
  if (live && live.state !== 'done') return live;
  const saved = await savedExport(job);
  return saved ? { state: 'done', result: saved } : { state: 'idle' };
}

/** Read the draft theme from the store and save it as a zip in the job's export folder. */
export async function exportTheme(job: FactoryJobRecord, options: { partial?: boolean } = {}): Promise<ExportResult> {
  const current = states.get(job.id);
  if (current?.state === 'running') throw new Error('The theme is already being prepared.');
  states.set(job.id, { state: 'running', startedAt: Date.now(), done: 0 });
  try {
    const { shop, accessToken } = await token(job);
    // A connected store may have published the build's theme (autoswap): its export reads the live
    // theme. A download build never exports a live theme (SEC-05): a build store's live theme is not
    // the build's work.
    const theme = await draftTheme(job, shop, accessToken, { allowLive: job.delivery !== 'download' });
    const files = await fetchThemeFiles(shop, accessToken, theme.id, (done) => states.set(job.id, { state: 'running', startedAt: Date.now(), done }));
    // Empty image pickers point at their image's file name, so the setup pack's images snap in after upload.
    const linkedTheme = linkShopImages(files);
    const { zip, keys, warnings } = await buildThemeZip(linkedTheme.files, job.name);
    await writeWorkspaceFile(job.workspace_path, 'export/theme.zip', zip);
    // The setup pack is a help, not a must: a failure is reported, the theme zip still counts.
    let setup: SetupSummary | null = null; let setupError: string | undefined;
    try { setup = await exportSetupPack(job, shop, accessToken, linkedTheme.images); }
    catch (error) { setupError = error instanceof Error ? error.message : 'Could not make the setup pack.'; }
    const result: ExportResult = { file: zipPath(job), bytes: zip.length, files: keys.length, themeId: theme.id, themeName: theme.name, warnings, exportedAt: Date.now(), setup, ...(setupError ? { setupError } : {}), ...(options.partial ? { partial: true } : {}) };
    await writeWorkspaceFile(job.workspace_path, 'export/theme.json', JSON.stringify({ ...result, file: undefined }, null, 2));
    states.set(job.id, { state: 'done', result });
    return result;
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Could not prepare the theme zip.';
    states.set(job.id, { state: 'error', error: message, at: Date.now() });
    throw new Error(message);
  }
}

/** Start an export without waiting (the UI polls exportState). */
export function startExport(job: FactoryJobRecord) {
  exportTheme(job).catch(() => {});   // the error is kept in the state map for the UI
}

/** After a build finishes: save the zip when the build made a draft theme (best effort, no wait). */
export async function exportWhenFinished(job: FactoryJobRecord) {
  if (!['converged', 'exhausted'].includes(job.status)) return;
  const state = await readWorkspaceJson<{ dev_theme_id?: number }>(job.workspace_path, 'qa/state/theme.json');
  if (!Number(state?.dev_theme_id)) return;
  startExport(job);
}
