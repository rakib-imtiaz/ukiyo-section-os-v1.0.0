// V3 "Loom": the two static props, built in code.
// node _qa/make-glb.mjs v3 writes them to models/shuttle.glb and models/beam.glb; scene.js loads those files.
import * as THREE from 'three';

const mat = (name, color, roughness) => new THREE.MeshStandardMaterial({ name, color, roughness, metalness: 0 });
const along = (geo) => geo.rotateZ(Math.PI / 2); // turn a cylinder so its length runs along X

export const MODELS = {
  // A boat shuttle, 1 unit long, lying along X with its base at y = 0. The bobbin takes the thread colour at run time.
  shuttle() {
    const g = new THREE.Group(); g.name = 'shuttle';
    const wood = mat('wood', 0x7a5236, 0.6), dark = mat('dark', 0x3d2b1f, 0.8), yarn = mat('bobbin', 0x2b3a8c, 0.95);
    const s = new THREE.Shape();
    s.moveTo(-0.5, 0); s.bezierCurveTo(-0.36, 0.08, -0.22, 0.092, 0, 0.092); s.bezierCurveTo(0.22, 0.092, 0.36, 0.08, 0.5, 0);
    s.bezierCurveTo(0.36, -0.08, 0.22, -0.092, 0, -0.092); s.bezierCurveTo(-0.22, -0.092, -0.36, -0.08, -0.5, 0);
    const hole = new THREE.Path();
    hole.moveTo(-0.21, -0.05); hole.lineTo(-0.21, 0.05); hole.lineTo(0.21, 0.05); hole.lineTo(0.21, -0.05); hole.closePath();
    s.holes.push(hole);
    const bodyGeo = new THREE.ExtrudeGeometry(s, { depth: 0.058, bevelEnabled: true, bevelThickness: 0.012, bevelSize: 0.012, bevelSegments: 2, curveSegments: 12 });
    bodyGeo.rotateX(-Math.PI / 2).translate(0, 0.012, 0);
    const body = new THREE.Mesh(bodyGeo, wood); body.name = 'body';
    const floor = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.012, 0.11), dark); floor.name = 'floor'; floor.position.y = 0.008;
    const bobbin = new THREE.Mesh(along(new THREE.CylinderGeometry(0.031, 0.031, 0.33, 14)), yarn); bobbin.name = 'bobbin'; bobbin.position.y = 0.05;
    const spindle = new THREE.Mesh(along(new THREE.CylinderGeometry(0.007, 0.007, 0.41, 6)), dark); spindle.name = 'spindle'; spindle.position.y = 0.05;
    g.add(body, floor, bobbin, spindle);
    return g;
  },
  // A loom beam: a roller 1 unit long (scene.js stretches it to the cloth width) and two end blocks with a ratchet wheel.
  beam() {
    const g = new THREE.Group(); g.name = 'beam';
    const wood = mat('wood', 0x7a5236, 0.7), dark = mat('dark', 0x4a3324, 0.82);
    const roller = new THREE.Mesh(along(new THREE.CylinderGeometry(0.15, 0.15, 1, 28, 1)), wood); roller.name = 'roller';
    g.add(roller);
    for (const [name, side] of [['endL', -1], ['endR', 1]]) {
      const e = new THREE.Group(); e.name = name; e.position.x = side * 0.6;
      const block = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.44, 0.42), dark); block.position.y = -0.05;
      const ratchet = new THREE.Mesh(along(new THREE.CylinderGeometry(0.21, 0.21, 0.05, 12, 1)), wood); ratchet.position.x = side * 0.09;
      const pin = new THREE.Mesh(along(new THREE.CylinderGeometry(0.04, 0.04, 0.1, 8)), dark); pin.position.x = side * 0.13;
      e.add(block, ratchet, pin); g.add(e);
    }
    return g;
  },
};
