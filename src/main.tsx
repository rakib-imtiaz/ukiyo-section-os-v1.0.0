// First: old "themebot-…" storage keys move to "manasites-…" before any screen reads them.
import './storage-migrate';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App';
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

startVivid();

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
