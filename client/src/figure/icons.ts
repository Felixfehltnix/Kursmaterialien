// Symbole für Gegenstände: einmal im Pixelstil gerendert, zugeschnitten und zwischengespeichert.

import { ITEMS, type ItemIcon } from '../../../shared/src/items.js';
import { buildIcon } from './build.js';
import { SH, SW, canvas, renderSprite } from './render.js';

export const ICON = 32;
const cache = new Map<string, HTMLCanvasElement>();
/** Vergrößerung je Symbol: so viele Symbolpixel pro Figurenpixel */
const scales = new Map<string, number>();
/** Unterkante des Gegenstands im Symbolbild (Pixel von oben) */
const bottoms = new Map<string, number>();
/** Meter pro Figurenpixel (die Figur ist etwa 82 Pixel und 1,75 m groß) */
export const METERS_PER_PIXEL = 1.75 / 82;

/** 32 × 32 Pixel großes Symbol eines Gegenstands aus dem Katalog. */
export function itemIcon(itemId: string): HTMLCanvasElement {
  const def = ITEMS[itemId];
  return iconFor(itemId, def?.icon ?? null);
}

/** Symbol zu einer Bauanleitung (auch für Gegenstände, die noch in der Vorschau sind). */
export function iconFor(key: string, spec: ItemIcon | null): HTMLCanvasElement {
  const itemId = key;
  let c = cache.get(itemId);
  if (c) return c;
  c = canvas(ICON, ICON);
  if (spec) {
    // Waffen, Schilde und Münzen von vorn, alles andere leicht schräg, damit es räumlich wirkt
    const view = 'weapon' in spec || 'shield' in spec || ('shape' in spec && spec.shape === 'coin') ? 0 : 1;
    const fig = buildIcon(spec);
    // Erst in Figurengröße messen, dann so gezoomt neu rendern, dass das Symbol das Feld gut füllt
    const bounds = (src: HTMLCanvasElement): [number, number, number, number] | null => {
      const data = src.getContext('2d')!.getImageData(0, 0, SW, SH).data;
      let x0 = SW, y0 = SH, x1 = -1, y1 = -1;
      for (let y = 0; y < SH; y++)
        for (let x = 0; x < SW; x++)
          if (data[(y * SW + x) * 4 + 3] > 0) {
            x0 = Math.min(x0, x); x1 = Math.max(x1, x);
            y0 = Math.min(y0, y); y1 = Math.max(y1, y);
          }
      return x1 >= 0 ? [x0, y0, x1, y1] : null;
    };
    // Gerüste für Symbole liegen um die Höhe 40; Bildmitte darauf legen
    const at = (zoom: number): HTMLCanvasElement => renderSprite(fig, view, { zoom, originY: SH / 2 + 40 * zoom });
    const first = bounds(at(1));
    if (first) {
      const size = Math.max(first[2] - first[0] + 1, first[3] - first[1] + 1);
      const zoom = Math.min(3, (ICON - 4) / size);
      const src = at(zoom);
      const b = bounds(src) ?? first;
      const w = b[2] - b[0] + 1, h = b[3] - b[1] + 1;
      scales.set(itemId, zoom);
      const g = c.getContext('2d')!;
      const top = Math.round((ICON - h) / 2);
      g.drawImage(src, b[0], b[1], w, h, Math.round((ICON - w) / 2), top, w, h);
      bottoms.set(itemId, top + h);
    }
  }
  cache.set(itemId, c);
  return c;
}

/** Wie groß das ganze Symbolbild in der Welt ist (Meter), damit Gegenstände maßstabsgetreu liegen. */
export function iconWorldSize(itemId: string): number {
  itemIcon(itemId);
  return (ICON / (scales.get(itemId) ?? 1)) * METERS_PER_PIXEL;
}

/** Anteil des Symbolbilds unterhalb des Gegenstands (0 = Gegenstand reicht bis zum unteren Rand). */
export function iconBottomGap(itemId: string): number {
  itemIcon(itemId);
  return 1 - (bottoms.get(itemId) ?? ICON) / ICON;
}

/** Eine eigene Leinwand mit dem Symbol (für mehrere Stellen in der Oberfläche). */
export function iconCanvas(itemId: string, cls = 'icon'): HTMLCanvasElement {
  const c = canvas(ICON, ICON);
  c.className = cls;
  c.getContext('2d')!.drawImage(itemIcon(itemId), 0, 0);
  return c;
}
