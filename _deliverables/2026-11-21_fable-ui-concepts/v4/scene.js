// V4 "Fold": the paper pop-up. One WebGL stage draws two things from real build data:
//   'build'    one standing card per page; a band per written section, a window per section not written, a flag per difference
//   'journey'  the small strip on Home: the page being built as "your website" (left) and as "your Shopify store" (right)
import { makeStage, loadGLB, THREE } from '../shared/stage.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { S, build, esc } from '../shared/core.js';
import { layout } from '../shared/pics.js';
import { MODELS, SPREAD } from './models.js';

const U = 0.01, PW = 3.2, RAIL = 0.12, TH = 0.045, TIE = 0.035, GAP = 0.03, DZ = 0.62, DX = 0.46;
const EXAMPLE_H = { Hero: 78, Gallery: 56, Pricing: 60, FAQ: 46, Reviews: 44, Team: 40, Contact: 56, Footer: 28 };
const NEUTRAL = { bg: '#f1ede4', ink: '#4a4850', a: '#b7ae9c', b: '#8d8779' };
const FLAG = { red: '#cf3520', amber: '#dd8f12' };

// ---------- data: the same facts feed the 3D scene and the 2D fallback ----------
const rgb = (c) => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16));
const mix = (a, b, k) => { const A = rgb(a), B = rgb(b); return '#' + A.map((v, i) => Math.round(v + (B[i] - v) * k).toString(16).padStart(2, '0')).join(''); };
/** The flat colour of one section band, from the site's own palette. */
export function tint(name, P, i) {
  switch (name) {
    case 'Header': return mix(P.bg, P.ink, 0.1);
    case 'Hero': return mix(P.bg, P.a, 0.6);
    case 'Footer': return mix(P.ink, P.bg, 0.1);
    case 'Newsletter': case 'Map': return mix(P.bg, P.b, 0.5);
    case 'Gallery': case 'Product grid': case 'Featured collection': case 'Posts': return mix(P.bg, P.b, 0.28);
    case 'Pricing': case 'Comparison table': return mix(P.bg, P.ink, 0.22);
    case 'Reviews': case 'Features': return mix(P.bg, P.a, 0.28);
    default: return i % 2 ? mix(P.bg, P.ink, 0.13) : mix(P.bg, P.ink, 0.03);
  }
}
/** One entry per page of a build: its sections with "written", "window" and "flag" already worked out. */
export function pagesOf(b) {
  return b.pages.map((p) => ({
    route: p.route, name: p.name, built: p.built, planned: p.planned,
    sections: layout(b, p.route, { draft: true }).sections.map((s) => ({
      name: s.name, h: s.h, on: s.written && !s.missing, written: s.written, flaw: s.flaw,
      flag: s.flaw ? (/Missing|Dead/.test(s.flaw) ? 'red' : 'amber') : null,
    })),
  }));
}
/** The journey strip: which page it shows, and its two versions. j = VM.home().journey */
export function journeyOf(j, flat) {
  const b = j.build ? build(j.build) : S.builds.find((x) => x.status === 'converged');
  if (b && j.state !== 'idle' && !flat) {
    const pg = pagesOf(b).find((p) => p.built < p.planned) || pagesOf(b)[0];
    return { id: `${b.id}${pg.route}`, flat: false, palette: b.palette, page: pg, next: pg.built < pg.planned ? pg.built : -1,
      site: { ...pg, key: 'site', label: pg.name, sections: pg.sections.map((s) => ({ ...s, on: true, flag: null, flaw: null, src: true })) },
      store: { ...pg, key: 'store', label: `${pg.name} ${pg.built}/${pg.planned}` } };
  }
  const sections = j.sections.map((s) => ({ name: s.name, h: EXAMPLE_H[s.name] || 44, on: true, flag: null, flaw: null, src: true }));
  return { id: 'idle', flat: true, palette: NEUTRAL, next: -1, page: null,
    site: { key: 'site', label: '', name: j.labels[0], sections }, store: { key: 'store', label: '', name: j.labels[2], sections: sections.map((s) => ({ ...s, on: false, src: false })) } };
}
export const tipText = (pg, s) => `${pg.name} · ${s.name}${s.src ? '' : s.flaw ? ` · ${s.flaw}` : s.on ? '' : ' · not written yet'}`;

// ---------- 2D fallback (no WebGL): the same cards, flat, side by side ----------
function flatCard(pg, P, cap) {
  const H = pg.sections.reduce((n, s) => n + s.h, 0); let y = 0, o = '';
  for (const [i, s] of pg.sections.entries()) {
    o += s.on ? `<rect x="14" y="${y + 1.5}" width="292" height="${s.h - 3}" fill="${tint(s.name, P, i)}"/>` : `<rect x="14" y="${y + 1.5}" width="292" height="${s.h - 3}" fill="none" stroke="currentColor" stroke-opacity=".35" stroke-dasharray="5 4"/>`;
    if (s.flag) o += `<path d="M320 ${y + s.h / 2 - 9}h34l-8 9 8 9h-34z" fill="${FLAG[s.flag]}"/>`;
    o += `<title>${esc(tipText(pg, s))}</title>`; y += s.h;
  }
  return `<figure class="flat-card"><svg viewBox="0 0 356 ${H}" role="img" aria-label="${esc(cap)}"><rect width="12" height="${H}" fill="var(--paper)"/><rect x="308" width="12" height="${H}" fill="var(--paper)"/>${o}</svg><figcaption>${esc(cap)}</figcaption></figure>`;
}
export function flat2D(mode, d) {
  if (mode === 'build') return `<div class="flat" data-mode="build">${d.pages.map((p) => flatCard(p, d.palette, `${p.name} ${p.built}/${p.planned}`)).join('')}</div>`;
  return `<div class="flat" data-mode="journey">${flatCard(d.site, d.palette, d.site.label || d.site.name)}${flatCard(d.store, d.palette, d.store.label || d.store.name)}</div>`;
}

// ---------- the 3D pop-up ----------
const V3 = THREE.Vector3, ease = (t) => 1 - (1 - t) ** 3;
export function createPopup(host) {
  const stage = makeStage(host, { alpha: true, antialias: true, maxDpr: 1.5, shadows: true });
  if (!stage) return null;
  const { scene, renderer } = stage;
  // crisp paper shadows. (PCFSoftShadowMap gives a console warning in three.js r183; the kit's stage now avoids it too.)
  renderer.shadowMap.type = THREE.PCFShadowMap;
  // the D3D shader compiler prints harmless precision notes for the environment shaders; three.js would log them as warnings
  renderer.debug.checkShaderErrors = false;
  const pm = new THREE.PMREMGenerator(renderer);
  scene.environment = pm.fromScene(new RoomEnvironment(), 0.04).texture; pm.dispose();
  const sun = new THREE.DirectionalLight(0xffffff, 2.2);
  sun.position.set(-3.4, 8.2, 8.2); sun.castShadow = true; sun.shadow.mapSize.set(1024, 1024);
  Object.assign(sun.shadow.camera, { left: -6.5, right: 6.5, top: 6.5, bottom: -6.5, near: 2, far: 26 });
  sun.shadow.bias = -0.0006; sun.shadow.normalBias = 0.02; sun.shadow.radius = 1.4;
  scene.add(sun, sun.target);
  const cam = (stage.camera = new THREE.PerspectiveCamera(30, 1, 1, 90));
  const root = new THREE.Group(); scene.add(root);
  const labels = document.createElement('div'); labels.className = 'pop-labels';
  const tipEl = document.createElement('div'); tipEl.className = 'pop-tip'; tipEl.hidden = true;
  host.append(labels, tipEl);

  const box = new THREE.BoxGeometry(1, 1, 1), mats = new Map();
  const mat = (color) => { let m = mats.get(color); if (!m) mats.set(color, (m = new THREE.MeshStandardMaterial({ color, roughness: 1, metalness: 0 }))); return m; };
  // a thin ink line on every paper edge keeps the cards crisp against a pale base
  const edges = new THREE.EdgesGeometry(box), ink = new THREE.LineBasicMaterial({ color: 0x1b1b1f, transparent: true, opacity: 0.34 });
  const lined = (m, geo = edges) => { m.add(new THREE.LineSegments(geo, ink)); return m; };
  const mesh = (color, sx, sy, sz, x = 0, y = 0, z = 0) => { const m = new THREE.Mesh(box, mat(color)); m.scale.set(sx, sy, sz); m.position.set(x, y, z); m.castShadow = m.receiveShadow = true; return m; };

  let spread = null, flagProto = null, mode = '', key = '', data = null, list = [], cards = [], transit = null;
  let yaw = 0, yawTo = 0, rise = 1, riseTo = 1, tweens = [], camNow = null, camTo = null, camSnap = true, sel = null, depth = 1, wide = 1;
  const elev = () => (mode === 'journey' ? 0.33 : 0.49), ground = (z, t) => (z < 0 ? -z * Math.tan(t) : 0);
  const paperC = () => (S.dark ? '#cbc5b8' : '#f8f5ee'), accent = () => (S.dark ? '#ff5a3c' : '#d93a22');

  Promise.all([loadGLB('./models/spread.glb'), loadGLB('./models/flag.glb')])
    .then(([a, b]) => [a.getObjectByName('spread') || a, b.getObjectByName('flag') || b])
    .catch(() => [MODELS.spread(), MODELS.flag()])
    .then(([a, b]) => {
      spread = a; flagProto = b;
      spread.traverse((o) => { if (o.isMesh) { o.receiveShadow = true; o.castShadow = o.name === 'back'; } });
      for (const name of ['front', 'back']) { const leaf = spread.getObjectByName(name); lined(leaf, new THREE.EdgesGeometry(leaf.geometry)); }
      root.add(spread); paint();
      if (data) { key = ''; api.show(mode, data); }
    });

  function paint() {
    const dark = S.dark;
    sun.intensity = dark ? 1.3 : 1.95; scene.environmentIntensity = dark ? 0.2 : 0.35;
    if (spread) spread.traverse((o) => { if (o.isMesh) o.material.color.set(o.name === 'crease' ? (dark ? '#131b27' : '#b6c5d8') : (dark ? '#2c3b50' : '#dce7f2')); });
  }

  function flagsFor(c) {
    for (const f of c.flags) c.g.remove(f); c.flags = [];
    for (const sl of c.slots) {
      if (!sl.s.flag) continue;
      const f = flagProto.clone(), m = mat(FLAG[sl.s.flag]);
      f.traverse((o) => { if (o.isMesh) { o.material = m; o.castShadow = o.receiveShadow = true; } });
      f.position.set(PW / 2 + 0.03, sl.y, 0); c.g.add(f); c.flags.push(f);
    }
    c.sig = c.slots.map((sl) => sl.s.flag || '-').join('');
  }

  function rebuild() {
    for (const c of cards) root.remove(c.g, ...c.struts.flatMap((s) => [s.a, s.b]));
    if (transit) root.remove(transit);
    cards = []; tweens = []; transit = null; labels.textContent = '';
    const P = data.palette, n = list.length, z0 = (n - 1) * DZ / 2 + 0.45, pc = paperC();
    depth = mode === 'journey' ? 0.52 : (z0 + 0.5) / SPREAD.d; wide = mode === 'journey' ? 1 : ((n - 1) * DX + PW + 0.9) / SPREAD.w;
    for (const name of ['front', 'back']) spread.getObjectByName(name).scale.z = depth;
    spread.scale.x = wide;
    list.forEach((pg, i) => {
      const H = pg.sections.reduce((a, s) => a + s.h, 0) * U + TIE, g = new THREE.Group(), inner = PW - 2 * RAIL;
      const c = { i, n, pg, g, H, slots: [], flags: [], struts: [], rails: [], sig: '' };
      for (const sx of [-1, 1]) { const r = lined(mesh(pc, RAIL, H, TH, sx * (PW - RAIL) / 2, H / 2, 0)); c.rails.push(r); g.add(r); }
      g.add(mesh(pc, inner, TIE, TH * 0.9, 0, TIE / 2, 0));
      let y = H;
      pg.sections.forEach((s, k) => {
        const hh = s.h * U; y -= hh;
        g.add(mesh(pc, inner, TIE, TH * 0.9, 0, y + hh - TIE / 2, 0));
        const m = lined(mesh(tint(s.name, P, k), inner, hh - TIE - GAP, TH * 0.7, 0, y + (hh - TIE) / 2, 0));
        m.visible = s.on; m.userData = { c, s };
        g.add(m); c.slots.push({ s, m, y: m.position.y, on: s.on });
      });
      if (mode === 'build') { c.x = (i - (n - 1) / 2) * DX; c.z = z0 - i * DZ; } else { c.x = i ? 2.1 : -2.1; c.z = 0.85; }
      for (const sx of [-1, 1]) c.struts.push({ x: c.x + sx * (PW / 2 - 0.6), a: mesh(pc, 0.17, 0.02, 1), b: mesh(pc, 0.17, 0.02, 1) });
      c.el = document.createElement('span'); c.el.className = 'pop-label'; labels.append(c.el);
      flagsFor(c);
      root.add(c.g, ...c.struts.flatMap((s) => [s.a, s.b])); cards.push(c);
    });
    if (mode === 'journey') { transit = lined(mesh('#ffffff', PW - 2 * RAIL, 1, TH * 0.7)); transit.visible = false; root.add(transit); }
    mark();
  }

  // keep the cards in step with the data: new bands drop in, flags and labels follow
  function sync() {
    cards.forEach((c, i) => {
      const pg = (c.pg = list[i]);
      pg.sections.forEach((s, k) => {
        const sl = c.slots[k]; if (!sl) return;
        sl.s = s; sl.m.userData.s = s;
        if (s.on && !sl.on) drop(c, sl); else if (!s.on && sl.on) { sl.on = false; sl.m.visible = false; }
      });
      if (c.slots.map((sl) => sl.s.flag || '-').join('') !== c.sig) flagsFor(c);
      const text = mode === 'build' ? pg.name : pg.label;
      if (c.el.textContent !== text) { c.el.textContent = text; c.lw = 0; }
    });
    if (transit) {
      const c = cards[1], sl = data.next >= 0 && !data.flat ? c.slots[data.next] : null;
      transit.visible = !!sl;
      if (sl) { transit.material = sl.m.material; transit.scale.y = sl.m.scale.y; transit.position.set(0, sl.y + 0.001, c.z + 0.32); }
    }
    stage.invalidate();
  }
  function drop(c, sl) {
    sl.on = true; sl.m.visible = true;
    if (!stage.motion || S.frozen || rise < 1) return;
    tweens.push({ m: sl.m, y: sl.y, from: mode === 'build' ? [0, 0.28, 0.42] : [-c.x, 0, 0.32], t: 0 });
    stage.play(0.6);
  }
  function mark() {
    for (const c of cards) { const on = mode === 'build' && sel === c.pg.route; c.rails.forEach((r) => (r.material = mat(on ? accent() : paperC()))); c.el.toggleAttribute('data-on', on); }
  }

  function strip(m, x, y0, z0, y1, z1) {
    const dy = y1 - y0, dz = z1 - z0;
    m.position.set(x, (y0 + y1) / 2, (z0 + z1) / 2); m.scale.z = Math.max(0.001, Math.hypot(dy, dz)); m.rotation.x = Math.atan2(-dy, dz);
  }
  // the parallel fold: opening the spread raises every card, and its struts stay parallel to the leaves
  function pose() {
    if (!spread) return;
    const tilt = SPREAD.tilt * ease(rise);
    spread.getObjectByName('back').rotation.x = tilt;
    for (const c of cards) {
      const lag = c.n > 1 ? (0.3 * c.i) / (c.n - 1) : 0, k = ease(Math.min(1, Math.max(0, (rise - lag) / 0.7)));
      const phi = -(Math.PI / 2) * (1 - k), y0 = ground(c.z, tilt) + (1 - k) * 0.014 * (c.n - c.i) + 0.002;
      c.g.position.set(c.x, y0, c.z); c.g.rotation.x = phi;
      const cy = Math.cos(phi), sz = Math.sin(phi), hs = 0.5, bz = c.z - 0.4, by = ground(bz, tilt) + 0.002;
      for (const s of c.struts) {
        strip(s.a, s.x, y0 + hs * cy, c.z + hs * sz, by + hs * cy, bz + hs * sz);
        strip(s.b, s.x, by, bz, by + hs * cy, bz + hs * sz);
        s.a.visible = s.b.visible = k > 0.03;
      }
    }
    if (transit && rise < 1) transit.visible = false;
  }

  // camera: from the front and above; the distance is worked out so that everything fits the canvas
  function fit() {
    if (!spread) return;
    const e = elev(), f = new V3(0, -Math.sin(e), -Math.cos(e)), r = new V3(1, 0, 0), u = new V3(0, Math.cos(e), -Math.sin(e));
    const tv = Math.tan((cam.fov * Math.PI) / 360), th = tv * cam.aspect, hw = (SPREAD.w / 2) * wide, d = SPREAD.d * depth, tl = riseTo ? SPREAD.tilt : 0, pts = [];
    for (const sx of [-1, 1]) pts.push(new V3(sx * hw, 0, d), new V3(sx * hw, Math.sin(tl) * d, -Math.cos(tl) * d));
    if (riseTo) for (const c of cards) { const y = ground(c.z, tl) + c.H + 0.34; pts.push(new V3(c.x - PW / 2, y, c.z), new V3(c.x + PW / 2 + 0.42, y, c.z)); }
    const Y = new V3(0, 1, 0); pts.forEach((p) => p.applyAxisAngle(Y, yawTo));
    const target = new V3(0, 0.8, 0); let dist = 12;
    for (let it = 0; it < 3; it++) {
      let need = 0, x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9;
      for (const p of pts) { const q = p.clone().sub(target), z = q.dot(f); need = Math.max(need, Math.abs(q.dot(r)) / th - z, Math.abs(q.dot(u)) / tv - z); }
      dist = need * 1.03;
      for (const p of pts) { const q = p.clone().sub(target), w = dist + q.dot(f), tx = q.dot(r) / w, ty = q.dot(u) / w; x0 = Math.min(x0, tx); x1 = Math.max(x1, tx); y0 = Math.min(y0, ty); y1 = Math.max(y1, ty); }
      target.addScaledVector(r, ((x0 + x1) / 2) * dist).addScaledVector(u, ((y0 + y1) / 2) * dist);
    }
    camTo = { target, dist };
  }

  const v3 = new V3();
  function placeLabels() {
    root.updateMatrixWorld(true); cam.updateMatrixWorld();
    const used = [];
    for (const c of cards) {
      if (!c.el.textContent || rise < 0.9) { c.el.style.opacity = 0; continue; }
      if (!c.lw) c.lw = c.el.offsetWidth;
      const p = stage.project(c.g.localToWorld(v3.set(PW / 2, c.H, 0))), w = c.lw, h = 18, x = p.x; let y = p.y - 5;
      for (let i = 0; i < 6 && used.some((b) => x - w < b[2] && x > b[0] && y - h < b[3] && y > b[1]); i++) y -= h + 1;
      used.push([x - w, y - h, x, y]);
      c.el.style.opacity = 1; c.el.style.transform = `translate(${Math.round(x - w)}px,${Math.round(y - h)}px)`;
    }
  }

  stage.onResize = () => { fit(); camSnap = true; };
  stage.onFrame = (dt) => {
    if (!spread || !camTo) return;
    if (camSnap || !camNow || !stage.motion) { camNow = { target: camTo.target.clone(), dist: camTo.dist }; camSnap = false; }
    if (!stage.motion) {
      yaw = yawTo; rise = riseTo;
      for (const t of tweens) t.m.position.set(0, t.y, 0); tweens = [];
    } else {
      const k = Math.min(1, dt * 9);
      yaw += (yawTo - yaw) * k; camNow.target.lerp(camTo.target, k); camNow.dist += (camTo.dist - camNow.dist) * k;
      rise += Math.sign(riseTo - rise) * Math.min(Math.abs(riseTo - rise), dt / 0.9);
      for (const t of tweens) { t.t = Math.min(1, t.t + dt / 0.4); const q = 1 - ease(t.t); t.m.position.set(t.from[0] * q, t.y + t.from[1] * q, t.from[2] * q); }
      tweens = tweens.filter((t) => t.t < 1);
      if (Math.abs(yawTo - yaw) < 0.0008) yaw = yawTo;
      if (yaw !== yawTo || rise !== riseTo || tweens.length || Math.abs(camTo.dist - camNow.dist) > 0.004) stage.play(0.3);
    }
    root.rotation.y = yaw; pose();
    if (transit && rise === 1 && data.next >= 0 && !data.flat) transit.visible = true;
    const e = elev();
    cam.position.set(0, Math.sin(e), Math.cos(e)).multiplyScalar(camNow.dist).add(camNow.target); cam.lookAt(camNow.target);
    placeLabels();
  };

  // hover: name the section under the pointer (windows count too)
  const ray = new THREE.Raycaster(), ptr = new THREE.Vector2(); let hoverRaf = 0, lastEv = null;
  function hover() {
    hoverRaf = 0; if (!cards.length || !lastEv) return;
    const b = host.getBoundingClientRect(), x = lastEv.clientX - b.left, y = lastEv.clientY - b.top;
    ptr.set((x / b.width) * 2 - 1, -(y / b.height) * 2 + 1); ray.setFromCamera(ptr, cam);
    const hit = ray.intersectObjects(cards.flatMap((c) => c.slots.map((sl) => sl.m)), false)[0];
    tipEl.hidden = !hit; if (!hit) return;
    tipEl.textContent = tipText(hit.object.userData.c.pg, hit.object.userData.s);
    tipEl.style.transform = `translate(${Math.round(Math.min(x + 14, b.width - tipEl.offsetWidth - 4))}px,${Math.round(Math.max(4, y - 30))}px)`;
  }
  host.addEventListener('pointermove', (e) => { lastEv = e; if (!hoverRaf) hoverRaf = requestAnimationFrame(hover); });
  host.addEventListener('pointerleave', () => { lastEv = null; tipEl.hidden = true; });

  const api = {
    stage,
    /** Show a build's pages ('build', d = { id, palette, pages }) or the journey strip ('journey', d = journeyOf(…)). */
    show(m, d) {
      const was = mode; mode = m; data = d; list = m === 'build' ? d.pages : [d.site, d.store];
      if (!spread) return;
      const k = `${m}|${d.id}|${S.dark}|${list.map((p) => p.sections.length).join()}`;
      if (k !== key) {
        key = k; rebuild();
        const moving = stage.motion && !S.frozen;
        if (m === 'build') { riseTo = 1; rise = moving ? 0 : 1; yawTo = yaw = -Math.PI / 12; }
        else { riseTo = d.flat ? 0 : 1; if (was !== 'journey' || !moving) rise = riseTo; yawTo = yaw = 0; }
        fit(); camSnap = true; if (rise !== riseTo) stage.play(1.4);
      }
      sync();
    },
    turn(dir) { yawTo += (dir * Math.PI) / 12; fit(); stage.play(0.7); },
    select(route) { sel = route; mark(); stage.invalidate(); },
    // new paper colours for light or dark: rebuild, but keep the pose (no second rise, same turn)
    theme() { paint(); if (!data || !spread) return; const r = rise, y = yawTo; key = ''; api.show(mode, data); rise = r; yawTo = yaw = y; fit(); camSnap = true; stage.invalidate(); },
  };
  return api;
}
