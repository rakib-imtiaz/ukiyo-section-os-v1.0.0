// V2 "Mainline": the static 3D props of the yard model, built in code.
// `node _qa/make-glb.mjs v2` saves each one as models/<name>.glb. The scene loads them from those files.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const mat = (name, color, roughness = 0.84) => Object.assign(new THREE.MeshStandardMaterial({ color, roughness, metalness: 0 }), { name });
const box = (w, h, d, x = 0, y = 0, z = 0) => new THREE.BoxGeometry(w, h, d).translate(x, y, z);
const wheel = (x, z) => new THREE.CylinderGeometry(0.06, 0.06, 0.034, 16).rotateX(Math.PI / 2).translate(x, 0.06, z);
const part = (name, geos, material) => Object.assign(new THREE.Mesh(mergeGeometries(geos), material), { name });

/** A flat wagon, 0.76 long (x), 0.44 wide (z). The deck top is at y = 0.19; the wheels stand on y = 0. One wagon = one page. */
function wagon() {
  const g = new THREE.Group(); g.name = 'wagon';
  g.add(part('deck', [
    box(0.76, 0.045, 0.44, 0, 0.1675, 0),
    box(0.024, 0.075, 0.44, 0.368, 0.2275, 0), box(0.024, 0.075, 0.44, -0.368, 0.2275, 0),
  ], mat('deck', 0xcfd8d2)));
  const gear = [box(0.66, 0.05, 0.15, 0, 0.12, 0), box(0.2, 0.04, 0.3, 0.24, 0.085, 0), box(0.2, 0.04, 0.3, -0.24, 0.085, 0), box(0.1, 0.03, 0.05, 0.42, 0.13, 0), box(0.1, 0.03, 0.05, -0.42, 0.13, 0)];
  for (const x of [0.31, 0.17, -0.17, -0.31]) for (const z of [0.15, -0.15]) gear.push(wheel(x, z));
  g.add(part('gear', gear, mat('gear', 0x17231f, 0.7)));
  return g;
}

/** A signal post, 1.05 high. The round lens is its own mesh ("lamp") so the scene can light it in the status colour. */
function signal() {
  const g = new THREE.Group(); g.name = 'signal';
  g.add(part('post', [
    box(0.15, 0.03, 0.15, 0, 0.015, 0),
    new THREE.CylinderGeometry(0.017, 0.017, 0.8, 10).translate(0, 0.43, 0),
    box(0.13, 0.25, 0.05, 0, 0.92, 0),
    box(0.15, 0.02, 0.09, 0, 1.055, 0.02),
  ], mat('post', 0x17231f, 0.7)));
  g.add(Object.assign(new THREE.Mesh(new THREE.CylinderGeometry(0.046, 0.046, 0.02, 24).rotateX(Math.PI / 2).translate(0, 0.94, 0.03), mat('lamp', 0xffffff, 0.5)), { name: 'lamp' }));
  return g;
}

export const MODELS = { wagon, signal };
