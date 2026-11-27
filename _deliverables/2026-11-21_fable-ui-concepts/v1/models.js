// Register: the fixed props of the proofing bed, built in code.
// `node _qa/make-glb.mjs v1` saves each one as v1/models/<name>.glb. scene.js loads those files.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

// World units: 1 unit = 100 page units. The live area holds the widest and longest sample page.
export const BED = { w: 4.4, d: 4.6, liveW: 3.2, liveD: 3.4 };

const box = (w, h, d, x, y, z) => new THREE.BoxGeometry(w, h, d).translate(x, y, z);
const mat = (name, color, roughness = 1) => { const m = new THREE.MeshStandardMaterial({ color, roughness, metalness: 0 }); m.name = name; return m; };
const part = (name, geometry, material) => { const m = new THREE.Mesh(geometry, material); m.name = name; return m; };

/** The matte bed: a low tray with crop-mark notches at the corners of the live area, centre marks and a length scale. */
function bed() {
  const g = new THREE.Group(); g.name = 'bed';
  const { w, d } = BED, lw = BED.liveW / 2, ld = BED.liveD / 2;
  g.add(part('slab', box(w, 0.2, d, 0, -0.1, 0), mat('bed', 0xe6e5df)));
  const r = 0.07, rh = 0.05;
  g.add(part('rim', mergeGeometries([
    box(w, rh, r, 0, rh / 2, -d / 2 + r / 2), box(w, rh, r, 0, rh / 2, d / 2 - r / 2),
    box(r, rh, d - 2 * r, -w / 2 + r / 2, rh / 2, 0), box(r, rh, d - 2 * r, w / 2 - r / 2, rh / 2, 0),
  ]), mat('rim', 0xcbcac3)));
  const marks = [], t = 0.014, len = 0.2, gap = 0.07, y = 0.003, h = 0.006;
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {           // two short lines per corner
    marks.push(box(len, h, t, sx * (lw + gap + len / 2), y, sz * ld));
    marks.push(box(t, h, len, sx * lw, y, sz * (ld + gap + len / 2)));
  }
  for (const sz of [-1, 1]) {                                       // centre marks, top and bottom
    marks.push(box(t, h, 0.18, 0, y, sz * (ld + gap + 0.11)));
    marks.push(box(0.14, h, t, 0, y, sz * (ld + gap + 0.11)));
  }
  for (let i = 0; i <= 34; i++) {                                   // length scale: one tick per 10 page units
    const major = i % 5 === 0, tw = major ? 0.13 : 0.06;
    marks.push(box(tw, h, 0.009, lw + 0.4 - tw / 2, y, -ld + i * 0.1));
  }
  g.add(part('notches', mergeGeometries(marks), mat('notch', 0x17181c)));
  return g;
}

/** One register pin: a flange, a post and a chamfered tip. */
function pin() {
  const g = new THREE.Group(); g.name = 'pin';
  g.add(part('post', mergeGeometries([
    new THREE.CylinderGeometry(0.085, 0.085, 0.02, 32).translate(0, 0.01, 0),
    new THREE.CylinderGeometry(0.052, 0.052, 0.2, 32).translate(0, 0.12, 0),
    new THREE.CylinderGeometry(0.03, 0.052, 0.04, 32).translate(0, 0.24, 0),
  ]), mat('pin', 0x2b2d34, 0.5)));
  return g;
}

export const MODELS = { bed, pin };
