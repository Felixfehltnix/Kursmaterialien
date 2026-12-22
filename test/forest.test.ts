import { describe, expect, it } from 'vitest';
import { findPath, generateForestClearing, isWalkable } from '../shared/src/index.js';

describe('Wald zum Durchlaufen', () => {
  const map = generateForestClearing(1907);

  it('Bäume, Steine und Stümpfe stehen nie direkt nebeneinander', () => {
    const blocked = (x: number, y: number): boolean => x >= 0 && y >= 0 && x < map.width && y < map.height && !isWalkable(map, x, y) && map.ground[y * map.width + x] !== 3;
    for (const t of map.trees) {
      const x = Math.floor(t.x), y = Math.floor(t.y);
      if (x < 0 || y < 0 || x >= map.width || y >= map.height) continue; // Kulisse
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) expect(blocked(x + dx, y + dy), `Baum ${x},${y}`).toBe(false);
    }
  });

  it('schräg an der Ecke eines Baums vorbei ist ein einziger Schritt', () => {
    const t = map.trees.find((t) => {
      const x = Math.floor(t.x), y = Math.floor(t.y);
      return x > 1 && y > 1 && x < map.width - 2 && y < map.height - 2 && isWalkable(map, x - 1, y) && isWalkable(map, x, y + 1) && isWalkable(map, x - 1, y + 1) && isWalkable(map, x, y - 1) && isWalkable(map, x + 1, y);
    })!;
    const x = Math.floor(t.x), y = Math.floor(t.y);
    // von links neben dem Baum nach unten neben ihn: diagonal, ohne Umweg
    expect(findPath(map, x - 1, y, x, y + 1)).toEqual([[x, y + 1]]);
  });
});
