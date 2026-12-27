import { describe, expect, it } from 'vitest';
import { STERNFALL_DOORS, STERNFALL_ROOMS, findPath, generateSternfall, generateSternfallRoom, isWalkable } from '../shared/src/index.js';

describe('Sternfall', () => {
  const city = generateSternfall();

  it('alle Türen sind vom Osttor aus zu Fuß erreichbar', () => {
    expect(Object.keys(STERNFALL_DOORS).sort()).toEqual(Object.keys(STERNFALL_ROOMS).sort());
    for (const d of Object.values(STERNFALL_DOORS)) {
      expect(isWalkable(city, d.out.x, d.out.y)).toBe(true);
      expect(findPath(city, d.out.x, d.out.y, d.x, d.y)?.length).toBeGreaterThan(0);
    }
    const seen = new Set<number>(), todo = [[city.playerSpawn.x, city.playerSpawn.y]];
    while (todo.length) {
      const [x, y] = todo.pop()!, k = y * city.width + x;
      if (seen.has(k) || !isWalkable(city, x, y)) continue;
      seen.add(k);
      todo.push([x + 1, y], [x - 1, y], [x, y + 1], [x, y - 1]);
    }
    for (const d of Object.values(STERNFALL_DOORS)) expect(seen.has(d.y * city.width + d.x)).toBe(true);
  });

  it('jeder Raum hat eine passende Ankunft und führt vor sein Haus zurück', () => {
    for (const id of Object.keys(STERNFALL_ROOMS)) {
      const room = generateSternfallRoom(id), into = city.exits.find((e) => e.to === id)!, out = room.exits[0];
      expect([into.tx, into.ty]).toEqual([room.playerSpawn.x, room.playerSpawn.y]);
      expect(isWalkable(room, into.tx, into.ty)).toBe(true);
      expect([out.to, out.tx, out.ty]).toEqual(['sternfall', STERNFALL_DOORS[id].out.x, STERNFALL_DOORS[id].out.y]);
      // Jede Figur ist ansprechbar: ein freies Feld in höchstens zwei Schritten Abstand
      for (const n of room.npcs) expect([-2, -1, 0, 1, 2].some((dy) => [-2, -1, 0, 1, 2].some((dx) => !!findPath(room, room.playerSpawn.x, room.playerSpawn.y, n.x + dx, n.y + dy)?.length))).toBe(true);
    }
  });
});
