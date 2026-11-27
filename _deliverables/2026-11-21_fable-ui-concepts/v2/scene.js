// V2 "Mainline": the yard model. One build's line as a long, low shelf model.
// Everything that moves or has a colour here is build data: one wagon per page, one crate per section,
// the train's place and the signal lamp follow the build's status.
import { S, build, isRunning, totals } from '../shared/core.js';
import { layout } from '../shared/pics.js';
import { makeStage, loadGLB, THREE } from '../shared/stage.js';

// ---------- where a build stands on the line (shared with the 2D board) ----------
export function placeOf(b) {
  const s = b.status;
  if (s === 'draft' || s === 'queued') return 'web';
  if (s === 'scaffolding') return 'prep';
  if (s === 'cloning') return 'build';
  if (s === 'qa_running') return 'check';
  if (s === 'fixing') return 'fix';
  if (s === 'converged' || s === 'checked') return 'store';
  if (s === 'exhausted') return 'exit';
  return b.history.length ? 'fix' : totals(b).built ? 'build' : 'web';     // paused, stopped, failed: held where it stopped
}
export const signalOf = (b) => (isRunning(b) ? 'work' : ['converged', 'checked'].includes(b.status) ? 'clear' : b.status === 'exhausted' ? 'caution' : ['blocked', 'failed', 'aborted'].includes(b.status) ? 'stop' : 'off');

// ---------- track geometry (x along the shelf, z toward the viewer) ----------
const A = 2.0, R = 1.1, X0 = 9.0, F = 0.55, PITCH = 0.84, BODY = 0.76;
const QA = (Math.PI * R) / 2, PER = 4 * A + 4 * QA;                   // quarter arc, loop length
const XF = Math.sqrt(R * R + 2 * R * F), TH = Math.asin(F / (R + F)); // the short curve that joins the main line to the loop
const LS = X0 - A - XF, LA = F * (Math.PI / 2 - TH), LIN = LS + LA, LOUT = LIN, PLAT = (X0 + A + XF) / 2 + 0.1;
const DJ = R * TH, DOUT = PER / 2 - DJ, DCHECK = QA + A, DFIX = DCHECK + PER / 2;
const put = (o, x, z, hx, hz) => { o.x = x; o.z = z; o.hx = hx; o.hz = hz; return o; };
/** The loop, from its left tip, far side first (CHECK is on the far side, FIX on the near side). */
function loopAt(d, o) {
  d = ((d % PER) + PER) % PER;
  if (d < QA) { const a = d / R; return put(o, -A - R * Math.cos(a), -R * Math.sin(a), Math.sin(a), -Math.cos(a)); }
  d -= QA; if (d < 2 * A) return put(o, -A + d, -R, 1, 0);
  d -= 2 * A; if (d < 2 * QA) { const a = d / R; return put(o, A + R * Math.sin(a), -R * Math.cos(a), Math.cos(a), Math.sin(a)); }
  d -= 2 * QA; if (d < 2 * A) return put(o, A - d, R, -1, 0);
  d -= 2 * A; const a = d / R; return put(o, -A - R * Math.sin(a), R * Math.cos(a), -Math.cos(a), -Math.sin(a));
}
function inAt(e, o) { if (e <= LS) return put(o, -X0 + e, 0, 1, 0); const p = (e - LS) / F; return put(o, -A - XF + F * Math.sin(p), -F + F * Math.cos(p), Math.cos(p), -Math.sin(p)); }
function outAt(e, o) { if (e >= LA) return put(o, A + XF + e - LA, 0, 1, 0); const p = (LA - e) / F; return put(o, A + XF - F * Math.sin(p), -F + F * Math.cos(p), Math.cos(p), Math.sin(p)); }
/** A point of the train: `e` is the distance inside the zone; a negative rest runs back into the zone before it. */
function trainAt(zone, e, o) {
  if (zone === 'in') return e > LIN ? loopAt(DJ + e - LIN, o) : inAt(Math.max(0, e), o);
  if (zone === 'loop') return e < DJ ? inAt(Math.max(0, LIN - (DJ - e)), o) : loopAt(e, o);
  return e < 0 ? loopAt(DOUT + e, o) : outAt(Math.min(e, LOUT), o);
}
class Rail extends THREE.Curve {
  constructor(fn, len, off) { super(); this.fn = fn; this.len = len; this.off = off; this.o = {}; }
  getPoint(t, out = new THREE.Vector3()) { const p = this.fn(t * this.len, this.o); return out.set(p.x - p.hz * this.off, 0.034, p.z + p.hx * this.off); }
}

const LOOK = {
  light: { board: 0x3a4c45, plat: 0x5f7269, sleeper: 0x51645b, rail: 0xe3eae5, deck: 0xd2dad4, hi: 0xffffff, gear: 0x16221e, slot: 0xa3b3aa, lamp: { work: 0x2457c5, clear: 0x14a04a, caution: 0xf0a202, stop: 0xd8362b, off: 0x7a8b83 }, sun: 2.1, env: 1.9 },
  dark: { board: 0x3b4f47, plat: 0x566a61, sleeper: 0x4b5f56, rail: 0xc3d0c8, deck: 0xb3c2b9, hi: 0xfff3c4, gear: 0x0b1411, slot: 0x71857c, lamp: { work: 0x7fa6ff, clear: 0x3ddc84, caution: 0xffc043, stop: 0xff6b5e, off: 0x54665e }, sun: 1.6, env: 1.5 },
};
const CAPCOL = { 1: 0xf0a202, 2: 0xd8362b };
const MAXI = 120;

/**
 * makeYard({ labels, onPick }) -> { host, ok, show(buildId, mode), sync(), theme(), pick(i) }
 * `host` is one element that the app moves into the screen that shows the model (so the canvas survives re-draws).
 */
export function makeYard({ labels = [], onPick = () => {} } = {}) {
  const host = document.createElement('div'); host.className = 'yard';
  host.innerHTML = `<div class="yard-gl"></div><div class="yard-tags" aria-hidden="true">${labels.map((l) => `<span class="ytag">${l}</span>`).join('')}<span class="ytip" hidden></span></div>`;
  const gl = host.firstChild, tags = [...host.querySelectorAll('.ytag')], tip = host.querySelector('.ytip');
  let stage = null, failed = false, ready = false, wanted = null, cur = null, mode = 'home', picked = -1, lampSig = '';
  let proto = null, post = null, wagons = [], items = [], crates, slots, caps, M = {};
  const T = { zone: 'in', d: 3 }, pt = {}, v3 = new THREE.Vector3(), q = new THREE.Quaternion(), m4 = new THREE.Matrix4(), sc = new THREE.Vector3(), col = new THREE.Color(), up = new THREE.Vector3(0, 1, 0);
  const look = () => LOOK[document.body.dataset.theme === 'dark' ? 'dark' : 'light'];

  function init() {
    if (stage || failed) return;
    if (new URLSearchParams(location.search).has('nogl')) { failed = true; return; }     // test switch: behave as if WebGL is missing
    stage = makeStage(gl, { maxDpr: 1.5 });
    if (!stage) { failed = true; return; }
    const { scene, renderer } = stage, L = look();
    renderer.shadowMap.enabled = true;            // not through the kit's `shadows: true`: that asks for a shadow type r183 warns about
    renderer.toneMapping = THREE.NeutralToneMapping;
    // Soft sky light + one sun + a weak fill. (RoomEnvironment through PMREMGenerator makes three.js print a shader warning here.)
    scene.add((M.sky = new THREE.HemisphereLight(0xffffff, 0x2f3d38, L.env)));
    const fill = new THREE.DirectionalLight(0xffffff, 0.5); fill.position.set(8, 5, 10); scene.add(fill);
    const sun = (M.sun = new THREE.DirectionalLight(0xffffff, L.sun)); sun.position.set(-7, 12, 8); sun.castShadow = true; sun.shadow.mapSize.set(1024, 1024);
    Object.assign(sun.shadow.camera, { left: -11.5, right: 11.5, top: 6, bottom: -6, near: 2, far: 40 }); sun.shadow.bias = -0.0006; sun.shadow.normalBias = 0.03; sun.shadow.radius = 3;
    scene.add(sun);
    const std = (c, r = 0.86) => new THREE.MeshStandardMaterial({ color: c, roughness: r, metalness: 0 });
    Object.assign(M, { board: std(L.board, 0.95), plat: std(L.plat, 0.9), sleeper: std(L.sleeper, 0.9), rail: std(L.rail, 0.55), slot: std(L.slot, 0.9), hi: std(L.hi, 0.6), crate: std(0xffffff, 0.74), cap: std(0xffffff, 0.6), lamp: new THREE.MeshBasicMaterial({ color: L.lamp.off }) });
    const add = (geo, m, x, y, z, shadow) => { const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); o.receiveShadow = true; o.castShadow = !!shadow; scene.add(o); return o; };
    add(new THREE.BoxGeometry(2 * X0 + 1.6, 0.26, 4.1), M.board, 0, -0.13, -0.22);
    add(new THREE.BoxGeometry(4.5, 0.13, 0.9), M.plat, -PLAT, 0.065, -1.0, true);
    add(new THREE.BoxGeometry(4.5, 0.13, 0.9), M.plat, PLAT, 0.065, -1.0, true);
    add(new THREE.BoxGeometry(2 * A - 0.3, 0.13, 2 * R - 1.0), M.plat, 0, 0.065, 0, true);
    for (const x of [-X0 - 0.06, X0 + 0.06]) add(new THREE.BoxGeometry(0.09, 0.2, 0.5), M.plat, x, 0.1, 0, true);
    const paths = [[inAt, LIN, 64, false], [loopAt, PER, 200, true], [outAt, LOUT, 64, false]], sl = [];
    for (const [fn, len, seg, closed] of paths) {
      for (const off of [-0.13, 0.13]) add(new THREE.TubeGeometry(new Rail(fn, len, off), seg, 0.021, 5, closed), M.rail, 0, 0, 0, true);
      for (let d = 0.15; d < len; d += 0.3) { fn(d, pt); sl.push([pt.x, pt.z, Math.atan2(-pt.hz, pt.hx)]); }
    }
    const sleepers = new THREE.InstancedMesh(new THREE.BoxGeometry(0.075, 0.02, 0.42), M.sleeper, sl.length);
    sl.forEach(([x, z, a], i) => sleepers.setMatrixAt(i, m4.makeRotationY(a).setPosition(x, 0.01, z)));
    sleepers.receiveShadow = true; scene.add(sleepers);
    const unit = new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0);
    slots = new THREE.InstancedMesh(unit, M.slot, MAXI); crates = new THREE.InstancedMesh(unit, M.crate, MAXI); caps = new THREE.InstancedMesh(unit, M.cap, MAXI);
    for (const m of [slots, crates, caps]) { m.count = 0; m.frustumCulled = false; scene.add(m); }
    crates.castShadow = true; crates.receiveShadow = true;
    stage.camera = new THREE.PerspectiveCamera(18, 4, 1, 90);
    stage.onResize = fit; stage.onFrame = frame; theme();
    Promise.all([loadGLB('./models/wagon.glb'), loadGLB('./models/signal.glb')]).then(([w, s]) => {
      proto = w.getObjectByName('wagon') || w; post = s.getObjectByName('signal') || s;
      proto.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; if (o.name === 'deck') M.deck = o.material; else M.gear = o.material; } });
      post.traverse((o) => { if (o.isMesh) { o.castShadow = true; if (o.name === 'lamp') o.material = M.lamp; else M.post = o.material; } });
      scene.add(post); ready = true; theme();
      if (wanted) show(...wanted);
    }).catch(() => { failed = true; });
  }

  const FIT = [[-9.9, 0, 1.85], [9.9, 0, 1.85], [-9.9, 0, -2.3], [9.9, 0, -2.3], [-9.9, 1.2, -2.3], [9.9, 1.2, -2.3]].map((p) => new THREE.Vector3(...p));
  /** Frames the whole shelf: a wide, low strip looks from lower down, a taller box from higher up. */
  function fit(w, h) {
    const cam = stage.camera, k = Math.min(1, Math.max(0, (w / h - 3) / 2.6)), el = ((41 - 13 * k) * Math.PI) / 180;
    cam.position.set(0, 0.2 + Math.sin(el) * 26, -0.2 + Math.cos(el) * 26); cam.lookAt(0, 0.2, -0.2);
    let lo = 5, hi = 55;
    for (let i = 0; i < 16; i++) {
      cam.fov = (lo + hi) / 2; cam.updateProjectionMatrix(); cam.updateMatrixWorld();
      let mx = 0, top = 0, bot = 0; for (const p of FIT) { v3.copy(p).project(cam); mx = Math.max(mx, Math.abs(v3.x)); top = Math.max(top, v3.y); bot = Math.min(bot, v3.y); }
      if (mx > 0.97 || top > 0.92 || bot < -0.74) lo = cam.fov; else hi = cam.fov;
    }
    cam.fov = hi; cam.updateProjectionMatrix();
  }

  function theme() {
    if (!stage) return; const L = look();
    for (const k of ['board', 'plat', 'sleeper', 'rail', 'slot', 'hi', 'deck', 'gear', 'post']) if (M[k]) M[k].color.setHex(L[k] ?? L.gear);
    M.sun.intensity = L.sun; M.sky.intensity = L.env; lampSig = ''; lamp(); stage.invalidate();
  }
  function lamp() { const b = build(cur), sig = b ? signalOf(b) : 'off'; if (sig !== lampSig) { lampSig = sig; M.lamp.color.setHex(look().lamp[sig]); return true; } return false; }

  // ---------- the train: wagons (pages) and their crates (sections) ----------
  function load(b) {
    wagons.forEach((w) => stage.scene.remove(w));
    wagons = b.pages.map((p, i) => { const w = proto.clone(); w.userData.i = i; stage.scene.add(w); return w; });
    items = []; picked = -1; tip.hidden = true;
    b.pages.forEach((p, wi) => {
      const secs = layout(b, p.route).sections, cols = Math.ceil(secs.length / 2), px = Math.min(0.18, 0.72 / cols);
      secs.forEach((s, si) => {
        const c = si >> 1, edge = /^(Header|Footer)$/.test(s.name);
        items.push({ wi, x: ((cols - 1) / 2 - c) * px, z: si % 2 ? 0.105 : -0.105, w: px - 0.03, h: 0.07 + (Math.min(78, s.h) / 78) * 0.17, color: edge ? b.palette.ink : (si >> 1) % 2 ? b.palette.b : b.palette.a, on: false, cap: 0, g: 0 });
      });
    });
    const n = Math.min(MAXI, items.length); slots.count = crates.count = caps.count = n;
    items.slice(0, n).forEach((it, k) => { crates.setColorAt(k, col.set(it.color)); caps.setColorAt(k, col.set(0xffffff)); });
    crates.instanceColor.needsUpdate = true;
  }
  /** Reads the build into the crates. Returns true when something changed. */
  function read(b) {
    let k = 0, dirty = false;
    for (const p of b.pages) {
      const L = b.history.length ? layout(b, p.route, { draft: true }).sections : null;
      for (let si = 0; si < p.sections.length; si++) {
        const it = items[k]; if (!it) return dirty;
        const on = si < p.built, cap = on && L ? (L[si].missing ? 2 : L[si].flaw || L[si].drift ? 1 : 0) : 0;
        if (it.on !== on || it.cap !== cap) { it.on = on; it.cap = cap; dirty = true; if (cap) caps.setColorAt(k, col.setHex(CAPCOL[cap])); }
        k++;
      }
    }
    if (dirty && caps.instanceColor) caps.instanceColor.needsUpdate = true;
    return dirty;
  }
  const circling = (b) => mode === 'home' && !S.frozen && ['qa_running', 'fixing'].includes(b.status);
  function goal(b) {
    const len = (b.pages.length - 1) * PITCH + BODY, place = placeOf(b), dWeb = Math.min(LIN - 0.05, Math.max(len + 0.15, X0 - PLAT + len / 2));
    if (place === 'web' || place === 'prep') return { zone: 'in', d: dWeb };
    if (place === 'build') return { zone: 'in', d: mode === 'home' && isRunning(b) ? dWeb + (LIN - 0.02 - dWeb) * totals(b).written : LIN - 0.02 };
    if (place === 'check') return { zone: 'loop', d: PER + DCHECK + len / 2 };
    if (place === 'fix') return { zone: 'loop', d: PER + DFIX + len / 2 };
    if (place === 'exit') return { zone: 'out', d: 1.5 };
    return { zone: 'out', d: Math.min(LOUT - 0.25, LA + PLAT - A - XF + len / 2) };
  }
  function snap(b) { Object.assign(T, goal(b)); for (const it of items) it.g = it.on ? 1 : 0; }
  /** Moves the train and grows the crates. Returns true while something is still moving. */
  function step(dt) {
    const b = build(cur); if (!b) return false;
    if (!stage.motion) { snap(b); return false; }
    let moving = false;
    for (const it of items) { const t = it.on ? 1 : 0; if (Math.abs(it.g - t) > 0.004) { it.g += (t - it.g) * Math.min(1, dt * 7); moving = true; } else it.g = t; }
    const G = goal(b), v = 2.6 * dt, order = { in: 0, loop: 1, out: 2 };
    if (order[G.zone] < order[T.zone]) { Object.assign(T, G); return true; }
    if (T.zone === 'in') {
      if (G.zone === 'in') { if (T.d < G.d - 0.004) { T.d = Math.min(G.d, T.d + v); moving = true; } else T.d = G.d; }
      else { T.d += v; moving = true; if (T.d >= LIN) { T.zone = 'loop'; T.d = DJ + T.d - LIN; } }
    } else if (T.zone === 'loop') {
      if (circling(b)) { T.d += 0.55 * dt; moving = true; }
      else {
        const rem = ((((G.zone === 'loop' ? G.d : DOUT) - T.d) % PER) + PER) % PER;
        if (G.zone === 'loop' && (rem < 0.004 || rem > PER - 0.004)) { /* standing at its station */ }
        else if (rem <= v) { if (G.zone === 'loop') T.d += rem; else { T.zone = 'out'; T.d = v - rem; } moving = true; }
        else { T.d += v; moving = true; }
      }
      if (T.zone === 'loop' && T.d > 2 * PER + 9) T.d -= PER;
    } else if (T.d < G.d - 0.004) { T.d = Math.min(G.d, T.d + v); moving = true; } else T.d = G.d;
    return moving;
  }
  function place() {
    wagons.forEach((w, i) => { trainAt(T.zone, T.d - BODY / 2 - i * PITCH, pt); w.position.set(pt.x, 0.05, pt.z); w.rotation.y = Math.atan2(-pt.hz, pt.hx); });
    const n = crates.count;
    for (let k = 0; k < n; k++) {
      const it = items[k], w = wagons[it.wi]; if (!w) continue;
      q.setFromAxisAngle(up, w.rotation.y); v3.set(it.x, 0.1925, it.z).applyQuaternion(q).add(w.position);
      slots.setMatrixAt(k, m4.compose(v3, q, sc.set(it.w, 0.012, 0.17)));
      const h = it.h * it.g; crates.setMatrixAt(k, m4.compose(v3, q, it.g > 0.01 ? sc.set(it.w, h, 0.17) : sc.set(0, 0, 0)));
      v3.y += h; caps.setMatrixAt(k, m4.compose(v3, q, it.cap && it.g > 0.5 ? sc.set(it.w + 0.012, 0.03, 0.182) : sc.set(0, 0, 0)));
    }
    slots.instanceMatrix.needsUpdate = crates.instanceMatrix.needsUpdate = caps.instanceMatrix.needsUpdate = true;
    crates.boundingSphere = null;               // the crates moved: the pointer test must measure them again
    if (post) {                                   // the signal stands just ahead of the train, off the track
      trainAt(T.zone, T.d + 0.5, pt);
      let ox = 0, oz = -0.52; if (T.zone === 'loop' && Math.abs(pt.x) > A) { const dx = pt.x - Math.sign(pt.x) * A, l = Math.hypot(dx, pt.z) || 1; ox = (dx / l) * 0.52; oz = (pt.z / l) * 0.52; }
      post.position.set(pt.x + ox, 0, pt.z + oz); post.visible = wagons.length > 0;
    }
  }
  function tagsAt() {
    tags.forEach((el, i) => { const p = stage.project(v3.set((i - 1) * PLAT, -0.26, 1.83)); el.style.transform = `translate(${p.x.toFixed(1)}px,${p.y.toFixed(1)}px) translate(-50%,6px)`; });
    const w = wagons[picked]; if (w) { const p = stage.project(v3.copy(w.position).setY(0.85)); tip.style.transform = `translate(${p.x.toFixed(1)}px,${p.y.toFixed(1)}px) translate(-50%,-100%)`; }
  }
  function frame(dt) { if (!ready || !cur) return tagsAt(); const moving = step(dt); place(); tagsAt(); if (moving && !stage.continuous) stage.play(0.3); }

  function show(id, m) {
    init(); if (failed) return; wanted = [id, m]; if (!ready) return;
    const b = build(id); if (!b) return;
    const fresh = id !== cur || m !== mode; cur = id; mode = m;
    if (fresh) load(b);
    read(b); if (fresh) snap(b);
    lamp(); stage.continuous = circling(b); stage.play(0.5);
  }
  /** Called once a second and after each re-draw: follow the build data. */
  function sync() {
    if (!ready || !cur || !host.isConnected) return; const b = build(cur); if (!b) return;
    const changed = read(b) | lamp(), G = goal(b); stage.continuous = circling(b);
    if (changed || G.zone !== T.zone || Math.abs(G.d - T.d) > 0.01) stage.play(1);
  }
  function pick(i, quiet) {
    if (!ready || i === picked) return; picked = i;
    wagons.forEach((w, k) => w.traverse((o) => { if (o.name === 'deck') o.material = k === i ? M.hi : M.deck; }));
    const b = build(cur), p = b && b.pages[i]; tip.hidden = !p; if (p) tip.textContent = `${p.name} ${p.built}/${p.planned}`;
    stage.invalidate(); if (!quiet) onPick(i);
  }
  const ray = new THREE.Raycaster(), ndc = new THREE.Vector2();
  host.addEventListener('pointermove', (e) => {
    if (!ready || !wagons.length) return; const r = gl.getBoundingClientRect();
    ray.setFromCamera(ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1), stage.camera);
    const hit = ray.intersectObjects([...wagons, crates], true)[0]; let i = -1;
    if (hit) { if (hit.object === crates) i = items[hit.instanceId].wi; else { let o = hit.object; while (o && o.userData.i == null) o = o.parent; i = o ? o.userData.i : -1; } }
    pick(i);
  });
  host.addEventListener('pointerleave', () => pick(-1));

  return { host, get ok() { init(); return !failed; }, show, sync, theme, pick: (i) => pick(i, true) };
}
