import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { envAny } from './engine/src/env-names';

export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: {
    port: 5173,
    // Never watch build output or local data: running builds write (and lock) thousands of files
    // there, and a locked file (EBUSY on Windows) crashed the dev server mid-build.
    watch: { ignored: ['**/.hosted-dev/**', '**/release/**', '**/build/**', '**/_deliverables/**', '**/_qa/**', '**/extension/**'] },
    proxy: {
      // MANASITES_API_TARGET: another app server (npm run hosted:dev points it at the hosted one).
      '/api': envAny('MANASITES_API_TARGET') || 'http://localhost:8787',
      // WebSocket proxy for the integrated PTY terminal.
      '/terminal': { target: 'ws://localhost:8787', ws: true },
      // WebSocket proxy for the integrated browser (screencast + input).
      '/browser': { target: 'ws://localhost:8787', ws: true },
      // Local MCP browser-tools endpoint (localhost-only).
      '/mcp-local': 'http://localhost:8787',
    },
  },
  build: {
    outDir: 'dist',
  },
});
