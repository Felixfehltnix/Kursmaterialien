// Schreibt dist/version.json: eine Kennung für diesen Build (Git-Stand und Zeit). Client und Server
// lesen sie beim Bauen bzw. Starten; passt die Version des Servers nicht zum geladenen Client,
// lädt der Browser die Seite neu.
import { execSync } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';

// GIT_REV: Git-Stand von außen (z. B. beim Docker-Build, wo .git fehlt)
let git = process.env.GIT_REV || 'ohne-git';
if (!process.env.GIT_REV) try {
  git = execSync('git rev-parse --short HEAD', { stdio: ['ignore', 'pipe', 'ignore'] }).toString().trim();
} catch {
  // kein Git (z. B. aus einem Archiv gebaut): nur die Zeit zählt
}
const version = `${git}-${Date.now().toString(36)}`;
mkdirSync('dist', { recursive: true });
writeFileSync('dist/version.json', JSON.stringify({ version }));
console.log(`Version ${version}`);
