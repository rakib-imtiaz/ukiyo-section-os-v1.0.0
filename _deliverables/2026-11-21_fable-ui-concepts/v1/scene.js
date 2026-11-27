// Register: the proofing bed (three.js through the shared stage).
// On the bed lies the page of "your website" (grey blocks, one per section). Above it float three thin plates,
// one per check: every section is there / same words / buttons and menus work the same. Each plate carries the
// draft theme's sections. A plate sits off true by (1 - its score), each in its own direction, so a build that
// matches well reads as one dark, sharp page and a poor one shows coloured fringes. A missing section is a hole.
// Every shape is build data. Nothing moves while idle.
import { makeStage, loadGLB, THREE } from '../shared/stage.js';
import { layout } from '../shared/pics.js';

const U = 0.01, PW = 3.2, TOP = -1.7, BW = 4.4, BD = 4.6;        // 1 unit = 100 page units; sizes match models.js
const DIRS = [[0, -1], [0.866, 0.5], [-0.866, 0.5]];             // the same three directions as the 2D mark
const SHIFT = 0.7, EXTRA = 0.12, RAD = Math.PI / 180;
const ROOM = [118, 100];                                         // px kept free left and right of the bed for the labels
const INK = [0x00a3b4, 0xe6397f, 0xf5b800];
const LOOK = {
  light: { bg: 0xdad9d2, bed: 0xe9e8e2, rim: 0xcdccc5, notch: 0x17181c, pin: 0x55575f, sheet: 0xfcfbf7, block: 0xc9c8c2, film: 0x8e9097, dim: 1 },
  dark: { bg: 0x0b0c0f, bed: 0x15171c, rim: 0x23262d, notch: 0x8e9097, pin: 0xa0a2aa, sheet: 0x1f2229, block: 0x353943, film: 0x7a7d86, dim: 0.45 },
};
const NOTES = ['extra block', 'words differ', 'buttons differ'];
/** Which plate a flawed section sits further off on: 0 presence, 1 words, 2 buttons, -1 none. */
const flawPlate = (s) => (s.flaw === 'Extra section' ? 0 : s.drift || s.flaw === 'Text drift' ? 1 : s.flaw && s.flaw !== 'Missing section' ? 2 : -1);
/**
 * What the bed shows for one page, as plain data: each section of the website, whether the draft theme has it,
 * and which plate it sits further off on. The screen uses the same report for its words.
 */
export function pageReport(b, route) {
  const L0 = layout(b, route), L1 = layout(b, route, { draft: true }), checked = b.history.length > 0;
  const rows = L0.sections.map((o, i) => {
    const s = L1.sections[i], fp = s.missing ? -1 : flawPlate(s);
    return { o, s, fp, note: s.missing ? (o.written ? 'missing' : 'not written') : checked && fp >= 0 ? NOTES[fp] : '', k: s.missing ? 'x' : fp >= 0 ? 'cmy'[fp] : '' };
  });
  return { L0, rows, written: rows.filter((r) => !r.s.missing).length };
}
const ease = (k) => 1 - Math.pow(1 - k, 3);
const now = () => performance.now() / 1000;

/** Returns the bed, or null when WebGL is missing (the caller then draws the 2D register mark instead). */
export function makeBed() {
  const host = document.createElement('div'); host.className = 'bed-host'; host.setAttribute('role', 'img');
  const stage = makeStage(host, { maxDpr: 1.5 });
  if (!stage) return null;
  const labels = document.createElement('div'); labels.className = 'bed-labels'; labels.setAttribute('aria-hidden', 'true'); host.appendChild(labels);

  const scene = stage.scene, cam = (stage.camera = new THREE.PerspectiveCamera(28, 1, 0.1, 60));
  scene.background = new THREE.Color();
  scene.add(new THREE.HemisphereLight(0xffffff, 0x8f8f8a, 2.2));
  const sun = new THREE.DirectionalLight(0xffffff, 1.15); sun.position.set(1.6, 4, 1.4); scene.add(sun);

  const std = (o) => new THREE.MeshStandardMaterial({ roughness: 1, metalness: 0, ...o });
  const ink = () => std({ transparent: true, depthWrite: false });
  const mats = {
    bed: std(), rim: std(), notch: std(), pin: std({ roughness: 0.5 }), sheet: std(), block: std(),
    film: std({ transparent: true, opacity: 0.6, depthWrite: false }), plate: INK.map(ink), frame: INK.map(ink),
  };
  const unit = new THREE.BoxGeometry(1, 1, 1);
  const slab = (mat, w, h, d, x, y, z, order = 0) => { const m = new THREE.Mesh(unit, mat); m.scale.set(w, h, d); m.position.set(x, y, z); m.renderOrder = order; return m; };
  const props = new THREE.Group(), sheet = new THREE.Group(), film = new THREE.Group();
  const plates = INK.map((_, k) => { const g = new THREE.Group(); g.position.y = 0.09 + k * 0.07; return g; });
  film.position.y = 0.09;
  scene.add(props, sheet, film, ...plates);

  // the fixed props come from the .glb files built from models.js
  Promise.all([loadGLB('./models/bed.glb'), loadGLB('./models/pin.glb')])
    .catch(() => import('./models.js').then(({ MODELS }) => [MODELS.bed(), MODELS.pin()]))
    .then(([bedModel, pinModel]) => {
      const dress = (root) => root.traverse((o) => { if (o.isMesh && mats[o.material.name]) o.material = mats[o.material.name]; });
      dress(bedModel); dress(pinModel); props.add(bedModel);
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) { const p = pinModel.clone(); p.position.set(sx * (BW / 2 - 0.2), 0, sz * (BD / 2 - 0.2)); props.add(p); }
      stage.invalidate();
    });

  const cur = { key: '', sig: '', sk: '' };
  const off = { active: false, from: [[0, 0], [0, 0], [0, 0]], to: [[0, 0], [0, 0], [0, 0]], t0: 0, dur: 0 };
  const view = { k: 0, active: false, from: 0, to: 0, t0: 0, dur: 0.7 };
  let anchors = [], roomy = true;

  function label(text, cls, x, z, tone) {
    const el = document.createElement('span'); el.className = cls; el.textContent = text; if (tone) el.dataset.k = tone;
    labels.appendChild(el); anchors.push({ el, v: new THREE.Vector3(x, 0.03, z) });
  }
  function placeLabels() {
    for (const a of anchors) { const p = stage.project(a.v); a.el.style.left = p.x.toFixed(1) + 'px'; a.el.style.top = p.y.toFixed(1) + 'px'; }
  }

  /** Lay the page and its plates out again (the build, the page or the set of written sections changed). */
  function rebuild(b, R) {
    sheet.clear(); film.clear(); plates.forEach((g) => g.clear()); labels.textContent = ''; anchors = [];
    const L0 = R.L0, H = L0.height * U, zc = TOP + H / 2, bw = PW - 0.14, lx = BW / 2 + 0.04, say = [];
    sheet.add(slab(mats.sheet, PW, 0.03, H, 0, 0.015, zc));
    for (const { o, s, fp, note, k } of R.rows) {
      const z = TOP + (o.y + o.h / 2) * U, d = o.h * U - 0.06;
      sheet.add(slab(mats.block, bw, 0.012, d, 0, 0.036, z));
      if (!s.missing) {
        film.add(slab(mats.film, bw, 0.02, d, 0, 0, z, 1));
        plates.forEach((g, i) => { const far = fp === i ? EXTRA : 0; g.add(slab(mats.plate[i], bw, 0.024, d, DIRS[i][0] * far, 0.012, z + DIRS[i][1] * far, 2 + i)); });
      }
      label(o.name, 'bl', -lx, z);
      if (note) { if (R.written) label(note, 'bn', lx, z, k); say.push(`${o.name}: ${note}`); }
    }
    if (!R.written) label('page not written', 'bn', lx, zc, 'x');
    const f = 0.02;   // each plate's own outline, so a plate reads as one sheet even where it has holes
    plates.forEach((g, i) => {
      const m = mats.frame[i], o = 2 + i;
      g.add(slab(m, PW, 0.008, f, 0, 0.004, TOP + f / 2, o), slab(m, PW, 0.008, f, 0, 0.004, TOP + H - f / 2, o),
        slab(m, f, 0.008, H - 2 * f, -PW / 2 + f / 2, 0.004, zc, o), slab(m, f, 0.008, H - 2 * f, PW / 2 - f / 2, 0.004, zc, o));
    });
    host.setAttribute('aria-label', `Proofing bed: ${b.name}, ${L0.page.name} page. ${R.written} of ${R.rows.length} sections are in the draft theme.${say.length ? ' ' + say.join('. ') + '.' : ''}`);
  }

  /** Send the three plates to the places their scores ask for. */
  function aim(subs, dur) {
    plates.forEach((g, k) => {
      g.visible = !!subs; off.from[k] = [g.position.x, g.position.z];
      const o = subs ? (1 - subs[k]) * SHIFT : 0; off.to[k] = [DIRS[k][0] * o, DIRS[k][1] * o];
    });
    film.visible = !subs;
    Object.assign(off, { dur, t0: now(), active: true });
  }

  const target = new THREE.Vector3(0, 0.08, 0), dir = new THREE.Vector3(), up = new THREE.Vector3(), right = new THREE.Vector3(), cup = new THREE.Vector3(), p = new THREE.Vector3();
  /** Tilted view (k = 0) or straight down (k = 1). The distance is solved so the whole bed always fits. */
  function placeCamera() {
    const k = view.k, el = (55 + 34.7 * k) * RAD, yaw = -12 * (1 - k) * RAD;
    dir.set(Math.sin(yaw) * Math.cos(el), Math.sin(el), Math.cos(yaw) * Math.cos(el));
    up.set(-Math.sin(yaw), 0, -Math.cos(yaw));
    right.crossVectors(up, dir).normalize(); cup.crossVectors(dir, right);
    const tv = Math.tan(14 * RAD), th = tv * cam.aspect, m = 0.96; let d = 0, rl = 0.9, rr = 0.9;
    for (let pass = 0; pass < 3; pass++) {            // the label room is fixed in px, so solve it against the distance
      const hw = BW / 2 + (rl + rr) / 2; target.x = (rr - rl) / 2; d = 0;
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) for (const y of [0, 0.3]) {
        p.set(sx * hw, y - target.y, (sz * BD) / 2);
        const z = p.dot(dir); d = Math.max(d, Math.abs(p.dot(right)) / (th * m) + z, Math.abs(p.dot(cup)) / (tv * m) + z);
      }
      const ppu = stage.h / (2 * d * tv); rl = (roomy ? ROOM[0] : 6) / ppu; rr = (roomy ? ROOM[1] : 6) / ppu;
    }
    cam.position.copy(target).addScaledVector(dir, d); cam.up.copy(up); cam.lookAt(target); cam.updateMatrixWorld();
  }

  stage.onResize = placeCamera;
  stage.onFrame = (dt, t) => {
    let more = false;
    if (off.active) {
      const k = !stage.motion || !off.dur ? 1 : Math.min(1, Math.max(0, (t - off.t0) / off.dur)), e = ease(k);
      plates.forEach((g, i) => { g.position.x = off.from[i][0] + (off.to[i][0] - off.from[i][0]) * e; g.position.z = off.from[i][1] + (off.to[i][1] - off.from[i][1]) * e; });
      if (k >= 1) off.active = false; else more = true;
    }
    if (view.active) {
      const k = !stage.motion ? 1 : Math.min(1, Math.max(0, (t - view.t0) / view.dur));
      view.k = view.from + (view.to - view.from) * ease(k); placeCamera();
      if (k >= 1) view.active = false; else more = true;
    }
    placeLabels();
    if (more) stage.invalidate();
  };
  placeCamera();

  return {
    host,
    /** Move the canvas into the slot the screen just drew. */
    mount(slot) { if (host.parentNode !== slot) slot.appendChild(host); stage.invalidate(); },
    /** Show one page of one build. Call again any time: it only re-lays-out or glides when the data changed. */
    show(b, route) {
      const R = pageReport(b, route), subs = b.history.length ? b.history[b.history.length - 1].sub : null;
      const key = `${b.id}|${R.L0.page.route}`, sig = R.rows.map((r) => (r.s.missing ? 'x' : r.fp)).join(), sk = subs ? subs.join() : '';
      const fresh = key !== cur.key;
      if (fresh || sig !== cur.sig || !sk !== !cur.sk) rebuild(b, R);
      if (fresh || sk !== cur.sk) aim(subs, !cur.key ? 0 : fresh ? 0.5 : 1.2);   // a new page settles in 0.5 s; a checked round glides in 1.2 s
      if (fresh || sig !== cur.sig || sk !== cur.sk) stage.invalidate();
      Object.assign(cur, { key, sig, sk });
    },
    /** Section names and notes beside the bed (the large bed), or none (the small bed: the screen lists them). */
    setLabels(on) { if (on === roomy) return; roomy = on; labels.hidden = !on; placeCamera(); stage.invalidate(); },
    setView(name) {
      const to = name === 'top' ? 1 : 0; if (to === view.to) return;
      Object.assign(view, { from: view.k, to, t0: now(), active: true }); stage.invalidate();
    },
    theme(dark) {
      const L = dark ? LOOK.dark : LOOK.light;
      scene.background.setHex(L.bg);
      for (const k of ['bed', 'rim', 'notch', 'pin', 'sheet', 'block', 'film']) mats[k].color.setHex(L[k]);
      INK.forEach((hex, k) => [mats.plate[k], mats.frame[k]].forEach((m, j) => {
        m.color.setHex(hex).multiplyScalar(L.dim);
        m.blending = dark ? THREE.AdditiveBlending : THREE.MultiplyBlending; m.premultipliedAlpha = !dark; m.opacity = j ? 0.8 : 1; m.needsUpdate = true;
      }));
      stage.invalidate();
    },
  };
}
