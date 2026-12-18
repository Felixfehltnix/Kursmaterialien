import { defineConfig } from 'vite';

// Der Client spricht im Entwicklungsmodus über /ws mit dem lokalen Spielserver.
// Mit --mode offline entsteht eine eigenständige Seite: Der Spielserver läuft im Browser,
// alle Pfade sind relativ, damit die Seite von überall geladen werden kann.
export default defineConfig(({ mode }) => ({
  base: mode === 'offline' ? './' : '/',
  server: {
    port: 5173,
    proxy: {
      '/ws': { target: 'ws://localhost:7400', ws: true },
    },
  },
  build: {
    outDir: mode === 'offline' ? '../dist/offline' : '../dist/client',
    emptyOutDir: true,
  },
}));
