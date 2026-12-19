// Fertige Gegnerbilder für die Welt: Haltung, Bild und Bildrichtung, gespiegelt und mit Effekten.

import { MONSTERS, type MonsterAnim } from './monsters.js';
import { OX, OY, SH, SW, renderSprite } from './render.js';

const cache = new Map<string, HTMLCanvasElement>();

/** Bildgröße und Fußpunkt eines Gegners. */
export function monsterFrame(id: string): { w: number; h: number; footX: number; footY: number } {
  const s = MONSTERS[id]?.size;
  return s ? { w: s.w, h: s.h, footX: s.originX, footY: s.h - (SH - OY) } : { w: SW, h: SH, footX: OX, footY: OY };
}

/** Bild eines Gegners in Bildrichtung 0–7 (0 = zur Kamera, 2 = nach rechts). */
export function monsterSprite(id: string, anim: MonsterAnim, f: number, dir8: number): HTMLCanvasElement {
  const i = ((dir8 % 8) + 8) % 8, view = i <= 4 ? i : 8 - i, mirror = i > 4;
  const key = `${id}|${anim}|${f}|${i}`;
  let c = cache.get(key);
  if (c) return c;
  const M = MONSTERS[id];
  const base = renderSprite(M.build(anim, f), view, M.size ?? {});
  c = document.createElement('canvas');
  c.width = base.width;
  c.height = base.height;
  const g = c.getContext('2d')!;
  if (mirror) {
    g.translate(c.width, 0);
    g.scale(-1, 1);
  }
  g.drawImage(base, 0, 0);
  if (base.fx) g.drawImage(base.fx, 0, 0);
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
