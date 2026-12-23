import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';

// Version des Builds (aus scripts/version.mjs); im Entwicklungsmodus, offline und in Vorschauen 'dev'
function buildVersion(mode: string): string {
  const file = fileURLToPath(new URL('../dist/version.json', import.meta.url));
  if (mode !== 'production' || !existsSync(file)) return 'dev';
  return (JSON.parse(readFileSync(file, 'utf8')) as { version: string }).version;
}

// Der Client spricht im Entwicklungsmodus über /ws mit dem lokalen Spielserver.
// Mit --mode offline entsteht eine eigenständige Seite: Der Spielserver läuft im Browser,
// alle Pfade sind relativ, damit die Seite von überall geladen werden kann.
// Mit --mode vorschau entsteht die Vorschauseite für Gegenstände (client/vorschau.html).
export default defineConfig(({ mode }) => ({
  define: { __SWIFT_VERSION__: JSON.stringify(buildVersion(mode)) },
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
