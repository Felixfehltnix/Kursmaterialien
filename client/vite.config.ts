import { defineConfig } from 'vite';

// Der Client spricht im Entwicklungsmodus über /ws mit dem lokalen Spielserver.
export default defineConfig({
  server: {
    port: 5173,
    proxy: {
      '/ws': { target: 'ws://localhost:7400', ws: true },
    },
  },
  build: {
    outDir: '../dist/client',
    emptyOutDir: true,
  },
});
