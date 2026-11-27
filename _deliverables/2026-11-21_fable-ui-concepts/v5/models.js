// v5 "Stringline": the three end markers of a build's string, built in code.
// node _qa/make-glb.mjs v5 writes them to v5/models/*.glb; scene.js loads those files.
// Meshes named "body" take the build's colour in the scene; meshes named "glyph" take the paper colour.
import * as THREE from 'three';

const mat = (color) => new THREE.MeshStandardMaterial({ color, roughness: 1, metalness: 0 });
const part = (geometry, name, color) => { const m = new THREE.Mesh(geometry, mat(color)); m.name = name; return m; };
const group = (name) => { const g = new THREE.Group(); g.name = name; return g; };

export const MODELS = {
  // Done: a disc with a tick. It faces +z.
  'marker-done': () => {
    const g = group('marker-done');
    const disc = part(new THREE.CylinderGeometry(0.23, 0.23, 0.1, 36), 'body', 0x0b7a5b);
    disc.rotation.x = Math.PI / 2; g.add(disc);
    const arm = (len, angle, x, y) => { const a = part(new THREE.BoxGeometry(len, 0.052, 0.03), 'glyph', 0xfaf8f2); a.rotation.z = angle; a.position.set(x, y, 0.058); g.add(a); };
    arm(0.135, -0.815, -0.078, -0.03);
    arm(0.245, 0.852, 0.034, 0.008);
    return g;
  },
  // Stopped short of the goal: a block.
  'marker-stopped': () => {
    const g = group('marker-stopped');
    g.add(part(new THREE.BoxGeometry(0.3, 0.3, 0.3), 'body', 0x8a3fc0));
    return g;
  },
  // Paused, waiting for you: two bars.
  'marker-paused': () => {
    const g = group('marker-paused');
    for (const x of [-0.095, 0.095]) { const bar = part(new THREE.BoxGeometry(0.1, 0.38, 0.2), 'body', 0x2b59c3); bar.position.x = x; g.add(bar); }
    return g;
  },
};
