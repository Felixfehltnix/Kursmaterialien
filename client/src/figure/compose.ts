// Setzt die Ebenen einer Figur zu fertigen Bildern zusammen und hält sie im Zwischenspeicher:
// hinteres Haar, Körper (mit Waffe und Schild), Kopf (mit Frisur und Kopfschmuck), Effekte.

import type { Look } from '../../../shared/src/look.js';
import { type Anim, backHairOverHead, buildFigure } from './build.js';
import { SH, SW, type SpriteCanvas, canvas, renderSprite } from './render.js';

export { OX, OY, SH, SW } from './render.js';
export { FRAMES, STYLES, STYLE_OF, frameAt, frameTimes, type Anim } from './build.js';

const MAX_ENTRIES = 1500;
const cache = new Map<string, SpriteCanvas>();

function cached(key: string, make: () => SpriteCanvas): SpriteCanvas {
  let c = cache.get(key);
  if (c) {
    // zuletzt benutzt ans Ende, damit beim Aufräumen die ältesten gehen
    cache.delete(key);
    cache.set(key, c);
    return c;
  }
  c = make();
  cache.set(key, c);
  if (cache.size > MAX_ENTRIES) {
    for (const k of cache.keys()) {
      cache.delete(k);
      if (cache.size <= MAX_ENTRIES * 0.8) break;
    }
  }
  return c;
}

const bodyKey = (l: Look): string => `${l.sex}|${l.build}|${l.weapon}|${l.shield}`;
const headKey = (l: Look): string => `${l.sex}|${l.hair}|${l.hue}|${l.top}|${l.mid}|${l.low}`;

function bodyLayer(look: Look, anim: Anim, f: number, view: number): SpriteCanvas {
  // Die Haarfarbe geht über die Augenfarbe nicht in den Körper ein, daher fehlt sie im Schlüssel
  return cached(`b|${bodyKey(look)}|${anim}|${f}|${view}`, () => {
    const fig = buildFigure(look, anim, f, 'body');
    const c = renderSprite(fig, view);
    c.anchor = Math.round(fig.anchor);
    return c;
  });
}

/** Kopf mit Frisur und Kopfschmuck in Ansicht 0–4. */
export function headLayer(look: Look, view: number): SpriteCanvas {
  return cached(`h|${headKey(look)}|${view}`, () => renderSprite(buildFigure(look, 'idle', 0, 'head'), view));
}

/** Hinteres Haar (Zöpfe, lange Haare) in Ansicht 0–4. */
export function backHairLayer(look: Look, view: number): SpriteCanvas {
  return cached(`hb|${headKey(look)}|${view}`, () => renderSprite(buildFigure(look, 'idle', 0, 'hairback'), view));
}

/** Fertiges Bild einer Figur: Ansicht 0–4 (nach rechts gewandt; Spiegeln übernimmt der Aufrufer). */
export function figureSprite(look: Look, anim: Anim, f: number, view: number): SpriteCanvas {
  return cached(`s|${bodyKey(look)}|${headKey(look)}|${anim}|${f}|${view}`, () => {
    const body = bodyLayer(look, anim, f, view);
    const dy = -(body.anchor ?? 0);
    const back = backHairLayer(look, view);
    const over = backHairOverHead(look);
    const c = canvas(SW, SH) as SpriteCanvas;
    const g = c.getContext('2d')!;
    if (view <= 2) g.drawImage(back, 0, dy); // von vorn und seitlich hinter dem Körper
    g.drawImage(body, 0, 0);
    if (view > 2 && !over) g.drawImage(back, 0, dy);
    g.drawImage(headLayer(look, view), 0, dy);
    if (view > 2 && over) g.drawImage(back, 0, dy);
    if (body.fx) g.drawImage(body.fx, 0, 0);
    return c;
  });
}

/**
 * Welche der fünf Ansichten zeigt eine Figur, die im Bild unter dem Winkel `angle` schaut?
 * angle = 0: zur Kamera, +π/2: nach rechts im Bild. Die Ansichten nach links sind gespiegelt.
 */
export function viewForAngle(angle: number): { view: number; mirror: boolean } {
  const s = Math.round(angle / (Math.PI / 4));
  const i = ((s % 8) + 8) % 8; // 0 = vorn, 1 = vorn rechts, …, 4 = hinten, 5–7 = links
  return i <= 4 ? { view: i, mirror: false } : { view: 8 - i, mirror: true };
}
