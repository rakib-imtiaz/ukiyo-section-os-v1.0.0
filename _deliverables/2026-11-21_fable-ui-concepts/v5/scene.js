// v5 "Stringline": the climb. The stringline chart as a model you can tilt.
// X = minutes into the build, Y = match %, Z = one lane per build. Every shape comes from the build data:
// a ribbon follows each build's checks, the goal is a translucent plane, and a ribbon that rises through it is done.
// Standard materials only (see shared/stage.js), so the scene can move to WebGPURenderer with no rewrite.
import { makeStage, loadGLB, THREE } from '../shared/stage.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

const W = 12, H = 4.6, T = 0.07;                      // chart width and height, ribbon thickness (world units)
const CAMS = { tilted: { az: -30, el: 25, fov: 28 }, flat: { az: 0, el: 0, fov: 2.6 } };   // flat = long lens, reads like the 2D chart
const MARK = { done: 'marker-done', stopped: 'marker-stopped', paused: 'marker-paused' };
const V3 = THREE.Vector3, { degToRad: rad, clamp, lerp } = THREE.MathUtils;
const ease = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);

let glb = null, glbWait = null;
const loadMarks = () => (glbWait ||= Promise.all(Object.values(MARK).map((n) => loadGLB(`./models/${n}.glb`).then((g) => [n, g])))
  .then((all) => { glb = Object.fromEntries(all); }, () => { glb = {}; }));

/** Adds a slab (a strip with thickness t) that follows the points [x, y], between depths z0 (back) and z1 (front). */
function slab(out, pts, z0, z1, t = T) {
  const q = (a, b, c, d) => out.push(...a, ...b, ...c, ...a, ...c, ...d);
  for (let i = 0; i < pts.length - 1; i++) {
    const [xa, ya] = pts[i], [xb, yb] = pts[i + 1];
    q([xa, ya, z1], [xb, yb, z1], [xb, yb, z0], [xa, ya, z0]);                       // top
    q([xa, ya - t, z1], [xb, yb - t, z1], [xb, yb, z1], [xa, ya, z1]);               // front
    q([xb, yb - t, z0], [xa, ya - t, z0], [xa, ya, z0], [xb, yb, z0]);               // back
    q([xa, ya - t, z0], [xb, yb - t, z0], [xb, yb - t, z1], [xa, ya - t, z1]);       // underside
  }
  const [xs, ys] = pts[0], [xe, ye] = pts[pts.length - 1];
  q([xs, ys - t, z0], [xs, ys - t, z1], [xs, ys, z1], [xs, ys, z0]);
  q([xe, ye - t, z1], [xe, ye - t, z0], [xe, ye, z0], [xe, ye, z1]);
}
const geometry = (arr) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(arr, 3)); return g; };
const solidMesh = (arr, material) => { const g = geometry(arr); g.computeVertexNormals(); return new THREE.Mesh(g, material); };

/** makeScene(host, palette) -> the 3D engine, or null when WebGL is missing (the caller then draws the 2D chart). */
export function makeScene(host, palette) {
  const stage = makeStage(host, { maxDpr: 1.5 });
  if (!stage) return null;
  const { scene, renderer } = stage;
  const cam = (stage.camera = new THREE.PerspectiveCamera(28, 1, 0.5, 600));
  // Soft studio light with no image file. The PMREM blur shader makes the Windows shader compiler print a harmless
  // precision note (X4122) as a console warning, so the shader log is switched off while the light map is made, then on again.
  const pmrem = new THREE.PMREMGenerator(renderer), room = new RoomEnvironment();
  renderer.debug.checkShaderErrors = false;
  scene.environment = pmrem.fromScene(room, 0.04).texture; scene.environmentIntensity = 0.5;
  renderer.debug.checkShaderErrors = true;
  pmrem.dispose(); room.dispose?.();
  const sun = new THREE.DirectionalLight(0xffffff, 1.15); sun.position.set(-5, 10, 8); scene.add(sun);

  const root = new THREE.Group(); scene.add(root);          // root.scale.y stretches the chart to fill the field in the flat view
  let M = null, pal = palette(), frame = null, frameSig = '', marksIn = false, stretch = 1;
  const inkMat = new THREE.MeshBasicMaterial({ color: pal.ink });
  const rows = new Map();                                // series id -> { s, group, shape, from, to, t }
  const view = { ...CAMS.tilted, dAz: 0, dEl: 0, t: 1, from: null, to: null };
  const mid = new V3(), dir = new V3(), tmp = new V3(), corner = new V3();
  const ux = (min) => (min / M.xMax) * W, uy = (pct) => ((pct - M.yMin) / (100 - M.yMin)) * H;
  const shapeOf = (s) => ({ pts: s.pts.map((p) => [ux(p.x), uy(p.y)]), end: ux(s.endX) });

  function drop(g) {
    root.remove(g);
    g.traverse((o) => { if (!o.isMesh && !o.isLineSegments) return; if (!o.userData.shared) o.geometry.dispose(); if (o.material !== inkMat) o.material.dispose(); });
  }

  // ---- the paper: floor, back wall, minute and % lines, the goal plane ----
  function buildFrame() {
    if (frame) drop(frame);
    frame = new THREE.Group(); root.add(frame);
    const zb = M.zBack, zf = M.zFront, D = zf - zb, gy = uy(M.goal), ink = new THREE.Color(pal.ink), field = new THREE.Color(pal.field), ground = new THREE.Color(pal.ground);
    const plane = (w, h, color, o) => new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color, ...o }));
    const lines = (arr, opacity, fade) => { const l = new THREE.LineSegments(geometry(arr), new THREE.LineBasicMaterial({ color: ink, transparent: true, opacity })); if (fade) l.userData.fade = opacity; frame.add(l); };
    const rule = (w, h, d, x, y, z) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), inkMat); m.position.set(x, y, z); frame.add(m); };
    const floor = plane(W, D, ground.clone().lerp(ink, pal.dark ? 0 : 0.035)); floor.rotation.x = -Math.PI / 2; floor.position.set(W / 2, -0.006, zb + D / 2); frame.add(floor);
    const wall = plane(W, H, field.clone().lerp(ground, pal.dark ? -0.6 : 0.5)); wall.position.set(W / 2, H / 2, zb); frame.add(wall);
    const fine = [];
    for (let m = 0; m <= M.xMax + 0.01; m += M.step) { const x = ux(m); fine.push(x, 0.003, zb, x, 0.003, zf, x, 0, zb + 0.005, x, H, zb + 0.005); }   // every 5 or 15 minutes
    for (let p = M.yMin + 10; p <= 100; p += 10) fine.push(0, uy(p), zb + 0.005, W, uy(p), zb + 0.005);                                         // every 10 %
    for (const z of M.lanes) fine.push(0, 0.003, z, W, 0.003, z);
    lines(fine, pal.dark ? 0.2 : 0.16);
    rule(W, 0.03, 0.03, W / 2, 0.012, zf); rule(W, 0.03, 0.02, W / 2, 0.015, zb + 0.012);          // heavy base rules
    rule(W, 0.04, 0.012, W / 2, gy, zb + 0.008);                                                    // the goal line on the wall
    const goal = plane(W, D, ink, { transparent: true, opacity: pal.dark ? 0.1 : 0.07, side: THREE.DoubleSide, depthWrite: false });
    goal.rotation.x = -Math.PI / 2; goal.position.set(W / 2, gy, zb + D / 2); goal.renderOrder = 30; frame.add(goal);
    lines([0, gy, zf, W, gy, zf, 0, gy, zb, 0, gy, zf, W, gy, zb, W, gy, zf], 0.5, true);           // edges of the goal plane (they fade out in the flat view)
    if (M.lanes.length) lines(M.lanes.flatMap((z) => [0, gy, z, W, gy, z]), 0.14, true);
    const hatch = [], band = H - gy;                                                                // "at or above the goal"
    for (let x = -band; x < W; x += 0.19) { const xa = Math.max(0, x), xb = Math.min(W, x + band); hatch.push(xa, gy + (xa - x), zb + 0.006, xb, gy + (xb - x), zb + 0.006); }
    lines(hatch, 0.24);
    mid.set(W / 2, H / 2, (zb + zf) / 2);
  }

  // ---- one build: floor strip (not checked yet), ribbon, curtain, check posts, end marker ----
  function marker(s, x, y, color) {
    const src = glb && glb[MARK[s.state]];
    let m;
    if (s.state === 'running') m = new THREE.Mesh(new THREE.SphereGeometry(0.15, 22, 14), new THREE.MeshLambertMaterial({ color }));
    else if (src) {
      m = src.clone(true);
      m.traverse((o) => { if (!o.isMesh) return; o.userData.shared = true; o.material = o.name.startsWith('glyph') ? new THREE.MeshBasicMaterial({ color: pal.field }) : new THREE.MeshLambertMaterial({ color, flatShading: true }); });
    } else m = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.2, 0.2), new THREE.MeshLambertMaterial({ color }));
    m.position.set(x, y - T / 2, s.z); m.userData.mark = true;
    return m;
  }
  function buildRow(s, sh) {
    const g = new THREE.Group(), field = new THREE.Color(pal.field), color = new THREE.Color(pal.hues[s.hue]);
    if (s.part) color.lerp(field, 0.26);
    const z0 = s.z - s.w / 2, z1 = s.z + s.w / 2, P = sh.pts, last = P[P.length - 1], grows = s.state === 'running' || !!s.part;
    const solid = new THREE.MeshLambertMaterial({ color, flatShading: true }), pale = new THREE.MeshLambertMaterial({ color: color.clone().lerp(field, 0.62), flatShading: true });
    if (!s.part) { const a = []; slab(a, [[0, 0.045], [Math.max(0.06, last ? P[0][0] : sh.end), 0.045]], z0, z1, 0.045); g.add(solidMesh(a, pale)); }
    if (last) {
      const line = grows && sh.end > last[0] + 0.01 ? [...P, [sh.end, last[1]]] : P;
      if (line.length > 1) { const a = []; slab(a, line, z0, z1); g.add(solidMesh(a, solid)); }
      if (!grows && sh.end > last[0] + 0.06) {                                              // a dashed flat tail: stopped, waiting for you
        const a = []; for (let x = last[0] + 0.12; x < sh.end - 0.03; x += 0.3) slab(a, [[x, last[1]], [Math.min(sh.end, x + 0.17), last[1]]], z0, z1);
        if (a.length) g.add(solidMesh(a, solid));
      }
      const c = [], run = [...P, [Math.max(sh.end, last[0]), last[1]]];
      for (let i = 0; i < run.length - 1; i++) { const [xa, ya] = run[i], [xb, yb] = run[i + 1]; c.push(xa, 0, s.z, xb, 0, s.z, xb, yb - T, s.z, xa, 0, s.z, xb, yb - T, s.z, xa, ya - T, s.z); }
      if (c.length && !s.part) {
        const curtain = new THREE.Mesh(geometry(c), new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.16, side: THREE.DoubleSide, depthWrite: false }));
        curtain.renderOrder = 10 + s.z; curtain.userData.curtain = true; g.add(curtain);
      }
      if (!s.part) for (const [x, y] of P) {                                               // one post and one pin per check
        const post = new THREE.Mesh(new THREE.BoxGeometry(0.035, y, 0.035), solid); post.position.set(x, y / 2, z1 + 0.02); g.add(post);
        if (!grows && Math.abs(sh.end - x) < 0.06) continue;                                // the end marker sits on the last check
        const pin = new THREE.Mesh(new THREE.CylinderGeometry(0.062, 0.062, s.w + 0.12, 14), inkMat); pin.rotation.x = Math.PI / 2; pin.position.set(x, y - T / 2, s.z); pin.userData.pin = true; g.add(pin);
      }
    }
    if (!s.part) g.add(marker(s, sh.end, last ? last[1] : 0.09, color));
    return g;
  }
  const redraw = () => { for (const r of rows.values()) { drop(r.group); r.group = buildRow(r.s, r.shape); root.add(r.group); } place(); stage.invalidate(); };

  // ---- camera: always fits the whole chart; flat <-> tilted; a small turn by dragging ----
  function aim(d) { cam.position.copy(mid).addScaledVector(dir, d); cam.near = Math.max(0.5, d - 40); cam.far = d + 40; cam.lookAt(mid); cam.updateProjectionMatrix(); cam.updateMatrixWorld(); }
  const B = { x0: 0, x1: 0, y0: 0, y1: 0 };
  /** Where the chart box lands in the picture (-1..1). Returns how far it reaches from the centre. */
  function bounds() {
    B.x0 = B.y0 = Infinity; B.x1 = B.y1 = -Infinity;
    for (let i = 0; i < 8; i++) {
      corner.set(i & 1 ? W : 0, i & 2 ? H * stretch : 0, i & 4 ? M.zFront : M.zBack).project(cam);
      B.x0 = Math.min(B.x0, corner.x); B.x1 = Math.max(B.x1, corner.x); B.y0 = Math.min(B.y0, corner.y); B.y1 = Math.max(B.y1, corner.y);
    }
    return Math.max(-B.x0, B.x1, -B.y0, B.y1);
  }
  function place() {
    const w = stage.w, h = stage.h; if (!M || w < 60 || h < 60) return;
    const az = rad(clamp(view.az + view.dAz, -55, 55)), el = rad(clamp(view.el + view.dEl, 0, 45));
    dir.set(Math.sin(az) * Math.cos(el), Math.sin(el), Math.cos(az) * Math.cos(el));
    const tilt = clamp(el / rad(25), 0, 1);
    stretch = 1 + (clamp(W / H / ((w - 84) / (h - 72)), 1, 2.2) - 1) * (1 - tilt);             // flat: taller, so the chart fills the field
    root.scale.y = stretch; mid.y = (H * stretch) / 2;
    cam.clearViewOffset(); cam.fov = view.fov; cam.aspect = w / h;
    let lo = 4, hi = 2400;                                                                // 1. stand where the lens sees the whole chart
    for (let i = 0; i < 22; i++) { const d = (lo + hi) / 2; aim(d); if (bounds() <= 1) hi = d; else lo = d; }
    aim(hi); bounds();
    // 2. zoom and shift the picture so the chart fills the field and leaves room for the axis labels
    const L = -1 + 108 / w, R = 1 - 56 / w, Bo = -1 + 96 / h, To = 1 - 48 / h;
    const k = Math.min((R - L) / (B.x1 - B.x0), (To - Bo) / (B.y1 - B.y0)), sx = (B.x0 + B.x1) / 2 - (L + R) / 2 / k, sy = (B.y0 + B.y1) / 2 - (Bo + To) / 2 / k;
    cam.setViewOffset(w, h, ((sx + 1) / 2) * w - w / (2 * k), ((1 - sy) / 2) * h - h / (2 * k), w / k, h / k);
    for (const o of frame.children) if (o.userData.fade) o.material.opacity = o.userData.fade * tilt;
    for (const r of rows.values()) for (const o of r.group.children) {
      if (o.userData.curtain) { o.material.opacity = 0.17 * tilt; o.visible = tilt > 0.03; }
      else if (o.userData.mark) { o.rotation.y = az; o.scale.y = 1 / stretch; }
      else if (o.userData.pin) o.scale.z = 1 / stretch;
    }
  }
  stage.onFrame = (dt) => {
    const step = stage.motion ? dt : 9;
    let busy = false;
    for (const r of rows.values()) if (r.t < 1) {                                          // a ribbon grows, or jumps to its new check
      r.t = Math.min(1, r.t + step / 0.6); busy ||= r.t < 1;
      const k = ease(r.t), a = r.from, b = r.to, al = a.pts[a.pts.length - 1];
      r.shape = r.t >= 1 ? b : { end: lerp(a.end, b.end, k), pts: b.pts.map((p, i) => { const q = a.pts[i] || [a.end, al ? al[1] : 0.09]; return [lerp(q[0], p[0], k), lerp(q[1], p[1], k)]; }) };
      drop(r.group); r.group = buildRow(r.s, r.shape); root.add(r.group);
    }
    if (view.t < 1) {
      view.t = Math.min(1, view.t + step / 0.7); busy ||= view.t < 1;
      const k = ease(view.t);
      for (const key of ['az', 'el', 'fov', 'dAz', 'dEl']) view[key] = lerp(view.from[key], view.to[key], k);
    }
    if (busy) stage.play(0.25);
    place();
    if (api.onDraw) api.onDraw();
  };
  const canvas = stage.canvas; let drag = null;
  canvas.addEventListener('pointerdown', (e) => { drag = { x: e.clientX, y: e.clientY, az: view.dAz, el: view.dEl }; canvas.setPointerCapture(e.pointerId); canvas.dataset.drag = ''; });
  canvas.addEventListener('pointermove', (e) => {
    if (!drag) return;
    view.dAz = clamp(drag.az - (e.clientX - drag.x) * 0.25, -25, 25); view.dEl = clamp(drag.el + (e.clientY - drag.y) * 0.16, -12, 12); stage.invalidate();
  });
  const endDrag = () => { drag = null; delete canvas.dataset.drag; };
  canvas.addEventListener('pointerup', endDrag); canvas.addEventListener('pointercancel', endDrag);

  const api = {
    onDraw: null,
    /** model: { series[{id,hue,z,w,part,state,pts[{x,y}],endX}], xMax, yMin, goal, step, zBack, zFront, lanes[] } */
    setData(model, animate) {
      M = model;
      const sig = [M.xMax, M.yMin, M.zBack, M.zFront, M.goal, M.step, M.lanes.join('/'), pal.dark].join();
      const fresh = sig !== frameSig; if (fresh) { buildFrame(); frameSig = sig; }
      const ids = new Set(M.series.map((s) => s.id));
      for (const [id, r] of rows) if (!ids.has(id)) { drop(r.group); rows.delete(id); }
      for (const s of M.series) {
        const to = shapeOf(s), r = rows.get(s.id);
        if (r && !fresh && r.t >= 1 && r.s.state === s.state && JSON.stringify(r.to) === JSON.stringify(to)) { r.s = s; continue; }   // nothing moved
        if (r && animate && !fresh && stage.motion) { Object.assign(r, { s, from: r.shape, to, t: 0 }); stage.play(0.8); continue; }
        if (r) drop(r.group);
        const group = buildRow(s, to); root.add(group); rows.set(s.id, { s, group, shape: to, to, t: 1 });
      }
      loadMarks().then(() => { if (!marksIn) { marksIn = true; redraw(); } });
      place(); stage.invalidate();
    },
    theme() { pal = palette(); inkMat.color.set(pal.ink); frameSig = ''; for (const r of rows.values()) drop(r.group); rows.clear(); if (M) api.setData(M, false); },
    setCam(name, instant) {
      const to = { ...CAMS[name], dAz: 0, dEl: 0 };
      if (instant || !stage.motion) { Object.assign(view, to, { t: 1 }); stage.invalidate(); return; }
      view.from = { az: view.az, el: view.el, fov: view.fov, dAz: view.dAz, dEl: view.dEl }; view.to = to; view.t = 0; stage.play(0.9);
    },
    /** Screen position (px in the host) of a chart point. z: a lane depth, or 'back' (the wall) or 'front' (the floor's front edge). */
    at(min, pct, z) { return stage.project(tmp.set(ux(min), uy(pct) * stretch, z === 'back' ? M.zBack : z === 'front' ? M.zFront : z)); },
    /** Draw one frame right now (after the canvas moved in the page). */
    now() {
      if (!M) return;
      const w = Math.max(1, host.clientWidth), h = Math.max(1, host.clientHeight);
      if (w !== stage.w || h !== stage.h) { stage.w = w; stage.h = h; renderer.setSize(w, h, false); }
      place(); renderer.render(scene, cam); if (api.onDraw) api.onDraw();
    },
  };
  loadMarks();
  return api;
}
