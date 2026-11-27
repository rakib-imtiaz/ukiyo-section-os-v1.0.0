// Vibeport UI concepts: 3D PLUMBING only (renderer set-up, resize, pause rules). No look lives here.
// Each variant builds its own scene, models, materials, lights and camera.
//
// Renderer note: vendor/three/ holds the WebGL build of three.js r183 (three.module.min.js). It has no
// three.webgpu.js / three.tsl.js, and the brief forbids downloads, so this stage uses WebGLRenderer (WebGL 2).
// Scenes use standard materials only (no custom GLSL). To move to WebGPURenderer later: add the two files to
// vendor/three/, map "three" to three.webgpu.min.js in the import map, and swap the constructor below
// (then `await renderer.init()`); WebGPURenderer falls back to WebGL 2 by itself.
import * as THREE from 'three';

/**
 * makeStage(host, opts) -> stage | null (null when WebGL is not available: draw a 2D fallback instead).
 * The stage draws only when needed:
 *   stage.invalidate()        draw one frame soon
 *   stage.play(seconds)       draw continuously for a while (for a transition)
 *   stage.continuous = true   draw every frame while visible (for a scene that is always moving)
 * Drawing stops while the tab is hidden, while the canvas is off screen, and continuous motion stops when
 * motion is turned off (OS reduced motion or the app's "Show animations" switch).
 * stage.onFrame = (dt, t) => {}   called before each draw. dt is 0 when motion is off.
 * stage.onResize = (w, h) => {}
 */
export function makeStage(host, opts = {}) {
  const { alpha = true, antialias = true, maxDpr = 1.5, shadows = false } = opts;
  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({ alpha, antialias, powerPreference: 'low-power' });
  } catch (e) { return null; }
  renderer.setPixelRatio(Math.min(devicePixelRatio || 1, maxDpr));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  if (shadows) { renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap; /* r183 warns about PCFSoftShadowMap */ }
  const canvas = renderer.domElement;
  canvas.setAttribute('aria-hidden', 'true');
  Object.assign(canvas.style, { display: 'block', width: '100%', height: '100%' });
  host.appendChild(canvas);

  const stage = {
    THREE, renderer, canvas, host, scene: new THREE.Scene(), camera: null, w: 1, h: 1,
    continuous: false, onFrame: null, onResize: null, alive: true,
    get motion() { return document.body.dataset.motion !== 'off'; },
    invalidate() { need = true; kick(); },
    play(seconds = 1) { until = performance.now() + seconds * 1000; kick(); },
    /** Screen position (px, relative to the host) of a 3D point. */
    project(v) { const p = v.clone().project(stage.camera); return { x: (p.x * 0.5 + 0.5) * stage.w, y: (-p.y * 0.5 + 0.5) * stage.h, behind: p.z > 1 }; },
    dispose() {
      stage.alive = false; cancelAnimationFrame(raf); ro.disconnect(); io.disconnect();
      document.removeEventListener('visibilitychange', onVis);
      stage.scene.traverse((o) => { o.geometry?.dispose?.(); (Array.isArray(o.material) ? o.material : [o.material]).forEach((m) => m?.dispose?.()); });
      renderer.dispose(); canvas.remove();
    },
  };
  let need = true, until = 0, raf = 0, last = 0, onScreen = true, lost = false;
  const active = () => stage.alive && onScreen && !document.hidden && !lost;
  function kick() { if (!raf && active()) raf = requestAnimationFrame(frame); }
  function frame(now) {
    raf = 0; if (!active() || !stage.camera) return;
    const moving = stage.motion && (stage.continuous || now < until);
    const dt = moving && last ? Math.min(0.05, (now - last) / 1000) : 0; last = moving ? now : 0;
    if (stage.onFrame) stage.onFrame(dt, now / 1000);
    renderer.render(stage.scene, stage.camera); need = false;
    if (moving || need) kick();
  }
  const ro = new ResizeObserver(() => {
    const w = Math.max(1, host.clientWidth), h = Math.max(1, host.clientHeight);
    if (w === stage.w && h === stage.h) return;
    stage.w = w; stage.h = h; renderer.setSize(w, h, false);
    if (stage.camera && stage.camera.isPerspectiveCamera) { stage.camera.aspect = w / h; stage.camera.updateProjectionMatrix(); }
    if (stage.onResize) stage.onResize(w, h);
    stage.invalidate();
  });
  ro.observe(host);
  // a batch can hold several entries (the host left and came back): the last one is the current state
  const io = new IntersectionObserver((list) => { onScreen = list[list.length - 1].isIntersecting; if (onScreen) stage.invalidate(); });
  io.observe(host);
  const onVis = () => { if (!document.hidden) stage.invalidate(); };
  document.addEventListener('visibilitychange', onVis);
  canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); lost = true; });
  canvas.addEventListener('webglcontextrestored', () => { lost = false; stage.invalidate(); });
  return stage;
}

/** Load a .glb model that this project built in code (see _qa/make-glb.mjs). Returns the scene Group. */
export async function loadGLB(url) {
  const { GLTFLoader } = await import('three/addons/loaders/GLTFLoader.js');
  const gltf = await new GLTFLoader().loadAsync(url);
  return gltf.scene;
}
export { THREE };
