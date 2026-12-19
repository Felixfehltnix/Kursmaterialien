// Bettet Skript und Stile eines Baus in die HTML-Seite ein, damit eine einzige, in sich
// geschlossene Datei entsteht. Aufruf: node scripts/inline-offline.mjs [Ordner] [Eingabe] [Ausgabe]
// Standard: dist/offline/index.html → dist/offline/swift-tuttle.html

import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const [dir = 'dist/offline', input = 'index.html', output = 'swift-tuttle.html'] = process.argv.slice(2);
let html = readFileSync(join(dir, input), 'utf8');
html = html.replace(/<script type="module" crossorigin src="\.\/(assets\/[^"]+\.js)"><\/script>/, (_, file) => {
  // </script> im Code würde das Tag vorzeitig beenden
  const code = readFileSync(join(dir, file), 'utf8').replaceAll('</script', '<\\/script');
  return `<script type="module">${code}</script>`;
});
html = html.replace(/<link rel="stylesheet" crossorigin href="\.\/(assets\/[^"]+\.css)">/, (_, file) => `<style>${readFileSync(join(dir, file), 'utf8')}</style>`);
// Das Skript erst nach dem Seiteninhalt ausführen (Module laufen ohnehin verzögert, eingebettete auch)
writeFileSync(join(dir, output), html);
console.log(`${dir}/${output} (${Math.round(html.length / 1024)} KB)`);
