// V4 "Fold": the static paper props, built in code.
// `node _qa/make-glb.mjs v4` saves each one as v4/models/<name>.glb. scene.js loads those files.
import * as THREE from 'three';

const paper = (name, color) => { const m = new THREE.MeshStandardMaterial({ color, roughness: 1, metalness: 0 }); m.name = name; return m; };

export const SPREAD = { w: 7.6, d: 3.6, t: 0.07, tilt: Math.PI / 6 };

// One leaf of card: a rectangle with two cut outer corners. It lies flat, its top face at y = 0,
// its hinge edge on the x axis, and it reaches away from the hinge along +z.
function leaf(w, d, t, cut) {
  const s = new THREE.Shape(), hw = w / 2;
  s.moveTo(-hw, 0); s.lineTo(hw, 0); s.lineTo(hw, d - cut); s.lineTo(hw - cut, d); s.lineTo(-hw + cut, d); s.lineTo(-hw, d - cut); s.closePath();
  const g = new THREE.ExtrudeGeometry(s, { depth: t, bevelEnabled: false });
  g.rotateX(Math.PI / 2);
  return g;
}

export const MODELS = {
  // The base spread: two leaves that meet at a centre fold, opened to 150 degrees, with a scored crease.
  spread() {
    const { w, d, t, tilt } = SPREAD, card = paper('card', 0xdce7f2), score = paper('crease', 0xb4c3d4);
    const g = new THREE.Group(); g.name = 'spread';
    const front = new THREE.Mesh(leaf(w, d, t, 0.22), card); front.name = 'front';
    const back = new THREE.Mesh(leaf(w, d, t, 0.22).rotateY(Math.PI), card); back.name = 'back';
    back.rotation.x = tilt;
    const crease = new THREE.Mesh(new THREE.BoxGeometry(w - 0.02, 0.012, 0.05), score); crease.name = 'crease';
    crease.position.y = -0.002;
    g.add(front, back, crease);
    return g;
  },
  // A small paper flag with a swallow tail. It sits on the side edge of a section that has a difference.
  flag() {
    const s = new THREE.Shape();
    s.moveTo(0, -0.085); s.lineTo(0.36, -0.085); s.lineTo(0.28, 0); s.lineTo(0.36, 0.085); s.lineTo(0, 0.085); s.closePath();
    const body = new THREE.ExtrudeGeometry(s, { depth: 0.022, bevelEnabled: false }).translate(0, 0, -0.011);
    const mat = paper('flag', 0xd9870a);
    const g = new THREE.Group(); g.name = 'flag';
    const tail = new THREE.Mesh(body, mat); tail.name = 'tail';
    const clip = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.17, 0.085), mat); clip.name = 'clip';
    clip.position.x = -0.03;
    g.add(tail, clip);
    return g;
  },
};
