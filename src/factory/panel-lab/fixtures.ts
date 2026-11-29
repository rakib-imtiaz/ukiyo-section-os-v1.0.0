// Layout lab (dev only, /panel-lab.html): the five build states the owner asked to see, with the
// numbers of the real "before" test build (Hearth and Wick, 2026-11-28: 6 pages + the 404 page,
// $1.68 of AI for the copy, check round 1 at 9 of 16 pages, 78 raw differences). No API calls.
export type LabState = 'copying' | 'checking' | 'fixing' | 'finished' | 'stopped';
export const STATES: LabState[] = ['copying', 'checking', 'fixing', 'finished', 'stopped'];

export interface LabPage { name: string; sections: number; built: number; score?: number }
export interface LabFeed { at: string; text: string; tone?: 'ok' | 'work' | 'warn' }
export interface LabDiff { page: string; text: string }

export interface LabData {
  state: LabState;
  name: string; from: string; to: string;
  pill: { label: string; tone: 'info' | 'success' | 'warning' | 'secondary' };
  step: number;                    // 0 copy · 1 build pages · 2 check · 3 fix · 4 zip
  now: string;                     // one plain sentence: what the AI engine does right now
  leftMin: number | null; soFarMin: number;
  pagesDone: number; pagesTotal: number; sections: number; files: number;
  pages: LabPage[];
  credits: number; budget: number; ai: number; aiCap: number; forecast: number | null; model: string | null;
  match: { value: number; caption: string } | null;
  check: string | null;            // stage line while it checks
  diffs: LabDiff[]; diffTotal: number;
  feed: LabFeed[];
  code: { file: string; lines: string[] };
  tree: Array<{ dir: string; files: string[]; open: boolean }>;
}

const pages = (built: number[], scores?: number[]): LabPage[] => ['Home', 'Shop', 'Product', 'About', 'FAQ', 'Contact']
  .map((name, index) => ({ name, sections: [4, 3, 4, 3, 2, 2][index], built: built[index], ...(scores ? { score: scores[index] } : {}) }));

const code = {
  file: 'sections/haw-about-story.liquid',
  lines: [
    '<section class="haw-story" id="{{ section.id }}">',
    '  <div class="haw-story__inner">',
    '    <p class="haw-eyebrow">{{ section.settings.eyebrow }}</p>',
    '    <h2 class="haw-story__title">{{ section.settings.title }}</h2>',
    '    {%- if section.settings.image != blank -%}',
    '      {{ section.settings.image | image_url: width: 1200 | image_tag: loading: "lazy" }}',
    '    {%- endif -%}',
    '    <div class="haw-rte">{{ section.settings.body }}</div>',
    '  </div>',
    '</section>',
  ],
};
const tree = (sectionsOpen: boolean) => [
  { dir: 'layout', files: ['theme.liquid'], open: false },
  { dir: 'sections', files: ['haw-about-story.liquid', 'haw-hero.liquid', 'haw-bestsellers.liquid', 'haw-testimonials.liquid'], open: sectionsOpen },
  { dir: 'snippets', files: ['haw-product-card.liquid', 'haw-icon.liquid'], open: false },
  { dir: 'templates', files: ['index.json', 'page.haw_about.json', 'product.json'], open: false },
];

const diffs: LabDiff[] = [
  { page: 'About', text: 'A section is missing: “A camping stove, a borrowed pot and a lot of cedar.”' },
  { page: 'About', text: 'The theme shows a section your website doesn’t have: “Light something slow.”' },
  { page: 'Home', text: 'A section is missing: “Cedar & Smoke fills the whole flat without being…”' },
  { page: 'Home', text: 'A link or button is missing: “Bestseller Cedar & Smoke Candles From $24”' },
  { page: 'Product: amber hour', text: 'The words in “You may also like” don’t match yet (42% the same).' },
];

const base = { name: 'Hearth and Wick', from: 'site1.179-197-243-215.sslip.io', to: 'theme zip', pages: pages([0, 0, 0, 0, 0, 0]), code, tree: tree(true), budget: 10, aiCap: 5 };

export const FIXTURES: Record<LabState, LabData> = {
  copying: {
    ...base, state: 'copying', pill: { label: 'Building', tone: 'info' }, step: 1,
    now: 'Writing the About page: section 2 of 3, “Our story”.',
    leftMin: 9, soFarMin: 12, pagesDone: 3, pagesTotal: 6, sections: 11, files: 29,
    pages: pages([4, 3, 4, 1, 0, 0]),
    credits: 2.4, ai: 1.2, forecast: 4.8, model: 'standard model',
    match: null, check: null, diffs: [], diffTotal: 0,
    feed: [
      { at: '21:27', text: 'Started writing the About page.', tone: 'work' },
      { at: '21:25', text: 'The Product page is built: 4 sections.', tone: 'ok' },
      { at: '21:22', text: 'The Shop page is built: 3 sections.', tone: 'ok' },
      { at: '21:20', text: 'The Home page is built: 4 sections.', tone: 'ok' },
      { at: '21:19', text: 'Planned 6 pages and 18 sections from your website.', tone: 'ok' },
    ],
  },
  checking: {
    ...base, state: 'checking', pill: { label: 'Checking · round 1', tone: 'info' }, step: 2,
    now: 'Comparing each page of the theme with your website. No AI cost.',
    leftMin: 15, soFarMin: 22, pagesDone: 6, pagesTotal: 6, sections: 18, files: 37,
    pages: pages([4, 3, 4, 3, 2, 2]), tree: tree(false),
    credits: 3.35, ai: 1.68, forecast: null, model: null,
    match: { value: 0.61, caption: 'Round 1: 9 of 16 pages checked, 61% so far · Goal 92%' },
    check: 'Comparing sections: 9 of 16 pages · about 15 min left',
    diffs: [], diffTotal: 0,
    feed: [
      { at: '21:36', text: 'Checked 9 of 16 pages so far.', tone: 'work' },
      { at: '21:27', text: 'Every page is built. Checking the match now.', tone: 'ok' },
      { at: '21:27', text: 'The Contact page is built: 2 sections.', tone: 'ok' },
    ],
  },
  fixing: {
    ...base, state: 'fixing', pill: { label: 'Fixing · round 1 of 3', tone: 'info' }, step: 3,
    now: 'Fixing 12 differences on the About and Home pages.',
    leftMin: 11, soFarMin: 41, pagesDone: 6, pagesTotal: 6, sections: 18, files: 38,
    pages: pages([4, 3, 4, 3, 2, 2], [0.81, 0.77, 0.7, 0.58, 0.9, 0.88]),
    credits: 6.1, ai: 3.05, forecast: 8.4, model: 'strongest model',
    match: { value: 0.74, caption: 'Goal 92% · after round 1' }, check: null,
    diffs, diffTotal: 12,
    feed: [
      { at: '21:58', text: 'Fixing “Our story” on the About page.', tone: 'work' },
      { at: '21:52', text: 'Check round 1: 74% match. 12 things still different.', tone: 'warn' },
      { at: '21:27', text: 'Every page is built.', tone: 'ok' },
    ],
  },
  finished: {
    ...base, state: 'finished', pill: { label: 'Done', tone: 'success' }, step: 4,
    now: 'Your theme is ready to download.',
    leftMin: null, soFarMin: 58, pagesDone: 6, pagesTotal: 6, sections: 18, files: 38,
    pages: pages([4, 3, 4, 3, 2, 2], [0.95, 0.93, 0.92, 0.94, 0.97, 0.96]), tree: tree(false),
    credits: 7.9, ai: 3.95, forecast: null, model: null,
    match: { value: 0.94, caption: 'Goal reached · after round 2' }, check: null,
    diffs: diffs.slice(4), diffTotal: 1,
    feed: [
      { at: '22:16', text: 'The theme zip and setup pack are ready.', tone: 'ok' },
      { at: '22:15', text: 'Check round 2: 94% match. Goal reached.', tone: 'ok' },
      { at: '22:05', text: 'Fixed 11 of 12 differences.', tone: 'ok' },
    ],
  },
  stopped: {
    ...base, state: 'stopped', pill: { label: 'Stopped at its budget', tone: 'warning' }, step: 1,
    now: 'This build stopped at its budget. Everything built so far is kept.',
    leftMin: null, soFarMin: 19, pagesDone: 4, pagesTotal: 6, sections: 13, files: 31,
    pages: pages([4, 3, 4, 2, 0, 0]), tree: tree(false),
    credits: 10, ai: 5, forecast: 15, model: null,
    match: null, check: null, diffs: [], diffTotal: 0,
    feed: [
      { at: '21:37', text: 'Stopped: the $10.00 budget is used up.', tone: 'warn' },
      { at: '21:35', text: 'Started writing the FAQ page.', tone: 'work' },
      { at: '21:31', text: 'The Product page is built: 4 sections.', tone: 'ok' },
    ],
  },
};

export const STEP_NAMES = ['Copy the site', 'Build the pages', 'Check the match', 'Fix differences', 'Make the zip'];
