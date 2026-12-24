// Fertige Gegnerbilder für die Welt: Haltung, Bild und Bildrichtung, gespiegelt und mit Effekten.

import type { TransformKind } from '../../../shared/src/monsters.js';
import { MONSTERS, type MonsterAnim } from './monsters.js';
import { type Figure, OX, OY, SH, SW, renderSprite } from './render.js';

const cache = new Map<string, HTMLCanvasElement>();

/** Bildgröße und Fußpunkt eines Gegners. */
export function monsterFrame(id: string): { w: number; h: number; footX: number; footY: number } {
  const s = MONSTERS[id]?.size;
  return s ? { w: s.w, h: s.h, footX: s.originX, footY: s.h - (SH - OY) } : { w: SW, h: SH, footX: OX, footY: OY };
}

/** Bild eines Gegners in Bildrichtung 0–7 (0 = zur Kamera, 2 = nach rechts). */
export function monsterSprite(id: string, anim: MonsterAnim, f: number, dir8: number): HTMLCanvasElement {
  return render(`${id}|${anim}|${f}`, id, () => MONSTERS[id].build(anim, f), dir8);
}

/** Bild einer Verwandlung (Einspinnen oder Schlüpfen) bei Fortschritt 0–1, auf Zehntel gerundet. */
export function transformSprite(id: string, kind: TransformKind, t: number, dir8: number): HTMLCanvasElement | null {
  const make = MONSTERS[id]?.[kind];
  if (!make) return null;
  const q = Math.round(Math.max(0, Math.min(1, t)) * 10) / 10;
  return render(`${id}|${kind}|${q}`, id, () => make(q), dir8);
}

/** Eigenes Bild eines Gegners (z. B. ein Käfer im Boden oder eingerollt), über einen Schlüssel zwischengespeichert. */
export function customSprite(id: string, key: string, make: () => Figure, dir8: number): HTMLCanvasElement {
  return render(`${id}|${key}`, id, make, dir8);
}

/**
 * Holzwesen beim Erscheinen: ein Laubhaufen am Boden, aus dem sich das Wesen langsam aufrichtet
 * (von unten abgeschnitten und nach oben geschoben). `t` 0–1, auf Zwanzigstel gerundet.
 */
export function riseSprite(id: string, t: number, dir8: number, pileR: number): HTMLCanvasElement {
  const q = Math.round(Math.max(0, Math.min(1, t)) * 20) / 20;
  const i = ((dir8 % 8) + 8) % 8;
  const key = `${id}|rise|${q}|${i}`;
  let c = cache.get(key);
  if (c) return c;
  const fr = monsterFrame(id);
  c = document.createElement('canvas');
  c.width = fr.w;
  c.height = fr.h;
  const g = c.getContext('2d')!;
  if (q > 0) {
    const img = monsterSprite(id, 'idle', 0, i);
    const sink = Math.round((1 - q) * fr.footY * 0.75);
    g.save();
    g.beginPath();
    g.rect(0, 0, c.width, fr.footY + 1);
    g.clip();
    g.drawImage(img, 0, sink);
    g.restore();
  }
  // Laubhaufen: erst voll, beim Aufrichten rutscht er auseinander
  const cols = ['#d08a3a', '#e0b048', '#a8642a', '#8a9a40', '#c87a30', '#f0c060'];
  const k = 1 - q * 0.6, R = pileR * k;
  // dunkler Grund, dann Blätter von hinten nach vorn, die mittleren höher (ein Hügel)
  g.fillStyle = 'rgba(70,46,24,0.55)';
  for (let dy = -2; dy <= 2; dy++) {
    const w = Math.round(R * 1.25 * Math.sqrt(1 - (dy / 2.6) ** 2));
    g.fillRect(Math.round(fr.footX) - w, Math.round(fr.footY) + dy, w * 2, 1);
  }
  const pts: [number, number, string][] = [];
  for (let n = 0; n < Math.round(50 + pileR * 7); n++) {
    const a = n * 2.39996, d = R * Math.sqrt((n * 0.7548777 + 0.31) % 1);
    const hump = (1 - (d / (R + 0.01)) ** 2) * R * 0.55;
    pts.push([fr.footX + Math.cos(a) * d * 1.25, fr.footY - 1 + Math.sin(a) * d * 0.35 - hump, cols[n % cols.length]]);
  }
  pts.sort((p1, p2) => p1[1] - p2[1]);
  for (const [x, y, col] of pts) {
    g.fillStyle = col;
    g.fillRect(Math.round(x) - 1, Math.round(y), 3, 2);
  }
  // Blätter, die beim Aufstehen herabrieseln
  if (q > 0 && q < 1) {
    for (let n = 0; n < 10; n++) {
      const a = n * 2.39996, d = pileR * ((n * 0.618) % 1 + 0.25);
      g.globalAlpha = Math.max(0, 1 - q * 0.8);
      g.fillStyle = ['#b8742e', '#c99a3a', '#6f8a3a', '#9a5a2a'][n % 4];
      g.fillRect(Math.round(fr.footX + Math.cos(a) * d + Math.sin(q * 6 + n) * 3), Math.round(fr.footY - pileR * 2 + q * pileR * 2 + Math.sin(a) * d * 0.4), 2, 1);
    }
    g.globalAlpha = 1;
  }
  cache.set(key, c);
  return c;
}

function render(base: string, id: string, make: () => Figure, dir8: number): HTMLCanvasElement {
  const i = ((dir8 % 8) + 8) % 8, view = i <= 4 ? i : 8 - i, mirror = i > 4;
  const key = `${base}|${i}`;
  let c = cache.get(key);
  if (c) return c;
  const M = MONSTERS[id];
  const fig = renderSprite(make(), view, M.size ?? {});
  c = document.createElement('canvas');
  c.width = fig.width;
  c.height = fig.height;
  const g = c.getContext('2d')!;
  if (mirror) {
    g.translate(c.width, 0);
    g.scale(-1, 1);
  }
  g.drawImage(fig, 0, 0);
  if (fig.fx) g.drawImage(fig.fx, 0, 0);
  cache.set(key, c);
  return c;
}

/** Dauer einer Haltung in Millisekunden. */
export const monsterAnimMs = (id: string, anim: MonsterAnim): number => MONSTERS[id].ms[anim].reduce((a, b) => a + b, 0);

/** Bild zu einer Zeit; `hold` bleibt am Ende stehen statt neu zu beginnen. */
export function monsterFrameAt(id: string, anim: MonsterAnim, t: number, hold = false): number {
  const ms = MONSTERS[id].ms[anim], total = ms.reduce((a, b) => a + b, 0);
  if (hold && t >= total) return ms.length - 1;
  let r = ((t % total) + total) % total;
  for (let i = 0; i < ms.length; i++) {
    if (r < ms[i]) return i;
    r -= ms[i];
  }
  return ms.length - 1;
}

/** Millisekunden vom Beginn des Angriffs bis zum Aufprall (viertes Bild). */
export const monsterImpactMs = (id: string): number => {
  const ms = MONSTERS[id].ms.attack;
  return ms[0] + ms[1] + ms[2];
};

const tops = new Map<string, number>();
/** Höhe des Gegners im Stand in Bildpixeln über dem Fußpunkt (für Namen und Zahlen). */
export function monsterHeightPx(id: string): number {
  let h = tops.get(id);
  if (h !== undefined) return h;
  const c = monsterSprite(id, 'idle', 0, 0);
  const data = c.getContext('2d')!.getImageData(0, 0, c.width, c.height).data;
  let top = c.height;
  for (let y = 0; y < c.height && top === c.height; y++) {
    for (let x = 0; x < c.width; x++) {
      if (data[(y * c.width + x) * 4 + 3] > 0) {
        top = y;
        break;
      }
    }
  }
  h = Math.max(8, monsterFrame(id).footY - top);
  tops.set(id, h);
  return h;
}
