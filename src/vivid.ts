// The small JS half of vivid.css (2026-11-29):
//   1. Lucide icons: every stroke gets pathLength=1 (and its index in --v-i), so CSS can redraw the
//      icon like a pen on hover with stroke-dasharray: 1.
//   2. Page changes: .v-enter on .glass-main for a moment, so the page's blocks rise in, a step apart.
//      Admin rows get their index in --v-row for the same stagger.
//   3. Cards: --mx / --my follow the pointer, for the soft light in vivid.css.
// Nothing here moves anything by itself; with Animations off (html[data-motion=off]) the CSS ignores it.
const SHAPES = 'path, line, polyline, polygon, circle, rect, ellipse';

function primeIcons(root: ParentNode) {
  root.querySelectorAll?.('svg.lucide:not([data-v])').forEach((svg) => {
    svg.setAttribute('data-v', '');
    svg.querySelectorAll(SHAPES).forEach((shape, index) => {
      shape.setAttribute('pathLength', '1');
      (shape as SVGElement).style.setProperty('--v-i', String(Math.min(index, 6)));
    });
  });
}

/** The page title (the first big heading in the page) gets .v-title for its calibration mark. */
function markTitle() {
  const main = document.querySelector('.glass-main');
  if (!main || main.querySelector('.v-title')) return;
  const heading = Array.from(main.querySelectorAll('h1, h2')).find((el) => parseFloat(getComputedStyle(el).fontSize) >= 26);
  heading?.classList.add('v-title');
}

function numberRows(root: ParentNode) {
  root.querySelectorAll?.('.adm-rows').forEach((rows) => {
    Array.from(rows.children).slice(0, 16).forEach((row, index) => (row as HTMLElement).style.setProperty('--v-row', String(index)));
  });
}

let enterTimer = 0;
function enter() {
  const main = document.querySelector('.glass-main');
  if (!main) return;
  main.classList.remove('v-enter');
  void (main as HTMLElement).offsetWidth;   // restart the animation
  main.classList.add('v-enter');
  window.clearTimeout(enterTimer);
  enterTimer = window.setTimeout(() => main.classList.remove('v-enter'), 1400);
}

export function startVivid() {
  if (typeof document === 'undefined') return;
  let queued = false;
  const sweep = () => { queued = false; primeIcons(document); numberRows(document); markTitle(); };
  new MutationObserver(() => { if (!queued) { queued = true; requestAnimationFrame(sweep); } })
    .observe(document.body, { childList: true, subtree: true });
  sweep();

  // the first page, once the shell is there, then every page change
  const first = window.setInterval(() => { if (document.querySelector('.glass-main')) { window.clearInterval(first); enter(); } }, 120);
  window.setTimeout(() => window.clearInterval(first), 8000);
  let lastPage = location.hash.split('/')[0];
  window.addEventListener('hashchange', () => {
    const page = location.hash.split('/')[0];
    if (page !== lastPage) { lastPage = page; requestAnimationFrame(enter); }
  });

  document.addEventListener('pointermove', (event) => {
    const card = (event.target as Element | null)?.closest?.('.spotlight-card, .adm-panel') as HTMLElement | null;
    if (!card) return;
    const box = card.getBoundingClientRect();
    card.style.setProperty('--mx', `${Math.round(event.clientX - box.left)}px`);
    card.style.setProperty('--my', `${Math.round(event.clientY - box.top)}px`);
  }, { passive: true });
}
