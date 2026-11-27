// Vibeport UI concepts: the "Play while you wait" mini-game (logic only).
// Colours come from CSS custom properties on the canvas, so each variant gives it its own look:
//   --game-bg, --game-box, --game-bug, --game-paddle, --game-text
import { on, S } from './core.js';

const KEY = 'vibeport-concept-game-best';
function attach(canvas) {
  if (canvas._game) return; canvas._game = true;
  const ctx = canvas.getContext('2d'), W = canvas.width, H = canvas.height;
  const css = (n, d) => getComputedStyle(canvas).getPropertyValue(n).trim() || d;
  let x = W / 2, score = 0, items = [], t = 0, keys = {}, raf = 0, last = 0;
  let best = +(localStorage.getItem(KEY) || 0);
  const label = () => { const el = canvas.closest('[data-b="dialog"]')?.querySelector('[data-game-score]'); if (el) el.textContent = best ? `Beat your best: ${best} · now ${score}` : `Catch the boxes, dodge the bugs · ${score}`; };
  canvas.addEventListener('mousemove', (e) => { const r = canvas.getBoundingClientRect(); x = ((e.clientX - r.left) / r.width) * W; });
  canvas.addEventListener('keydown', (e) => { if (['ArrowLeft', 'ArrowRight'].includes(e.key)) { keys[e.key] = true; e.preventDefault(); } });
  canvas.addEventListener('keyup', (e) => { keys[e.key] = false; });
  function frame(now) {
    if (!canvas.isConnected) return cancelAnimationFrame(raf);
    const dt = Math.min(0.05, (now - (last || now)) / 1000); last = now; t += dt;
    if (keys.ArrowLeft) x -= 420 * dt; if (keys.ArrowRight) x += 420 * dt; x = Math.max(40, Math.min(W - 40, x));
    if (Math.random() < dt * 1.6) items.push({ x: 30 + Math.random() * (W - 60), y: -20, bug: Math.random() < 0.28, v: 110 + Math.random() * 90 + t * 2 });
    for (const it of items) { it.y += it.v * dt; if (it.y > H - 34 && it.y < H - 10 && Math.abs(it.x - x) < 48) { it.hit = true; score = Math.max(0, score + (it.bug ? -3 : 1)); if (score > best) { best = score; try { localStorage.setItem(KEY, best); } catch {} } label(); } }
    items = items.filter((it) => !it.hit && it.y < H + 20);
    ctx.fillStyle = css('--game-bg', '#f4f4f4'); ctx.fillRect(0, 0, W, H);
    for (const it of items) { ctx.fillStyle = css(it.bug ? '--game-bug' : '--game-box', it.bug ? '#c0392b' : '#2a7'); if (it.bug) { ctx.beginPath(); ctx.arc(it.x, it.y, 10, 0, 7); ctx.fill(); } else ctx.fillRect(it.x - 11, it.y - 11, 22, 22); }
    ctx.fillStyle = css('--game-paddle', '#222'); ctx.fillRect(x - 44, H - 22, 88, 10);
    ctx.fillStyle = css('--game-text', '#222'); ctx.font = '600 15px system-ui, sans-serif'; ctx.fillText(String(score), 14, 24);
    if (document.body.dataset.motion !== 'off' || keys.ArrowLeft || keys.ArrowRight) raf = requestAnimationFrame(frame); else setTimeout(() => (raf = requestAnimationFrame(frame)), 250);
  }
  label(); raf = requestAnimationFrame(frame);
}
on('render', () => { if (S.gameOpen) queueMicrotask(() => { const c = document.querySelector('canvas[data-game]'); if (c) attach(c); }); });
