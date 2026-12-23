// Setzt die Ebenen einer Figur zu fertigen Bildern zusammen und hält sie im Zwischenspeicher:
// hinteres Haar, Körper (mit Waffe und Schild), Kopf (mit Frisur und Kopfschmuck), Effekte.

import type { Look } from '../../../shared/src/look.js';
import { type Anim, backHairOverHead, backHairWithHead, buildFigure } from './build.js';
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

const bodyKey = (l: Look): string => `${l.sex}|${l.build}|${l.weapon}|${l.shield}|${l.apron ? 'a' : ''}|${l.outfit ?? 'novice'}`;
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
export function headLayer(look: Look, view: number, withBack = false, squint = false): SpriteCanvas {
  return cached(`h|${headKey(look)}|${view}|${withBack ? 'b' : ''}|${squint ? 'q' : ''}`, () => renderSprite(buildFigure(look, squint ? 'hurt' : 'idle', 0, withBack ? 'headfull' : 'head'), view));
}

/** Hinteres Haar (Zöpfe, lange Haare) in Ansicht 0–4. */
export function backHairLayer(look: Look, view: number): SpriteCanvas {
  return cached(`hb|${headKey(look)}|${view}`, () => renderSprite(buildFigure(look, 'idle', 0, 'hairback'), view));
}

/** Ansicht 0–4 und Spiegelung zu einer der acht Bildrichtungen (0 = vorn, 2 = rechts, 4 = hinten, 6 = links). */
export function viewOf(i8: number): { view: number; mirror: boolean } {
  const i = ((i8 % 8) + 8) % 8;
  return i <= 4 ? { view: i, mirror: false } : { view: 8 - i, mirror: true };
}

/** Zeichnet eine Ebene, bei Bedarf um den Fußpunkt gespiegelt (OX liegt in der Bildmitte). */
function put(g: CanvasRenderingContext2D, img: HTMLCanvasElement, mirror: boolean, dy = 0): void {
  if (!mirror) {
    g.drawImage(img, 0, dy);
    return;
  }
  g.save();
  g.translate(SW, 0);
  g.scale(-1, 1);
  g.drawImage(img, 0, dy);
  g.restore();
}

/**
 * Fertiges Bild einer Figur in Bildrichtung `body8` (0–7). Der Kopf kann in eine eigene Richtung
 * `head8` schauen (Umschauen im Sitzen oder mit Shift). Gespiegelt wird hier, nicht beim Aufrufer.
 */
export function figureSprite(look: Look, anim: Anim, f: number, body8: number, head8 = body8): SpriteCanvas {
  const B = viewOf(body8), H = viewOf(head8);
  return cached(`s|${bodyKey(look)}|${headKey(look)}|${anim}|${f}|${body8 & 7}|${head8 & 7}`, () => {
    const body = bodyLayer(look, anim, f, B.view);
    const dy = -(body.anchor ?? 0);
    const c = canvas(SW, SH) as SpriteCanvas;
    const g = c.getContext('2d')!;
    // Langes Haar von hinten und seitliche Zöpfe: zusammen mit dem Kopf in einem Durchgang
    if (backHairWithHead(look, H.view)) {
      put(g, body, B.mirror);
      put(g, headLayer(look, H.view, true, anim === 'hurt'), H.mirror, dy);
    } else {
      const back = backHairLayer(look, H.view);
      const over = backHairOverHead(look);
      if (H.view <= 2) put(g, back, H.mirror, dy); // von vorn und seitlich hinter dem Körper
      put(g, body, B.mirror);
      if (H.view > 2 && !over) put(g, back, H.mirror, dy);
      put(g, headLayer(look, H.view, false, anim === 'hurt'), H.mirror, dy);
      if (H.view > 2 && over) put(g, back, H.mirror, dy);
    }
    if (body.fx) put(g, body.fx, B.mirror);
    return c;
  });
}

/** Bildrichtung 0–7 zu einem Blickwinkel im Bild (0 = zur Kamera, +π/2 = nach rechts). */
export function dir8ForAngle(angle: number): number {
  return ((Math.round(angle / (Math.PI / 4)) % 8) + 8) % 8;
}
