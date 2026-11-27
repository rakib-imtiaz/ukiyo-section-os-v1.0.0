// "How it works" story scene (three.js). The hero shows the whole mechanism; this scene zooms in.
// One progress value p (0..1), driven by the scroll, decides where everything is:
//   0.00-0.25  01 Measure  the whole site: Home and its pages fan out like a site map, each page
//                          captured at desktop (1440) and phone (375) size.
//   0.25-0.50  02 Section  one section X-rayed: the product cards come forward, the 3 cards lift off
//                          as blocks. (The settings panel next to it is HTML, story-layers.js.)
//   0.50-1.00  03 Rebuild and 04 Match are HTML layers (story-layers.js); this scene keeps only the
//                          floor, so the stage stays one place.
// Home is the real Golden Crumb picture. About, Shop and Contact are simple pages drawn here in the same
// bakery style (demo content only).
import * as THREE from 'three';
import {
  MechanismScene, canvas, roundRect, texFrom, roundedShape, unitUV, bar, brackets, verticalGlowTex,
  studioEnv, fontsReady, clamp01, win, ease, snap, smooth, lerp, COL,
} from './scene3d.js?v=dev'; // same tag as next.js's import, so both get one module (deploy-app.sh writes the tag)

// ---------- Demo site ----------
const B = { brown: '#3B2A1A', dark: '#3C2A19', cream: '#FCF6EF', tan: '#E9C99A', grey: '#7A6A58', rule: '#E6D8C4', serif: 'Georgia, "Times New Roman", serif', sans: '"Inter", "Inter Fallback", system-ui, sans-serif' };
const PAGES = [
  { key: 'home', route: '/', h: 1180 },
  { key: 'about', route: '/about', h: 1100 },
  { key: 'shop', route: '/shop', h: 1300 },
  { key: 'contact', route: '/contact', h: 980 },
];
const HOME_W = 2.4, CHILD_W = 1.8, PT = 0.04; // page widths (units) and slab thickness
const PX = HOME_W / 1200; // one demo-page pixel on Home, in units
const HOME_POS = new THREE.Vector3(0, 1.25, 0.2);
const CHILD_TOP = -0.45; // children hang from here
const CHILD_X = [-2.45, 0, 2.45];
const BUS_Y = -0.17;
const PHONE_RATIO = 375 / 1440; // a phone capture is this wide compared with the desktop capture

// Product cards section on Home (demo picture pixels) and its 3 cards
const SEC = { top: 522.6, h: 310.3 };
const CARDS = [
  { x: 90, name: 'Slow sourdough' }, { x: 438, name: 'Butter croissants' }, { x: 786, name: 'Seasonal tarts' },
].map((c) => ({ ...c, y: 594, w: 323, hh: 168 }));
const SEC_FWD = new THREE.Vector3(0, 0.45, 1.3); // where the section comes forward to
const SEC_SCALE = 1.3;

// ---------- Camera keys: target, direction from target, subject radius. shift moves the subject on
// screen (desktop: left, to make room for the settings panel; phone: up). ----------
const KEYS = [
  { p: 0.0, t: [0, 1.25, 0.2], d: [0.16, 0.05, 1], r: 1.7 },
  { p: 0.17, t: [0.15, 0.05, 0], d: [0.24, 0.17, 1], r: 3.25 },
  { p: 0.25, t: [0.15, 0.05, 0], d: [0.32, 0.2, 1], r: 3.25 },
  { p: 0.33, t: [0, 0.45, 1.3], d: [0.1, 0.06, 1], r: 2.05, shift: 1 },
  { p: 0.43, t: [0, 0.45, 1.3], d: [0.58, 0.34, 1], r: 2.25, shift: 1 },
  { p: 0.5, t: [0, 0.45, 1.3], d: [0.66, 0.4, 1], r: 2.5, shift: 1 },
  { p: 0.58, t: [0.5, -0.6, -0.5], d: [0.3, 0.3, 1], r: 4.6 },
  { p: 1.0, t: [0.5, -0.6, -0.5], d: [0.2, 0.26, 1], r: 4.6 },
];

// ---------- Drawing the bakery pages (canvas, demo content) ----------
function gradient(g, x, y, w, h) {
  const gr = g.createLinearGradient(x, y, x + w, y + h);
  gr.addColorStop(0, '#F4E3C6'); gr.addColorStop(1, '#E8C797');
  g.fillStyle = gr; g.fillRect(x, y, w, h);
}
function text(g, s, x, y, font, color, align = 'center') {
  g.font = font; g.fillStyle = color; g.textAlign = align; g.textBaseline = 'middle'; g.fillText(s, x, y);
}
function pill(g, x, y, w, h, fill, label, color, size) {
  roundRect(g, x, y, w, h, h / 2); g.fillStyle = fill; g.fill();
  text(g, label, x + w / 2, y + h / 2 + 1, `600 ${size}px ${B.sans}`, color);
}
function card(g, x, y, w, h) {
  g.save(); g.shadowColor = 'rgba(60,42,25,0.13)'; g.shadowBlur = 26; g.shadowOffsetY = 8;
  roundRect(g, x, y, w, h, 14); g.fillStyle = '#FFFFFF'; g.fill(); g.restore();
}
function photo(g, x, y, w, h, r = 14) {
  g.save(); roundRect(g, x, y, w, h, r); g.clip();
  const gr = g.createLinearGradient(x, y, x + w, y + h); gr.addColorStop(0, '#E2B57A'); gr.addColorStop(1, '#A8743F');
  g.fillStyle = gr; g.fillRect(x, y, w, h);
  const rg = g.createRadialGradient(x + w * 0.35, y + h * 0.3, 0, x + w * 0.35, y + h * 0.3, w * 0.7);
  rg.addColorStop(0, 'rgba(255,240,210,0.55)'); rg.addColorStop(1, 'rgba(255,240,210,0)');
  g.fillStyle = rg; g.fillRect(x, y, w, h); g.restore();
}
function siteHeader(g, w, phone) {
  const h = phone ? 56 : 69;
  g.fillStyle = '#FFFFFF'; g.fillRect(0, 0, w, h);
  text(g, 'Golden Crumb', phone ? 18 : 40, h / 2, `700 ${phone ? 17 : 22}px ${B.serif}`, B.brown, 'left');
  if (phone) {
    g.fillStyle = B.brown; for (let i = 0; i < 3; i++) g.fillRect(w - 38, h / 2 - 7 + i * 7, 20, 2.2);
  } else {
    let x = w - 40;
    for (const s of ['Order', 'About', 'Home']) { g.font = `400 17px ${B.serif}`; text(g, s, x, h / 2, g.font, B.brown, 'right'); x -= g.measureText(s).width + 22; }
  }
  g.fillStyle = 'rgba(60,42,25,0.08)'; g.fillRect(0, h - 1, w, 1);
  return h;
}
function siteFooter(g, y, w, h) {
  g.fillStyle = B.cream; g.fillRect(0, y, w, h);
  text(g, 'Golden Crumb Bakery · Open daily from 7am', w / 2, y + h / 2, `400 13px ${B.serif}`, '#8A7A68');
}
function ctaBand(g, y, w, h, phone) {
  g.fillStyle = B.dark; g.fillRect(0, y, w, h);
  text(g, 'Fresh at 7am, every day', w / 2, y + h * 0.4, `700 ${phone ? 21 : 26}px ${B.serif}`, '#FFF8EE');
  pill(g, w / 2 - 52, y + h * 0.58, 104, phone ? 44 : 52, B.tan, 'Visit us', B.brown, phone ? 15 : 16);
}

function drawPage(key, phone) {
  const W = phone ? 375 : 1200;
  const H = phone ? 812 : PAGES.find((p) => p.key === key).h;
  const scale = phone ? 0.8 : 0.6;
  const { c, g } = canvas(Math.round(W * scale), Math.round(H * scale));
  g.scale(scale, scale);
  g.fillStyle = B.cream; g.fillRect(0, 0, W, H);
  const top = siteHeader(g, W, phone);
  if (phone) {
    if (key === 'home') {
      gradient(g, 0, top, W, 420);
      text(g, 'Bread worth', W / 2, 190, `700 34px ${B.serif}`, B.brown); text(g, 'getting up for', W / 2, 232, `700 34px ${B.serif}`, B.brown);
      ['Sourdough, croissants and seasonal', 'tarts, baked every morning in', 'small batches.'].forEach((s, i) => text(g, s, W / 2, 288 + i * 24, `400 15px ${B.serif}`, B.brown));
      pill(g, W / 2 - 82, 388, 164, 46, B.dark, 'Order for pickup', '#FFF8EE', 15);
      card(g, 20, 506, W - 40, 150); text(g, 'Slow sourdough', 42, 546, `700 19px ${B.serif}`, B.brown, 'left');
      text(g, '36-hour fermentation, stone-milled flour.', 42, 584, `400 14px ${B.serif}`, B.brown, 'left');
      card(g, 20, 676, W - 40, 150); text(g, 'Butter croissants', 42, 716, `700 19px ${B.serif}`, B.brown, 'left');
    } else if (key === 'about') {
      gradient(g, 0, top, W, 230);
      text(g, 'Our bakery', W / 2, 150, `700 34px ${B.serif}`, B.brown);
      text(g, 'Sourdough, croissants and tarts,', W / 2, 200, `400 15px ${B.serif}`, B.brown); text(g, 'made by hand.', W / 2, 224, `400 15px ${B.serif}`, B.brown);
      photo(g, 20, 310, W - 40, 230);
      text(g, 'Baked by hand', 20, 580, `700 22px ${B.serif}`, B.brown, 'left');
      ['Every loaf rests for 36 hours.', 'We mill our flour on stone.', 'Open daily from 7am.'].forEach((s, i) => text(g, s, 20, 620 + i * 26, `400 15px ${B.serif}`, B.brown, 'left'));
    } else if (key === 'shop') {
      text(g, 'Shop', W / 2, 120, `700 34px ${B.serif}`, B.brown); text(g, 'Order for pickup', W / 2, 160, `400 15px ${B.serif}`, B.grey);
      for (const [y, name] of [[196, 'Sourdough loaf'], [520, 'Butter croissant']]) {
        card(g, 20, y, W - 40, 300); photo(g, 32, y + 12, W - 64, 190, 10);
        text(g, name, 40, y + 236, `700 19px ${B.serif}`, B.brown, 'left'); pill(g, W - 120, y + 216, 80, 40, B.dark, 'Order', '#FFF8EE', 14);
      }
    } else {
      gradient(g, 0, top, W, 230);
      text(g, 'Visit us', W / 2, 150, `700 34px ${B.serif}`, B.brown); text(g, 'Open daily from 7am', W / 2, 198, `400 15px ${B.serif}`, B.brown);
      text(g, 'Hours', 20, 340, `700 20px ${B.serif}`, B.brown, 'left');
      text(g, 'Monday to Sunday, 7am to 3pm', 20, 372, `400 15px ${B.serif}`, B.brown, 'left');
      card(g, 20, 420, W - 40, 420);
      ['Name', 'Email', 'Message'].forEach((s, i) => { text(g, s, 40, 458 + i * 92, `400 14px ${B.sans}`, B.grey, 'left'); roundRect(g, 40, 474 + i * 92, W - 80, 48, 8); g.strokeStyle = B.rule; g.lineWidth = 2; g.stroke(); });
    }
    return c;
  }
  if (key === 'about') {
    gradient(g, 0, top, W, 320);
    text(g, 'Our bakery', W / 2, 205, `700 52px ${B.serif}`, B.brown);
    text(g, 'Sourdough, croissants and tarts, made by hand every morning.', W / 2, 268, `400 19px ${B.serif}`, B.brown);
    photo(g, 90, 459, 470, 290);
    text(g, 'Baked by hand', 620, 500, `700 32px ${B.serif}`, B.brown, 'left');
    ['Every loaf rests for 36 hours.', 'We mill our flour on stone.', 'Our tarts follow what the farm sends us.', 'Open daily from 7am.'].forEach((s, i) => text(g, s, 620, 556 + i * 34, `400 19px ${B.serif}`, B.brown, 'left'));
    ctaBand(g, 819, W, 214, false); siteFooter(g, 1033, W, 67);
  } else if (key === 'shop') {
    text(g, 'Shop', W / 2, 160, `700 52px ${B.serif}`, B.brown); text(g, 'Order for pickup', W / 2, 218, `400 19px ${B.serif}`, B.grey);
    const names = ['Sourdough loaf', 'Butter croissant', 'Seasonal tart', 'Rye bread', 'Cinnamon roll', 'Baguette'];
    names.forEach((name, i) => {
      const x = 90 + (i % 3) * 349, y = 290 + Math.floor(i / 3) * 440;
      card(g, x, y, 322, 410); photo(g, x + 14, y + 14, 294, 230, 10);
      text(g, name, x + 24, y + 290, `700 22px ${B.serif}`, B.brown, 'left');
      pill(g, x + 24, y + 330, 96, 44, B.dark, 'Order', '#FFF8EE', 15);
    });
    siteFooter(g, 1203, W, 97);
  } else if (key === 'contact') {
    gradient(g, 0, top, W, 280);
    text(g, 'Visit us', W / 2, 190, `700 52px ${B.serif}`, B.brown); text(g, 'Open daily from 7am', W / 2, 250, `400 19px ${B.serif}`, B.brown);
    text(g, 'Hours', 90, 430, `700 28px ${B.serif}`, B.brown, 'left');
    ['Monday to Sunday', '7am to 3pm'].forEach((s, i) => text(g, s, 90, 476 + i * 32, `400 19px ${B.serif}`, B.brown, 'left'));
    text(g, 'Order for pickup', 90, 580, `700 28px ${B.serif}`, B.brown, 'left');
    text(g, 'Call us or send a message.', 90, 626, `400 19px ${B.serif}`, B.brown, 'left');
    card(g, 600, 390, 510, 470);
    ['Name', 'Email', 'Message'].forEach((s, i) => { text(g, s, 636, 432 + i * 104, `400 15px ${B.sans}`, B.grey, 'left'); roundRect(g, 636, 450 + i * 104, 438, 52, 8); g.strokeStyle = B.rule; g.lineWidth = 2; g.stroke(); });
    pill(g, 636, 780, 120, 50, B.dark, 'Send', '#FFF8EE', 16);
    siteFooter(g, 913, W, 67);
  }
  return c;
}

// The product cards section with its 3 card slots empty (the cards are separate blocks on top).
function drawPlate() {
  const { c, g } = canvas(1200, 310);
  g.fillStyle = B.cream; g.fillRect(0, 0, 1200, 310);
  g.setLineDash([10, 8]); g.lineWidth = 2.5; g.strokeStyle = '#D4C2A6';
  CARDS.forEach((cd, i) => {
    roundRect(g, cd.x + 3, cd.y - SEC.top + 3, cd.w - 6, cd.hh - 6, 14); g.stroke();
    text(g, `BLOCK ${String(i + 1).padStart(2, '0')}`, cd.x + cd.w / 2, cd.y - SEC.top + cd.hh / 2, `500 18px "IBM Plex Mono", ui-monospace, monospace`, '#B9A588');
  });
  return c;
}

// ---------- Scene ----------
class StoryScene extends MechanismScene {
  async init() {
    const debug = /[?&]frame=/.test(location.search);
    const r = new THREE.WebGLRenderer({ canvas: this.canvas, antialias: true, alpha: true, powerPreference: 'high-performance', preserveDrawingBuffer: debug });
    this.renderer = r;
    r.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    r.outputColorSpace = THREE.SRGBColorSpace;
    r.toneMapping = THREE.NeutralToneMapping;
    r.toneMappingExposure = 1.04;
    r.shadowMap.enabled = true;
    r.shadowMap.type = THREE.VSMShadowMap;
    r.setClearColor(0x000000, 0);
    this.scene = new THREE.Scene();
    this.scene.environment = studioEnv(r);
    this.scene.environmentIntensity = 0.55;
    this.camera = new THREE.PerspectiveCamera(30, 1, 0.5, 90);
    const [tex] = await Promise.all([new THREE.TextureLoader().loadAsync(this.image), fontsReady()]);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = r.capabilities.getMaxAnisotropy();
    this.homeTex = tex;
    this.labels = [];
    this.buildLights();
    this.buildFloor();
    this.buildSite();
    this.buildSection();
    this.resize();
    this.apply(0);
    this.renderOnce();
    this.observe();
    return this;
  }

  // Materials that fade: always transparent; depth writing only while fully shown.
  mat(kind, opts) {
    const m = kind === 'basic' ? new THREE.MeshBasicMaterial({ toneMapped: false, transparent: true, ...opts }) : new THREE.MeshStandardMaterial({ transparent: true, roughness: 0.62, metalness: 0, ...opts });
    return m;
  }
  fade(list, o) {
    for (const m of list) { m.opacity = o * (m.userData.base ?? 1); m.depthWrite = o > 0.98; }
  }
  label(cls, html) {
    const el = document.createElement('div');
    el.className = `lbl ${cls}`; el.innerHTML = html; this.overlay.append(el);
    const l = { el, at: new THREE.Vector3(), o: 0 };
    this.labels.push(l);
    return l;
  }

  // A page: desktop capture (slab) + phone capture (a phone standing in front of its lower right corner).
  makePage(key, width, frontMaps) {
    const g = new THREE.Group();
    const info = PAGES.find((p) => p.key === key);
    const h = (width * info.h) / 1200;
    const mats = [];
    const edge = this.mat('std', { color: 0xece8de, roughness: 0.7 });
    const back = this.mat('std', { color: 0xd8d4ca, roughness: 0.8 });
    mats.push(edge, back);
    const slabs = [];
    // Home is built from 3 slabs (top, product cards section, bottom) so the section can leave later.
    for (const part of frontMaps) {
      const ph = (h * part.h) / 100;
      const geo = new THREE.BoxGeometry(width, ph, PT);
      const uv = geo.attributes.uv; const v0 = 1 - (part.top + part.h) / 100, v1 = 1 - part.top / 100;
      for (let k = 16; k < 20; k++) uv.setY(k, uv.getY(k) > 0.5 ? v1 : v0);
      const front = this.mat('std', { map: part.map, emissiveMap: part.map, emissive: 0xffffff, emissiveIntensity: 0.5 });
      mats.push(front);
      const m = new THREE.Mesh(geo, [edge, edge, edge, edge, front, back]);
      m.position.y = h / 2 - (h * (part.top + part.h / 2)) / 100;
      m.castShadow = true;
      g.add(m); slabs.push(m);
    }
    // phone: dark rounded body with the phone capture as its screen
    const pw = width * PHONE_RATIO * 1.12, phh = pw * (812 / 375) + pw * 0.1;
    const phone = new THREE.Group();
    const bodyMat = this.mat('std', { color: 0x15171e, roughness: 0.38, metalness: 0.35 });
    const body = new THREE.Mesh(new THREE.ExtrudeGeometry(roundedShape(pw, phh, pw * 0.16), { depth: 0.035, bevelEnabled: false, curveSegments: 6 }), bodyMat);
    body.castShadow = true;
    const sw = pw * 0.9, sh = sw * (812 / 375);
    const screenTex = texFrom(drawPage(key, true), this.renderer);
    const screenMat = this.mat('basic', { map: screenTex });
    const screen = new THREE.Mesh(unitUV(new THREE.ShapeGeometry(roundedShape(sw, sh, sw * 0.1), 6), sw, sh), screenMat);
    screen.position.z = 0.037;
    phone.add(body, screen);
    mats.push(bodyMat, screenMat);
    g.add(phone);
    // capture scan: a bright line passes over the desktop capture when the page is captured
    const scan = new THREE.Group();
    const line = bar(width + 0.16, 0.01, COL.line);
    const glow = new THREE.Mesh(new THREE.PlaneGeometry(width, 0.4), this.mat('basic', { map: verticalGlowTex(), blending: THREE.AdditiveBlending, depthWrite: false }));
    glow.position.y = 0.2;
    scan.add(glow, line); scan.position.z = PT / 2 + 0.01;
    g.add(scan);
    this.scene.add(g);
    return { g, key, route: info.route, w: width, h, mats, slabs, phone, pw, phh, scan, scanMats: [line.material, glow.material] };
  }

  buildSite() {
    const homeParts = [
      { top: 0, h: 44.29, map: this.homeTex },
      { top: 44.29, h: 26.3, map: this.homeTex, section: true },
      { top: 70.59, h: 29.41, map: this.homeTex },
    ];
    this.home = this.makePage('home', HOME_W, homeParts);
    this.home.g.position.copy(HOME_POS);
    // the section slab of Home is swapped for the X-ray section (plate + blocks) built in buildSection
    this.home.slabs[1].visible = false;
    this.children = PAGES.slice(1).map((pg, i) => {
      const tex = texFrom(drawPage(pg.key, false), this.renderer);
      const page = this.makePage(pg.key, CHILD_W, [{ top: 0, h: 100, map: tex }]);
      page.target = new THREE.Vector3(CHILD_X[i], CHILD_TOP - page.h / 2, -0.35);
      return page;
    });
    this.pages = [this.home, ...this.children];

    // site map lines: Home -> down -> bus -> down to each page
    const lineMat = () => this.mat('basic', { color: COL.line });
    const seg = () => new THREE.Mesh(new THREE.BoxGeometry(0.014, 1, 0.014), lineMat());
    this.trunk = seg(); this.bus = seg(); this.bus.rotation.z = Math.PI / 2;
    this.drops = this.children.map(() => seg());
    this.dots = this.children.map(() => new THREE.Mesh(new THREE.CircleGeometry(0.035, 16), lineMat()));
    this.lineParts = [this.trunk, this.bus, ...this.drops, ...this.dots];
    this.lineParts.forEach((m) => { m.renderOrder = 3; this.scene.add(m); });

    // labels: one route chip per page, and the page count
    this.pages.forEach((pg) => { pg.lbl = this.label('lbl--route', `<span class="lbl__route">${pg.route}</span><small>1440 · 375 px</small>`); });
    this.countLbl = this.label('lbl--count', '<b>1</b><span>page captured<small>desktop 1440 px + phone 375 px</small></span>');
    this.countNum = this.countLbl.el.querySelector('b');
    this.countWord = this.countLbl.el.querySelector('span');
    this.countText = this.countWord.firstChild;
  }

  // The product cards section of Home, as its own object: a plate with empty slots + 3 card blocks.
  buildSection() {
    const s = new THREE.Group();
    const w = HOME_W, h = SEC.h * PX;
    const plateTex = texFrom(drawPlate(), this.renderer);
    const edge = this.mat('std', { color: 0xece8de, roughness: 0.7 });
    const front = this.mat('std', { map: plateTex, emissiveMap: plateTex, emissive: 0xffffff, emissiveIntensity: 0.5 });
    const back = this.mat('std', { color: 0xd8d4ca });
    const plate = new THREE.Mesh(new THREE.BoxGeometry(w, h, PT), [edge, edge, edge, edge, front, back]);
    plate.castShadow = true;
    s.add(plate);
    this.secMats = [edge, front, back];
    this.secW = w; this.secH = h;
    // blocks: each card cut from the real picture, rounded, with a little thickness
    const blockFront = this.mat('std', { map: this.homeTex, emissiveMap: this.homeTex, emissive: 0xffffff, emissiveIntensity: 0.5 });
    const blockSide = this.mat('std', { color: 0xffffff, roughness: 0.6 });
    this.secMats.push(blockFront, blockSide);
    this.blocks = CARDS.map((cd, i) => {
      const bw = cd.w * PX, bh = cd.hh * PX, r = 14 * PX;
      const grp = new THREE.Group();
      const body = new THREE.Mesh(new THREE.ExtrudeGeometry(roundedShape(bw, bh, r), { depth: 0.025, bevelEnabled: false, curveSegments: 5 }), blockSide);
      body.castShadow = true;
      const faceGeo = unitUV(new THREE.ShapeGeometry(roundedShape(bw, bh, r), 5), bw, bh);
      const uv = faceGeo.attributes.uv; // map 0..1 onto the card's spot in the picture
      const u0 = cd.x / 1200, u1 = (cd.x + cd.w) / 1200, v0 = 1 - (cd.y + cd.hh) / 1180, v1 = 1 - cd.y / 1180;
      for (let k = 0; k < uv.count; k++) uv.setXY(k, lerp(u0, u1, uv.getX(k)), lerp(v0, v1, uv.getY(k)));
      const face = new THREE.Mesh(faceGeo, blockFront);
      face.position.z = 0.0255;
      grp.add(body, face);
      const rest = new THREE.Vector3((cd.x + cd.w / 2) * PX - w / 2, h / 2 - (cd.y - SEC.top + cd.hh / 2) * PX, PT / 2 + 0.001);
      grp.position.copy(rest);
      s.add(grp);
      // 4 guide lines from the block corners back to its slot (they grow as the block lifts)
      const guides = [];
      for (const [gx, gy] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
        const gm = new THREE.Mesh(new THREE.BoxGeometry(0.006, 0.006, 1), this.mat('basic', { color: COL.line }));
        gm.userData.corner = [gx * bw / 2, gy * bh / 2];
        s.add(gm); guides.push(gm); this.secMats.push(gm.material);
      }
      const frame = brackets(COL.line, 0.08, 0.008);
      s.add(frame);
      const lbl = this.label('lbl--block', `<span class="lbl__num">B${i + 1}</span>`);
      return { grp, rest, bw, bh, guides, frame, lbl };
    });
    this.secBrackets = brackets(COL.line, 0.16, 0.012);
    s.add(this.secBrackets);
    this.secLbl = this.label('lbl--sec', '<span class="lbl__chip-blue">Section</span><span class="lbl__name">Product cards<small>sections/product-cards.liquid</small></span>');
    // rest place: exactly where the cards section sits on Home
    this.secRest = new THREE.Vector3(HOME_POS.x, HOME_POS.y + ((HOME_W * 1180) / 1200) / 2 - (SEC.top + SEC.h / 2) * PX, HOME_POS.z);
    this.section = s;
    this.scene.add(s);
  }

  // ---------- p -> everything ----------
  apply(p) {
    this.p = p;
    this.solveCamera(p);
    const out2 = 1 - win(p, 0.49, 0.53); // the X-ray leaves when the editor comes in
    const leaveMap = snap(win(p, 0.255, 0.31)); // site map leaves when the section step starts

    // 01 Measure -------------------------------------------------------------------------------
    // Home: its capture scan, then its phone slides out from behind it
    const H = this.home;
    const homeO = 1;
    this.capture(H, win(p, 0.004, 0.04));
    this.slidePhone(H, snap(win(p, 0.02, 0.06)), homeO * (1 - leaveMap));
    // the top and bottom of Home slide apart and fade when its section comes forward
    const lift = ease(win(p, 0.26, 0.33));
    H.slabs[0].position.y = H.h / 2 - (H.h * 22.145) / 100 + lift * 0.9;
    H.slabs[2].position.y = H.h / 2 - (H.h * (70.59 + 14.705)) / 100 - lift * 0.9;
    this.fade(H.mats, homeO * (1 - leaveMap));
    H.g.visible = 1 - leaveMap > 0.003;

    // lines: trunk, bus, then a drop to each page as it lands
    const trunkT = ease(win(p, 0.04, 0.07)), busT = ease(win(p, 0.06, 0.1));
    const homeBottom = HOME_POS.y - H.h / 2;
    this.setSeg(this.trunk, 0, homeBottom, 0, homeBottom - (homeBottom - BUS_Y) * trunkT, -0.1);
    const half = CHILD_X[2] * busT;
    this.setSeg(this.bus, -half, BUS_Y, half, BUS_Y, -0.1);
    let landed = 1;
    this.children.forEach((pg, i) => {
      const t0 = 0.075 + i * 0.028;
      const fly = ease(win(p, t0, t0 + 0.06));
      if (fly >= 1) landed++;
      // fan out: from behind Home to its place in the map
      const from = this._from || (this._from = new THREE.Vector3());
      from.set(HOME_POS.x, HOME_POS.y - 0.2, HOME_POS.z - 0.5);
      pg.g.position.lerpVectors(from, pg.target, fly);
      pg.g.position.z -= Math.sin(Math.PI * fly) * 0.6;
      pg.g.scale.setScalar(lerp(0.55, 1, fly));
      pg.g.rotation.y = (1 - fly) * (i - 1) * -0.5;
      const o = win(p, t0, t0 + 0.02) * (1 - leaveMap);
      pg.g.position.z -= leaveMap * 1.2;
      this.fade(pg.mats, o);
      pg.g.visible = o > 0.003;
      this.capture(pg, win(p, t0 + 0.055, t0 + 0.085));
      this.slidePhone(pg, snap(win(p, t0 + 0.07, t0 + 0.1)), o);
      const dropT = ease(win(p, t0 + 0.03, t0 + 0.06));
      this.setSeg(this.drops[i], CHILD_X[i], BUS_Y, CHILD_X[i], BUS_Y - (BUS_Y - CHILD_TOP) * dropT, -0.1);
      this.dots[i].position.set(CHILD_X[i], BUS_Y, -0.09);
      this.dots[i].scale.setScalar(Math.max(0.001, busT));
    });
    const lineO = 1 - leaveMap;
    this.lineParts.forEach((m) => { m.material.opacity = lineO; });
    this.trunk.visible = trunkT > 0.001 && lineO > 0.003;
    this.bus.visible = busT > 0.001 && lineO > 0.003;

    // 02 Section ------------------------------------------------------------------------------
    const fwd = ease(win(p, 0.262, 0.335));
    const s = this.section;
    s.position.lerpVectors(this.secRest, SEC_FWD, fwd);
    s.scale.setScalar(lerp(1, SEC_SCALE, fwd));
    s.visible = out2 > 0.003;
    this.fade(this.secMats, out2);
    // blueprint corners around the section, then each block lifts off its slot
    const bp = snap(win(p, 0.31, 0.35));
    this.secBrackets.userData.set(this.secW, this.secH, 0.05 + 0.15 * (1 - bp), bp * out2);
    this.blocks.forEach((b, i) => {
      const t = ease(win(p, 0.335 + i * 0.016, 0.395 + i * 0.016));
      const z = t * 0.5;
      b.grp.position.set(b.rest.x, b.rest.y, b.rest.z + z);
      b.guides.forEach((gm) => {
        const [cx, cy] = gm.userData.corner;
        gm.scale.z = Math.max(0.0001, z);
        gm.position.set(b.rest.x + cx, b.rest.y + cy, b.rest.z + z / 2);
        gm.material.opacity = Math.min(1, t * 3) * 0.7 * out2;
        gm.visible = t > 0.01;
      });
      b.frame.position.set(b.rest.x, b.rest.y, b.rest.z + z + 0.03);
      b.frame.userData.set(b.bw, b.bh, 0.03 + 0.06 * (1 - t), t * out2);
      b.lbl.o = snap(win(p, 0.37 + i * 0.016, 0.39 + i * 0.016)) * out2;
    });

    // ---- labels ----
    this.scene.updateMatrixWorld(true);
    this.pages.forEach((pg, i) => {
      pg.lbl.at.set(0, -pg.h / 2 - 0.12, 0).applyMatrix4(pg.g.matrixWorld);
      pg.lbl.o = (i === 0 ? win(p, 0.03, 0.05) : win(p, 0.075 + (i - 1) * 0.028 + 0.06, 0.075 + (i - 1) * 0.028 + 0.08)) * (1 - leaveMap);
    });
    this.countLbl.at.set(-HOME_W / 2, H.h / 2 + 0.06, 0).applyMatrix4(H.g.matrixWorld);
    this.countLbl.o = win(p, 0.05, 0.08) * (1 - leaveMap);
    const n = String(Math.min(4, landed));
    if (this.countNum.textContent !== n) { this.countNum.textContent = n; this.countText.nodeValue = n === '1' ? 'page captured' : 'pages captured'; }
    this.secLbl.at.set(-this.secW / 2, this.secH / 2 + 0.07, 0).applyMatrix4(s.matrixWorld);
    this.secLbl.o = snap(win(p, 0.32, 0.35)) * out2;
    this.blocks.forEach((b) => { b.lbl.at.set(-b.bw / 2, b.bh / 2 + 0.06, 0).applyMatrix4(b.grp.matrixWorld); });
    this.placeLabels();
  }

  // a capture scan over the desktop capture of a page (t: 0..1 while it passes)
  capture(pg, t) {
    const o = t > 0 && t < 1 ? Math.min(1, Math.min(t, 1 - t) * 8) : 0;
    pg.scan.visible = o > 0.01;
    pg.scan.position.y = pg.h / 2 - t * pg.h;
    pg.scanMats.forEach((m) => { m.opacity = o; });
  }

  // the phone capture slides out from behind the page to its lower right corner
  slidePhone(pg, t, o) {
    const ph = pg.phone;
    ph.position.set(lerp(pg.w / 2 - pg.pw * 0.9, pg.w / 2 - pg.pw * 0.25, t), lerp(-pg.h / 2 + pg.phh * 0.55, -pg.h / 2 + pg.phh * 0.38, t), lerp(-0.08, 0.16, t));
    ph.visible = t > 0.001 && o > 0.003;
  }

  // a line segment (box stretched along y) between two points in one plane
  setSeg(m, x0, y0, x1, y1, z) {
    const dx = x1 - x0, dy = y1 - y0, len = Math.hypot(dx, dy);
    m.position.set((x0 + x1) / 2, (y0 + y1) / 2, z);
    m.scale.y = Math.max(0.0001, len);
    m.visible = len > 0.002;
  }

  solveCamera(p) {
    let i = 0;
    while (i < KEYS.length - 2 && p > KEYS[i + 1].p) i++;
    const a = KEYS[i], b = KEYS[i + 1];
    const t = smooth(clamp01((p - a.p) / (b.p - a.p)));
    const tg = this._tg || (this._tg = new THREE.Vector3());
    const dir = this._dir || (this._dir = new THREE.Vector3());
    tg.set(lerp(a.t[0], b.t[0], t), lerp(a.t[1], b.t[1], t), lerp(a.t[2], b.t[2], t));
    dir.set(lerp(a.d[0], b.d[0], t), lerp(a.d[1], b.d[1], t), lerp(a.d[2], b.d[2], t)).normalize();
    // during the X-ray, move the subject aside for the settings panel (desktop: left, phone: up)
    const shift = lerp(a.shift || 0, b.shift || 0, t);
    const phone = this.size.w < 768;
    if (phone) tg.y -= shift * 0.62; else { tg.x += shift * 0.6; tg.y -= shift * 0.42; }
    const yaw = this.pointer.sx * 0.06, pitch = -this.pointer.sy * 0.04;
    dir.applyAxisAngle(new THREE.Vector3(0, 1, 0), yaw);
    dir.y += pitch; dir.normalize();
    const radius = lerp(a.r, b.r, t);
    const cam = this.camera;
    const vFov = (cam.fov * Math.PI) / 180;
    const aspect = (this.layout.aw * this.size.w) / this.size.h;
    const hFov = 2 * Math.atan(Math.tan(vFov / 2) * aspect);
    const dist = (radius * 1.08) / Math.sin(Math.min(vFov, hFov) / 2);
    cam.position.copy(tg).addScaledVector(dir, dist);
    cam.lookAt(tg);
    cam.updateMatrixWorld();
  }

  placeLabels() {
    const { w, h } = this.size;
    const v = this._pv || (this._pv = new THREE.Vector3());
    for (const lab of this.labels) {
      if (lab.o < 0.01) { if (lab.vis !== false) { lab.el.style.opacity = '0'; lab.vis = false; } continue; }
      v.copy(lab.at).project(this.camera);
      lab.el.style.transform = `translate3d(${((v.x * 0.5 + 0.5) * w).toFixed(1)}px, ${((-v.y * 0.5 + 0.5) * h).toFixed(1)}px, 0)`;
      lab.el.style.opacity = lab.o.toFixed(3);
      lab.vis = true;
    }
  }
}

export async function createStoryScene(options) {
  const scene = new StoryScene(options);
  await scene.init();
  return scene;
}
