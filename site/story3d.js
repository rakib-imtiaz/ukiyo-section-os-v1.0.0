// "How it works" story scene (three.js). The hero shows the whole mechanism; this scene zooms in.
// One progress value p (0..1), driven by the scroll, decides where everything is:
//   0.00-0.25  01 Measure  the whole site: Home and its pages fan out like a site map, each page
//                          captured at desktop (1440) and phone (375) size.
//   0.25-0.50  02 Section  one section X-rayed: the product grid comes forward, the 4 cards lift off
//                          as blocks. (The settings panel next to it is HTML, story-layers.js.)
//   0.50-1.00  03 Rebuild and 04 Match are HTML layers (story-layers.js); this scene keeps only the
//                          floor, so the stage stays one place.
// The site is the Aurelune demo store (a made-up fragrance house, demo content only). Every page is a picture
// rendered from site/showcase.css by _qa/showcase/render.mjs: Home, Shop, Atelier and Contact, each at desktop
// and phone size, plus the product grid with its block slots empty (plate.webp).
import * as THREE from 'three';
import {
  MechanismScene, roundedShape, unitUV, bar, brackets, verticalGlowTex,
  studioEnv, fontsReady, clamp01, win, ease, snap, smooth, lerp, COL,
} from './scene3d.js?v=dev'; // same tag as next.js's import, so both get one module (deploy-app.sh writes the tag)

// ---------- Demo site (sizes in px of the 1200 px wide desktop pictures; see img/showcase/showcase.json) ----------
const IMG = 'img/showcase/';
const PAGES = [
  { key: 'home', route: '/', h: 1630 },
  { key: 'shop', route: '/collections/all', h: 1188 },
  { key: 'atelier', route: '/pages/atelier', h: 1368 },
  { key: 'contact', route: '/pages/contact', h: 1016 },
];
const HOME_H = 1630;
const HOME_W = 2.4, CHILD_W = 1.8, PT = 0.04; // page widths (units) and slab thickness
const PX = HOME_W / 1200; // one demo-page pixel on Home, in units
const HOME_POS = new THREE.Vector3(0, 1.7, 0.2);
const CHILD_TOP = -0.45; // children hang from here
const CHILD_X = [-2.45, 0, 2.45];
const BUS_Y = -0.17;
const PHONE_RATIO = 375 / 1440; // a phone capture is this wide compared with the desktop capture

// Product grid section on Home (demo picture pixels) and its 4 product cards
const SEC = { top: 630, h: 430 };
const CARDS = [
  { x: 48, name: 'Nº 7 Minuit' }, { x: 329, name: 'Nº 5 Figue Verte' }, { x: 610, name: 'Nº 3 Rose Noire' }, { x: 891, name: 'Nº 9 Velours' },
].map((c) => ({ ...c, y: 758, w: 261, hh: 266 }));
const SEC_TOP_PCT = (SEC.top / HOME_H) * 100, SEC_H_PCT = (SEC.h / HOME_H) * 100, BOT_PCT = SEC_TOP_PCT + SEC_H_PCT;
const SEC_FWD = new THREE.Vector3(0, 0.45, 1.3); // where the section comes forward to
const SEC_SCALE = 1.3;

// ---------- Camera keys: target, direction from target, subject radius. shift moves the subject on
// screen (desktop: left, to make room for the settings panel; phone: up). ----------
const KEYS = [
  { p: 0.0, t: [0, 1.7, 0.2], d: [0.16, 0.05, 1], r: 2.0 },
  { p: 0.17, t: [0.15, 0.45, 0], d: [0.24, 0.17, 1], r: 3.55 },
  { p: 0.25, t: [0.15, 0.45, 0], d: [0.32, 0.2, 1], r: 3.55 },
  { p: 0.33, t: [0, 0.45, 1.3], d: [0.1, 0.06, 1], r: 2.05, shift: 1 },
  { p: 0.43, t: [0, 0.45, 1.3], d: [0.58, 0.34, 1], r: 2.25, shift: 1 },
  { p: 0.5, t: [0, 0.45, 1.3], d: [0.66, 0.4, 1], r: 2.5, shift: 1 },
  { p: 0.58, t: [0.5, -0.6, -0.5], d: [0.3, 0.3, 1], r: 4.6 },
  { p: 1.0, t: [0.5, -0.6, -0.5], d: [0.2, 0.26, 1], r: 4.6 },
];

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
    // Home desktop comes from next.js (this.image: sharper on big screens); the other pictures are small.
    const loader = new THREE.TextureLoader();
    const names = ['home-phone', 'shop', 'shop-phone', 'atelier', 'atelier-phone', 'contact', 'contact-phone', 'plate'];
    const [tex, ...rest] = await Promise.all([loader.loadAsync(this.image), ...names.map((n) => loader.loadAsync(`${IMG}${n}.webp`)), fontsReady()]);
    this.tex = {};
    [tex, ...rest.slice(0, names.length)].forEach((t, i) => {
      t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = r.capabilities.getMaxAnisotropy();
      this.tex[i === 0 ? 'home' : names[i - 1]] = t;
    });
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
    const screenMat = this.mat('basic', { map: this.tex[`${key}-phone`] });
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
      { top: 0, h: SEC_TOP_PCT, map: this.homeTex },
      { top: SEC_TOP_PCT, h: SEC_H_PCT, map: this.homeTex, section: true },
      { top: BOT_PCT, h: 100 - BOT_PCT, map: this.homeTex },
    ];
    this.home = this.makePage('home', HOME_W, homeParts);
    this.home.g.position.copy(HOME_POS);
    // the section slab of Home is swapped for the X-ray section (plate + blocks) built in buildSection
    this.home.slabs[1].visible = false;
    this.children = PAGES.slice(1).map((pg, i) => {
      const page = this.makePage(pg.key, CHILD_W, [{ top: 0, h: 100, map: this.tex[pg.key] }]);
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

  // The product grid section of Home, as its own object: a plate with empty slots + 4 product blocks.
  buildSection() {
    const s = new THREE.Group();
    const w = HOME_W, h = SEC.h * PX;
    const plateTex = this.tex.plate;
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
      const u0 = cd.x / 1200, u1 = (cd.x + cd.w) / 1200, v0 = 1 - (cd.y + cd.hh) / HOME_H, v1 = 1 - cd.y / HOME_H;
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
    this.secLbl = this.label('lbl--sec', '<span class="lbl__chip-blue">Section</span><span class="lbl__name">Product grid<small>sections/product-grid.liquid</small></span>');
    // rest place: exactly where the cards section sits on Home
    this.secRest = new THREE.Vector3(HOME_POS.x, HOME_POS.y + ((HOME_W * HOME_H) / 1200) / 2 - (SEC.top + SEC.h / 2) * PX, HOME_POS.z);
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
    H.slabs[0].position.y = H.h / 2 - (H.h * SEC_TOP_PCT / 2) / 100 + lift * 0.9;
    H.slabs[2].position.y = H.h / 2 - (H.h * (BOT_PCT + (100 - BOT_PCT) / 2)) / 100 - lift * 0.9;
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
    if (phone) tg.y -= shift * 0.62; else { tg.x += shift * 0.85; tg.y -= shift * 0.42; }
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
