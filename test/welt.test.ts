// Alle Karten hängen zusammen: Jeder Übergang führt auf eine begehbare Zelle der Zielkarte, und
// jeder Übergang ist von der Ankunft auf seiner Karte aus zu Fuß erreichbar.
import { describe, expect, it } from 'vitest';
import { MAP_IDS, findPath, generateMap, isWalkable } from '../shared/src/index.js';

const reachable = (id: string, fx: number, fy: number, tx: number, ty: number): boolean => {
  const m = generateMap(id);
  return !!findPath(m, fx, fy, tx, ty, 100000);
};

describe('Weltkarte', () => {
  for (const id of MAP_IDS) {
    it(`${id}: Übergänge führen auf begehbaren Boden und sind erreichbar`, () => {
      const m = generateMap(id);
      expect(isWalkable(m, m.playerSpawn.x, m.playerSpawn.y)).toBe(true);
      for (const e of m.exits) {
        expect(MAP_IDS).toContain(e.to);
        const target = generateMap(e.to);
        expect(isWalkable(target, e.tx, e.ty), `${id} → ${e.to} (${e.tx}, ${e.ty})`).toBe(true);
        // mindestens eine Zelle des Übergangs ist von der Ankunft aus erreichbar
        let ok = false;
        for (let y = e.y0; y <= e.y1 && !ok; y++) for (let x = e.x0; x <= e.x1 && !ok; x++) ok = isWalkable(m, x, y) && reachable(id, m.playerSpawn.x, m.playerSpawn.y, x, y);
        expect(ok, `${id}: Übergang nach ${e.to} unerreichbar`).toBe(true);
      }
    });
  }
});
