// Symbole für Gegenstände: einmal im Pixelstil gerendert, zugeschnitten und zwischengespeichert.

import { ITEMS } from '../../../shared/src/items.js';
import { buildIcon } from './build.js';
import { SH, SW, canvas, renderSprite } from './render.js';

export const ICON = 32;
const cache = new Map<string, HTMLCanvasElement>();

/** 32 × 32 Pixel großes Symbol eines Gegenstands. */
export function itemIcon(itemId: string): HTMLCanvasElement {
  let c = cache.get(itemId);
  if (c) return c;
  c = canvas(ICON, ICON);
  const def = ITEMS[itemId];
  if (def) {
    // Waffen flach von vorn, alles andere leicht schräg, damit es räumlich wirkt
    const view = 'weapon' in def.icon ? 0 : 1;
    const src = renderSprite(buildIcon(def.icon), view);
    const data = src.getContext('2d')!.getImageData(0, 0, SW, SH).data;
    let x0 = SW, y0 = SH, x1 = -1, y1 = -1;
    for (let y = 0; y < SH; y++)
      for (let x = 0; x < SW; x++)
        if (data[(y * SW + x) * 4 + 3] > 0) {
          x0 = Math.min(x0, x); x1 = Math.max(x1, x);
          y0 = Math.min(y0, y); y1 = Math.max(y1, y);
        }
    if (x1 >= 0) {
      const w = x1 - x0 + 1, h = y1 - y0 + 1, size = Math.max(w, h);
      // kleine Dinge ganzzahlig vergrößern, große bei Bedarf verkleinern
      const scale = size <= 30 ? Math.max(1, Math.floor(30 / size)) : 30 / size;
      const g = c.getContext('2d')!;
      g.imageSmoothingEnabled = scale < 1;
      const dw = w * scale, dh = h * scale;
      g.drawImage(src, x0, y0, w, h, Math.round((ICON - dw) / 2), Math.round((ICON - dh) / 2), dw, dh);
    }
  }
  cache.set(itemId, c);
  return c;
}

/** Eine eigene Leinwand mit dem Symbol (für mehrere Stellen in der Oberfläche). */
export function iconCanvas(itemId: string, cls = 'icon'): HTMLCanvasElement {
  const c = canvas(ICON, ICON);
  c.className = cls;
  c.getContext('2d')!.drawImage(itemIcon(itemId), 0, 0);
  return c;
}
