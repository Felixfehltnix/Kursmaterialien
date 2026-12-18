// Bettet Skript und Stile des Einzelspieler-Baus in index.html ein, damit eine einzige,
// in sich geschlossene Datei entsteht (dist/offline/swift-tuttle.html).

import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const dir = 'dist/offline';
let html = readFileSync(join(dir, 'index.html'), 'utf8');
html = html.replace(/<script type="module" crossorigin src="\.\/(assets\/[^"]+\.js)"><\/script>/, (_, file) => {
  // </script> im Code würde das Tag vorzeitig beenden
  const code = readFileSync(join(dir, file), 'utf8').replaceAll('</script', '<\\/script');
  return `<script type="module">${code}</script>`;
});
html = html.replace(/<link rel="stylesheet" crossorigin href="\.\/(assets\/[^"]+\.css)">/, (_, file) => `<style>${readFileSync(join(dir, file), 'utf8')}</style>`);
// Das Skript erst nach dem Seiteninhalt ausführen (Module laufen ohnehin verzögert, eingebettete auch)
writeFileSync(join(dir, 'swift-tuttle.html'), html);
console.log(`dist/offline/swift-tuttle.html (${Math.round(html.length / 1024)} KB)`);
