// Manasites landing page: behaviour. Links to the web app, the price cards (drawn from the pricing config),
// card checkout links, the menu, the phone dock, and the page's demos (compare, publish, edit, seats).
// Motion lives in motion.js. The page reads fine without this file. thanks.html loads it too, so every
// part checks that its elements exist.
(() => {
  const root = document.documentElement;
  const $ = (sel, el = document) => el.querySelector(sel);
  const $$ = (sel, el = document) => [...el.querySelectorAll(sel)];
  const motionOn = () => root.classList.contains('motion');

  // The web app's address lives on <html data-app-url> and the Cloud's on data-api-url. Previewed on this
  // computer (npm run site:dev): use the local demo app and the local Cloud instead.
  const local = ['127.0.0.1', 'localhost'].includes(location.hostname);
  const appUrl = local ? 'http://127.0.0.1:5187/' : root.dataset.appUrl;
  const apiUrl = (local ? 'http://127.0.0.1:8800' : root.dataset.apiUrl || '').replace(/\/+$/, '');
  // data-app = sign in (the app's address as is); data-app="signup" = the app's "Create an account" view.
  const signupUrl = (() => { try { const url = new URL(appUrl); url.searchParams.set('signup', '1'); return url.href; } catch { return appUrl; } })();
  const linkApp = (scope = document) => { if (appUrl) for (const link of $$('[data-app]', scope)) link.href = link.dataset.app === 'signup' ? signupUrl : appUrl; };
  for (const node of $$('[data-year]')) node.textContent = String(new Date().getFullYear());

  // Small DOM builder: h('p', { class: 'x' }, 'text', child)
  const h = (tag, attrs = {}, ...kids) => {
    const el = document.createElement(tag);
    for (const [key, value] of Object.entries(attrs)) {
      if (value == null || value === false) continue;
      if (key === 'class') el.className = value; else if (key === 'text') el.textContent = value; else el.setAttribute(key, value === true ? '' : value);
    }
    for (const kid of kids.flat()) if (kid != null) el.append(kid);
    return el;
  };

  // ---------- Match ruler: one helper for every ruler on the page (motion.js uses it too) ----------
  // Moves the fill and the needle from the current value to `to`. The number reads the needle's position
  // every frame, so number and bar never disagree. Crossing the target flashes the target marker once.
  function setRuler(ruler, to, { from, duration = 1200, readout, animate = motionOn(), onHit } = {}) {
    if (!ruler) return;
    const target = Number(ruler.dataset.target || 92);
    const start = from ?? Number(ruler.style.getPropertyValue('--v') || ruler.dataset.value || 0);
    const outs = [readout, ruler.dataset.readout && $(ruler.dataset.readout), ...$$('[data-reading]', ruler)].filter(Boolean);
    const write = (value) => { for (const out of outs) out.textContent = String(Math.round(value)); };
    const hit = () => { ruler.classList.remove('is-hit'); void ruler.offsetWidth; ruler.classList.add('is-hit'); onHit?.(); };
    ruler.dataset.value = String(to);
    if (animate) ruler.dataset.done = '1';
    ruler.style.setProperty('--v', String(to));
    const fill = $('.ruler__fill', ruler);
    const needle = $('.ruler__needle', ruler);
    if (!animate || start === to || !fill?.animate) { write(to); if (start < target && to >= target) hit(); return; }
    const timing = { duration, easing: 'cubic-bezier(.16,1,.3,1)' };
    fill.animate([{ transform: `scaleX(${start / 100})` }, { transform: `scaleX(${to / 100})` }], timing);
    const move = needle.animate([{ transform: `translateX(${start - 100}%)` }, { transform: `translateX(${to - 100}%)` }], timing);
    const width = needle.offsetWidth || 1;
    let crossed = start >= target;
    const frame = () => {
      let value = to;
      try { value = (new DOMMatrixReadOnly(getComputedStyle(needle).transform).m41 / width) * 100 + 100; } catch { /* keep final */ }
      write(value);
      if (!crossed && value >= target - 0.01) { crossed = true; hit(); }
      if (move.playState === 'running') requestAnimationFrame(frame);
      else { write(to); if (!crossed && to >= target) hit(); }
    };
    requestAnimationFrame(frame);
  }
  window.Manasites = { setRuler, motionOn };

  // ---------- Pricing: drawn from the one config block (PENDING CLIENT APPROVAL) ----------
  let pricing = null;
  try { pricing = JSON.parse($('#pricing-config')?.textContent || 'null'); } catch { pricing = null; }

  function renderPricing(cfg) {
    const box = $('[data-prices]');
    if (!box || !cfg) return;
    const heading = $('[data-price="heading"]');
    if (heading && cfg.heading) heading.textContent = cfg.heading;
    const fine = $('[data-fineprint]');
    if (fine) fine.textContent = cfg.fineprint || '';
    for (const node of $$('[data-from-label]')) node.textContent = cfg.fromLabel || '';
    const guarantee = Boolean(cfg.guarantee?.show);
    for (const node of $$('[data-guarantee]')) node.hidden = !guarantee;

    // Today: one card, the desktop app's one plan (see onePlan below). With more plans, or a "web" block in the
    // config, it draws two equal cards: the desktop app (priced per month, by users) and the web app (priced
    // per site). Each plan is then one row: name, who/size, price. One "Coming soon" tag and one button per card.
    // Checkout: every row keeps its hidden buy links (data-checkout); enableCheckout() shows them and hides
    // the card's [data-soon-desktop] tag once the Cloud sells that plan. The card's own button always links
    // to the download page (download.html); once checkout is on it turns into a secondary button.
    const webSoon = Boolean(cfg.web?.soon);
    const card = (kind, title, meta, soonAttr, rows, notes, foot) => h('article', { class: `pz__card pz__card--${kind}` },
      h('header', { class: 'pz__head' }, h('h3', { text: title }), soonAttr ? h('span', { class: 'ex mono', text: 'Coming soon', ...soonAttr }) : null),
      h('p', { class: 'pz__meta mono', text: meta || '' }),
      h('ul', { class: 'pz__rows' }, rows),
      ...notes.filter(Boolean).map((text) => h('p', { class: 'pz__note', text })),
      h('div', { class: 'pz__foot' }, foot));

    const per = (plan) => (plan.per === 'a month' ? '/month' : (plan.per || ''));
    const buy = (plan) => h('div', { class: 'pz__buy', 'data-buy': true },
      plan.checkout ? h('a', { class: 'btn btn--primary', href: '#pricing', hidden: true, 'data-checkout': plan.checkout, 'data-buy-label': plan.buyLabel || null, text: plan.buyLabel || 'Subscribe' }) : null,
      plan.yearly?.checkout ? h('a', { class: 'pcard__alt', href: '#pricing', hidden: true, 'data-checkout': plan.yearly.checkout, text: plan.yearly.label || 'Pay yearly' }) : null);
    const download = () => h('a', { class: 'btn btn--primary pz__btn', href: 'download.html', 'data-download-desk': true, text: 'Download the app' });
    const deskPlans = cfg.desktop?.plans || [];
    // One plan and no web card (the client's decision, 2026-12-08): one wide card, the price and the button on
    // the left, what the plan includes on the right (one column on phones).
    const onePlan = deskPlans.length === 1 && !cfg.web;
    const check = () => {
      const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
      svg.setAttribute('viewBox', '0 0 16 16'); svg.setAttribute('aria-hidden', 'true');
      svg.innerHTML = '<path d="M3.5 8.5l3 3 6-7" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/>';
      return svg;
    };

    const desk = cfg.desktop && (onePlan
      ? h('article', { class: 'pz__card pz__card--desk pz__card--one' },
        h('header', { class: 'pz__head' }, h('h3', { text: cfg.desktop.title }), h('span', { class: 'ex mono', 'data-soon-desktop': true, text: 'Card checkout soon' })),
        h('p', { class: 'pz__meta mono', text: cfg.desktop.meta || '' }),
        h('div', { class: 'pz__one' },
          h('div', { class: 'pz__main' },
            h('p', { class: 'pz__plan', text: deskPlans[0].name }),
            h('p', { class: 'pz__big' }, h('strong', { text: deskPlans[0].price }), h('small', { text: per(deskPlans[0]) })),
            buy(deskPlans[0]),
            download()),
          h('ul', { class: 'pz__incl', 'aria-label': `${deskPlans[0].name} includes` },
            (cfg.desktop.includes || []).map((text) => h('li', {}, check(), h('span', { text })))),
          cfg.desktop.note ? h('p', { class: 'pz__note', text: cfg.desktop.note }) : null))
      : card('desk', cfg.desktop.title, cfg.desktop.meta, { 'data-soon-desktop': true, text: 'Card checkout soon' },
        deskPlans.map((plan) => h('li', { class: 'pz__row' },
          h('span', { class: 'pz__name', text: plan.name }),
          h('span', { class: 'pz__who', text: plan.seatsLabel || '' }),
          h('span', { class: 'pz__price' }, h('strong', { text: plan.price }), h('small', { text: per(plan) })),
          buy(plan))),
        [cfg.desktop.note],
        download()));

    const web = cfg.web && card('web', cfg.web.title, cfg.web.meta, webSoon ? {} : null,
      (cfg.web.plans || []).map((plan) => h('li', { class: 'pz__row' },
        h('span', { class: 'pz__name', text: plan.name }),
        h('span', { class: 'pz__who', text: plan.size || '' }),
        plan.price
          ? h('span', { class: 'pz__price' }, h('strong', { text: plan.price }), h('small', { text: plan.per || '' }))
          : h('span', { class: 'pz__price pz__price--soon mono', text: 'price soon' }))),
      [guarantee ? cfg.guarantee.text : null, cfg.web.note],
      webSoon
        ? h('span', { class: 'btn btn--soon pz__btn', 'aria-disabled': 'true', text: 'Coming soon' })
        : [cfg.web.buttonNote ? h('p', { class: 'pz__cta-note', text: cfg.web.buttonNote }) : null,
          h('a', { class: 'btn btn--primary pz__btn', href: '#pricing', 'data-app': 'signup', 'data-cta': true, text: cfg.web.button || 'Start a build' })]);

    box.classList.add('pz');
    box.classList.toggle('pz--one', onePlan);
    box.replaceChildren(...[desk, web].filter(Boolean));
    linkApp(box);
    renderSeats(cfg.desktop?.plans || []);
  }

  // Agencies section: pick a desktop plan and see its users (from the same config).
  function renderSeats(plans) {
    const host = $('[data-seats]');
    if (!host || !plans.length) return;
    const grid = h('div', { class: 'seats__grid', 'aria-hidden': 'true' });
    const count = h('p', { class: 'seats__count', 'aria-live': 'polite' });
    const show = (plan, animate) => {
      const n = Math.max(1, Math.min(24, Number(plan.seats) || 1));
      const before = grid.children.length;
      grid.replaceChildren(...Array.from({ length: n }, (_, i) => h('span', { class: `pc${animate && i >= before ? ' is-new' : ''}`, style: `--i:${Math.max(0, i - before)}` })));
      count.textContent = `${plan.name}: ${plan.seatsLabel || (n === 1 ? '1 user' : `${n} users`)} on one account`;
    };
    const pick = h('div', { class: 'seats__pick', role: 'radiogroup', 'aria-label': 'Desktop plan' }, plans.map((plan, i) => {
      const input = h('input', { type: 'radio', name: 'seats', value: String(i), checked: i === Math.min(1, plans.length - 1) });
      input.addEventListener('change', () => show(plan, true));
      return h('label', {}, input, h('span', { text: plan.name }));
    }));
    host.replaceChildren(pick, grid, count);
    show(plans[Math.min(1, plans.length - 1)], false);
  }

  // ---------- Card checkout (Stripe, through the Cloud) ----------
  // The Cloud says which catalog keys are on sale; each element with that data-checkout key becomes a
  // link to GET /v1/billing/checkout/<key>, which opens Stripe Checkout. No answer (Cloud down, billing
  // not set up) = the page stays as written ("Coming soon"; web prices open the app).
  // Stripe test mode (the payment pilot, D4): the buttons stay "Coming soon" for everyone, except a
  // pilot who opens the page with ?pilot=1 (remembered for this tab, so #pricing links keep working).
  const PILOT_KEY = 'manasites-pilot';
  function pilotOpen() {
    try {
      if (new URLSearchParams(location.search).get('pilot') === '1') sessionStorage.setItem(PILOT_KEY, '1');
      return sessionStorage.getItem(PILOT_KEY) === '1';
    } catch { return new URLSearchParams(location.search).get('pilot') === '1'; }
  }

  async function enableCheckout() {
    const buttons = $$('[data-checkout]');
    if (!buttons.length || !apiUrl) return;
    let catalog;
    try {
      const response = await fetch(`${apiUrl}/v1/billing/catalog`, { headers: { Accept: 'application/json' } });
      if (!response.ok) return;
      catalog = await response.json();
    } catch { return; }
    if (catalog && catalog.testMode && !pilotOpen()) return;
    const items = (catalog && catalog.enabled && catalog.items) || {};
    let desktop = false;
    let any = false;
    for (const link of buttons) {
      const item = items[link.dataset.checkout];
      if (!item) continue;
      any = true;
      if (item.kind !== 'credits') desktop = true;
      link.href = `${apiUrl}/v1/billing/checkout/${encodeURIComponent(link.dataset.checkout)}`;
      if (link.dataset.buyLabel) link.textContent = link.dataset.buyLabel;
      link.hidden = false;
      link.closest('[data-buy]')?.querySelector('[data-soon]')?.setAttribute('hidden', '');
    }
    if (desktop) {
      for (const tag of $$('[data-soon-desktop]')) tag.hidden = true;
      for (const link of $$('[data-download-desk]')) link.className = 'btn btn--line pz__btn'; // buying comes first now
    }
    if (any) {
      for (const node of $$('[data-soon-checkout]')) node.hidden = true;
      for (const node of $$('[data-checkout-note]')) {
        node.hidden = false;
        // Pilots only (see pilotOpen): say plainly that no real money is taken, and which card to use.
        if (catalog.testMode) node.textContent = 'Test mode: no real money is taken. Pay with the test card 4242 4242 4242 4242, any future date and any CVC.';
      }
    }
  }

  renderPricing(pricing);
  linkApp();
  enableCheckout();

  // ---------- Menu (phone and tablet): toggle; close on a link, outside tap, Escape or scroll ----------
  const nav = $('[data-nav]') || $('.nav');
  const toggle = $('.nav__toggle');
  const menu = $('#menu');
  const setOpen = (open) => { nav?.classList.toggle('is-open', open); toggle?.setAttribute('aria-expanded', String(open)); };
  toggle?.addEventListener('click', () => setOpen(!nav.classList.contains('is-open')));
  menu?.addEventListener('click', (event) => { if (event.target.closest('a')) setOpen(false); });
  document.addEventListener('click', (event) => { if (nav?.classList.contains('is-open') && !nav.contains(event.target)) setOpen(false); });
  document.addEventListener('keydown', (event) => { if (event.key === 'Escape' && nav?.classList.contains('is-open')) { setOpen(false); toggle?.focus(); } });
  let lastY = scrollY;
  const onScroll = () => {
    nav?.classList.toggle('is-scrolled', scrollY > 8);
    if (nav?.classList.contains('is-open') && Math.abs(scrollY - lastY) > 40) setOpen(false);
    lastY = scrollY;
  };
  addEventListener('scroll', onScroll, { passive: true });
  onScroll();

  if ('IntersectionObserver' in window) {
    // Phone dock: "Start a build" once the hero buttons scroll away; hidden again over Pricing and the
    // closing band, which have their own buttons. inert while hidden.
    const dock = $('[data-dock]');
    const hero = $('#hero-actions');
    const hideOver = [$('#pricing'), $('[data-final]'), $('[data-story]')].filter(Boolean); // site-next: also hidden over the dark scroll story
    if (dock && hero) {
      dock.hidden = false;
      dock.inert = true;
      const seen = new Map();
      const update = () => {
        const show = seen.get(hero) === false && !hideOver.some((node) => seen.get(node));
        dock.classList.toggle('is-on', show);
        dock.inert = !show;
      };
      const watch = new IntersectionObserver((entries) => { for (const entry of entries) seen.set(entry.target, entry.isIntersecting); update(); });
      for (const node of [hero, ...hideOver]) watch.observe(node);
    }

    // Header: mark the section being read.
    const links = $$('.nav__links > a[href^="#"]');
    const spy = new IntersectionObserver((entries) => {
      for (const entry of entries) {
        if (!entry.isIntersecting) continue;
        for (const link of links) link.setAttribute('aria-current', String(link.getAttribute('href') === `#${entry.target.id}`));
      }
    }, { rootMargin: '-45% 0px -50% 0px' });
    for (const link of links) { const section = $(link.getAttribute('href')); if (section) spy.observe(section); }
  }

  // ---------- 05 Compare widget: Side by side / Overlay (slider) / Differences, rounds 1-3 (example data) ----------
  const compare = $('[data-compare]');
  if (compare) {
    // Example rounds: [match, sections present, text match, buttons and links]. Match = 50/30/20 weighted mix.
    const ROUNDS = { 1: [85, 90, 80, 80], 2: [91, 100, 90, 70], 3: [94, 100, 90, 85] };
    const stage = $('[data-stage]', compare);
    const range = $('[data-slider-input]', compare);
    const scoreRuler = $('[data-score-ruler]', compare);
    const scoreOut = $('[data-score]', compare);
    const stateOut = $('[data-score-state]', compare);
    const live = $('[data-compare-live]', compare);
    const ghosts = $('.ruler__ghosts', compare);
    let mode = compare.dataset.mode || 'side';
    let round = Number(compare.dataset.round || 3);
    let pos = 50;
    let swept = false;
    let sweep = 0;

    const setPos = (value) => {
      pos = Math.max(0, Math.min(100, value));
      compare.style.setProperty('--pos', pos.toFixed(2));
      if (range) { range.value = String(Math.round(pos)); range.setAttribute('aria-valuetext', `${Math.round(100 - pos)}% draft shown, ${Math.round(pos)}% original`); }
    };
    const stopSweep = () => { if (sweep) cancelAnimationFrame(sweep); sweep = 0; };
    // First visit to Overlay: the handle sweeps 50 -> 22 -> 78 -> 50 once, so people see what it does.
    const playSweep = () => {
      if (swept || !motionOn()) return;
      swept = true;
      const keys = [50, 22, 78, 50];
      const t0 = performance.now();
      const step = (now) => {
        const p = Math.min(1, (now - t0) / 1600) * 3;
        const i = Math.min(2, Math.floor(p));
        const local = p - i;
        const eased = local < .5 ? 2 * local * local : 1 - (-2 * local + 2) ** 2 / 2;
        setPos(keys[i] + (keys[i + 1] - keys[i]) * eased);
        sweep = p < 3 ? requestAnimationFrame(step) : 0;
      };
      sweep = requestAnimationFrame(step);
    };

    const setMode = (next, focus = false) => {
      mode = next;
      compare.dataset.mode = next;
      for (const button of $$('[data-mode-btn]', compare)) {
        const on = button.dataset.modeBtn === next;
        button.setAttribute('aria-checked', String(on));
        button.tabIndex = on ? 0 : -1;
        if (on && focus) button.focus();
      }
      if (range) range.hidden = next !== 'overlay';
      if (next === 'overlay') playSweep(); else stopSweep();
    };

    const setRound = (next, { animate = motionOn(), focus = false, announce = true } = {}) => {
      const previous = round;
      round = next;
      compare.dataset.round = String(next);
      for (const button of $$('[data-round-btn]', compare)) {
        const on = Number(button.dataset.roundBtn) === next;
        button.setAttribute('aria-checked', String(on));
        button.tabIndex = on ? 0 : -1;
        if (on && focus) button.focus();
      }
      for (const patch of $$('.patch', compare)) patch.classList.toggle('is-fixed', Number(patch.dataset.fixedIn) <= next);
      let open = 0;
      for (const box of $$('.dbox', compare)) box.classList.toggle('is-open', Number(box.dataset.fixedIn) > next);
      for (const item of $$('[data-diffs] li', compare)) {
        const fixedIn = Number(item.dataset.fixedIn);
        const fixed = fixedIn <= next;
        if (!fixed) open += 1;
        item.classList.toggle('is-fixed', fixed);
        const status = $('[data-status]', item);
        if (status) status.textContent = fixed ? 'Fixed' : 'Open';
      }
      const openOut = $('[data-open-count]', compare);
      if (openOut) openOut.textContent = `(${open} open)`;
      const [score, sections, text, interactions] = ROUNDS[next];
      const reached = score >= Number(scoreRuler?.dataset.target || 92);
      if (stateOut) { stateOut.textContent = reached ? 'Target reached' : 'Under the 92% target'; stateOut.classList.toggle('is-under', !reached); }
      // A ghost tick stays where the reading was in the round before.
      if (ghosts && animate && previous !== next) {
        const old = ROUNDS[previous][0];
        if (!$(`i[data-at="${old}"]`, ghosts)) ghosts.append(h('i', { 'data-at': String(old), style: `--at:${old}` }));
      }
      setRuler(scoreRuler, score, { readout: scoreOut, duration: 600, animate });
      $$('.sub', compare).forEach((sub, i) => {
        const value = [sections, text, interactions][i];
        sub.style.setProperty('--v', String(value));
        const out = $('[data-sub-val]', sub);
        if (out) out.textContent = String(value);
      });
      if (announce && live) live.textContent = `Example, round ${next}: match ${score}%, ${reached ? 'target reached' : 'under the 92% target'}. ${open} difference${open === 1 ? '' : 's'} open.`;
    };

    // Radio groups: click, and arrow keys move between options (roving tabindex).
    const radios = (selector, read, apply) => {
      const buttons = $$(selector, compare);
      buttons.forEach((button, i) => {
        button.tabIndex = button.getAttribute('aria-checked') === 'true' ? 0 : -1;
        button.addEventListener('click', () => apply(read(button), false));
        button.addEventListener('keydown', (event) => {
          const move = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[event.key];
          if (!move) return;
          event.preventDefault();
          apply(read(buttons[(i + move + buttons.length) % buttons.length]), true);
        });
      });
    };
    radios('[data-mode-btn]', (b) => b.dataset.modeBtn, (value, focus) => setMode(value, focus));
    radios('[data-round-btn]', (b) => Number(b.dataset.roundBtn), (value, focus) => setRound(value, { focus }));

    // Slider: drag anywhere on the picture (pointer capture), or use the arrow keys on the range input.
    let dragging = false;
    const fromPointer = (event) => { const box = stage.getBoundingClientRect(); setPos(((event.clientX - box.left) / box.width) * 100); };
    stage?.addEventListener('pointerdown', (event) => {
      if (mode !== 'overlay' || event.button > 0) return;
      event.preventDefault(); // no native image drag or text selection
      stopSweep();
      dragging = true;
      stage.setPointerCapture?.(event.pointerId);
      fromPointer(event);
    });
    stage?.addEventListener('pointermove', (event) => { if (dragging) fromPointer(event); });
    const endDrag = () => { dragging = false; };
    stage?.addEventListener('pointerup', endDrag);
    stage?.addEventListener('pointercancel', endDrag);
    range?.addEventListener('input', () => { stopSweep(); setPos(Number(range.value)); });
    range?.addEventListener('focus', () => compare.classList.add('is-focus'));
    range?.addEventListener('blur', () => compare.classList.remove('is-focus'));

    // Point at a difference in the list: its box on the picture lights up (and the other way round).
    for (const item of $$('[data-diffs] li', compare)) {
      const box = $(`.dbox[data-issue="${item.dataset.issue}"]`, compare);
      const on = (value) => { item.classList.toggle('is-hot', value); box?.classList.toggle('is-hot', value); };
      item.addEventListener('pointerenter', () => on(true));
      item.addEventListener('pointerleave', () => on(false));
    }

    setPos(50);
    setMode(mode);
    setRound(round, { animate: false, announce: false });
  }

  // ---------- 07 Publish demo: the draft and the live theme swap places (FLIP), and back ----------
  const lib = $('[data-publish]');
  if (lib) {
    const list = $('[data-lib-rows]', lib);
    const current = $('[data-lib-row="current"]', lib);
    const draft = $('[data-lib-row="draft"]', lib);
    const button = $('[data-publish-btn]', lib);
    const sees = $('[data-lib-sees]', lib);
    const live = $('[data-publish-live]', lib);
    let published = false;
    const setTag = (row, text, tone) => { const tag = $('[data-lib-tag]', row); tag.textContent = text; tag.className = `tag tag--${tone}`; };
    const setSub = (row, text) => { $('[data-lib-sub]', row).textContent = text; };
    button?.addEventListener('click', () => {
      published = !published;
      const rows = [current, draft];
      const before = new Map(rows.map((row) => [row, row.getBoundingClientRect().top]));
      list.prepend(published ? draft : current);
      setTag(draft, published ? 'Live' : 'Draft', published ? 'live' : 'draft');
      setTag(current, published ? 'In library' : 'Live', published ? 'plain' : 'live');
      setSub(draft, published ? 'What customers see now' : 'Draft from Manasites');
      setSub(current, published ? 'Kept in your theme library' : 'What customers see now');
      draft.classList.toggle('is-live', published);
      sees.textContent = published ? 'Aurelune' : 'Current theme';
      button.textContent = published ? 'Show the draft again' : 'Publish (example)';
      live.textContent = published ? 'Example: the draft is now the live theme.' : 'Example: the current theme is live again, and the draft waits in the library.';
      if (!motionOn()) return;
      for (const row of rows) {
        const dy = before.get(row) - row.getBoundingClientRect().top;
        if (dy) row.animate([{ transform: `translateY(${dy}px)` }, { transform: 'none' }], { duration: published ? 520 : 400, easing: 'cubic-bezier(.65,0,.35,1)' });
      }
    });
  }

  // ---------- 06 Edit demo: type a heading, switch the button ----------
  const edit = $('[data-editdemo]');
  if (edit) {
    const input = $('[data-edit-heading]', edit);
    const out = $('[data-edit-out]', edit);
    const toggleBtn = $('[data-edit-button]', edit);
    const btn = $('[data-edit-btn]', edit);
    input?.addEventListener('input', () => { out.textContent = input.value.trim() || 'Your heading'; });
    toggleBtn?.addEventListener('change', () => btn.classList.toggle('is-off', !toggleBtn.checked));
  }
// ---------- In-page links: an eased glide to the section (instant with reduced motion) ----------
  // Native smooth scrolling is slow and fixed over long pages; this one takes 0.45–1.1 s by distance.
  // A wheel, touch or key during the glide hands control back to the reader.
  const easeInOut = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
  let glide = 0;
  document.addEventListener('click', (event) => {
    if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    const link = event.target.closest?.('a[href^="#"]');
    if (!link) return;
    const id = decodeURIComponent(link.getAttribute('href').slice(1));
    const target = id && id !== 'top' ? document.getElementById(id) : null;
    if (id && id !== 'top' && !target) return;
    event.preventDefault();
    const pad = parseFloat(getComputedStyle(document.documentElement).scrollPaddingTop) || 0;
    const goal = target ? Math.max(0, target.getBoundingClientRect().top + scrollY - pad) : 0;
    // keep the address clean (no #section); a hash that came in with the page is dropped too
    if (location.hash) history.replaceState(null, '', location.pathname + location.search);
    const land = () => { if (!target) return; if (!target.hasAttribute('tabindex')) target.setAttribute('tabindex', '-1'); target.focus({ preventScroll: true }); };
    if (!document.documentElement.classList.contains('motion')) { scrollTo(0, goal); land(); return; }
    const from = scrollY, distance = goal - from, run = ++glide, start = performance.now();
    const duration = Math.min(1100, 450 + Math.abs(distance) * 0.12);
    const step = (now) => {
      if (run !== glide) return;
      const p = Math.min(1, (now - start) / duration);
      scrollTo(0, from + distance * easeInOut(p));
      if (p < 1) requestAnimationFrame(step); else land();
    };
    requestAnimationFrame(step);
  });
  for (const type of ['wheel', 'touchstart', 'keydown']) addEventListener(type, () => { glide++; }, { passive: true });
})();
