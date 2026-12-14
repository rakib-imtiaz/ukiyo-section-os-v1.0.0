// First: old "themebot-…" storage keys move to "manasites-…" before any screen reads them.
import './storage-migrate';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App';
import { UpdatePrompt } from './UpdatePrompt';
// Inter ships with the app (works offline). Sora and IBM Plex Mono: index.html (with fallbacks).
import '@fontsource/inter/400.css';
import '@fontsource/inter/500.css';
import '@fontsource/inter/600.css';
import '@fontsource/inter/700.css';
import '@fontsource/inter/800.css';
import '@fontsource/dm-mono/300.css';
import '@fontsource/dm-mono/400.css';
import '@fontsource/dm-mono/500.css';
import '@fontsource/newsreader/300.css';
import '@fontsource/newsreader/400.css';
import './styles.css';
// The Manasites brand layer goes last: it maps the brand onto every token above and retires the glass look.
import './matchmark.css';
// Colour and motion on top of the brand layer (Settings → Animations off stops the motion).
import './vivid.css';
import { startVivid } from './vivid';

// The clean look (src/hosted/clean.css: ink/white, onyx/lime), approved 2026-12-07, in BOTH apps: the
// desktop app gets every web change (owner 2026-12-09). Before, HostedApp.tsx set it when it loaded,
// and the desktop app loads that file too, so it had this look without saying so.
document.documentElement.dataset.ui = 'clean';
startVivid();

// After a deploy, an open tab still runs the old build. Opening a page whose code loads on demand
// (Usage, Admin) then asks for a file the new build replaced, and the whole app went blank (seen
// live 2026-12-09). Reload once to get the new build; at most once a minute, so a file that is
// really missing can't start a reload loop.
window.addEventListener('vite:preloadError', () => {
  const key = 'manasites-reload-after-deploy';
  const last = Number(sessionStorage.getItem(key) ?? 0);
  if (Date.now() - last < 60_000) return;
  sessionStorage.setItem(key, String(Date.now()));
  window.location.reload();
});

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
    {/* Desktop app only: asks before a downloaded update installs (renders nothing on the web). */}
    <UpdatePrompt />
  </StrictMode>,
);
