import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';

// Der Client spricht im Entwicklungsmodus über /ws mit dem lokalen Spielserver.
// Mit --mode offline entsteht eine eigenständige Seite: Der Spielserver läuft im Browser,
// alle Pfade sind relativ, damit die Seite von überall geladen werden kann.
// Mit --mode vorschau entsteht die Vorschauseite für Gegenstände (client/vorschau.html).
export default defineConfig(({ mode }) => ({
  base: mode === 'offline' || mode === 'vorschau' ? './' : '/',
  server: {
    port: 5173,
    proxy: {
      '/ws': { target: 'ws://localhost:7400', ws: true },
    },
  },
  build: {
    outDir: mode === 'offline' ? '../dist/offline' : mode === 'vorschau' ? '../dist/vorschau' : '../dist/client',
    emptyOutDir: true,
    // Vorschau: Seite über PAGE wählbar (vorschau.html für Gegenstände, vorschau-gegner.html für Gegner)
    rollupOptions: mode === 'vorschau' ? { input: fileURLToPath(new URL(`./${process.env.PAGE ?? 'vorschau'}.html`, import.meta.url)) } : {},
  },
}));
