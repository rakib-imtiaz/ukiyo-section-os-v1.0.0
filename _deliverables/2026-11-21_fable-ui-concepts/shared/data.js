// Vibeport UI concepts: shared CONTENT only (sample data and copy). No styles, no layout.
// Every variant reads the same content from here.

export const BRAND = 'Vibeport';

// ---------- statuses ----------
export const STATUS = {
  draft:       { label: 'Draft',              tone: 'neutral',  home: 'Continue',         tile: 'needs' },
  queued:      { label: 'Waiting to start',   tone: 'neutral',  home: 'View',             tile: 'waiting' },
  scaffolding: { label: 'Preparing',          tone: 'progress', home: 'View',             tile: 'building' },
  cloning:     { label: 'Building',           tone: 'progress', home: 'View',             tile: 'building' },
  qa_running:  { label: 'Checking',           tone: 'progress', home: 'View',             tile: 'building' },
  fixing:      { label: 'Fixing differences', tone: 'progress', home: 'View',             tile: 'building' },
  converged:   { label: 'Done',               tone: 'success',  home: 'Open store',       tile: 'finished' },
  exhausted:   { label: 'Needs a look',       tone: 'warning',  home: 'See what differs', tile: 'needs' },
  blocked:     { label: 'Paused, needs you',  tone: 'warning',  home: 'Retry',            tile: 'needs' },
  paused:      { label: 'Paused by you',      tone: 'neutral',  home: 'Resume',           tile: 'waiting' },
  aborted:     { label: 'Stopped',            tone: 'danger',   home: 'Retry',            tile: 'needs' },
  failed:      { label: 'Failed',             tone: 'danger',   home: 'Retry',            tile: 'needs' },
  canceled:    { label: 'Stopped by you',     tone: 'neutral',  home: 'View',             tile: 'finished', homeLabel: 'Cancelled' },
  checked:     { label: 'Checked',            tone: 'info',     home: 'See the match',    tile: 'finished' },
};
export const RUNNING = ['scaffolding', 'cloning', 'qa_running', 'fixing'];
export const FINAL = ['converged', 'exhausted', 'aborted', 'failed', 'canceled'];
export const TILES = [
  { id: 'building', label: 'Building',  word: 'building' },
  { id: 'waiting',  label: 'Waiting',   word: 'waiting' },
  { id: 'finished', label: 'Finished',  word: 'finished' },
  { id: 'needs',    label: 'Needs you', word: 'needing you' },
];

// ---------- the example sections of a site (journey strip) ----------
export const SECTIONS = [
  { name: 'Hero', file: 'hero.liquid' }, { name: 'Gallery', file: 'gallery.liquid' },
  { name: 'Pricing', file: 'pricing.liquid' }, { name: 'FAQ', file: 'faq.liquid' },
  { name: 'Reviews', file: 'reviews.liquid' }, { name: 'Team', file: 'team.liquid' },
  { name: 'Contact', file: 'contact.liquid' }, { name: 'Footer', file: 'footer.liquid' },
];

// ---------- builds ----------
// pages: sections is the ordered list of section names; built = how many are written in the theme.
// history: one entry per check. min = minutes after the build started. sub = presence / text / interaction.
const pg = (route, name, sections, built) => ({ route, name, sections, planned: sections.length, built: built ?? sections.length });

export const BUILDS = [
  {
    id: 'wild', name: 'Wild & Sacred', slug: 'wild-sacred', framework: 'Next.js',
    react_url: 'https://wild-sacred.vercel.app', store_url: 'pwsmq4-ta.myshopify.com',
    dev_theme_name: 'Wild & Sacred (Vibeport draft)', prefix: 'ws',
    status: 'converged', status_detail: 'Done — 94% match after 3 rounds',
    iteration: 3, max_iterations: 5, score_threshold: 0.92, last_score: 0.94,
    history: [
      { iter: 1, score: 0.712, min: 46, sub: [0.86, 0.64, 0.42], issues: 16 },
      { iter: 2, score: 0.868, min: 63, sub: [0.96, 0.82, 0.71], issues: 7 },
      { iter: 3, score: 0.940, min: 85, sub: [1.00, 0.92, 0.88], issues: 3 },
    ],
    startedLabel: 'yesterday 14:05', startClock: [14, 5, 12], updatedMin: 120, runMin: 47, totalMin: 85, files: 34,
    palette: { bg: '#f1e9dc', ink: '#2e3a2c', a: '#7a8f5a', b: '#c9824a' },
    pages: [
      pg('/', 'Home', ['Header', 'Hero', 'Gallery', 'Reviews', 'Newsletter', 'Footer']),
      pg('/shop', 'Shop', ['Header', 'Product grid', 'Reviews', 'Footer']),
      pg('/about', 'About', ['Header', 'Story', 'Team', 'Footer']),
      pg('/journal', 'Journal', ['Header', 'Posts', 'Footer']),
      pg('/contact', 'Contact', ['Header', 'Contact', 'Footer']),
    ],
    feed: [
      ['14:05:12', 'run', 'Build started for pwsmq4-ta.myshopify.com'],
      ['14:51:40', 'info', 'Round 1 checked · 71% match'],
      ['15:08:03', 'info', 'Round 2 checked · 87% match'],
      ['15:30:27', 'ok', 'Round 3 checked · 94% match'],
      ['15:30:28', 'ok', 'Wild & Sacred · Fixing differences → Done'],
    ],
  },
  {
    id: 'lumen', name: 'Lumen Candles', slug: 'lumen-candles', framework: 'Vite + React',
    react_url: 'https://lumen-candles.lovable.app', store_url: 'lumen-candles-2k.myshopify.com',
    dev_theme_name: 'Lumen Candles (Vibeport draft)', prefix: 'lc',
    status: 'fixing', status_detail: 'Fixing differences — 9 differences',
    iteration: 2, max_iterations: 5, score_threshold: 0.92, last_score: 0.78,
    history: [
      { iter: 1, score: 0.61, min: 9, sub: [0.78, 0.52, 0.31], issues: 14 },
      { iter: 2, score: 0.78, min: 12, sub: [0.89, 0.74, 0.55], issues: 9 },
    ],
    startedLabel: '18 min ago', startClock: null, updatedMin: 0, runMin: 18, totalMin: 18, files: 48,
    cost: 4.10, budget: 25,
    palette: { bg: '#fbf3e4', ink: '#3a2a1c', a: '#e0a04a', b: '#8c5a3c' },
    pages: [
      pg('/', 'Home', ['Header', 'Hero', 'Gallery', 'Features', 'Reviews', 'Team', 'Newsletter', 'Footer']),
      pg('/shop', 'Shop', ['Header', 'Product grid', 'Featured collection', 'Reviews', 'FAQ', 'Newsletter', 'Footer']),
      pg('/pricing', 'Pricing', ['Header', 'Pricing', 'Comparison table', 'FAQ', 'Reviews', 'Footer']),
      pg('/about', 'About', ['Header', 'Story', 'Team', 'Gallery', 'Footer']),
      pg('/faq', 'FAQ', ['Header', 'FAQ', 'Contact', 'Newsletter', 'Footer']),
      pg('/contact', 'Contact', ['Header', 'Contact', 'Map', 'FAQ', 'Footer'], 0),
    ],
    feed: [
      [-18, 'run', 'Build started for lumen-candles-2k.myshopify.com'],
      [-9, 'info', 'Round 1 checked · 61% match'],
      [-6, 'info', 'Round 2 checked · 78% match'],
      [-6, 'run', 'Lumen Candles · Checking → Fixing differences'],
    ],
  },
  {
    id: 'ridge', name: 'Ridgeline Outfitters', slug: 'ridgeline-outfitters', framework: 'Vite + React',
    react_url: 'https://ridgeline.bolt.host', store_url: 'ridgeline-outfit.myshopify.com',
    dev_theme_name: 'Ridgeline Outfitters (Vibeport draft)', prefix: 'ro',
    status: 'blocked', status_detail: 'Paused: your AI plan\'s usage limit is reached. It opens again at 6:00 AM.',
    hint: 'Everything built so far is kept. Press Resume to carry on from where it stopped.',
    iteration: 1, max_iterations: 5, score_threshold: 0.92, last_score: 0.66,
    history: [{ iter: 1, score: 0.66, min: 52, sub: [0.82, 0.58, 0.36], issues: 12 }],
    startedLabel: 'yesterday 21:40', startClock: [21, 40, 3], updatedMin: 610, runMin: 58, totalMin: 58, files: 41,
    palette: { bg: '#e9ece6', ink: '#1f2d2a', a: '#3f6f5c', b: '#d2691e' },
    pages: [
      pg('/', 'Home', ['Header', 'Hero', 'Features', 'Gallery', 'Reviews', 'Footer']),
      pg('/gear', 'Gear', ['Header', 'Product grid', 'Reviews', 'Footer']),
      pg('/trips', 'Trips', ['Header', 'Gallery', 'Pricing', 'FAQ', 'Footer']),
      pg('/about', 'About', ['Header', 'Story', 'Team', 'Footer']),
      pg('/journal', 'Journal', ['Header', 'Posts', 'Footer']),
      pg('/faq', 'FAQ', ['Header', 'FAQ', 'Footer'], 2),
      pg('/contact', 'Contact', ['Header', 'Contact', 'Footer'], 0),
    ],
    feed: [
      ['21:40:03', 'run', 'Build started for ridgeline-outfit.myshopify.com'],
      ['22:32:10', 'info', 'Round 1 checked · 66% match'],
      ['22:38:44', 'warn', 'Ridgeline Outfitters · Fixing differences → Paused, needs you'],
    ],
  },
  {
    id: 'nimbus', name: 'Nimbus Studio', slug: 'nimbus-studio', framework: 'Next.js',
    react_url: 'https://nimbus.vercel.app', store_url: 'nimbus-studio-9x.myshopify.com',
    dev_theme_name: 'Nimbus Studio (Vibeport draft)', prefix: 'ns',
    status: 'exhausted', status_detail: 'Stopped at 88% match (goal 92%): no fix rounds left.',
    iteration: 5, max_iterations: 5, score_threshold: 0.92, last_score: 0.88,
    history: [
      { iter: 1, score: 0.583, min: 40, sub: [0.74, 0.50, 0.30], issues: 19 },
      { iter: 2, score: 0.729, min: 58, sub: [0.88, 0.63, 0.47], issues: 12 },
      { iter: 3, score: 0.815, min: 74, sub: [0.94, 0.74, 0.60], issues: 8 },
      { iter: 4, score: 0.862, min: 92, sub: [0.97, 0.80, 0.68], issues: 6 },
      { iter: 5, score: 0.880, min: 108, sub: [0.98, 0.83, 0.71], issues: 5 },
    ],
    startedLabel: '3 days ago 10:12', startClock: [10, 12, 30], updatedMin: 4320, runMin: 65, totalMin: 108, files: 27,
    palette: { bg: '#eef0f6', ink: '#1d2140', a: '#5b6ee1', b: '#f0b429' },
    pages: [
      pg('/', 'Home', ['Header', 'Hero', 'Gallery', 'Team', 'Reviews', 'Footer']),
      pg('/work', 'Work', ['Header', 'Gallery', 'Reviews', 'Footer']),
      pg('/about', 'About', ['Header', 'Story', 'Team', 'Footer']),
      pg('/contact', 'Contact', ['Header', 'Contact', 'FAQ', 'Footer']),
    ],
    feed: [
      ['10:12:30', 'run', 'Build started for nimbus-studio-9x.myshopify.com'],
      ['10:52:14', 'info', 'Round 1 checked · 58% match'],
      ['11:10:02', 'info', 'Round 2 checked · 73% match'],
      ['11:26:41', 'info', 'Round 3 checked · 82% match'],
      ['11:44:09', 'info', 'Round 4 checked · 86% match'],
      ['12:00:55', 'warn', 'Round 5 checked · 88% match'],
      ['12:00:56', 'warn', 'Nimbus Studio · Fixing differences → Needs a look'],
    ],
  },
];

// ---------- differences (issues) ----------
export const ISSUE_KINDS = ['Missing page', 'Missing section', 'Text drift', 'Extra section', 'Missing interaction', 'Wrong target', 'Dead control', 'Extra interaction', 'Coverage gap', 'Catalog unseeded'];
const is = (kind, page, title, detail, info) => ({ kind, page, title, detail: detail || '', info: !!info });
const LUMEN_R2 = [
  is('Missing section', '/pricing', 'Comparison table', 'Your website shows a comparison table under the prices. The draft theme has none.'),
  is('Text drift', '/', 'Hero headline differs', 'Website: “Light that lingers.” Draft theme: “Light that lasts.”'),
  is('Dead control', '/', 'Newsletter button does nothing', 'On your website the button opens a thank-you message.'),
  is('Wrong target', '/shop', '“View all” opens the home page', 'On your website it opens /shop/all.'),
  is('Text drift', '/about', 'Founder note is shorter', 'Two sentences are missing at the end.'),
  is('Missing interaction', '/faq', 'Questions do not open and close', 'On your website each question folds open when clicked.'),
  is('Extra section', '/shop', 'Extra “Featured collection” block', 'The draft theme shows it twice.'),
  is('Coverage gap', '/contact', 'Page not built yet, so it was not checked', '', true),
  is('Catalog unseeded', '/shop', 'Products have no photos yet', 'The check used placeholders for the product pictures.', true),
];
export const ISSUES = {
  lumen: {
    1: [...LUMEN_R2,
      is('Missing section', '/', 'Team', 'The “Meet the makers” row is not in the draft theme.'),
      is('Missing section', '/about', 'Gallery'),
      is('Text drift', '/pricing', 'Plan names differ'),
      is('Dead control', '/shop', 'Filter buttons do nothing'),
      is('Missing interaction', '/', 'Gallery does not slide'),
    ],
    2: LUMEN_R2,
  },
  wild: {
    3: [
      is('Text drift', '/journal', 'Post dates use a different format', 'Website: “12 Nov 2026”. Draft theme: “November 12, 2026”.'),
      is('Missing interaction', '/', 'Picture carousel does not swipe', 'It works with the arrows, but not by dragging.'),
      is('Catalog unseeded', '/shop', 'Two products have no price yet', '', true),
    ],
  },
  ridge: {
    1: [
      is('Missing page', '/contact', 'Contact page is not built'),
      is('Missing section', '/faq', 'Footer'),
      is('Missing section', '/trips', 'Pricing', 'The trip prices table is missing.'),
      is('Text drift', '/', 'Hero headline differs'),
      is('Text drift', '/about', 'Team names differ'),
      is('Text drift', '/gear', 'Product badges differ'),
      is('Dead control', '/', '“Plan a trip” button does nothing'),
      is('Dead control', '/gear', 'Size picker does nothing'),
      is('Missing interaction', '/trips', 'Gallery does not open large pictures'),
      is('Wrong target', '/', 'Logo opens /gear'),
      is('Extra section', '/journal', 'Extra newsletter block'),
      is('Coverage gap', '/contact', 'Page not built yet, so it was not checked', '', true),
    ],
  },
  nimbus: {
    5: [
      is('Missing interaction', '/work', 'Project filter does not filter', 'On your website the buttons hide the other projects.'),
      is('Text drift', '/', 'Tagline differs', 'Website: “Brands with weather.” Draft theme: “Brands with whether.”'),
      is('Dead control', '/contact', 'Send button does nothing'),
      is('Wrong target', '/', '“See work” opens /about', 'On your website it opens /work.'),
      is('Coverage gap', '/work', 'Case-study pages were not checked', 'They load only after a click on your website.', true),
    ],
  },
};

// ---------- build steps, theme files, sample code ----------
export const STEP_LABELS = ['Read your website', 'Plan the pages', 'Set up the draft theme', 'Build the home page', 'Build the other pages', 'Add the menus and footer', 'Add pages, blog posts and products', 'Upload to the draft theme', 'Check against your website', 'Fix differences', 'Final check'];
export const STEP_WORDS = { pending: 'to do', running: 'working on it', done: 'done', failed: 'will try again', skipped: 'skipped for now' };

export const FILES = {
  lumen: [
    ['sections/lc-comparison-table.liquid', 12], ['sections/lc-hero.liquid', 48], ['snippets/lc-button.liquid', 95],
    ['sections/lc-newsletter.liquid', 140], ['templates/page.pricing.json', 190], ['sections/lc-faq.liquid', 260],
    ['assets/lc-base.css', 330], ['sections/lc-gallery.liquid', 420], ['templates/index.json', 480],
  ],
};
export const CODE = {
  'sections/lc-comparison-table.liquid': `{%- comment -%} Lumen Candles · comparison table {%- endcomment -%}
<section class="lc-compare" id="compare-{{ section.id }}">
  <h2 class="lc-compare__title">{{ section.settings.title }}</h2>
  <table class="lc-compare__table">
    <thead>
      <tr>
        <th scope="col">{{ section.settings.first_column }}</th>
        {%- for block in section.blocks -%}
          <th scope="col" {{ block.shopify_attributes }}>{{ block.settings.plan }}</th>
        {%- endfor -%}
      </tr>
    </thead>
    <tbody>
      {%- assign rows = section.settings.rows | newline_to_br | split: '<br />' -%}
      {%- for row in rows -%}
        <tr>
          <th scope="row">{{ row | strip }}</th>
          {%- for block in section.blocks -%}
            <td>{{ block.settings.values | split: ',' | slice: forloop.parentloop.index0 | first }}</td>
          {%- endfor -%}
        </tr>
      {%- endfor -%}
    </tbody>
  </table>
</section>

{% schema %}
{
  "name": "Comparison table",
  "settings": [
    { "type": "text", "id": "title", "label": "Heading", "default": "Compare the sets" },
    { "type": "text", "id": "first_column", "label": "First column", "default": "What you get" },
    { "type": "textarea", "id": "rows", "label": "Rows (one per line)" }
  ],
  "blocks": [{ "type": "plan", "name": "Plan", "settings": [
    { "type": "text", "id": "plan", "label": "Plan name" },
    { "type": "text", "id": "values", "label": "Values (comma separated)" }
  ] }],
  "presets": [{ "name": "Comparison table" }]
}
{% endschema %}`,
  'sections/lc-hero.liquid': `<section class="lc-hero" style="--lc-hero-bg: {{ section.settings.background }}">
  <div class="lc-hero__copy">
    <p class="lc-hero__eyebrow">{{ section.settings.eyebrow }}</p>
    <h1 class="lc-hero__title">{{ section.settings.title }}</h1>
    <p class="lc-hero__text">{{ section.settings.text }}</p>
    {% render 'lc-button', label: section.settings.button_label, url: section.settings.button_link %}
  </div>
  {%- if section.settings.image -%}
    {{ section.settings.image | image_url: width: 1600 | image_tag: class: 'lc-hero__image', loading: 'eager' }}
  {%- endif -%}
</section>

{% schema %}
{
  "name": "Hero",
  "settings": [
    { "type": "text", "id": "eyebrow", "label": "Small line", "default": "Hand-poured in small batches" },
    { "type": "text", "id": "title", "label": "Headline", "default": "Light that lingers." },
    { "type": "textarea", "id": "text", "label": "Text" },
    { "type": "text", "id": "button_label", "label": "Button label", "default": "Shop candles" },
    { "type": "url", "id": "button_link", "label": "Button link" },
    { "type": "image_picker", "id": "image", "label": "Picture" },
    { "type": "color", "id": "background", "label": "Background", "default": "#fbf3e4" }
  ],
  "presets": [{ "name": "Hero" }]
}
{% endschema %}`,
};

// ---------- projects ----------
export const WORKSPACE = { name: 'Shopify clones', path: 'C:\\Users\\you\\Shopify clones' };
export const PROJECTS = [
  { id: 'wild', name: 'Wild & Sacred', folder: 'wild-sacred', status: 'converged', when: 'Last worked on Today', updatedMin: 120, createdDay: 20, sections: 20, summary: 'Botanical skincare shop. Five pages: home, shop, about, journal, contact.', hasBuild: true },
  { id: 'lumen', name: 'Lumen Candles', folder: 'lumen-candles', status: 'fixing', when: 'Last worked on Today', updatedMin: 0, createdDay: 21, sections: 36, summary: 'Candle shop with pricing sets, a questions page and a contact page.', hasBuild: true },
  { id: 'ridge', name: 'Ridgeline Outfitters', folder: 'ridgeline-outfitters', status: 'blocked', when: 'Last worked on Yesterday', updatedMin: 610, createdDay: 20, sections: 28, summary: 'Outdoor gear and guided trips. Seven pages with a journal.', hasBuild: true },
  { id: 'nimbus', name: 'Nimbus Studio', folder: 'nimbus-studio', status: 'exhausted', when: 'Last worked on 3 days ago', updatedMin: 4320, createdDay: 18, sections: 18, summary: 'Design studio portfolio with a work gallery and a contact form.', hasBuild: true },
];
export const SAVED_PROJECTS = [
  { id: 'wild', name: 'Wild & Sacred', handle: 'wild-sacred', description: 'wild-sacred.vercel.app → pwsmq4-ta.myshopify.com', status: 'Done', updated: '21/11/2026' },
  { id: 'lumen', name: 'Lumen Candles', handle: 'lumen-candles', description: 'lumen-candles.lovable.app → lumen-candles-2k.myshopify.com', status: 'Fixing differences', updated: '21/11/2026' },
  { id: 'ridge', name: 'Ridgeline Outfitters', handle: 'ridgeline-outfitters', description: 'ridgeline.bolt.host → ridgeline-outfit.myshopify.com', status: 'Paused, needs you', updated: '20/11/2026' },
  { id: 'nimbus', name: 'Nimbus Studio', handle: 'nimbus-studio', description: 'nimbus.vercel.app → nimbus-studio-9x.myshopify.com', status: 'Needs a look', updated: '18/11/2026' },
];
export const PROJECT_SORTS = [
  { id: 'recent', label: 'Recently worked on', hint: 'Latest activity first' },
  { id: 'oldest', label: 'Oldest worked on', hint: 'Least recent activity first' },
  { id: 'newest', label: 'Newest started', hint: 'Most recently created first' },
  { id: 'name', label: 'Name A–Z', hint: 'Alphabetical' },
];

// ---------- connections ----------
export const ACCOUNT = { email: 'owner@example.com' };
export const STORES = [
  { id: 's1', label: 'Wild & Sacred', domain: 'pwsmq4-ta.myshopify.com', build: 'wild' },
  { id: 's2', label: 'Lumen Candles', domain: 'lumen-candles-2k.myshopify.com', build: 'lumen' },
];

// ---------- AI engine panel ----------
// Provider names may appear only inside the AI engine panel's lists.
export const ENGINES = [
  { id: 'claude', name: 'Claude', maker: 'Anthropic', account: 'you@example.com', plan: 'Max', state: 'in-use' },
  { id: 'openrouter', name: 'OpenRouter', maker: 'OpenRouter', state: 'soon' },
  { id: 'openai', name: 'OpenAI', maker: 'OpenAI', account: 'you@example.com', plan: 'Plus', state: 'use' },
  { id: 'gemini', name: 'Gemini', maker: 'Google', state: 'soon' },
  { id: 'kimi', name: 'Kimi', maker: 'Moonshot AI', state: 'soon' },
  { id: 'glm', name: 'GLM', maker: 'Zhipu AI', state: 'off', note: 'Needs an API key first' },
  { id: 'meta', name: 'Llama', maker: 'Meta', state: 'soon' },
  { id: 'deepseek', name: 'DeepSeek', maker: 'DeepSeek', state: 'off', note: 'Needs an API key first' },
  { id: 'qwen', name: 'Qwen', maker: 'Alibaba', state: 'soon' },
  { id: 'mistral', name: 'Mistral', maker: 'Mistral AI', state: 'soon' },
];
export const ENGINE_ACCOUNTS = [
  { id: 'claude', name: 'Claude', via: 'its command-line app', primary: true, line: 'Signed in · you@example.com · Max plan', signed: true },
  { id: 'openai', name: 'OpenAI', via: 'the Codex app', line: 'Signed in on this computer · you@example.com — ready to use', signed: true, linked: false },
  { id: 'gemini', name: 'Gemini', via: 'the Gemini app', line: 'Sign in to the Gemini app on this computer, then come back here.', signed: false },
  { id: 'kimi', name: 'Kimi', via: 'the Kimi app', line: 'Sign in to the Kimi app on this computer, then come back here.', signed: false },
];
export const API_KEYS = [
  { id: 'anthropic', name: 'Anthropic', key: '••••1234', line: 'Key ••••1234 · works · $2.40 used of $10.00' },
  { id: 'openrouter', name: 'OpenRouter', hint: 'One key for many models.' },
  { id: 'openai', name: 'OpenAI', hint: 'No key saved.' },
  { id: 'gemini', name: 'Gemini', key: '••••88fa', line: 'Key ••••88fa · works · $0.00 used · free tier' },
  { id: 'kimi', name: 'Kimi', hint: 'No key saved.' },
  { id: 'glm', name: 'GLM', hint: 'No key saved.' },
  { id: 'deepseek', name: 'DeepSeek', error: 'The saved key stopped working. Replace it.' , key: '••••0c1e' },
  { id: 'qwen', name: 'Qwen', hint: 'No key saved.' },
  { id: 'mistral', name: 'Mistral', hint: 'No key saved.' },
];
export const USAGE = {
  today: { tokens: '412k', sessions: 3, cost: '$4.80' },
  week: { tokens: '2.4M', sessions: 14, cost: '$28.40' },
  est: { cost: '$28.40', note: 'last 7 days · 4h 10m AI time' },
  days: [['Sun', 0], ['Mon', 310], ['Tue', 0], ['Wed', 540], ['Thu', 120], ['Fri', 1020], ['Today', 412]], // thousands of tokens
  days30: [0, 0, 180, 0, 420, 0, 0, 260, 0, 0, 0, 610, 90, 0, 0, 0, 330, 0, 0, 0, 0, 150, 0, 0, 310, 0, 540, 120, 1020, 412],
  limit: 'Usage limit hit 2 h ago — the AI engine said it resets at 6:00 AM. Waiting builds pause until then.',
  kpis: {
    7: [['Tokens', '2.4M', '338k written by the AI'], ['Est. cost', '$28.40', 'at API list prices'], ['AI time', '4h 10m', 'across all sessions'], ['Sessions', '14', '4 builds']],
    30: [['Tokens', '6.1M', '870k written by the AI'], ['Est. cost', '$71.90', 'at API list prices'], ['AI time', '10h 35m', 'across all sessions'], ['Sessions', '37', '9 builds']],
    all: [['Tokens', '9.8M', '1.4M written by the AI'], ['Est. cost', '$116.20', 'at API list prices'], ['AI time', '17h 5m', 'across all sessions'], ['Sessions', '58', '13 builds']],
  },
  byModel: [['Opus', '1.7M', '290k', '$24.10'], ['Sonnet', '310k', '42k', '$3.90'], ['Haiku', '52k', '6k', '$0.40']],
  byBuild: [['Wild & Sacred', '47m AI time', 4, '820k', '$9.60'], ['Ridgeline Outfitters', '58m AI time', 2, '610k', '$7.10'], ['Nimbus Studio', '1h 5m AI time', 5, '558k', '$6.90'], ['Lumen Candles', '18m AI time', 3, '412k', '$4.80']],
  sessions: [
    ['Today 13:42', 'Lumen Candles', 'Fixed differences', '96k', '6m', '$1.10'],
    ['Today 13:39', 'Lumen Candles', 'Checked against your website', '0', '3m', '$0.00'],
    ['Today 13:30', 'Lumen Candles', 'First build', '316k', '9m', '$3.70'],
    ['Yesterday 22:32', 'Ridgeline Outfitters', 'Fixed differences', '88k', '6m', '$1.00', true],
    ['Yesterday 21:40', 'Ridgeline Outfitters', 'First build', '522k', '52m', '$6.10'],
    ['Yesterday 15:08', 'Wild & Sacred', 'Fixed differences', '142k', '22m', '$1.70'],
    ['Yesterday 14:51', 'Wild & Sacred', 'Fixed differences', '128k', '17m', '$1.50'],
    ['Yesterday 14:05', 'Wild & Sacred', 'First build', '550k', '46m', '$6.40'],
    ['18 Nov 11:44', 'Nimbus Studio', 'Fixed differences', '74k', '16m', '$0.90'],
    ['18 Nov 10:12', 'Nimbus Studio', 'First build', '318k', '40m', '$3.80'],
  ],
};

// ---------- settings (factory Settings panel) ----------
// kind: range | switch | choice | text | check-path | install | selftest | rows | danger
const rng = (id, label, min, max, value, unit, help, step) => ({ kind: 'range', id, label, min, max, value, unit: unit || '', help: help || '', step: step || 1 });
const sw = (id, label, help, value = true, note) => ({ kind: 'switch', id, label, help, value, note });
const MODELS = [['opus', 'Opus', 'Most reliable · default'], ['sonnet', 'Sonnet', '~2–3× faster'], ['haiku', 'Haiku', 'Fastest · least careful']];
export const SETTINGS = [
  { id: 'accounts', label: 'Accounts', intro: 'The Google and Shopify accounts Vibeport signs in with to set up your stores.', groups: [
    { title: 'Vibeport browser', help: 'The separate Chrome window Vibeport signs in with when it sets up your stores. Your everyday Chrome is never touched.',
      warn: 'The setup is using this browser right now. Wait for it to finish before changing accounts.', warnWhen: 'setup',
      fields: [{ kind: 'rows', rows: [
        ['Add a Google account', 'Sign in with another Google account the setup can use.', 'Add account', 'acct.open'],
        ['Remove Google accounts', 'See which Google accounts are signed in and remove the ones you don\'t want.', 'Manage', 'acct.open'],
        ['Shopify accounts', 'Switch, add or log out of Shopify accounts.', 'Manage', 'acct.open'],
        ['Open Shopify admin', 'Opens the window on Shopify, the page the setup starts from.', 'Open', 'acct.open'],
        ['Sign out of everything', 'Starts the Vibeport browser fresh, signed out of every Google and Shopify account. Close its window first.', 'Sign out', 'acct.signout'],
      ] }] },
  ] },
  { id: 'speed', label: 'Speed', intro: 'Which AI builds your themes and how many stores are built at once.', groups: [
    { title: 'Animations', help: 'All the motion in the app.', fields: [
      sw('animations', 'Show animations', 'Turn this off if Vibeport feels slow or your computer gets hot. Everything still works — it just stops moving.', true, 'Your computer is set to reduce motion, so animations are already off.'),
    ] },
    { title: 'Which AI does the work', help: 'Pick speed or care. Opus is slower but makes the fewest mistakes.', fields: [
      { kind: 'choice', id: 'modelBuild', label: 'Building your theme', value: 'opus', options: MODELS },
      { kind: 'choice', id: 'modelSetup', label: 'Store setup (AI helper)', value: 'opus', options: MODELS, help: 'Only used when you choose "Let the AI bot try instead" during store setup. The normal setup script doesn\'t use AI.' },
      { kind: 'note', tone: 'warn', text: 'Sonnet and Haiku usually refuse the store-setup job and stop straight away. Keep this on Opus.' },
    ] },
    { title: 'Build engine', help: 'What runs the builds. Your AI plan uses the AI engine you signed in with. Vibeport Engine is Vibeport\'s own AI agent — paid per use with an API key, with a hard cap per build.', fields: [
      { kind: 'choice', id: 'engine', label: 'Build engine', value: 'plan', options: [['plan', 'Your AI plan', 'The signed-in AI engine · default'], ['vibeport', 'Vibeport Engine', 'API key · capped per build']] },
      rng('budget', 'Budget per build', 1, 200, 25, '$', 'The most one build may spend on the API, across all its sessions. When it is reached the build stops (nothing is lost) — raise it and press Resume.'),
    ] },
    { title: 'How many at once', help: 'Building more stores together finishes sooner but uses up your AI plan faster.', fields: [
      rng('parallelStores', 'Stores built at the same time', 1, 5, 2, '', '2 is a good balance. More than 3 uses up your AI plan quickly.'),
      rng('parallelPages', 'Pages built at once', 1, 4, 2),
      rng('stagger', 'Wait between starting builds', 0, 600, 30, 's', 'Spaces out new builds so they don\'t all start at the same moment.', 10),
      sw('pauseOnLimit', 'Pause when my AI usage limit is reached', 'Waiting builds hold instead of starting and failing one after another.'),
    ] },
  ] },
  { id: 'quality', label: 'Quality', intro: 'How closely the store must match your website before a build is done.', groups: [
    { title: 'When a build counts as done', help: 'After building, Vibeport compares the store with your website and fixes differences until it\'s close enough.', fields: [
      rng('threshold', 'Match needed to finish', 50, 100, 92, '%', '92% is recommended; 100% is rarely reachable.'),
      rng('maxRounds', 'Most fix rounds per build', 1, 10, 5),
      sw('earlyStop', 'Stop early if it isn\'t improving', 'Ends the fix rounds when two in a row improve the match by less than 0.5%.'),
      rng('epsilon', 'Smallest improvement that counts', 0, 20, 0.5, '%', '', 0.5),
    ] },
    { title: 'What the match score looks at', help: 'How much each check counts. They\'re balanced automatically on save (now 50% / 30% / 20%).', weights: true, fields: [
      rng('wPresence', 'Every section is there', 0, 100, 50, '%', 'Does the store have all the parts of your website?', 5),
      rng('wText', 'Same words', 0, 100, 30, '%', 'Does the text match your website word for word?', 5),
      rng('wInteraction', 'Buttons and menus work the same', 0, 100, 20, '%', 'Do links, buttons and menus behave like on your website?', 5),
    ] },
  ] },
  { id: 'advanced', label: 'Advanced', intro: 'Time limits, system checks and developer options. The defaults suit most people.', groups: [
    { title: 'Time limits', help: 'If a step runs longer than this, Vibeport stops it and marks the build "Needs you". You can press Retry to carry on.', fields: [
      rng('idle', 'Stop if nothing happens for', 5, 120, 20, 'm', 'Catches a build that has frozen.', 5),
      rng('maxFirst', 'Longest first build', 30, 720, 240, 'm', '', 30),
      rng('maxFix', 'Longest fix round', 10, 240, 60, 'm', '', 10),
      rng('maxCheck', 'Longest check', 5, 120, 30, 'm', '', 5),
    ] },
    { title: 'Privacy & storage', fields: [
      sw('redact', 'Hide store keys in logs', 'Store passwords and access keys are replaced with *** before anything is saved. Keep this on.'),
      rng('keepShots', 'Screenshot rounds to keep', 1, 20, 5),
    ] },
    { title: 'System check', help: 'Make sure everything Vibeport needs is installed on this computer.', fields: [
      { kind: 'paths', rows: [['Builds folder', 'C:\\Users\\you\\Shopify clones'], ['AI engine program', 'C:\\Users\\you\\.local\\bin\\ai-engine.exe'], ['Browser tools', 'C:\\Users\\you\\AppData\\Local\\vibeport\\browsers']] },
      { kind: 'install', label: 'QA browser (Chromium)', ok: 'Installed — QA can run.', missing: 'Not installed — install to enable QA.' },
      { kind: 'selftest', label: 'QA scoring self-test', help: 'Scores a known-good fixture through the full pipeline (Playwright, segmentation, alignment, scoring). Takes up to 5 minutes.', ok: 'QA pipeline is trustworthy on this machine · score 96%', fail: 'QA self-test failed', chips: ['presence 100%', 'text 95%', 'interaction 91%'] },
    ] },
    { title: 'Developer options', help: 'Only change these if you know what they do.', dev: true, fields: [
      { kind: 'textarea', id: 'extraCmds', label: 'Extra allowed commands', help: 'One per line, e.g. Bash(python:*)', value: '' },
      { kind: 'note', tone: 'info', text: 'Locked: set via environment variable.', lockedExample: true },
    ] },
    { title: 'Danger zone', help: 'Each of these asks you to confirm first.', danger: true, fields: [{ kind: 'danger' }] },
  ] },
];

// ---------- new-build flow copy ----------
export const WIZ = {
  heading: 'Build a Shopify store from your website',
  sub: 'Give your project a name and your website. Then Vibeport sets up the Shopify store for you — or you connect one yourself — and builds the theme.',
  watch: 'Watch how it works',
  taglines: ['React site', 'Lovable app', 'Bolt project', 'Kimi page', 'Next.js site', 'landing page'],
  rights: { label: 'I own this website, or I have the owner\'s permission', sub: 'Vibeport copies the site\'s design and content into a Shopify theme. Only build sites you have the rights to.' },
  previewStages: ['Reading your project files', 'Installing what your project needs', 'Switching your website on', 'Waiting for your website to answer', 'Taking a picture of the home page'],
  previewPhase: {
    queued: 'Getting ready…', installing: 'Installing what your project needs (first time only — this can take a few minutes)…',
    starting: 'Starting your website…', capturing: 'Taking a picture of the home page…', done: 'Here is what we found.',
    failed: 'We could not show your website.', stopped: 'Stopped.',
  },
  setupSteps: [
    ['signin', 'Sign in to Shopify'], ['store', 'Create the store'], ['app', 'Create the connection app'], ['keys', 'Save the keys'],
    ['test', 'Test the connection'], ['site', 'Compare with your website'], ['clone', 'Start building the theme'],
  ],
  setupHead: {
    running: 'Vibeport is setting everything up…', needs_login: 'One thing first: your Chrome needs to be ready',
    done: 'All set — your theme is being built', canceled: 'Setup stopped', failed: 'Something needs your attention',
  },
  checklist: [
    'Log in to Shopify', 'Create your store — name it after your project', 'Activate the $1/month starter plan — do NOT skip (critical)',
    'Open the Dev Dashboard', 'Create the app — name it after your project too', 'Add the access scopes', 'Release and install', 'Copy the credentials',
  ],
  scopes: 'read_themes, write_themes, read_content, write_content, read_online_store_navigation, write_online_store_navigation, read_products, write_products, read_files, write_files',
  methods: ['Manual paste', 'Bookmarklet', 'Scripted bot', 'AI bot', 'Partner API'],
  perms: [['ok', 'write_themes'], ['ok', 'read_themes'], ['ok', 'write_content'], ['soft', 'write_online_store_navigation'], ['ok', 'write_products'], ['ok', 'write_files']],
};

// ---------- onboarding gate ----------
export const GATE = {
  tagline: ['Clone React sites into Shopify.', 'Design, QA, and ship — from one cockpit.'],
  steps: ['Connect your AI', 'Choose workspace', 'Index projects'],
  footer: 'Credentials are encrypted and never leave this machine.',
  installCmd: 'irm https://get.vibeport.example/ai-engine.ps1 | iex',
  enginePath: 'C:\\Users\\you\\.local\\bin\\ai-engine.exe',
  recent: ['C:\\Users\\you\\Shopify clones', 'D:\\Client work\\themes'],
  folders: ['Client work', 'Documents', 'Shopify clones', 'Sites from Lovable', 'Old projects'],
  indexLines: ['Looking for projects in C:\\Users\\you\\Shopify clones…', 'Found wild-sacred (Next.js)', 'Found lumen-candles (Vite + React)', 'Found ridgeline-outfitters (Vite + React)', 'Found nimbus-studio (Next.js)', 'Reading project summaries…', '4 projects indexed.'],
};

// ---------- intro and video ----------
export const SPLASH = { brand: 'Vibeport', tagline: 'Your website, turned into a real Shopify store.', skip: 'Skip' };
export const VIDEO = {
  title: 'Set up your Shopify store & connection', sub: 'All the steps in under two minutes — from signing in to pasting the keys.', length: '1:44',
  missing: 'The video has not been rendered on this computer yet. The written steps in the setup guide cover the same ground.',
  card: { eyebrow: 'Video guide', title: 'See how Vibeport works', body: 'From signing in to your first build, step by step. No technical knowledge needed.' },
};
