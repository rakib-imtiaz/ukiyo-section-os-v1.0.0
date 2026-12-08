// Build progress: the plan (qa/state/inventory.json — every page and how many sections it needs,
// with page → template from qa/state/handles.json) against what exists on disk. Used by the build
// panel's progress card and by Rebuild, which tells the AI which pages are already done.
//
// Manasites Cloud builds also keep the step model locally (factory/steps/): build.json (which Cloud
// build this job is) and progress.json (the latest step list and states the Cloud reported, with
// the steps running right now). Neither holds any recipe text — only ids, titles and states.
import { mkdir, readdir, readFile, rename, stat, writeFile } from 'node:fs/promises';
import path from 'node:path';
import type { FactoryJobRecord } from '../db';
import type { SessionUsage } from './types';

export interface PageProgress { route: string; name: string; template: string | null; planned: number; built: number; hasTemplate: boolean; sections: string[] }

type PlanPage = { route?: string; name?: string; react_file?: string; shopify_template?: string; template?: string; shopify_handle?: string; band_count?: number; bands?: unknown };

/** The plan's page list in the shapes builds write: { pages: [...] }, { routes: [...] }, a bare array,
 *  or { pages: { "/about": { ... } } }. */
function planPages(raw: unknown): PlanPage[] {
  const list = Array.isArray(raw) ? raw : raw && typeof raw === 'object' ? ((raw as { pages?: unknown }).pages ?? (raw as { routes?: unknown }).routes) : null;
  if (Array.isArray(list)) return list as PlanPage[];
  if (list && typeof list === 'object') return Object.entries(list as Record<string, unknown>).map(([route, value]) => ({ route, ...(value && typeof value === 'object' ? value as PlanPage : {}) }));
  return [];
}

/** Shopify's own templates that are not pages of the site. */
const SYSTEM_TEMPLATE = /^(404|password|gift_card|cart|search|list-collections)\b|^customers\//;

/** route → template path (relative to the workspace), from handles.json in any shape a build wrote:
 *  an array of { route, template }, { routes: { "/x": { template } } }, or a flat { "/x": { template } }. */
function templatesByRoute(raw: unknown): Record<string, string> {
  const out: Record<string, string> = {};
  const add = (route: unknown, template: unknown) => { if (typeof route === 'string' && typeof template === 'string' && template) out[route] = template; };
  if (Array.isArray(raw)) { for (const entry of raw) if (entry && typeof entry === 'object') add((entry as Record<string, unknown>).route, (entry as Record<string, unknown>).template); return out; }
  if (!raw || typeof raw !== 'object') return out;
  const map = ((raw as { routes?: unknown }).routes ?? raw) as Record<string, unknown>;
  for (const [route, value] of Object.entries(map)) if (value && typeof value === 'object') add(route, (value as Record<string, unknown>).template);
  return out;
}

/** "page.x_about.json" → "templates/page.x_about.json"; paths already under templates/ stay. */
function templatePath(template: string): string {
  const clean = template.replace(/\\/g, '/').replace(/^\/+/, '');
  return clean.startsWith('templates/') ? clean : `templates/${clean}`;
}

/** The "page not found" page: a theme's 404 template, not one of the site's pages, so it never counts
 *  in "N of M pages done". */
export function isNotFoundPage(page: { route?: unknown; name?: unknown; react_file?: unknown; template?: unknown; shopify_template?: unknown; shopify_handle?: unknown }): boolean {
  const route = typeof page.route === 'string' ? page.route.trim() : '';
  if (route === '*' || route === '/*' || route === '/404' || route === '404') return true;
  const template = String(page.shopify_template ?? page.template ?? '');
  if (/(^|\/)404(\.[\w.]+)?$/.test(template)) return true;
  if (/\(?404\)?/.test(String(page.shopify_handle ?? ''))) return true;
  const label = `${typeof page.name === 'string' ? page.name : ''} ${typeof page.react_file === 'string' ? page.react_file.split('/').pop() : ''}`;
  return /\bnot[\s_-]?found\b|NotFound|\b404\b/i.test(label);
}

/** A plan page with no template named anywhere: the usual Shopify template for its address, when
 *  the theme has it ("/" → index.json, "/pages/about" → page.<prefix>_about.json, products → product.json). */
function guessTemplate(page: PlanPage & { shopify_handle?: string }, url: string | null, templates: string[]): string | null {
  const route = page.route ?? '';
  const target = (url ?? page.shopify_handle ?? '').toLowerCase();
  const has = (name: string) => templates.includes(name);
  if (route === '/' || target === '/' || target === '(index)') return has('index.json') ? 'index.json' : null;
  if (/^\/?products?\//.test(target) || /^\/products?\//.test(route)) return has('product.json') ? 'product.json' : null;
  if (/^\/?collections\//.test(target) || /^\/collections?\b/.test(route)) return has('collection.json') ? 'collection.json' : null;
  if (/^\/?blogs\/[^/]+\/[^/]+/.test(target)) return has('article.json') ? 'article.json' : null;
  if (/^\/?blogs\//.test(target)) return has('blog.json') ? 'blog.json' : null;
  const handle = (target.replace(/^\/?pages\//, '') || route.replace(/^\//, '')).replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '');
  if (!handle) return null;
  // page.<anything>_<handle>.json or page.<handle>.json
  return templates.find((name) => name.startsWith('page.') && (name === `page.${handle}.json` || name.endsWith(`_${handle}.json`) || name.endsWith(`.${handle}.json`))) ?? null;
}

/** Pages the build itself marked as built in qa/state/progress.json ({ pages: { "/about": "built_render_ok" } }). */
function builtRoutes(raw: unknown): Set<string> {
  const out = new Set<string>();
  const pages = raw && typeof raw === 'object' ? (raw as { pages?: unknown }).pages : null;
  if (pages && typeof pages === 'object' && !Array.isArray(pages)) {
    for (const [route, state] of Object.entries(pages as Record<string, unknown>)) {
      const word = typeof state === 'string' ? state : state && typeof state === 'object' ? String((state as { status?: unknown }).status ?? '') : '';
      if (/^(built|done|verified|complete)/i.test(word)) out.add(route);
    }
  }
  return out;
}

/** `guessWithoutPlan`: with no page plan yet, count the page templates the build has written (the
 *  build panel's counters; never used to tell the AI what is done). */
export async function pageProgress(workspace: string, options: { guessWithoutPlan?: boolean } = {}) {
  let plan: PlanPage[] = [];
  try { plan = planPages(JSON.parse(await readFile(path.join(workspace, 'qa', 'state', 'inventory.json'), 'utf8'))); } catch { /* not planned yet */ }
  plan = plan.filter((page) => page && typeof page === 'object' && !isNotFoundPage(page));
  // Most plan entries don't name their template; handles.json maps every route to one.
  let routeTemplates: Record<string, string> = {};
  let routeUrls: Record<string, string> = {};
  try {
    const handles = JSON.parse(await readFile(path.join(workspace, 'qa', 'state', 'handles.json'), 'utf8')) as unknown;
    routeTemplates = templatesByRoute(handles);
    // Some builds map route → storefront URL instead ({ "/about": "/pages/about" }).
    if (handles && typeof handles === 'object' && !Array.isArray(handles)) {
      for (const [route, value] of Object.entries(((handles as { routes?: unknown }).routes ?? handles) as Record<string, unknown>)) if (typeof value === 'string') routeUrls[route] = value;
    }
  } catch { /* none yet */ }
  let templateFiles: string[] = [];
  try { templateFiles = (await readdir(path.join(workspace, 'templates'))).filter((name) => name.endsWith('.json')); } catch { /* none yet */ }
  // The build's own page states (single-session builds) and the step list (step builds).
  let markedBuilt = new Set<string>();
  try { markedBuilt = builtRoutes(JSON.parse(await readFile(path.join(workspace, 'qa', 'state', 'progress.json'), 'utf8'))); } catch { /* none yet */ }
  const stepsDone = new Set<string>();
  try {
    const steps = (JSON.parse(await readFile(path.join(workspace, 'factory', 'steps', 'progress.json'), 'utf8')) as { steps?: Array<{ kind?: string; status?: string; page?: string }> }).steps ?? [];
    for (const step of steps) if (step.kind === 'page' && (step.status === 'done' || step.status === 'skipped') && typeof step.page === 'string') stepsDone.add(step.page);
  } catch { /* not a step build */ }

  const files: Record<string, number> = {};
  const sectionTimes = new Map<string, number>();
  for (const dir of ['layout', 'sections', 'blocks', 'snippets', 'templates', 'config', 'locales', 'assets']) {
    try {
      const names = await readdir(path.join(workspace, dir));
      files[dir] = names.length;
      if (dir === 'sections') for (const name of names) { try { sectionTimes.set(name.replace(/\.liquid$/, ''), (await stat(path.join(workspace, dir, name))).mtimeMs); } catch { /* gone */ } }
    } catch { files[dir] = 0; }
  }

  const pages: PageProgress[] = await Promise.all(plan.map(async (page) => {
    const planned = Math.max(1, Number(page.band_count ?? (Array.isArray(page.bands) ? page.bands.length : 1)) || 1);
    const named = page.shopify_template ?? page.template ?? (page.route ? routeTemplates[page.route] ?? null : null)
      ?? guessTemplate(page, page.route ? routeUrls[page.route] ?? null : null, templateFiles);
    const template = named ? templatePath(named) : null;
    let sections: string[] = []; let hasTemplate = false;
    if (template) {
      try {
        const json = JSON.parse((await readFile(path.join(workspace, template), 'utf8')).replace(/^\/\*[\s\S]*?\*\/\s*/, '')) as { sections?: Record<string, { type?: string }> };
        hasTemplate = true;
        sections = Object.values(json.sections ?? {}).map((section) => section.type ?? '').filter((type) => type && sectionTimes.has(type));
      } catch { /* not written yet */ }
    }
    const derived = (page.react_file ?? page.route ?? 'Page').split('/').pop()!.replace(/\.(tsx|jsx|ts|js)$/, '').replace(/Page$/, '').replace(/([a-z])([A-Z])/g, '$1 $2');
    const name = page.route === '/' ? 'Home' : typeof page.name === 'string' && page.name.trim() ? page.name.trim() : derived;
    // The build said this page is built (its own notes, or its page step finished): count it done,
    // even when the plan has no section count the template can be measured against.
    const marked = Boolean(page.route) && (markedBuilt.has(page.route!) || stepsDone.has(page.route!));
    const built = marked ? planned : Math.min(sections.length, planned);
    return { route: page.route ?? '', name, template, planned, built, hasTemplate: hasTemplate || marked, sections };
  }));
  if (!plan.length && options.guessWithoutPlan) {
    // No plan yet: every page template written so far is a page started; its sections that exist count.
    for (const name of templateFiles) {
      if (SYSTEM_TEMPLATE.test(name)) continue;
      let types: string[] = [];
      try { types = Object.values((JSON.parse((await readFile(path.join(workspace, 'templates', name), 'utf8')).replace(/^\/\*[\s\S]*?\*\/\s*/, '')) as { sections?: Record<string, { type?: string }> }).sections ?? {}).map((section) => section.type ?? '').filter(Boolean); } catch { continue; }
      const present = types.filter((type) => sectionTimes.has(type));
      const base = name.replace(/\.json$/, '');
      const label = base === 'index' ? 'Home' : base.replace(/^page\.(?:[a-z0-9]+_)?/, '').replace(/[._-]+/g, ' ').replace(/^\w/, (c) => c.toUpperCase());
      pages.push({ route: '', name: label, template: `templates/${name}`, planned: Math.max(1, types.length), built: Math.min(present.length, Math.max(1, types.length)), hasTemplate: true, sections: present });
    }
  }
  return { planned: plan.length > 0, pages, files, sectionTimes };
}

/** Before a Rebuild: record which pages already have every planned section, so the AI verifies
 *  them instead of writing them again. Returns how many pages were marked done. */
export async function writeAlreadyBuilt(job: FactoryJobRecord): Promise<{ done: number; total: number }> {
  const { pages } = await pageProgress(job.workspace_path);
  const done = pages.filter((page) => page.built >= page.planned);
  const target = path.join(job.workspace_path, 'qa', 'state', 'already-built.json');
  await writeFile(target, JSON.stringify({
    _note: 'Written by Manasites when Rebuild was pressed. These pages already have their template and every planned section on disk from an earlier run. Verify each one renders; do not rewrite them unless the check finds a real problem.',
    written_at: new Date().toISOString(),
    pages: done.map((page) => ({ route: page.route, template: page.template, sections: page.sections })),
    still_to_build: pages.filter((page) => page.built < page.planned).map((page) => ({ route: page.route, template: page.template, have: page.built, planned: page.planned })),
  }, null, 2)).catch(() => {});
  return { done: done.length, total: pages.length };
}

// --- Manasites Cloud step model ------------------------------------------------------------------

export type StepState = 'pending' | 'running' | 'done' | 'failed' | 'skipped';
/** `startedAt` / `endedAt` (ms, this server's clock): when this app last started and ended the step.
 *  Missing when the app did not see it (older builds, a step the Cloud skipped, a server crash). */
export interface StepEntry { id: string; kind: string; title: string; status: StepState; page?: string; startedAt?: number; endedAt?: number }

/**
 * The build map's stage times. A step this app starts gets `startedAt` (a step that runs again starts
 * a new time); a step that stops running gets `endedAt`. Times come only from `previous` (the Cloud's
 * plan has none) and from `now`: nothing is guessed.
 */
export function stampSteps(steps: StepEntry[], previous: readonly StepEntry[], running: ReadonlySet<string>, now: number): StepEntry[] {
  const before = new Map(previous.map((entry) => [entry.id, entry]));
  return steps.map(({ startedAt: _startedAt, endedAt: _endedAt, ...entry }) => {
    const old = before.get(entry.id);
    let startedAt = typeof old?.startedAt === 'number' ? old.startedAt : undefined;
    let endedAt = typeof old?.endedAt === 'number' ? old.endedAt : undefined;
    if (running.has(entry.id)) {
      if (startedAt == null || endedAt != null) { startedAt = now; endedAt = undefined; }
    } else if (startedAt != null && endedAt == null) {
      endedAt = now;
    }
    return { ...entry, ...(startedAt != null ? { startedAt } : {}), ...(endedAt != null ? { endedAt } : {}) };
  });
}

/** A saved step list from a run that ended without closing its steps (a crash): their end is not
 *  known, so their times go. Closed times stay. */
export function dropOpenStepTimes(steps: StepEntry[]): StepEntry[] {
  return steps.map((entry) => {
    if (typeof entry.startedAt === 'number' && typeof entry.endedAt !== 'number') {
      const { startedAt: _startedAt, endedAt: _endedAt, ...rest } = entry;
      return rest;
    }
    return entry;
  });
}

/** factory/steps/build.json — which Cloud build this job runs. */
export interface LocalBuild {
  buildId: string;
  /** The job's started_at when the build was created: a Rebuild resets it, which starts a new build. */
  jobStartedAt: string | null;
  createdAt: string;
  recipeVersion: string | null;
  /** Hash of the page list last uploaded from qa/state/inventory.json. */
  pagesHash: string | null;
}

/** factory/steps/progress.json — the step list for the build panel. */
export interface StepProgress {
  buildId: string;
  recipeVersion: string | null;
  updatedAt: string;
  state: 'running' | 'done' | 'blocked' | 'stopped';
  detail: string | null;
  steps: StepEntry[];
  /** Results the Cloud hasn't acknowledged yet (sent with the next request). */
  unacked: Array<{ id: string; outcome: string; detail?: string; usage?: SessionUsage }>;
}

export const stepsDir = (workspace: string) => path.join(workspace, 'factory', 'steps');

async function readJson<T>(file: string): Promise<T | null> {
  try { return JSON.parse(await readFile(file, 'utf8')) as T; } catch { return null; }
}

/** Atomic-ish write (temp file + rename) so the progress endpoint never reads half a file. */
async function writeJson(file: string, value: unknown) {
  await mkdir(path.dirname(file), { recursive: true });
  const temp = `${file}.${process.pid}.${Date.now()}.tmp`;
  await writeFile(temp, JSON.stringify(value, null, 2) + '\n');
  await rename(temp, file);
}

export const readLocalBuild = (workspace: string) => readJson<LocalBuild>(path.join(stepsDir(workspace), 'build.json'));
export const writeLocalBuild = (workspace: string, build: LocalBuild) => writeJson(path.join(stepsDir(workspace), 'build.json'), build);
export const readStepProgress = (workspace: string) => readJson<StepProgress>(path.join(stepsDir(workspace), 'progress.json'));
export const writeStepProgress = (workspace: string, progress: StepProgress) => writeJson(path.join(stepsDir(workspace), 'progress.json'), progress);

/** For GET /jobs/:id/progress: the current step(s) in words, and the step list. Null for builds
 *  that don't run on Cloud steps. */
export async function stepProgressSummary(workspace: string): Promise<{ step: { n: string; label: string } | null; steps: StepEntry[]; done: number; total: number } | null> {
  const progress = await readStepProgress(workspace);
  if (!progress || !Array.isArray(progress.steps)) return null;
  const steps = progress.steps;
  const done = steps.filter((entry) => entry.status === 'done' || entry.status === 'skipped').length;
  const running = steps.filter((entry) => entry.status === 'running');
  let step: { n: string; label: string } | null = null;
  if (progress.state === 'running') {
    const label = running.length === 0 ? null
      : running.length === 1 ? running[0].title
      : `${running.slice(0, 2).map((entry) => entry.title).join(' · ')}${running.length > 2 ? ` +${running.length - 2} more` : ''}`;
    if (label) step = { n: `${Math.min(done + 1, steps.length)}/${steps.length}`, label };
  }
  return { step, steps, done, total: steps.length };
}
