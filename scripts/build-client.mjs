// Bündelt den Client mit esbuild und kopiert die statischen Dateien nach dist/public.
import { build } from 'esbuild';
import { cpSync, mkdirSync } from 'node:fs';

const watch = process.argv.includes('--watch');
mkdirSync('dist/public', { recursive: true });
cpSync('client/index.html', 'dist/public/index.html');
cpSync('client/style.css', 'dist/public/style.css');
cpSync('client/wuensche.html', 'dist/public/wuensche.html');

await build({
  entryPoints: ['client/main.ts'],
  bundle: true,
  minify: !watch,
  sourcemap: watch,
  format: 'esm',
  target: 'es2020',
  outfile: 'dist/public/app.js',
  logLevel: 'info',
});
