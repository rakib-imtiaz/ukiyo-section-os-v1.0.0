// site-next: the nav. One slim, solid, full-width bar fixed at the top (72 px; 56 px after the hero).
// 1. A frame (the logo's four corner brackets) locks onto the link of the section in view. It springs to
//    the link under the pointer or keyboard focus (it is also the focus ring) and comes back after.
//    When it settles on a new section it tightens 2 px and blinks yellow once.
// 2. A thin progress line along the bottom edge fills with the scroll; a yellow tick marks Pricing.
// 3. Phone and tablet: the menu button opens a full-screen panel (numbered links, focus kept inside,
//    closes on Esc, a link, or a tap outside the links).
// Reduced motion: the same states, changed at once. Without JavaScript: a plain static nav.
const root = document.documentElement;
const nav = document.querySelector('[data-nav]');
if (nav && nav.classList.contains('nv')) start();

function start() {
  const $ = (sel, el = nav) => el.querySelector(sel);
  const $$ = (sel, el = nav) => [...el.querySelectorAll(sel)];
  const desk = matchMedia('(min-width: 1024px)');
  const calm = () => !root.classList.contains('motion');
  const bar = $('.nv__bar');
  const vf = $('.vf');
  const corners = [...vf.children];
  const links = $$('.nv__links a[data-nv]');
  const toggle = $('.nv__toggle');
  const menu = $('[data-nv-menu]');
  const menuLinks = $$('a[data-nv]', menu);
  // A page of its own (download.html) marks its link aria-current="page"; it stays marked there.
  const pageLink = links.find((a) => a.getAttribute('aria-current') === 'page') || null;
  const fills = $$('[data-nv-fill]');
  const targets = $$('[data-nv-target]');
  const hero = document.querySelector('.hx');
  const pricing = document.getElementById('pricing');
  nav.classList.add('nv--vf'); // the frame is the focus ring from now on

  // Page sections in order. Each maps to the nearest menu item (and desktop link) at or above it.
  const sections = ['how', 'verify', 'receive', 'draft', 'pricing', 'faq'].map((id) => document.getElementById(id)).filter(Boolean);
  const items = menuLinks.map((a) => a.dataset.nv);
  let tops = [];
  const measureTops = () => { tops = sections.map((s) => s.getBoundingClientRect().top + scrollY); };
  const itemFor = (id) => {
    const at = sections.findIndex((s) => s.id === id);
    for (let i = at; i >= 0; i--) if (items.includes(sections[i].id)) return sections[i].id;
    return null;
  };
  const linkFor = (id) => {
    const at = sections.findIndex((s) => s.id === id);
    for (let i = at; i >= 0; i--) {
      const link = links.find((a) => a.dataset.nv === sections[i].id);
      if (link && link.offsetParent) return link; // a link hidden at this width doesn't count
    }
    return null;
  };

  // ---------- 1. The viewfinder frame ----------
  let active = null; // link of the section in view
  let hover = null; // link under the pointer or focus
  let lockTimer = 0;
  function frameTo(el, tight) {
    if (!el || !el.offsetParent) { vf.classList.add('is-off'); return; }
    const r = el.getBoundingClientRect(), b = bar.getBoundingClientRect();
    const px = tight ? 4 : 6, py = tight ? 2 : 4;
    const x0 = r.left - b.left - px, y0 = r.top - b.top - py, x1 = r.right - b.left + px, y1 = r.bottom - b.top + py;
    [[x0, y0], [x1, y0], [x1, y1], [x0, y1]].forEach(([x, y], i) => { corners[i].style.transform = `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, 0)`; });
    vf.classList.remove('is-off');
  }
  function settle(lock) {
    clearTimeout(lockTimer);
    if (hover) { frameTo(hover, false); return; }
    if (!lock || calm()) { frameTo(active, true); return; }
    frameTo(active, false);
    // the lock: once the spring has landed, tighten 2 px and blink yellow once
    lockTimer = setTimeout(() => {
      frameTo(active, true);
      vf.classList.remove('is-lock'); void vf.offsetWidth; vf.classList.add('is-lock');
    }, 380);
  }
  links.forEach((a) => {
    a.addEventListener('pointerenter', (e) => { if (e.pointerType === 'mouse') { hover = a; settle(false); } });
    a.addEventListener('focus', () => { hover = a; settle(false); });
    a.addEventListener('blur', () => { if (hover === a) { hover = null; settle(false); } });
  });
  $('.nv__links').addEventListener('pointerleave', () => { if (hover && hover !== document.activeElement) { hover = null; settle(false); } });

  // ---------- current section (scroll spy) ----------
  let currentId;
  function spy() {
    const line = scrollY + innerHeight * 0.4;
    let id = null;
    for (let i = 0; i < sections.length; i++) if (tops[i] <= line) id = sections[i].id;
    if (id === currentId) return;
    currentId = id;
    const link = id ? linkFor(id) : pageLink;
    const item = id ? itemFor(id) : pageLink?.dataset.nv ?? null;
    const mark = (a, on) => { if (on) a.setAttribute('aria-current', a.dataset.nv === pageLink?.dataset.nv ? 'page' : 'true'); else a.removeAttribute('aria-current'); };
    links.forEach((a) => mark(a, a === link));
    menuLinks.forEach((a) => mark(a, a.dataset.nv === item));
    const changed = link !== active;
    active = link;
    if (changed) settle(true);
  }

  // ---------- 2. Progress line and the slim bar after the hero ----------
  let maxY = 1;
  function measureRuler() {
    maxY = Math.max(1, document.documentElement.scrollHeight - innerHeight);
    if (pricing) {
      const at = Math.min(1, Math.max(0, (pricing.getBoundingClientRect().top + scrollY - 56) / maxY));
      targets.forEach((t) => { t.style.left = `${(at * 100).toFixed(2)}%`; });
    }
  }
  function onScroll() {
    const p = Math.min(1, Math.max(0, scrollY / maxY));
    fills.forEach((f) => { f.style.transform = `scaleX(${p.toFixed(4)})`; });
    const past = hero ? scrollY > hero.offsetTop + hero.offsetHeight - 72 : scrollY > 400;
    if (nav.classList.contains('is-slim') !== past) {
      nav.classList.toggle('is-slim', past);
      setTimeout(() => settle(false), calm() ? 0 : 260); // links moved a little: re-place the frame
    }
    spy();
  }
  let queued = false;
  addEventListener('scroll', () => {
    if (queued) return;
    queued = true;
    requestAnimationFrame(() => { queued = false; onScroll(); });
  }, { passive: true });

  // ---------- 3. Phone and tablet menu ----------
  const focusables = () => [toggle, ...menu.querySelectorAll('a')];
  function setMenu(open) {
    if (nav.classList.contains('nv--open') === open) return;
    nav.classList.toggle('nv--open', open);
    toggle.setAttribute('aria-expanded', String(open));
    menu.hidden = !open;
    root.classList.toggle('nv-lock', open); // the page behind does not scroll
    // the page behind can't be reached with the keyboard or a screen reader while the menu is open
    for (const el of document.querySelectorAll('body > :not(header):not(script), .skip')) el.inert = open;
    if (open) (menu.querySelector('a[aria-current]') || menu.querySelector('a')).focus({ preventScroll: true });
    else if (menu.contains(document.activeElement) || document.activeElement === document.body) toggle.focus({ preventScroll: true });
  }
  toggle.addEventListener('click', () => setMenu(!nav.classList.contains('nv--open')));
  menu.addEventListener('click', (e) => {
    if (e.target.closest('a')) { setMenu(false); return; } // the link then scrolls as normal
    if (!e.target.closest('.nv__list li, .nv__menu-end')) setMenu(false); // a tap outside the links
  });
  document.addEventListener('keydown', (e) => {
    if (!nav.classList.contains('nv--open')) return;
    if (e.key === 'Escape') { e.preventDefault(); setMenu(false); toggle.focus(); return; }
    if (e.key !== 'Tab') return;
    // move through the menu's own list (Safari skips links on Tab by default, so do it by hand)
    e.preventDefault();
    const f = focusables(), i = f.indexOf(document.activeElement);
    const next = e.shiftKey ? (i <= 0 ? f.length - 1 : i - 1) : (i < 0 || i === f.length - 1 ? 0 : i + 1);
    f[next].focus();
  });
  desk.addEventListener('change', () => { setMenu(false); measureAll(); });

  // ---------- "Start a build" once per screen: the bar's button steps aside while another is on screen ----------
  const ctas = [...document.querySelectorAll('main [data-cta]')]; // hero, pricing, final call to action
  if ('IntersectionObserver' in window && ctas.length) {
    const seen = new Set();
    const ctaIo = new IntersectionObserver((entries) => {
      for (const e of entries) { if (e.isIntersecting) seen.add(e.target); else seen.delete(e.target); }
      nav.classList.toggle('has-cta', seen.size > 0);
    });
    ctas.forEach((c) => ctaIo.observe(c));
  }

  // ---------- sizes ----------
  function measureAll() {
    measureTops(); measureRuler();
    currentId = undefined; // force the spy to re-apply
    onScroll();
    settle(false);
  }
  addEventListener('resize', measureAll);
  addEventListener('load', measureAll);
  document.fonts?.ready.then(measureAll);
  if ('ResizeObserver' in window) new ResizeObserver(() => { measureTops(); measureRuler(); }).observe(document.body);
  measureAll();
  window.__nav = { settle, setMenu };
}
