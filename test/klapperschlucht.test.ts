import { describe, expect, it } from 'vitest';
import { CANYON_AREAS, CANYON_BRIDGES, CANYON_CABLE, CANYON_DECK, CANYON_RIVER, CANYON_ROUTE, KLAMM, generateKlapperschlucht, heightAt, isWalkable } from '../shared/src/index.js';

describe('Klapperschlucht', () => {
  const map = generateKlapperschlucht(), at = (x: number, y: number): number => Math.floor(y) * map.width + Math.floor(x);
  const on = (x: number, y: number): boolean => CANYON_BRIDGES.some(({ r }) => x >= r[0] && x <= r[2] && y >= r[1] && y <= r[3]);
  const flood = (skip: (x: number, y: number) => boolean): Set<number> => {
    const seen = new Set<number>(), todo = [[map.playerSpawn.x, map.playerSpawn.y]];
    while (todo.length) {
      const [x, y] = todo.pop()!, k = y * map.width + x;
      if (seen.has(k) || !isWalkable(map, x, y) || skip(x, y)) continue;
      seen.add(k);
      todo.push([x + 1, y], [x - 1, y], [x, y + 1], [x, y - 1]);
    }
    return seen;
  };
  const all = flood(() => false), dry = flood(on);

  it('über die Brücken und unten durch die Klamm kommt man nach Westen', () => {
    for (const [x, y] of CANYON_ROUTE) expect(all.has(at(Math.max(4, Math.min(x, 71)), y)), `Weg ${x},${y}`).toBe(true);
    for (const [x, y] of KLAMM) expect(dry.has(at(x, y)), `Klamm ${x},${y}`).toBe(true);
    // Ganz im Westen ist noch Schluss, bis es die Schwebenden Weiden gibt
    expect(dry.has(at(4, 36))).toBe(true);
    expect([...all].some((k) => k % map.width < 3)).toBe(false);
  });

  it('der Horst ist nur über seine Brücke zu erreichen', () => {
    expect(all.has(at(36, 12))).toBe(true);
    expect(dry.has(at(36, 12))).toBe(false);
  });

  it('jede Brücke landet ohne Stufe auf festem Fels und hängt über der Schlucht', () => {
    for (const { r: [x0, y0, x1, y1], along, sag } of CANYON_BRIDGES) {
      for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) expect(all.has(at(x, y)), `Brücke ${x},${y}`).toBe(true);
      for (const o of [0, 1]) for (const e of [0, 1]) {
        const x = along ? (e ? x1 + 1 : x0 - 1) : x0 + o, y = along ? y0 + o : e ? y1 + 1 : y0 - 1;
        expect(isWalkable(map, x, y), `Ende ${x},${y}`).toBe(true);
        expect(Math.abs(heightAt(map, x + 0.5, y + 0.5) - CANYON_DECK), `Ende ${x},${y}`).toBeLessThan(0.45);
      }
      const mx = (x0 + x1 + 1) / 2, my = (y0 + y1 + 1) / 2, ground = map.heights[Math.floor(my) * (map.width + 1) + Math.floor(mx)];
      expect(heightAt(map, mx, my)).toBeCloseTo(CANYON_DECK - sag, 1);
      expect(ground).toBeLessThan(CANYON_RIVER + 3);
    }
  });

  it('jedes Gebiet hat genug erreichbaren Boden, auch vor beiden Korbstationen', () => {
    for (const [id, [x0, y0, x1, y1]] of Object.entries(CANYON_AREAS)) {
      let n = 0;
      for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) if (all.has(at(x, y))) n++;
      expect(n, id).toBeGreaterThan(40);
    }
    const [[ex, ey], [wx, wy]] = CANYON_CABLE;
    expect(dry.has(at(ex + 2, ey + 3))).toBe(true);
    expect(dry.has(at(wx - 2, wy + 3))).toBe(true);
  });
});
