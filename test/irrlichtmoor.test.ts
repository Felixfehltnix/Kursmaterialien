import { describe, expect, it } from 'vitest';
import { Ground, MOOR_AREAS, MOOR_DECK, MOOR_LURES, MOOR_PIERS, MOOR_ROUTE, findPath, heightAt, generateIrrlichtmoor, isWalkable } from '../shared/src/index.js';

describe('Irrlichtmoor', () => {
  const map = generateIrrlichtmoor();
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
  const sinks = (x: number, y: number): boolean => MOOR_PIERS.some(({ r, sink }) => sink && x >= r[0] && x <= r[2] && y >= r[1] && y <= r[3]);
  const at = ([x, y]: [number, number]): number => Math.floor(y) * map.width + Math.floor(x);

  it('der Hauptweg führt ohne morsche Bohlen von Ost nach West', () => {
    const safe = flood(sinks);
    for (const p of MOOR_ROUTE) expect(safe.has(at(p)), `Weg ${p}`).toBe(true);
    for (const l of MOOR_LURES) for (const p of l) expect(safe.has(at(p)), `Locksteg ${p}`).toBe(true);
    const east = map.exits.find((e) => e.to === 'kaeferwald')!;
    expect([...safe].some((k) => { const x = k % map.width, y = Math.floor(k / map.width); return x >= east.x0 && x <= east.x1 && y >= east.y0 && y <= east.y1; })).toBe(true);
    // im Westen geht es weiter in die Klapperschlucht
    const west = map.exits.find((e) => e.to === 'klapperschlucht')!;
    expect(map.exits).toHaveLength(2);
    expect([...safe].some((k) => k % map.width === west.x0 && Math.floor(k / map.width) >= west.y0 && Math.floor(k / map.width) <= west.y1)).toBe(true);
  });

  it('jedes Gebiet hat genug erreichbaren Boden, und kein Steg ist verstellt', () => {
    const all = flood(() => false);
    for (const [id, [x0, y0, x1, y1]] of Object.entries(MOOR_AREAS)) {
      let n = 0;
      for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) if (all.has(y * map.width + x)) n++;
      expect(n, id).toBeGreaterThan(20);
    }
    for (const { r } of MOOR_PIERS) for (let y = r[1]; y <= r[3]; y++) for (let x = r[0]; x <= r[2]; x++) expect(all.has(y * map.width + x), `Steg ${x},${y}`).toBe(true);
  });

  it('jeder Steg landet auf festem Boden, ohne Stufe und ohne Wasser davor', () => {
    for (const { r: [x0, y0, x1, y1], free, sink } of MOOR_PIERS) {
      const along = x1 - x0 >= y1 - y0, deck = MOOR_DECK - (sink ? 0.08 : 0);
      for (const n of [0, 1]) for (const o of [0, 1]) {
        if (!free[n]) continue;
        const k = n ? (along ? x1 : y1) + 1 : (along ? x0 : y0) - 1, x = along ? k : x0 + o, y = along ? y0 + o : k, name = `Steg ${x0},${y0} Ende ${n}`;
        expect(map.ground[y * map.width + x], name).not.toBe(Ground.Water);
        expect(isWalkable(map, x, y), name).toBe(true);
        expect(Math.abs(heightAt(map, x + 0.5, y + 0.5) - deck), name).toBeLessThan(0.16);
      }
    }
  });

  it('die morsche Abkürzung lohnt sich', () => {
    const [x0, y0, x1] = MOOR_PIERS.find((p) => p.sink)!.r;
    const direct = x1 - x0, path = findPath(map, x1, y0, x0, y0);
    expect(path?.length).toBeLessThanOrEqual(direct + 2);
  });
});
