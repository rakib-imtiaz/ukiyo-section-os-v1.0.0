// site-next: starts the 3D hero and the scroll story, and switches the nav between dark and light.
// The scene code is in scene3d.js. It loads after the first paint, only when html has the class "gl"
// (set in <head>: motion allowed and WebGL present). If anything fails, the page shows still pictures.
const root = document.documentElement;
// The release tag (?v=…) that index.html put on this file. The scene modules get the same tag, so a
// browser never mixes them with files from an older release (deploy-app.sh writes the tag).
const VERSION = new URL(import.meta.url).search;
const query = location.search;
const $ = (sel, el = document) => el.querySelector(sel);
const $$ = (sel, el = document) => [...el.querySelectorAll(sel)];
const frameParam = /[?&]frame=([\d.]+)/.exec(query);
const FRAME = frameParam ? Math.min(1, Math.max(0, Number(frameParam[1]))) : null; // review: freeze at p
const small = matchMedia('(max-width: 767px)');
const finePointer = matchMedia('(hover: hover) and (pointer: fine)');

const GSAP = 'https://cdnjs.cloudflare.com/ajax/libs/gsap/3.15.1/gsap.min.js';
const GSAP_SRI = 'sha512-VMHB/Dy1/3d+djJPdMhxbplbZgbfPNHy+yWCxB1MSrwUEcNE+gnviL/DwlGsh9wwobnRTiQc6ChK2ZoJamshXA==';
const ST = 'https://cdnjs.cloudflare.com/ajax/libs/gsap/3.15.1/ScrollTrigger.min.js';
const ST_SRI = 'sha512-D5qw2l97FMLBYpI6cEo6DrCnswh1uRJUPWZnFz31dip5SubdDrsNB/crWM38QEvZbRDobtyvxFRPx9o0ksViMg==';

// ---------- Nav: dark over the dark hero and story, light after them ----------
const nav = $('[data-nav]');
const darkZones = $$('[data-dark]');
const lastDark = darkZones[darkZones.length - 1];
if (nav && lastDark) {
  let queued = false;
  const update = () => {
    queued = false;
    nav.classList.toggle('nav--dark', lastDark.getBoundingClientRect().bottom > nav.offsetHeight);
  };
  addEventListener('scroll', () => { if (!queued) { queued = true; requestAnimationFrame(update); } }, { passive: true });
  addEventListener('resize', update);
  update();
}

// ---------- Lower page: reveals once on screen; the final mark's loop runs only while it is on screen ----------
// Block reveal: inside each .rv box, the blocks below reveal one by one when each comes on screen (its own
// IntersectionObserver entry), in page order, about 65 ms apart: eyebrow, headline (its words rise line by line),
// text, then every card, row and item. A box without such blocks still reveals as one piece.
// Hidden states exist only under html.rv-on (next.css), so without JavaScript or with reduced motion all shows.
const BLOCKS = [
  '.lx__kicker', '.lx__head h2', '.lx__line', '.lx__points li', '.fin__copy h2', '.fin__copy > p', '.fin__copy > .btn',
  '.compare__bar', '.compare__stage', '.score', '.ruler--main', '.subs .sub', '.diffs__title', '.diffs li',
  '.kit__ed', '.kit__list li', '.kit__page i', '.kit__files', '.kit__files p', '.kit__files span', '.kit__report', '.kit__report p', '.kit__report span',
  '.lib__card', '.lib__title', '.lib__row', '.lib__foot', '.lib figcaption',
  '.pz__card', '.pz__head', '.pz__meta', '.pz__row', '.pz__foot', '.qa details',
].join(', ');
const STEP_MS = 65, MAX_DELAY_MS = 1900;

// Wrap a headline's words (text only; inner elements stay whole) and number its lines (--l) for the stagger.
function splitWords(el) {
  for (const node of [...el.childNodes]) {
    if (node.nodeType === 3) {
      const frag = document.createDocumentFragment();
      node.textContent.split(/(\s+)/).forEach((part) => {
        if (!part) return;
        if (/^\s+$/.test(part)) { frag.append(part); return; }
        const w = document.createElement('span'); w.className = 'rvw'; w.textContent = part; frag.append(w);
      });
      node.replaceWith(frag);
    } else if (node.nodeType === 1 && node.tagName !== 'BR') node.classList.add('rvw');
  }
  const number = () => {
    let line = -1, top = null;
    for (const w of el.querySelectorAll('.rvw')) {
      const t = w.offsetTop;
      if (top === null || t > top + 4) { line++; top = t; }
      w.style.setProperty('--l', String(line));
    }
  };
  number();
  document.fonts?.ready.then(number);
}

if (root.classList.contains('motion') && 'IntersectionObserver' in window) {
  root.classList.add('rv-on');
  const rvIo = new IntersectionObserver((entries) => {
    for (const e of entries) if (e.isIntersecting) { e.target.classList.add('is-in'); rvIo.unobserve(e.target); }
  }, { rootMargin: '0px 0px -8% 0px', threshold: 0.06 });
  const blockIo = new IntersectionObserver((entries) => {
    const shown = entries.filter((e) => e.isIntersecting).map((e) => e.target)
      .sort((a, b) => (a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING ? -1 : 1));
    shown.forEach((el, i) => {
      const delay = Math.min(i * STEP_MS, MAX_DELAY_MS);
      el.style.setProperty('--rvd', `${delay}ms`);
      el.classList.add('is-in');
      blockIo.unobserve(el);
      // once shown, hand the element back to its own transitions (hover, publish demo, FAQ)
      setTimeout(() => { el.classList.remove('rvb', 'rvb--words'); el.style.removeProperty('--rvd'); }, delay + 1200);
    });
  }, { rootMargin: '0px 0px -6% 0px', threshold: 0 });
  $$('.rv').forEach((box) => {
    const blocks = $$(BLOCKS, box);
    if (!blocks.length) { rvIo.observe(box); return; }
    box.classList.add('is-in'); // the box stays put; its blocks reveal one by one
    for (const el of blocks) {
      el.classList.add('rvb');
      if (el.tagName === 'H2') { el.classList.add('rvb--words'); splitWords(el); }
      blockIo.observe(el);
    }
  });
}
const fin = $('[data-fin]');
if (fin && 'IntersectionObserver' in window) {
  fin.classList.add('is-off');
  new IntersectionObserver(([e]) => fin.classList.toggle('is-off', !e.isIntersecting)).observe(fin);
}

// ---------- Story captions and rail (used with and without 3D) ----------
const story = $('[data-story]');
const steps = story ? $$('.story__step', story) : [];
const railButtons = story ? $$('[data-go]', story) : [];
const railFill = story ? $('[data-rail-fill]', story) : null;
const stepNum = story ? $('[data-step-num]', story) : null;
let activeStep = -1;
function showStory(p) {
  // Each step owns about a quarter of the scroll. The caption changes when the picture changes:
  // the site map leaves at 0.27, the editor comes in at 0.5, the check at 0.765.
  const index = p < 0.27 ? 0 : p < 0.5 ? 1 : p < 0.765 ? 2 : 3;
  if (railFill) railFill.style.transform = `scaleX(${Math.min(1, Math.max(0, p)).toFixed(4)})`;
  if (index === activeStep) return;
  activeStep = index;
  steps.forEach((li, i) => { li.classList.toggle('is-active', i === index); li.classList.toggle('is-past', i < index); });
  railButtons.forEach((b, i) => { if (i === index) b.setAttribute('aria-current', 'step'); else b.removeAttribute('aria-current'); b.classList.toggle('is-done', i < index); });
  if (stepNum) stepNum.textContent = String(index + 1).padStart(2, '0');
}

// Scroll position of the story that shows step i (the middle of its quarter).
function storyScrollFor(i) {
  const top = story.getBoundingClientRect().top + scrollY;
  const run = story.offsetHeight - innerHeight;
  return top + run * Math.min(1, (i + 0.55) / 4);
}
railButtons.forEach((button) => button.addEventListener('click', () => {
  if (!root.classList.contains('gl')) return;
  scrollTo({ top: storyScrollFor(Number(button.dataset.go)), behavior: 'smooth' });
}));

// ---------- 3D ----------
function fallback(reason) {
  if (!root.classList.contains('gl')) return;
  root.classList.remove('gl', 'scene-on');
  root.classList.add('gl-off');
  console.info('Manasites: 3D scene off, showing still pictures.', reason?.message || reason || '');
  const num = $('[data-hxs-num]'); if (num) num.textContent = String(SCORE.value); // the still state shows the final score
  window.__mx?.hero?.dispose(); window.__mx?.story?.dispose();
}

function afterFirstPaint() {
  return new Promise((resolve) => {
    const go = () => requestAnimationFrame(() => setTimeout(resolve, 0));
    if (document.readyState === 'complete') go(); else addEventListener('load', go, { once: true });
  });
}

function loadScript(src, integrity) {
  return new Promise((resolve, reject) => {
    const s = document.createElement('script');
    s.src = src; s.integrity = integrity; s.crossOrigin = 'anonymous'; s.async = false;
    s.onload = resolve; s.onerror = () => reject(new Error(`could not load ${src}`));
    document.head.append(s);
  });
}

// The hero plays the whole story once on a clock (about 9.5 s), then rests on the finished state.
// Each step has its own length; short holds between steps let the eye catch up.
const HERO_PLAN = [[0, 0.25, 2200], [0.25, 0.25, 250], [0.25, 0.5, 2100], [0.5, 0.5, 300], [0.5, 0.75, 2300], [0.75, 0.75, 150], [0.75, 1, 2200]];
const HERO_MS = HERO_PLAN.reduce((sum, s) => sum + s[2], 0);
function heroProgress(ms) {
  let t = ms;
  for (const [a, b, d] of HERO_PLAN) { if (t <= d) return a + (b - a) * (t / d); t -= d; }
  return 1;
}

// The hero's match score card (.hxs in index.html, an HTML card, not part of the 3D scene). It sits at the
// editor window's lower-right corner and counts up once when the original outline registers on the draft.
// The number is an example (the card says so).
const SCORE = { value: 94, target: 92, at: 0.8, countMs: 1200, delayMs: 140 };
function scoreCard(host) {
  const el = $('[data-hxs]', host);
  if (!el) return null;
  const num = $('[data-hxs-num]', el);
  let on = false, raf = 0, size = null;
  const show = (v) => { num.textContent = String(v); };
  const start = () => {
    on = true; show(0); el.classList.remove('is-hit'); el.classList.add('is-on');
    const t0 = performance.now() + SCORE.delayMs;
    const step = (now) => {
      const t = Math.min(1, Math.max(0, (now - t0) / SCORE.countMs));
      const v = Math.round(SCORE.value * (t >= 1 ? 1 : 1 - 2 ** (-10 * t))); // expo out: the bar's CSS curve (.16,1,.3,1)
      show(v);
      if (v >= SCORE.target) el.classList.add('is-hit');
      if (t < 1) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
  };
  return {
    // x, y: the window's lower-right corner; w, h: the stage size (px). The card overlaps the corner a little
    // and always stays inside the stage (no sideways scroll on phones).
    place(x, y, w, h) {
      if (!size || size.w !== w) size = { w, cw: el.offsetWidth, ch: el.offsetHeight };
      const phone = w < 768;
      const left = Math.min(Math.max(12, x - size.cw + (phone ? 14 : 22)), w - size.cw - 12);
      const top = Math.min(Math.max(12, y - (phone ? 22 : 30)), h - size.ch - 8);
      el.style.setProperty('--x', `${left.toFixed(1)}px`);
      el.style.setProperty('--y', `${top.toFixed(1)}px`);
    },
    update(p) { if (!on && p >= SCORE.at) start(); },
    reset() { cancelAnimationFrame(raf); on = false; el.classList.remove('is-on', 'is-hit'); show(0); },
    finish() { cancelAnimationFrame(raf); on = true; el.classList.add('is-on', 'is-hit'); show(SCORE.value); },
  };
}

function scenePieces(host) {
  return { host, canvas: $('.scene__canvas', host), overlay: $('.scene__labels', host) };
}

// A real test: some browsers have the WebGL API but can't make a context (blocked GPU, old driver).
function webglWorks() {
  try {
    const c = document.createElement('canvas');
    const gl = c.getContext('webgl2') || c.getContext('webgl');
    if (!gl) return false;
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return true;
  } catch { return false; }
}

async function boot() {
  await afterFirstPaint();
  if (!webglWorks()) { fallback('no WebGL context'); return; }
  const timer = setTimeout(() => fallback('the scene took too long to start'), 9000);
  const image = small.matches ? 'img/showcase/home-1200.webp' : 'img/showcase/home.webp';
  const quality = small.matches ? 'low' : 'high';
  let mod;
  try {
    mod = await import(`./scene3d.js${VERSION}`);
  } catch (error) { clearTimeout(timer); fallback(error); return; }

  window.__mx = {};
  // ----- hero -----
  const heroHost = $('[data-scene="hero"]');
  let hero;
  try {
    hero = await mod.createScene({ ...scenePieces(heroHost), mode: 'hero', quality, image });
  } catch (error) { clearTimeout(timer); fallback(error); return; }
  clearTimeout(timer);
  if (!root.classList.contains('gl')) { hero.dispose(); return; }
  window.__mx.hero = hero;
  root.classList.add('scene-on');

  const replay = $('[data-replay]');
  const score = scoreCard(heroHost);
  if (score) { score.reset(); hero.onCorner = score.place; }
  let elapsed = 0, playing = FRAME === null, lastNow = 0;
  if (FRAME !== null) { hero.seek(FRAME); if (FRAME >= SCORE.at) score?.finish(); }
  hero.onTick = (now) => {
    if (!playing) return false;
    const dt = lastNow ? Math.min(50, now - lastNow) : 0; // a hidden tab pauses the clock
    lastNow = now;
    elapsed += dt;
    hero.target = heroProgress(elapsed);
    score?.update(hero.target);
    if (elapsed >= HERO_MS) { playing = false; hero.target = 1; if (replay) replay.hidden = false; return false; }
    return true;
  };
  hero.wake();
  replay?.addEventListener('click', () => {
    elapsed = 0; lastNow = 0; playing = true; replay.hidden = true;
    score?.reset();
    hero.wake();
  });

  // Pointer parallax (mouse only): a small turn of the camera around the subject.
  const parallax = (scene, host) => (event) => {
    const r = host.getBoundingClientRect();
    if (event.clientY < r.top || event.clientY > r.bottom) return;
    scene.setPointer(((event.clientX - r.left) / r.width) * 2 - 1, ((event.clientY - r.top) / r.height) * 2 - 1);
  };
  if (finePointer.matches && FRAME === null) addEventListener('pointermove', parallax(hero, heroHost), { passive: true });

  // ----- story: built when it comes near, driven by the scroll -----
  const storyHost = story && $('[data-scene="story"]', story);
  if (!storyHost) return;
  // The story zooms in on what the hero shows: its own 3D scene (story3d.js: site map, section X-ray)
  // plus HTML layers for the editor and the check (story-layers.js), all driven by one progress value.
  const startStory = async () => {
    let scene, layers;
    try {
      const [storyMod, layerMod] = await Promise.all([import(`./story3d.js${VERSION}`), import(`./story-layers.js${VERSION}`)]);
      scene = await storyMod.createStoryScene({ ...scenePieces(storyHost), mode: 'story', quality, image });
      layers = layerMod.createLayers(story);
    } catch (error) { fallback(error); return; }
    if (!root.classList.contains('gl')) { scene.dispose(); return; }
    window.__mx.story = scene;
    window.__mx.layers = layers;
    // review hook: freeze the whole story (scene, layers, captions) at p
    window.__mx.storySeek = (p) => { scene.seek(p); layers.apply(p); showStory(p); };
    storyHost.classList.add('is-ready');
    if (finePointer.matches && FRAME === null) addEventListener('pointermove', parallax(scene, storyHost), { passive: true });
    if (FRAME !== null) { scene.seek(FRAME); layers.apply(FRAME); showStory(FRAME); return; }

    const drive = (p) => { scene.setProgress(p); layers.apply(p); showStory(p); };
    drive(0);
    // When the story first comes on screen (its layers still hidden), draw the HTML layers once, almost
    // invisible, so their first real appearance doesn't stall. Off-screen content isn't painted, so not earlier.
    if ('IntersectionObserver' in window) {
      const warmIo = new IntersectionObserver((entries) => {
        if (!entries.some((e) => e.isIntersecting)) return;
        warmIo.disconnect();
        const idle = window.requestIdleCallback || ((fn) => setTimeout(fn, 200));
        idle(() => layers.warm(), { timeout: 800 });
      }, { threshold: 0.25 });
      warmIo.observe(story.querySelector('.story__stage'));
    }
    try {
      await loadScript(GSAP, GSAP_SRI);
      await loadScript(ST, ST_SRI);
      const { gsap, ScrollTrigger } = window;
      gsap.registerPlugin(ScrollTrigger);
      ScrollTrigger.config({ ignoreMobileResize: true });
      const state = { p: 0 };
      // The stage is pinned by CSS (position: sticky), so nothing jumps while GSAP loads.
      // ScrollTrigger only turns the scroll into progress; scrub smooths it.
      gsap.to(state, {
        p: 1, ease: 'none',
        scrollTrigger: { trigger: story, start: 'top top', end: 'bottom bottom', scrub: finePointer.matches ? 0.6 : 0.3, invalidateOnRefresh: true },
        onUpdate: () => drive(state.p),
      });
      window.__mx.ScrollTrigger = ScrollTrigger;
    } catch (error) {
      // Without GSAP the story still follows the scroll, just without smoothing.
      const onScroll = () => {
        const r = story.getBoundingClientRect();
        drive(Math.min(1, Math.max(0, -r.top / Math.max(1, story.offsetHeight - innerHeight))));
      };
      addEventListener('scroll', onScroll, { passive: true });
      onScroll();
    }
  };
  if ('IntersectionObserver' in window && FRAME === null) {
    const io = new IntersectionObserver((entries) => {
      if (entries.some((e) => e.isIntersecting)) { io.disconnect(); startStory(); }
    }, { rootMargin: '150% 0px' });
    io.observe(story);
  } else startStory();
}

if (root.classList.contains('gl')) boot().catch(fallback);
