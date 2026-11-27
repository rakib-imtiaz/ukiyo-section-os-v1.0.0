// V3 "Loom": the 3D loom. Every thread shows build data.
//   warp  = one band of long threads per page, as long as the page has sections
//   weft  = a few picks of raised stitches for each section that is written (plain weave: over, under, over…)
//   bare  = warp with no stitches: sections that are still to write
//   flaw  = a loose thread and a knot at the page and section where the copy differs from the website
//   fell  = a thin bar at each page's progress front; the shuttle rests at the page in work
import { makeStage, loadGLB, THREE } from '../shared/stage.js';
import { layout } from '../shared/pics.js';
import { esc } from '../shared/core.js';

/** The cloth of one build: per page, the state of every section slot. The 2D drawdown and the 3D loom both use it. */
export function cloth(b) {
  return b.pages.map((p) => {
    const L = layout(b, p.route, { draft: true });
    return {
      name: p.name, route: p.route, planned: p.planned, built: p.built,
      cells: L.sections.map((s) => {
        const flawed = s.written && (s.flaw || s.drift || s.missing);
        return { name: s.name, st: !s.written ? 'bare' : !flawed ? 'woven' : s.missing ? 'hole' : 'flaw', kind: flawed ? s.flaw || (s.missing ? 'Missing section' : 'Text drift') : '' };
      }),
    };
  });
}

const WARP = 10, PICKS = 4, PER = PICKS * (WARP / 2);          // threads per page, picks per section, stitches per section
const BAND = 1.25, GAP = 0.36, SEC = 0.3, FRONT = 0.5, BACK = 0.62, BY = -0.168;
const RW = 0.02, RS = 0.03, SP = BAND / WARP, PD = (SEC * 0.88) / PICKS;
const EMPTY = Array.from({ length: 5 }, () => ({ name: '', planned: 6, built: 0, cells: Array.from({ length: 6 }, () => ({ st: 'bare' })) }));
const colour = (name) => new THREE.Color(getComputedStyle(document.body).getPropertyValue(name).trim() || '#888888');
const sigOf = (C) => C.map((p) => p.cells.length).join();

function stitchGeometry() {
  // a short thread along X that rises over one warp thread and dips at both ends
  const g = new THREE.CylinderGeometry(RS, RS, SP * 1.1, 5, 3, true).rotateZ(Math.PI / 2), p = g.attributes.position;
  for (let i = 0; i < p.count; i++) { const t = p.getX(i) / (SP * 0.55); p.setY(i, p.getY(i) * (1 - 0.3 * t * t) + (RW + RS * 0.75) * (1 - t * t) - RS * 0.2); }
  g.scale(1, 1, 1.22); g.computeVertexNormals();
  return g;
}

export function createLoom(host) {
  const stage = makeStage(host, { maxDpr: 1.5 });
  if (!stage) return null;
  const { scene } = stage;
  stage.renderer.shadowMap.enabled = true; stage.renderer.shadowMap.type = THREE.PCFShadowMap;
  const m4 = new THREE.Matrix4(), v3 = new THREE.Vector3(), q = new THREE.Quaternion(), sc = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0);
  const labels = document.createElement('div'); labels.className = 'loom-labels'; labels.setAttribute('aria-hidden', 'true'); host.appendChild(labels);
  const cam = (stage.camera = new THREE.PerspectiveCamera(26, 2, 0.1, 120));
  // Soft light from all sides plus one sun from the left, so the stitches show relief. (No PMREM environment: the r183
  // PMREM shader logs an HLSL warning on Windows, and matte threads do not need reflections.)
  scene.add(new THREE.HemisphereLight(0xfff7ea, 0x9a9488, 1.9));
  const sun = new THREE.DirectionalLight(0xfffaf0, 2.1); sun.castShadow = true; sun.shadow.mapSize.set(1024, 1024); sun.shadow.bias = -0.0006; sun.shadow.normalBias = 0.012;
  Object.assign(sun.shadow.camera, { left: -8, right: 8, top: 6, bottom: -6, near: 0.5, far: 34 });
  scene.add(sun, sun.target);
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(60, 40).rotateX(-Math.PI / 2), new THREE.ShadowMaterial({ opacity: 0.17 }));
  floor.position.y = -0.04; floor.receiveShadow = true; scene.add(floor);
  const threadMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.92, metalness: 0 });
  const gLine = new THREE.CylinderGeometry(1, 1, 1, 6, 1, true).rotateX(Math.PI / 2);   // unit thread along Z
  const gRod = new THREE.CylinderGeometry(1, 1, 1, 10, 1, false).rotateZ(Math.PI / 2);  // unit rod along X
  const gKnot = new THREE.IcosahedronGeometry(1, 1), gBox = new THREE.BoxGeometry(1, 1, 1), gStitch = stitchGeometry();

  const put = (mesh, i, x, y, z, sx, sy, sz, ry = 0) => { q.setFromAxisAngle(up, ry); m4.compose(v3.set(x, y, z), q, sc.set(sx, sy, sz)); mesh.setMatrixAt(i, m4); };
  const inst = (geo, n, g, shadow = true) => { const m = new THREE.InstancedMesh(geo, threadMat, Math.max(1, n)); m.count = n; m.frustumCulled = false; m.castShadow = shadow; m.receiveShadow = true; g.add(m); return m; };
  const flush = (...ms) => ms.forEach((m) => { m.instanceMatrix.needsUpdate = true; if (m.instanceColor) m.instanceColor.needsUpdate = true; });

  let cur = null, beams = null, shuttle = null, pass = null; const queue = [];

  function rebuild(b, mode) {
    if (cur) { scene.remove(cur.g); cur.g.children.forEach((m) => m.dispose()); }
    queue.length = 0; pass = null;
    const C = b ? cloth(b) : EMPTY, n = C.length, rows = Math.max(...C.map((p) => p.cells.length)), width = n * BAND + (n - 1) * GAP, len = rows * SEC + BACK;
    const xs = C.map((_, c) => -width / 2 + BAND / 2 + c * (BAND + GAP)), g = new THREE.Group();
    const T = [0, 1, 2, 3, 4, 5].map((i) => colour(`--t${i}`)), ground = colour('--ground'), undyed = colour('--undyed'), wood = colour('--wood'), danger = colour('--danger'), ink = colour('--ink');
    const total = C.reduce((s, p) => s + p.cells.length, 0);
    const lines = inst(gLine, n * (WARP + 2), g), bars = inst(gBox, n * 2, g), wraps = inst(gRod, n * 2, g, false);
    const stitch = inst(gStitch, total * PER, g), floats = inst(gRod, total, g), knots = inst(gKnot, total, g);
    const base = [], fbase = []; let li = 0, si = 0, fi = 0;
    C.forEach((p, c) => {
      const tc = T[c % 6], lp = p.cells.length * SEC;
      for (let k = 0; k < WARP; k++, li++) { put(lines, li, xs[c] + (k - (WARP - 1) / 2) * SP, 0, (FRONT - lp) / 2, RW, RW, FRONT + lp); lines.setColorAt(li, tc); }
      for (const side of [-1, 1]) { put(lines, li, xs[c] + side * BAND * 0.3, 0, -(lp + len) / 2, RW * 0.8, RW * 0.8, len - lp); lines.setColorAt(li++, undyed); }
      put(bars, c, xs[c], 0, -lp, BAND + 0.06, 0.036, 0.036); bars.setColorAt(c, wood); bars.setColorAt(n + c, ink);
      put(wraps, c, xs[c], BY, FRONT, BAND, 0.16, 0.16); wraps.setColorAt(c, tc);
      put(wraps, n + c, xs[c], BY, -len, BAND * 0.72, 0.157, 0.157); wraps.setColorAt(n + c, undyed);
      base[c] = []; fbase[c] = fi;
      p.cells.forEach((s, r) => {
        base[c][r] = si; const tint = tc.clone().lerp(ground, r % 2 ? 0.16 : 0);
        for (let j = 0; j < PER; j++) stitch.setColorAt(si++, tint);
        floats.setColorAt(fi, c % 6 === 1 ? ink : danger); knots.setColorAt(fi++, ink);
      });
    });
    cur = { b, id: b ? b.id : null, mode, C, n, rows, width, len, xs, g, base, fbase, lines, bars, wraps, stitch, floats, knots, T, sig: sigOf(C), st: C.map((p) => p.cells.map((s) => s.st)), journey: null };
    C.forEach((p, c) => p.cells.forEach((s, r) => setCell(c, r, s.st, 1)));
    fells(); flush(lines, wraps, stitch, floats, knots);
    scene.add(g); placeProps();
  }

  /** Draw one section slot. f = how far across the band the new picks reach (0..1), used while the shuttle passes. */
  function setCell(c, r, st, f = 1) {
    const { xs, base, fbase, stitch, floats, knots } = cur, z0 = -r * SEC - SEC * 0.06;
    let i = base[c][r];
    for (let p = 0; p < PICKS; p++) for (let k = p % 2; k < WARP; k += 2, i++) {
      const hide = st === 'bare' || st === 'hole' || (st === 'flaw' && (p === 1 || p === 2)) || (f < 1 && (k + 0.5) / WARP > f);
      const s = hide ? 0 : 1;
      put(stitch, i, xs[c] + (k - (WARP - 1) / 2) * SP, 0, z0 - (p + 0.5) * PD, s, s, s);
    }
    const on = (st === 'flaw' || st === 'hole') && f >= 1, fi = fbase[c] + r, zc = -(r + 0.5) * SEC, y = RW + RS * 2.5;
    put(floats, fi, xs[c] + 0.02, y, zc, on ? BAND * 1.14 : 0, on ? RS * 0.95 : 0, on ? RS * 0.95 : 0, 0.07);
    put(knots, fi, xs[c] + BAND * 0.34, y + 0.014, zc - 0.026, on ? 0.058 : 0, on ? 0.058 : 0, on ? 0.058 : 0);
    flush(stitch, floats, knots);
  }
  const fellRow = (c) => { const k = cur.st[c].indexOf('bare'); return k < 0 ? cur.st[c].length : k; };
  function fells() {
    const { n, xs, bars, st } = cur;
    for (let c = 0; c < n; c++) { const k = fellRow(c), done = k >= st[c].length; put(bars, n + c, xs[c], RW + 0.018, -k * SEC - 0.012, done ? 0 : BAND + 0.04, done ? 0 : 0.03, done ? 0 : 0.03); }
    flush(bars);
  }
  const activeBand = () => cur.st.findIndex((col) => col.includes('bare'));
  /** Where the shuttle rests: on the bare threads just past the fell of the page in work (or on the cloth of the last page). */
  function restPos(out) {
    const a = activeBand(), c = a < 0 ? cur.n - 1 : a, k = fellRow(c);
    out.set(cur.xs[c], a < 0 ? RW + RS * 2.4 : RW + 0.006, a < 0 ? -k * SEC + 0.2 : -k * SEC - 0.17);
    return c;
  }
  function restShuttle() {
    if (!shuttle || !cur) return;
    shuttle.getObjectByName('bobbin').material.color.copy(cur.T[restPos(shuttle.position) % 6]);
  }
  /** What the close-up looks at: the fell of the page in work, else the first flaw, else the end of the middle page. */
  function focusOf() {
    const flawed = (s) => s === 'flaw' || s === 'hole';
    let a = activeBand(), row;
    if (a >= 0) row = fellRow(a);
    else if ((a = cur.st.findIndex((col) => col.some(flawed))) >= 0) row = cur.st[a].findIndex(flawed) + 0.5;
    else { a = Math.floor(cur.n / 2); row = cur.st[a].length; }
    return { x: THREE.MathUtils.clamp(cur.xs[a], -cur.width / 2 + 0.9, cur.width / 2 - 0.9), z: -row * SEC };
  }
  function placeProps() {
    if (!beams || !cur) return;
    const wood = colour('--wood');
    beams.forEach((bm, i) => {
      bm.position.set(0, BY, i ? -cur.len : FRONT);
      bm.getObjectByName('roller').scale.x = cur.width + 0.3;
      bm.getObjectByName('endL').position.x = -(cur.width / 2 + 0.26); bm.getObjectByName('endR').position.x = cur.width / 2 + 0.26;
      bm.traverse((o) => { if (o.isMesh) o.material.color.copy(o.material.name === 'wood' ? wood : wood.clone().multiplyScalar(0.55)); });
    });
    shuttle.traverse((o) => { if (o.isMesh && o.material.name !== 'bobbin') o.material.color.copy(o.material.name === 'wood' ? wood : wood.clone().multiplyScalar(0.5)); });
    restShuttle();
  }

  /** Put the camera at the weaver's seat. 'wide' shows the whole loom; 'close' shows the page in work and its neighbours. */
  function frame(focus) {
    if (!cur || stage.w < 8) return;
    const { width, len, mode } = cur, wide = mode !== 'close', hx = width / 2 + 0.45;
    let el = 0.62, yaw = 0, mx = cur.journey ? 0.68 : 0.94, top = 0.66, bottom = 0.9;
    let target = new THREE.Vector3(0, 0, (FRONT - len) / 2);
    let pts = [[-hx, -0.38, FRONT + 0.22], [hx, -0.38, FRONT + 0.22], [-hx, 0.12, -len - 0.2], [hx, 0.12, -len - 0.2]];
    if (!wide) {
      const f = (cur.focus = focus || focusOf());
      el = 0.84; yaw = -0.24; mx = 1; top = 0.98; bottom = 0.98;
      target = new THREE.Vector3(f.x, 0, f.z - 0.08);
      pts = [[f.x - 1.35, 0, f.z + 0.78], [f.x + 1.35, 0, f.z + 0.78], [f.x - 1.35, 0, f.z - 0.95], [f.x + 1.35, 0, f.z - 0.95]];
    }
    const dir = new THREE.Vector3(Math.sin(yaw) * Math.cos(el), Math.sin(el), Math.cos(yaw) * Math.cos(el));
    cam.fov = wide ? 20 : 30; cam.aspect = stage.w / stage.h; cam.updateProjectionMatrix();
    let lo = 1, hi = 80;
    for (let i = 0; i < 24; i++) {
      const d = (lo + hi) / 2;
      cam.position.copy(target).addScaledVector(dir, d); cam.lookAt(target); cam.updateMatrixWorld(true);
      const ok = pts.every((p) => { v3.set(...p).project(cam); return Math.abs(v3.x) <= mx && v3.y <= top && v3.y >= -bottom; });
      if (ok) hi = d; else lo = d;
    }
    cam.position.copy(target).addScaledVector(dir, hi); cam.lookAt(target); cam.updateMatrixWorld(true);
    sun.target.position.set(0, 0, -len / 2); sun.position.set(-6, 8.5, -len / 2 + 4.5);
    layoutLabels();
  }
  function layoutLabels() {
    if (!cur || stage.w < 8) return;
    const { xs, len, C, mode, journey, width } = cur, wide = mode !== 'close', at = (x, y, z) => stage.project(v3.set(x, y, z));
    if (!wide && !cur.focus) return;
    let h = '';
    C.forEach((p, c) => {
      if (!p.name) return;
      const s = wide ? at(xs[c], 0.16, -len) : at(xs[c], 0, cur.focus.z + 0.62), y = wide ? Math.max(20, s.y) : stage.h - 5;
      if (s.x > 30 && s.x < stage.w - 30) h += `<span class="ll-p" style="left:${s.x.toFixed(1)}px;top:${y.toFixed(1)}px;--c:var(--t${c % 6})">${esc(p.name)}</span>`;
    });
    if (wide && journey) {
      const a = at(-width / 2 - 0.62, 0, -len), z = at(-width / 2 - 0.62, 0, FRONT), pos = (s) => `left:${s.x.toFixed(1)}px;top:${s.y.toFixed(1)}px`;
      h += `<span class="ll-j" data-at="back" style="${pos(a)}">${esc(journey[0])}</span><span class="ll-j" data-at="cloth" style="${pos(z)}">${esc(journey[2])}</span>`;
      if (shuttle) h += `<span class="ll-j" data-at="shuttle" style="${pos(at(shuttle.position.x, 0.2, shuttle.position.z))}">${esc(journey[1])}</span>`;
    }
    labels.innerHTML = h;
  }

  /** Compare the build with what is drawn. A newly written section gets a shuttle pass; anything else changes at once. */
  function sync(animate) {
    const C = cloth(cur.b);
    if (sigOf(C) !== cur.sig) { const j = cur.journey; rebuild(cur.b, cur.mode); cur.journey = j; frame(); return stage.invalidate(); }
    let dirty = false;
    C.forEach((p, c) => p.cells.forEach((s, r) => {
      const old = cur.st[c][r]; if (old === s.st) return;
      cur.st[c][r] = s.st; dirty = true;
      if (animate && stage.motion && old === 'bare' && shuttle) queue.push({ c, r, st: s.st }); else setCell(c, r, s.st, 1);
    }));
    cur.C = C;
    if (!dirty) return;
    if (queue.length) stage.play(queue.length * 1.2 + 1.2); else { fells(); restShuttle(); frame(); stage.invalidate(); }
  }
  stage.onFrame = (dt, t) => {
    if (!cur || (!pass && !queue.length)) return;
    if (!pass) { pass = queue.shift(); pass.t0 = t; pass.from = shuttle.position.clone(); pass.f0 = cur.focus; pass.rest = new THREE.Vector3(); restPos(pass.rest); }
    const p = Math.min(1, (t - pass.t0) / 1.2), { c, r, st } = pass, zc = -(r + 0.5) * SEC, ease = (x) => x * x * (3 - 2 * x), L = THREE.MathUtils.lerp;
    if (p >= 1) { setCell(c, r, st, 1); pass = null; fells(); restShuttle(); frame(); return; }
    // the shuttle moves out to the left, crosses the page to the right (the new picks follow it), then settles at the new fell
    setCell(c, r, st, THREE.MathUtils.clamp((p - 0.25) / 0.5, 0, 0.999));
    const a = ease(Math.min(1, p / 0.25)), b = ease(Math.max(0, (p - 0.75) / 0.25));
    shuttle.position.set(L(cur.xs[c] - Math.sin(p * Math.PI * 2) * BAND * 0.6, pass.rest.x, b), L(L(pass.from.y, RW + RS * 2.6, a), pass.rest.y, b), L(L(pass.from.z, zc, a), pass.rest.z, b));
    shuttle.getObjectByName('bobbin').material.color.copy(cur.T[c % 6]);
    if (cur.mode === 'close' && pass.f0) { const f1 = focusOf(), e = ease(p); frame({ x: L(pass.f0.x, f1.x, e), z: L(pass.f0.z, f1.z, e) }); } else layoutLabels();
  };
  stage.onResize = () => frame();

  Promise.all([loadGLB('./models/beam.glb'), loadGLB('./models/shuttle.glb')]).then(([bm, sh]) => {
    if (!stage.alive) return;
    const back = bm.clone(true);
    [bm, back, sh].forEach((o) => o.traverse((m) => { if (m.isMesh) { m.castShadow = true; m.receiveShadow = true; m.material = m.material.clone(); } }));
    sh.scale.setScalar(1.4);
    beams = [bm, back]; shuttle = sh; scene.add(bm, back, sh);
    placeProps(); layoutLabels(); stage.invalidate();
  }).catch(() => {});

  return {
    stage,
    /** Show a build (or bare threads when b is null). journey = the three captions for the wide view. */
    show(b, mode, journey = null) {
      const id = b ? b.id : null;
      if (!cur || cur.id !== id || cur.mode !== mode || cur.b !== b) rebuild(b, mode); else if (b) sync(false);
      cur.journey = journey; frame(); stage.invalidate();
    },
    tick() { if (cur && cur.b && host.isConnected) sync(true); },
    theme() { if (!cur) return; const { b, mode, journey } = cur; rebuild(b, mode); cur.journey = journey; frame(); stage.invalidate(); },
  };
}
