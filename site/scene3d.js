// Manasites mechanism scene (three.js r180, loaded from cdnjs through the import map in index.html).
//
// One progress value p (0..1) decides where everything is. Nothing here depends on time, so the hero
// can play p on a clock and the scroll story can drive the same p from the scroll position.
//   0.00-0.25  Measure  a scan line passes over the demo page; yellow cut lines mark its 8 parts.
//   0.25-0.50  Section  the page splits into 8 slabs, an exploded view with depth, labelled 01-08.
//   0.50-0.75  Rebuild  the slabs fly and dock into a Shopify theme editor that holds a draft theme.
//   0.75-1.00  Match    the original outline registers on the draft. Hero only: the original site stays live in
//                       its own browser window behind the editor, and a phone shows the draft at phone size.
//                       The score (94%, Example) is a flat HTML
//                       card in index.html (.hxs); next.js counts it up. This file only reports where the editor's
//                       lower-right corner is on screen (onCorner), so the card can sit there.
//
// The demo page is the Aurelune demo store, a made-up fragrance house (1200 x 1630 px). Its part sizes come
// from img/showcase/showcase.json (written by _qa/showcase/render.mjs).
import * as THREE from 'three';

// ---------- Fixed facts ----------
const PARTS = [
  { name: 'Announcement bar', top: 0, h: 2.086, px: 34 },
  { name: 'Header', top: 2.086, h: 4.663, px: 76 },
  { name: 'Hero', top: 6.748, h: 28.221, px: 460 },
  { name: 'Marquee', top: 34.969, h: 3.681, px: 60 },
  { name: 'Product grid', top: 38.65, h: 26.38, px: 430, note: '4 blocks' },
  { name: 'Image with text', top: 65.031, h: 18.405, px: 300 },
  { name: 'Newsletter', top: 83.436, h: 7.362, px: 120 },
  { name: 'Footer', top: 90.798, h: 9.202, px: 150 },
];
const MID = (PARTS.length - 1) / 2; // the exploded view fans out around the middle slab
const PAGE_PX = 1630; // demo page height in px (width 1200)

// World sizes (1 unit = 400 px of the demo page).
const PW = 3.0, PH = (3.0 * PAGE_PX) / 1200, PT = 0.045; // page width, height, slab thickness
const EW = 4.1, EH = 3.45, ED = 0.07; // editor panel width, height, depth
const BAR = 0.24, SIDE = 1.25; // editor top bar height, sidebar width
const DOCK_S = 0.753; // page scale inside the editor preview
const DOCK = new THREE.Vector3(SIDE / 2, -BAR / 2, 0); // docked page centre, editor space
const EDITOR_POS = new THREE.Vector3(1.7, -0.1, -1.7);
const FLOOR_Y = -2.95;
const GAP = 0.2, DEPTH = 0.2; // exploded view: vertical gap and depth step between slabs
const ROW_H = 0.24, ROW_TOP = BAR + 0.2; // editor section rows

export const COL = {
  blue: '#4055E8', line: '#8D9BFF', yellow: '#D9F05B', ink: '#191B24', porcelain: '#F5F4EF',
  grey: '#D9DCE3', slate: '#747B89', soft: '#E5E9FF',
};

// ---------- Small maths ----------
export const clamp01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);
export const win = (p, a, b) => clamp01((p - a) / (b - a)); // 0..1 ramp across [a, b], stays at 1
export const ease = (t) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2); // in-out cubic: travel
export const snap = (t) => 1 - (1 - t) ** 4; // fast out, soft landing: place
export const smooth = (t) => t * t * (3 - 2 * t);
export const lerp = (a, b, t) => a + (b - a) * t;
const V = (x, y, z) => new THREE.Vector3(x, y, z);

// Slab centre (page space) for part i.
const slabY = (i) => PH / 2 - (PH * (PARTS[i].top + PARTS[i].h / 2)) / 100;
const slabH = (i) => (PH * PARTS[i].h) / 100;

// Timing of each slab: explode window and flight window.
const explodeWin = (i) => [0.27 + i * 0.01, 0.42 + i * 0.01];
const flightWin = (i) => [0.545 + i * 0.019, 0.615 + i * 0.019];

// ---------- Camera keys: target, direction from target, subject radius ----------
const KEYS = {
  hero: [
    { p: 0.0, t: [0, 0, 0], d: [0.18, 0.05, 1], r: 2.45 },
    { p: 0.22, t: [0, -0.02, 0], d: [0.5, 0.16, 1], r: 2.45 },
    { p: 0.44, t: [0.4, -0.42, 0], d: [0.82, 0.36, 1], r: 3.25 },
    { p: 0.6, t: [1.0, -0.32, -1.0], d: [0.48, 0.2, 1], r: 3.1 },
    // the match: the editor fills the right half; the original window behind and the phone in front frame it
    { p: 0.8, t: [2.0, -0.2, -1.75], d: [0.2, 0.08, 1], r: 2.5 },
    { p: 1.0, t: [2.0, -0.2, -1.75], d: [0.13, 0.07, 1], r: 2.5 },
  ],
  story: [
    { p: 0.0, t: [0, 0.1, 0], d: [-0.36, 0.06, 1], r: 1.95 },
    { p: 0.2, t: [0, -0.05, 0], d: [0.18, 0.1, 1], r: 2.05 },
    { p: 0.44, t: [0, -0.1, 0], d: [1.05, 0.44, 1], r: 2.5 },
    { p: 0.62, t: [1.0, -0.32, -1.0], d: [0.56, 0.24, 1], r: 2.75 },
    { p: 0.82, t: [1.7, -0.58, -1.7], d: [0.04, 0.06, 1], r: 2.4 },
    { p: 1.0, t: [1.7, -0.58, -1.7], d: [0.14, 0.08, 1], r: 2.45 },
  ],
};

// ---------- Canvas helpers ----------
export function canvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  return { c, g: c.getContext('2d') };
}
export function roundRect(g, x, y, w, h, r) {
  g.beginPath();
  g.moveTo(x + r, y); g.lineTo(x + w - r, y); g.quadraticCurveTo(x + w, y, x + w, y + r);
  g.lineTo(x + w, y + h - r); g.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  g.lineTo(x + r, y + h); g.quadraticCurveTo(x, y + h, x, y + h - r);
  g.lineTo(x, y + r); g.quadraticCurveTo(x, y, x + r, y); g.closePath();
}
export function texFrom(c, renderer) {
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = renderer.capabilities.getMaxAnisotropy();
  return t;
}
export const FONT = {
  head: '"Sora", "Sora Fallback", system-ui, sans-serif',
  body: '"Inter", "Inter Fallback", system-ui, sans-serif',
  mono: '"IBM Plex Mono", "Plex Fallback", ui-monospace, monospace',
  serif: '"Oranienbaum", Georgia, serif',
};

// A dark studio painted on a canvas, used for soft reflections (PMREM, no image files).
export function studioEnv(renderer) {
  const { c, g } = canvas(1024, 512);
  const sky = g.createLinearGradient(0, 0, 0, 512);
  sky.addColorStop(0, '#1b1f2c'); sky.addColorStop(0.45, '#2a2f40'); sky.addColorStop(0.55, '#1a1d27'); sky.addColorStop(1, '#0b0c11');
  g.fillStyle = sky; g.fillRect(0, 0, 1024, 512);
  const box = (x, y, w, h, a, col = '255,255,255') => {
    const r = g.createRadialGradient(x, y, 0, x, y, Math.max(w, h));
    r.addColorStop(0, `rgba(${col},${a})`); r.addColorStop(1, `rgba(${col},0)`);
    g.fillStyle = r; g.fillRect(x - w, y - h, w * 2, h * 2);
  };
  box(380, 140, 200, 90, 0.9);            // key softbox, front left
  box(760, 170, 150, 70, 0.45, '150,165,255'); // cool rim, behind right
  box(520, 60, 300, 40, 0.3);             // top strip
  const t = new THREE.CanvasTexture(c);
  t.mapping = THREE.EquirectangularReflectionMapping;
  t.colorSpace = THREE.SRGBColorSpace;
  const pm = new THREE.PMREMGenerator(renderer);
  const env = pm.fromEquirectangular(t).texture;
  pm.dispose(); t.dispose();
  return env;
}

// ---------- The editor panel face: a Shopify theme editor, light, drawn once ----------
function drawEditor(renderer) {
  const W = 2048, H = Math.round((W * EH) / EW);
  const k = W / EW; // px per unit
  const X = (x) => (x + EW / 2) * k; // editor space -> canvas px
  const Y = (y) => (EH / 2 - y) * k;
  const { c, g } = canvas(W, H);
  g.fillStyle = '#FFFFFF'; g.fillRect(0, 0, W, H);

  // Preview area (right) and its canvas-grey background
  g.fillStyle = '#ECEDF1'; g.fillRect(SIDE * k, BAR * k, W - SIDE * k, H - BAR * k);
  // Top bar
  g.fillStyle = '#FFFFFF'; g.fillRect(0, 0, W, BAR * k);
  g.fillStyle = '#E3E5EA'; g.fillRect(0, BAR * k - 3, W, 3);
  g.fillRect(SIDE * k - 3, BAR * k, 3, H - BAR * k);
  g.textBaseline = 'middle';
  const midBar = (BAR * k) / 2;
  roundRect(g, 40, midBar - 26, 52, 52, 12); g.fillStyle = '#2A0B16'; g.fill();
  g.fillStyle = '#E8B866'; g.font = `400 26px ${FONT.serif}`; g.textAlign = 'center'; g.fillText('AU', 66, midBar + 2);
  g.textAlign = 'left'; g.fillStyle = COL.ink; g.font = `600 42px ${FONT.body}`; g.fillText('Aurelune', 112, midBar);
  const nameW = g.measureText('Aurelune').width;
  g.fillStyle = '#C9CDD6'; g.fillRect(112 + nameW + 30, midBar - 22, 3, 44);
  g.fillStyle = '#5C6270'; g.font = `500 38px ${FONT.body}`; g.fillText('Home page', 112 + nameW + 62, midBar);
  const hpW = g.measureText('Home page').width;
  g.strokeStyle = '#5C6270'; g.lineWidth = 4; g.beginPath();
  const cx = 112 + nameW + 62 + hpW + 22; g.moveTo(cx - 9, midBar - 5); g.lineTo(cx, midBar + 5); g.lineTo(cx + 9, midBar - 5); g.stroke();

  // Sidebar heading, add-section link and a status note
  g.fillStyle = COL.slate; g.font = `500 30px ${FONT.mono}`; g.fillText('SECTIONS', 44, BAR * k + 0.11 * k);
  g.fillStyle = '#B4B9C4'; g.fillText(String(PARTS.length), SIDE * k - 70, BAR * k + 0.11 * k);
  const addY = (ROW_TOP + PARTS.length * ROW_H + 0.12) * k;
  g.fillStyle = COL.blue; g.font = `600 36px ${FONT.body}`; g.fillText('+  Add section', 44, addY);
  const noteY = (EH - 0.62) * k;
  roundRect(g, 32, noteY, SIDE * k - 66, 0.46 * k, 18); g.fillStyle = '#F4F5F8'; g.fill();
  g.fillStyle = COL.slate; g.font = `500 27px ${FONT.mono}`; g.fillText('DRAFT THEME', 60, noteY + 0.1 * k);
  g.fillStyle = '#3A3E4B'; g.font = `500 33px ${FONT.body}`;
  g.fillText('Your current theme stays', 60, noteY + 0.235 * k);
  g.fillText('live until you publish.', 60, noteY + 0.345 * k);

  // Docked page: white sheet with dashed slots, one per section
  const pw = PW * DOCK_S, ph = PH * DOCK_S;
  const px0 = X(DOCK.x - pw / 2), py0 = Y(DOCK.y + ph / 2);
  g.save(); g.shadowColor = 'rgba(25,27,36,0.18)'; g.shadowBlur = 40; g.shadowOffsetY = 12;
  g.fillStyle = '#FFFFFF'; g.fillRect(px0, py0, pw * k, ph * k); g.restore();
  g.setLineDash([14, 10]); g.lineWidth = 3; g.strokeStyle = '#B9BFCC';
  PARTS.forEach((part, i) => {
    const top = py0 + (ph * k * part.top) / 100, h = (ph * k * part.h) / 100;
    g.strokeRect(px0 + 10, top + 6, pw * k - 20, h - 12);
    if (h > 60) { g.fillStyle = '#A3A9B6'; g.font = `500 24px ${FONT.mono}`; g.fillText(String(i + 1).padStart(2, '0'), px0 + 28, top + 36); }
  });
  g.setLineDash([]);
  return texFrom(c, renderer);
}

// One section row of the sidebar: grip, number, name. Drawn in full colour; dim = low opacity.
function drawRow(renderer, i, w, h) {
  const W = 1024, H = Math.round((W * h) / w);
  const { c, g } = canvas(W, H);
  g.textBaseline = 'middle';
  const m = H / 2;
  g.fillStyle = '#A9AEBA';
  for (let r = 0; r < 3; r++) for (let q = 0; q < 2; q++) { g.beginPath(); g.arc(40 + q * 16, m - 16 + r * 16, 5, 0, Math.PI * 2); g.fill(); }
  g.fillStyle = COL.blue; g.font = `500 54px ${FONT.mono}`; g.fillText(String(i + 1).padStart(2, '0'), 94, m + 2);
  g.fillStyle = COL.ink; g.font = `600 70px ${FONT.body}`; g.fillText(PARTS[i].name, 196, m + 2);
  // check mark at the right: the section exists in the theme
  g.strokeStyle = COL.blue; g.lineWidth = 9; g.lineCap = 'round'; g.lineJoin = 'round';
  g.beginPath(); g.moveTo(W - 100, m + 2); g.lineTo(W - 78, m + 24); g.lineTo(W - 40, m - 20); g.stroke();
  return texFrom(c, renderer);
}

function drawChip(renderer, text, w, h, bg, fg) {
  const W = 512, H = Math.round((W * h) / w);
  const { c, g } = canvas(W, H);
  roundRect(g, 2, 2, W - 4, H - 4, H * 0.32); g.fillStyle = bg; g.fill();
  g.fillStyle = fg; g.beginPath(); g.arc(H * 0.55, H / 2, H * 0.13, 0, Math.PI * 2); g.fill();
  g.font = `500 ${Math.round(H * 0.42)}px ${FONT.mono}`; g.textBaseline = 'middle'; g.fillText(text, H * 0.95, H / 2 + 2);
  return texFrom(c, renderer);
}

function radialTex(renderer, inner, outer) {
  const { c, g } = canvas(256, 256);
  const r = g.createRadialGradient(128, 128, 0, 128, 128, 128);
  r.addColorStop(0, inner); r.addColorStop(1, outer);
  g.fillStyle = r; g.fillRect(0, 0, 256, 256);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
export function verticalGlowTex() {
  const { c, g } = canvas(4, 256);
  const r = g.createLinearGradient(0, 0, 0, 256);
  r.addColorStop(0, 'rgba(141,155,255,0)'); r.addColorStop(0.75, 'rgba(141,155,255,0.16)'); r.addColorStop(1, 'rgba(160,172,255,0.5)');
  g.fillStyle = r; g.fillRect(0, 0, 4, 256);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}

// Rounded rectangle shape with 0..1 UVs (ShapeGeometry gives world-unit UVs otherwise).
export function roundedShape(w, h, r) {
  const s = new THREE.Shape();
  const x = -w / 2, y = -h / 2;
  s.moveTo(x + r, y); s.lineTo(x + w - r, y); s.quadraticCurveTo(x + w, y, x + w, y + r);
  s.lineTo(x + w, y + h - r); s.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  s.lineTo(x + r, y + h); s.quadraticCurveTo(x, y + h, x, y + h - r);
  s.lineTo(x, y + r); s.quadraticCurveTo(x, y, x + r, y);
  return s;
}
export function unitUV(geo, w, h) {
  const pos = geo.attributes.position, uv = geo.attributes.uv;
  for (let i = 0; i < pos.count; i++) uv.setXY(i, (pos.getX(i) + w / 2) / w, (pos.getY(i) + h / 2) / h);
  uv.needsUpdate = true;
  return geo;
}

// Thin line (a flat bar) made of a plane, unlit, so its colour stays exact.
export function bar(w, h, color, opacity = 1) {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color, transparent: true, opacity, toneMapped: false, depthWrite: false }));
  m.renderOrder = 5;
  return m;
}

// Four L-shaped corner brackets around a w x h box. set() moves them out by `spread`.
export function brackets(color, arm = 0.2, thick = 0.016) {
  const g = new THREE.Group();
  const parts = [];
  for (let k = 0; k < 4; k++) {
    const c = new THREE.Group();
    const a = bar(arm, thick, color); const b = bar(thick, arm, color);
    a.position.x = arm / 2 - thick / 2; b.position.y = -(arm / 2 - thick / 2);
    c.add(a, b); c.rotation.z = -k * (Math.PI / 2); // tl, tr, br, bl
    g.add(c); parts.push({ c, mats: [a.material, b.material] });
  }
  g.userData.set = (w, h, spread, opacity) => {
    const sx = w / 2 + spread, sy = h / 2 + spread;
    const pos = [[-sx, sy], [sx, sy], [sx, -sy], [-sx, -sy]];
    parts.forEach((p, k) => { p.c.position.set(pos[k][0], pos[k][1], 0); p.mats.forEach((m) => { m.opacity = opacity; }); });
    g.visible = opacity > 0.002;
  };
  return g;
}

// ---------- The scene ----------
export class MechanismScene {
  constructor({ host, canvas: cv, overlay, mode = 'hero', quality = 'high', image }) {
    this.host = host; this.canvas = cv; this.overlay = overlay; this.mode = mode; this.quality = quality; this.image = image;
    this.p = 0; this.target = 0;
    this.pointer = { x: 0, y: 0, sx: 0, sy: 0 };
    this.visible = true; this.raf = 0; this.running = false;
    this.layout = { cx: 0.5, cy: 0.5, aw: 1 };
    this.size = { w: 1, h: 1 };
    this.frames = []; // frame times for the fps readout
  }

  async init() {
    const debug = /[?&]frame=/.test(location.search);
    const r = new THREE.WebGLRenderer({ canvas: this.canvas, antialias: true, alpha: true, powerPreference: 'high-performance', preserveDrawingBuffer: debug });
    this.renderer = r;
    r.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    r.outputColorSpace = THREE.SRGBColorSpace;
    r.toneMapping = THREE.NeutralToneMapping;
    r.toneMappingExposure = 1.04;
    r.shadowMap.enabled = true;
    r.shadowMap.type = THREE.VSMShadowMap; // soft, wide shadows
    r.setClearColor(0x000000, 0);

    this.scene = new THREE.Scene();
    this.scene.environment = studioEnv(r);
    this.scene.environmentIntensity = 0.55;
    this.camera = new THREE.PerspectiveCamera(30, 1, 0.5, 80);

    const loader = new THREE.TextureLoader();
    const [tex, phoneTex] = await Promise.all([
      loader.loadAsync(this.image),
      this.mode === 'hero' ? loader.loadAsync('img/showcase/home-phone.webp') : null,
      fontsReady(),
    ]);
    if (phoneTex) { phoneTex.colorSpace = THREE.SRGBColorSpace; phoneTex.anisotropy = r.capabilities.getMaxAnisotropy(); }
    this.phoneTex = phoneTex;
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = r.capabilities.getMaxAnisotropy();
    this.pageTex = tex;

    this.buildLights();
    this.buildFloor();
    this.buildPage();
    this.buildInstruments();
    this.buildEditor();
    if (this.phoneTex) this.buildDepth();
    this.buildLabels();

    this.resize();
    this.apply(0);
    this.renderOnce(); // a settled first frame, even if the tab is hidden
    this.observe();
    return this;
  }

  // ----- lights: warm key with soft shadows, cool rim from behind, low fill -----
  buildLights() {
    const key = new THREE.DirectionalLight(0xfff3e6, 2.1);
    key.position.set(-3.5, 6.5, 7.5);
    key.target.position.set(0.8, -0.5, -0.8);
    key.castShadow = true;
    // Phones get a smaller shadow map with fewer blur samples (the blur is the costly part).
    const high = this.quality === 'high';
    key.shadow.mapSize.set(high ? 2048 : 512, high ? 2048 : 512);
    Object.assign(key.shadow.camera, { left: -6, right: 6, top: 6, bottom: -6, near: 1, far: 30 });
    key.shadow.bias = -0.0006; key.shadow.radius = high ? 14 : 5; key.shadow.blurSamples = high ? 16 : 6;
    const rim = new THREE.SpotLight(0x93a2ff, 60, 30, 0.7, 0.6, 1.6);
    rim.position.set(6, 5, -7); rim.target.position.set(0.6, -0.4, -0.6);
    const fill = new THREE.HemisphereLight(0xdfe4ff, 0x181a22, 0.55);
    this.scene.add(key, key.target, rim, rim.target, fill);
  }

  // ----- floor: a calibration grid that fades out, a soft blue light pool, received shadows -----
  buildFloor() {
    const grid = new THREE.Mesh(
      new THREE.PlaneGeometry(40, 40),
      new THREE.ShaderMaterial({
        transparent: true, depthWrite: false,
        uniforms: { uColor: { value: new THREE.Color(0x8d9bff) }, uCenter: { value: new THREE.Vector2(0.8, -0.8) }, uOpacity: { value: 1 } },
        vertexShader: 'varying vec3 vW; void main(){ vec4 w = modelMatrix * vec4(position,1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
        fragmentShader: `uniform vec3 uColor; uniform vec2 uCenter; uniform float uOpacity; varying vec3 vW;
          float grid(vec2 p, float s){ vec2 c = p / s; vec2 g = abs(fract(c - 0.5) - 0.5) / fwidth(c); return 1.0 - min(min(g.x, g.y), 1.0); }
          void main(){
            float minor = grid(vW.xz, 0.5), major = grid(vW.xz, 2.5);
            float d = length(vW.xz - uCenter) / 7.5;
            float fade = 1.0 - smoothstep(0.15, 1.0, d);
            gl_FragColor = vec4(uColor, (minor * 0.07 + major * 0.16) * fade * uOpacity);
          }`,
      }),
    );
    grid.rotation.x = -Math.PI / 2; grid.position.y = FLOOR_Y; grid.renderOrder = -2;
    const pool = new THREE.Mesh(new THREE.PlaneGeometry(12, 12), new THREE.MeshBasicMaterial({ map: radialTex(this.renderer, 'rgba(64,85,232,0.32)', 'rgba(64,85,232,0)'), transparent: true, depthWrite: false, toneMapped: false }));
    pool.rotation.x = -Math.PI / 2; pool.position.set(0.8, FLOOR_Y + 0.002, -0.8); pool.renderOrder = -1;
    const shade = new THREE.Mesh(new THREE.PlaneGeometry(30, 30), new THREE.ShadowMaterial({ opacity: 0.34 }));
    shade.rotation.x = -Math.PI / 2; shade.position.y = FLOOR_Y + 0.004; shade.receiveShadow = true;
    this.floorShade = shade.material;
    this.scene.add(grid, pool, shade);
  }

  // ----- the demo page: 5 slabs that share one texture; each slab shows its own strip -----
  buildPage() {
    // The page is a website: part of its light is its own (emissive), the rest comes from the lamps.
    const front = new THREE.MeshStandardMaterial({ map: this.pageTex, emissiveMap: this.pageTex, emissive: 0xffffff, emissiveIntensity: 0.5, roughness: 0.62, metalness: 0 });
    const edge = new THREE.MeshStandardMaterial({ color: 0xece8de, roughness: 0.7, metalness: 0 });
    const back = new THREE.MeshStandardMaterial({ color: 0xd8d4ca, roughness: 0.8, metalness: 0 });
    this.page = new THREE.Group();
    this.scene.add(this.page);
    this.slabs = PARTS.map((part, i) => {
      const geo = new THREE.BoxGeometry(PW, slabH(i), PT);
      // Box face order: +x, -x, +y, -y, +z (front), -z. Front face uses vertices 16..19.
      const uv = geo.attributes.uv;
      const v0 = 1 - (part.top + part.h) / 100, v1 = 1 - part.top / 100;
      for (let k = 16; k < 20; k++) uv.setY(k, uv.getY(k) > 0.5 ? v1 : v0);
      uv.needsUpdate = true;
      const mesh = new THREE.Mesh(geo, [edge, edge, edge, edge, front, back]);
      mesh.castShadow = true; mesh.receiveShadow = false;
      mesh.name = `slab-${i}`;
      this.page.add(mesh);
      return { mesh, rest: V(0, slabY(i), 0), exploded: V(0, slabY(i) + (MID - i) * GAP, (i - MID) * DEPTH) };
    });
  }

  // ----- measuring instruments: scan line, cut lines, brackets, width dimension -----
  buildInstruments() {
    const g = new THREE.Group();
    this.scene.add(g);
    // scan line: a bright hairline with ticks at both ends and a soft light trailing above it
    this.scan = new THREE.Group();
    const line = bar(PW + 0.36, 0.012, COL.line);
    const tickL = bar(0.012, 0.12, COL.line), tickR = bar(0.012, 0.12, COL.line);
    tickL.position.x = -(PW / 2 + 0.18); tickR.position.x = PW / 2 + 0.18;
    const glow = new THREE.Mesh(new THREE.PlaneGeometry(PW, 0.55), new THREE.MeshBasicMaterial({ map: verticalGlowTex(), transparent: true, depthWrite: false, toneMapped: false, blending: THREE.AdditiveBlending }));
    glow.position.y = 0.275; glow.renderOrder = 4;
    this.scan.add(glow, line, tickL, tickR);
    this.scan.position.z = PT / 2 + 0.012;
    this.scanMats = [line.material, tickL.material, tickR.material, glow.material];
    g.add(this.scan);

    // cut lines at the 4 part boundaries
    this.cuts = PARTS.slice(1).map((part) => {
      const m = bar(PW + 0.3, 0.01, COL.yellow);
      m.position.set(0, PH / 2 - (PH * part.top) / 100, PT / 2 + 0.01);
      g.add(m);
      return m;
    });

    // corner brackets around the page (measure) and around the docked page (match)
    this.pageBrackets = brackets(COL.line, 0.24, 0.018);
    this.pageBrackets.position.z = PT / 2;
    g.add(this.pageBrackets);

    // width dimension line over the page
    this.dim = new THREE.Group();
    const dl = bar(PW, 0.008, '#C9CFEA'); const d1 = bar(0.008, 0.1, '#C9CFEA'); const d2 = bar(0.008, 0.1, '#C9CFEA');
    d1.position.x = -PW / 2; d2.position.x = PW / 2;
    this.dim.add(dl, d1, d2); this.dim.position.set(0, PH / 2 + 0.2, 0);
    this.dimMats = [dl.material, d1.material, d2.material];
    g.add(this.dim);
  }

  // ----- the Shopify theme editor that receives the slabs -----
  buildEditor() {
    const r = this.renderer;
    const e = new THREE.Group();
    e.position.copy(EDITOR_POS);
    this.scene.add(e);
    this.editor = e;
    const shape = roundedShape(EW, EH, 0.09);
    const body = new THREE.Mesh(
      new THREE.ExtrudeGeometry(shape, { depth: ED, bevelEnabled: false, curveSegments: 6 }),
      new THREE.MeshStandardMaterial({ color: 0xcfd3dd, roughness: 0.55, metalness: 0.05, transparent: true }),
    );
    body.position.z = -ED; body.castShadow = true;
    // The face is a screen: it gives off its own light (unlit), so its whites stay white.
    const face = new THREE.Mesh(
      unitUV(new THREE.ShapeGeometry(shape, 6), EW, EH),
      new THREE.MeshBasicMaterial({ map: drawEditor(r), transparent: true, toneMapped: false }),
    );
    face.position.z = 0.002;
    // Shadows of the flying slabs fall on the screen through this layer (it draws only the shadow).
    const shade = new THREE.Mesh(new THREE.PlaneGeometry(EW - 0.1, EH - 0.1), new THREE.ShadowMaterial({ opacity: 0.16, transparent: true }));
    shade.position.z = 0.003; shade.receiveShadow = true; shade.renderOrder = 3;
    e.add(body, face, shade);
    this.editorMats = [body.material, face.material];
    this.editorShade = shade.material;

    // section rows: highlight, blue bar and the text (dim until its slab docks)
    const rw = SIDE - 0.14, rh = ROW_H - 0.04;
    this.rows = PARTS.map((part, i) => {
      const y = EH / 2 - ROW_TOP - (i + 0.5) * ROW_H;
      const hi = new THREE.Mesh(unitUV(new THREE.ShapeGeometry(roundedShape(rw, rh, 0.03), 4), rw, rh), new THREE.MeshBasicMaterial({ color: COL.soft, transparent: true, opacity: 0, depthWrite: false, toneMapped: false }));
      hi.position.set(-EW / 2 + SIDE / 2, y, 0.006);
      const mark = bar(0.022, rh * 0.7, COL.blue); mark.position.set(-EW / 2 + 0.07 + 0.011, y, 0.009);
      const text = new THREE.Mesh(new THREE.PlaneGeometry(rw, rh), new THREE.MeshBasicMaterial({ map: drawRow(r, i, rw, rh), transparent: true, depthWrite: false, toneMapped: false }));
      text.position.set(-EW / 2 + SIDE / 2 + 0.02, y, 0.012);
      hi.renderOrder = 6; mark.renderOrder = 7; text.renderOrder = 8;
      e.add(hi, mark, text);
      return { hi, mark, text };
    });

    // "Draft theme" chip in the top bar
    const cw = 0.78, ch = 0.15;
    this.chip = new THREE.Mesh(new THREE.PlaneGeometry(cw, ch), new THREE.MeshBasicMaterial({ map: drawChip(r, 'DRAFT THEME', cw, ch, COL.yellow, COL.ink), transparent: true, depthWrite: false, toneMapped: false }));
    this.chip.position.set(EW / 2 - 0.1 - cw / 2, EH / 2 - BAR / 2, 0.01); this.chip.renderOrder = 8;
    e.add(this.chip);

    // registration: the original outline slides onto the draft; brackets close around it
    const pw = PW * DOCK_S, ph = PH * DOCK_S;
    this.ghost = new THREE.Group();
    const t = 0.012;
    for (const [w, h, x, y] of [[pw, t, 0, ph / 2], [pw, t, 0, -ph / 2], [t, ph, -pw / 2, 0], [t, ph, pw / 2, 0]]) {
      const m = bar(w, h, COL.line); m.position.set(x, y, 0); this.ghost.add(m);
    }
    e.add(this.ghost);
    this.dockBrackets = brackets(COL.line, 0.2, 0.016);
    this.dockBrackets.position.set(DOCK.x, DOCK.y, 0.08);
    e.add(this.dockBrackets);

  }

  // ----- hero depth: the original site in its own browser window (behind) and the draft on a phone (front) -----
  buildDepth() {
    const r = this.renderer;
    // Original: a browser window that shows the top of the demo store (it stays live while the draft is built)
    const ww = 3.3, crop = 980 / PAGE_PX, ph = (ww * 980) / 1200, cb = 0.22, wh = ph + cb;
    const win = new THREE.Group();
    const frameMat = new THREE.MeshStandardMaterial({ color: 0x1b1e29, roughness: 0.45, metalness: 0.2, transparent: true });
    const body = new THREE.Mesh(new THREE.ExtrudeGeometry(roundedShape(ww + 0.06, wh + 0.06, 0.08), { depth: 0.05, bevelEnabled: false, curveSegments: 6 }), frameMat);
    body.position.z = -0.05; body.castShadow = true;
    const { c, g } = canvas(1024, Math.round((1024 * cb) / ww));
    const H = c.height;
    g.fillStyle = '#1F2230'; g.fillRect(0, 0, 1024, H);
    ['#FF6159', '#FFBD2E', '#28C941'].forEach((col, i) => { g.fillStyle = col; g.beginPath(); g.arc(30 + i * 22, H / 2, 7, 0, Math.PI * 2); g.fill(); });
    roundRect(g, 300, H * 0.2, 424, H * 0.6, H * 0.3); g.fillStyle = '#2C3042'; g.fill();
    g.fillStyle = '#C9CFEA'; g.font = `500 ${Math.round(H * 0.34)}px ${FONT.body}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('aurelune.com', 512, H / 2 + 1);
    roundRect(g, 1024 - 176, H * 0.2, 156, H * 0.6, 6); g.fillStyle = 'rgba(141,155,255,0.18)'; g.fill();
    g.fillStyle = '#D3D9FF'; g.font = `500 ${Math.round(H * 0.28)}px ${FONT.mono}`; g.fillText('ORIGINAL', 1024 - 98, H / 2 + 1);
    const chrome = new THREE.Mesh(new THREE.PlaneGeometry(ww, cb), new THREE.MeshBasicMaterial({ map: texFrom(c, r), transparent: true, toneMapped: false }));
    chrome.position.set(0, wh / 2 - cb / 2, 0.002);
    const pageGeo = new THREE.PlaneGeometry(ww, ph);
    const uv = pageGeo.attributes.uv;
    for (let k = 0; k < uv.count; k++) uv.setY(k, uv.getY(k) > 0.5 ? 1 : 1 - crop);
    const page = new THREE.Mesh(pageGeo, new THREE.MeshBasicMaterial({ map: this.pageTex, transparent: true, toneMapped: false }));
    page.position.set(0, -cb / 2, 0.002);
    win.add(body, chrome, page);
    win.rotation.y = -0.12;
    this.scene.add(win);
    this.orig = { g: win, mats: [frameMat, chrome.material, page.material], rest: V(EDITOR_POS.x + 1.3, EDITOR_POS.y + 1.0, EDITOR_POS.z - 1.55) };

    // Phone: the draft theme at phone size, standing in front of the editor's right edge
    const pw = 0.86, sw = pw * 0.9, sh = (sw * 812) / 375, phh = sh + pw * 0.12;
    const phone = new THREE.Group();
    const bodyMat = new THREE.MeshStandardMaterial({ color: 0x15171e, roughness: 0.34, metalness: 0.4, transparent: true });
    const pb = new THREE.Mesh(new THREE.ExtrudeGeometry(roundedShape(pw, phh, pw * 0.15), { depth: 0.045, bevelEnabled: false, curveSegments: 8 }), bodyMat);
    pb.position.z = -0.045; pb.castShadow = true;
    const screen = new THREE.Mesh(unitUV(new THREE.ShapeGeometry(roundedShape(sw, sh, sw * 0.11), 8), sw, sh), new THREE.MeshBasicMaterial({ map: this.phoneTex, transparent: true, toneMapped: false }));
    screen.position.z = 0.002;
    const notch = new THREE.Mesh(unitUV(new THREE.ShapeGeometry(roundedShape(sw * 0.3, sw * 0.075, sw * 0.037), 6), 1, 1), new THREE.MeshBasicMaterial({ color: 0x0a0b10, transparent: true, toneMapped: false }));
    notch.position.set(0, sh / 2 - sw * 0.07, 0.004);
    phone.add(pb, screen, notch);
    phone.rotation.y = -0.2;
    this.scene.add(phone);
    this.phone = { g: phone, mats: [bodyMat, screen.material, notch.material], rest: V(EDITOR_POS.x + EW / 2 + 0.3, EDITOR_POS.y + 0.1, EDITOR_POS.z + 0.55) };
  }

  // ----- DOM labels: crisp text that follows 3D anchor points -----
  buildLabels() {
    const mk = (cls, html) => { const el = document.createElement('div'); el.className = `lbl ${cls}`; el.innerHTML = html; this.overlay.append(el); return { el, at: new THREE.Vector3(), o: 0, s: '' }; };
    this.lbl = {
      dim: mk('lbl--dim', '<span>1200 px</span>'),
      scan: mk('lbl--scan', '<span class="lbl__chip">Y <b>0000</b> PX</span>'),
      parts: PARTS.map((part, i) => mk('lbl--part', `<span class="lbl__num">${String(i + 1).padStart(2, '0')}</span><span class="lbl__name">${part.name}<small>${part.note ? `${part.note} · ` : ''}${part.px} px</small></span>`)),
    };
    this.lbl.scanNum = this.lbl.scan.el.querySelector('b');
  }

  // ---------- p -> everything ----------
  apply(p) {
    this.p = p;
    this.solveCamera(p);

    // Measure: brackets close, width line, scan passes, cuts and markers appear
    const intro = snap(win(p, 0.0, 0.05));
    const sec = win(p, 0.26, 0.34); // the explode starts: measuring marks leave
    this.pageBrackets.userData.set(PW, PH, 0.1 + 0.25 * (1 - intro) + 0.3 * sec, intro * (1 - sec));
    const dimO = win(p, 0.02, 0.06) * (1 - win(p, 0.24, 0.28));
    this.dimMats.forEach((m) => { m.opacity = dimO; }); this.dim.visible = dimO > 0.002;
    const s = win(p, 0.035, 0.215); // scan progress, linear (an instrument moves at constant speed)
    const scanO = win(p, 0.03, 0.04) * (1 - win(p, 0.215, 0.24));
    this.scan.position.y = PH / 2 - s * PH;
    this.scan.visible = scanO > 0.002;
    this.scanMats.forEach((m) => { m.opacity = scanO; });
    const pct = s * 100;
    this.cuts.forEach((m, k) => { const o = clamp01((pct - PARTS[k + 1].top) / 1.5) * (1 - sec); m.material.opacity = o; m.visible = o > 0.002; });

    // Section and Rebuild: slabs explode, then fly to the editor and dock
    const tmp = this._tmp || (this._tmp = new THREE.Vector3());
    const dockW = this._dock || (this._dock = new THREE.Vector3());
    this.slabs.forEach((sl, i) => {
      const e = ease(win(p, ...explodeWin(i)));
      const fl = win(p, ...flightWin(i));
      const f = ease(fl);
      tmp.lerpVectors(sl.rest, sl.exploded, e);
      dockW.set(EDITOR_POS.x + DOCK.x, EDITOR_POS.y + DOCK.y + slabY(i) * DOCK_S, EDITOR_POS.z + 0.004 + (PT * DOCK_S) / 2);
      const m = sl.mesh;
      m.position.lerpVectors(tmp, dockW, f);
      const arc = Math.sin(Math.PI * f);
      m.position.z += arc * 0.75; m.position.y += arc * 0.12;
      m.scale.setScalar(lerp(1, DOCK_S, f));
      m.rotation.set(arc * 0.05, -arc * 0.26, 0);
    });

    // Editor rises in, rows light when their slab lands, the draft chip appears
    const ea = snap(win(p, 0.485, 0.565));
    this.editor.position.set(EDITOR_POS.x, EDITOR_POS.y - 0.35 * (1 - ea), EDITOR_POS.z);
    this.editor.visible = ea > 0.002;
    this.editorMats.forEach((m) => { m.opacity = ea; m.depthWrite = ea > 0.5; });
    this.editorShade.opacity = 0.16 * ea;
    this.rows.forEach((row, i) => {
      const land = flightWin(i)[1];
      const lit = snap(win(p, land - 0.012, land + 0.014));
      row.text.material.opacity = ea * (0.3 + 0.7 * lit);
      row.hi.material.opacity = ea * lit;
      row.mark.material.opacity = ea * lit; row.mark.scale.y = Math.max(0.001, lit);
    });
    const ca = snap(win(p, 0.57, 0.6));
    this.chip.material.opacity = ca; this.chip.scale.setScalar(0.85 + 0.15 * ca); this.chip.visible = ca > 0.002;

    // Match: the original outline slides into register, brackets close
    const reg = snap(win(p, 0.765, 0.85));
    const gO = win(p, 0.755, 0.775) * (1 - 0.55 * win(p, 0.86, 0.92));
    this.ghost.position.set(DOCK.x + 0.26 * (1 - reg), DOCK.y + 0.2 * (1 - reg), 0.06 + 0.55 * (1 - reg));
    this.ghost.children.forEach((c) => { c.material.opacity = gO; }); this.ghost.visible = gO > 0.002;
    const bc = snap(win(p, 0.84, 0.9));
    this.dockBrackets.userData.set(PW * DOCK_S, PH * DOCK_S, 0.07 + 0.22 * (1 - bc), bc);
    // Hero depth: the original window settles in behind as the slabs land; the phone rises in at the match.
    if (this.orig) {
      const oa = snap(win(p, 0.6, 0.74));
      const o = this.orig;
      o.g.position.set(o.rest.x + 0.5 * (1 - oa), o.rest.y - 0.2 * (1 - oa), o.rest.z - 0.8 * (1 - oa));
      o.g.visible = oa > 0.002;
      o.mats.forEach((m) => { m.opacity = oa * (m === o.mats[0] ? 1 : 0.92); m.depthWrite = oa > 0.5; });
      const pa = snap(win(p, 0.82, 0.93));
      const ph = this.phone;
      ph.g.position.set(ph.rest.x + 0.15 * (1 - pa), ph.rest.y - 0.55 * (1 - pa), ph.rest.z + 0.2 * (1 - pa));
      ph.g.visible = pa > 0.002;
      ph.mats.forEach((m) => { m.opacity = pa; m.depthWrite = pa > 0.5; });
    }
    // The docked editor's floor shadow read as a dark blob under the window: lighten it once the slabs land.
    this.floorShade.opacity = 0.34 * (1 - 0.7 * smooth(win(p, 0.62, 0.85)));

    // ---- labels ----
    this.scene.updateMatrixWorld(true);
    const L = this.lbl;
    L.dim.at.set(0, PH / 2 + 0.2, 0); L.dim.o = dimO;
    L.scan.at.set(PW / 2 + 0.24, this.scan.position.y, PT / 2); L.scan.o = scanO;
    const px = String(Math.round(s * PAGE_PX)).padStart(4, '0');
    if (L.scan.s !== px) { L.scanNum.textContent = px; L.scan.s = px; }
    PARTS.forEach((part, i) => {
      const lab = L.parts[i];
      const m = this.slabs[i].mesh;
      // a marker appears when the scan line reaches the end of its part, and leaves when its slab flies
      const shown = clamp01((pct - (part.top + part.h) + 1.5) / 1.5);
      const leave = win(p, flightWin(i)[0] - 0.01, flightWin(i)[0] + 0.012);
      lab.o = shown * (1 - Math.max(leave, win(p, 0.49, 0.53)));
      lab.at.set(PW / 2 + 0.12, 0, 0).applyMatrix4(m.matrixWorld);
      const open = win(p, explodeWin(i)[0] + 0.03, explodeWin(i)[0] + 0.07) > 0.5;
      lab.el.classList.toggle('is-open', open);
    });
    this.placeLabels();
    // The score card (HTML, index.html .hxs) sits at the editor's lower-right corner: report it in host px.
    if (this.onCorner) {
      const c = this._corner || (this._corner = new THREE.Vector3());
      c.set(EW / 2, -EH / 2, 0).applyMatrix4(this.editor.matrixWorld).project(this.camera);
      this.onCorner((c.x * 0.5 + 0.5) * this.size.w, (-c.y * 0.5 + 0.5) * this.size.h, this.size.w, this.size.h);
    }
  }

  solveCamera(p) {
    const keys = KEYS[this.mode] || KEYS.hero;
    let i = 0;
    while (i < keys.length - 2 && p > keys[i + 1].p) i++;
    const a = keys[i], b = keys[i + 1];
    const t = smooth(clamp01((p - a.p) / (b.p - a.p)));
    const tg = this._tg || (this._tg = new THREE.Vector3());
    const dir = this._dir || (this._dir = new THREE.Vector3());
    tg.set(lerp(a.t[0], b.t[0], t), lerp(a.t[1], b.t[1], t), lerp(a.t[2], b.t[2], t));
    dir.set(lerp(a.d[0], b.d[0], t), lerp(a.d[1], b.d[1], t), lerp(a.d[2], b.d[2], t)).normalize();
    // pointer parallax: a small orbit around the target
    const yaw = this.pointer.sx * 0.07, pitch = -this.pointer.sy * 0.045;
    dir.applyAxisAngle(V(0, 1, 0), yaw);
    dir.y += pitch; dir.normalize();
    // phones: a little more room, so the original window and the phone stay inside the small stage
    const radius = lerp(a.r, b.r, t) * (this.mode === 'hero' && this.size.w < 768 ? 1.08 : 1);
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
    const all = [this.lbl.dim, this.lbl.scan, ...this.lbl.parts];
    for (const lab of all) {
      const o = lab.o;
      if (o < 0.01) { if (lab.vis !== false) { lab.el.style.opacity = '0'; lab.vis = false; } continue; }
      v.copy(lab.at).project(this.camera);
      const x = (v.x * 0.5 + 0.5) * w, y = (-v.y * 0.5 + 0.5) * h;
      lab.el.style.transform = `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, 0)`;
      lab.el.style.opacity = o.toFixed(3);
      lab.vis = true;
    }
  }

  // ---------- size, layout and the render loop ----------
  resize() {
    const rect = this.host.getBoundingClientRect();
    const w = Math.max(1, Math.round(rect.width)), h = Math.max(1, Math.round(rect.height));
    this.size = { w, h };
    const cs = getComputedStyle(this.host);
    const num = (name, d) => { const v = parseFloat(cs.getPropertyValue(name)); return Number.isFinite(v) ? v : d; };
    this.layout = { cx: num('--cx', 0.5), cy: num('--cy', 0.5), aw: num('--aw', 1) };
    this.renderer.setSize(w, h, false);
    const cam = this.camera;
    cam.aspect = w / h;
    cam.setViewOffset(w, h, (0.5 - this.layout.cx) * w, (0.5 - this.layout.cy) * h, w, h);
    cam.updateProjectionMatrix();
  }

  renderOnce() {
    this.renderer.render(this.scene, this.camera);
  }

  // Jump to p and draw now (review and still pictures).
  seek(p) {
    this.target = p;
    this.apply(p);
    this.renderOnce();
  }

  // Ask for p; the loop draws it on the next frame.
  setProgress(p) {
    this.target = clamp01(p);
    this.wake();
  }

  setPointer(x, y) {
    this.pointer.x = x; this.pointer.y = y;
    this.wake();
  }

  wake() {
    this.idle = 0;
    if (!this.running && this.visible && !document.hidden) { this.running = true; this.last = performance.now(); this.raf = requestAnimationFrame(this.tick); }
  }

  tick = (now) => {
    const dt = Math.min(0.05, (now - this.last) / 1000);
    this.last = now;
    this.frames.push(now); if (this.frames.length > 240) this.frames.shift();
    // the hero clock (if any) moves the target first
    const busy = this.onTick ? this.onTick(now) === true : false;
    const pt = this.pointer;
    const k = 1 - Math.exp(-dt * 5);
    pt.sx += (pt.x - pt.sx) * k; pt.sy += (pt.y - pt.sy) * k;
    const moving = busy || Math.abs(pt.x - pt.sx) > 0.0005 || Math.abs(pt.y - pt.sy) > 0.0005 || this.p !== this.target;
    this.apply(this.target);
    this.renderOnce();
    this.idle = moving ? 0 : this.idle + 1;
    if (this.visible && !document.hidden && this.idle < 30) this.raf = requestAnimationFrame(this.tick);
    else this.running = false;
  };

  fps() {
    const f = this.frames;
    if (f.length < 10) return 0;
    return Math.round(((f.length - 1) * 1000) / (f[f.length - 1] - f[0]));
  }

  observe() {
    if ('IntersectionObserver' in window) {
      this.io = new IntersectionObserver(([e]) => { this.visible = e.isIntersecting; if (this.visible) this.wake(); }, { rootMargin: '120px' });
      this.io.observe(this.host);
    }
    if ('ResizeObserver' in window) {
      this.ro = new ResizeObserver(() => { this.resize(); this.apply(this.target); this.renderOnce(); });
      this.ro.observe(this.host);
    }
    this.onVis = () => { if (!document.hidden) this.wake(); };
    document.addEventListener('visibilitychange', this.onVis);
  }

  dispose() {
    cancelAnimationFrame(this.raf);
    this.io?.disconnect(); this.ro?.disconnect();
    document.removeEventListener('visibilitychange', this.onVis);
    this.scene.traverse((o) => {
      o.geometry?.dispose();
      const mats = Array.isArray(o.material) ? o.material : o.material ? [o.material] : [];
      mats.forEach((m) => { m.map?.dispose(); m.dispose(); });
    });
    this.renderer.dispose();
  }
}

// Canvas text needs the web fonts first. Give up waiting after 1.5 s (fallback fonts still read well).
export function fontsReady() {
  if (!document.fonts) return Promise.resolve();
  const loads = ['600 40px "Sora"', '500 30px "IBM Plex Mono"', '600 30px "Inter"', '500 30px "Inter"', '400 26px "Oranienbaum"'].map((f) => document.fonts.load(f).catch(() => null));
  return Promise.race([Promise.all(loads), new Promise((r) => setTimeout(r, 1500))]);
}

export async function createScene(options) {
  const scene = new MechanismScene(options);
  await scene.init();
  return scene;
}
