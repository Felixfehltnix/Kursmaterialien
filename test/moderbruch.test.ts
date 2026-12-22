import { describe, expect, it } from 'vitest';
import { MODERBRUCH_AREAS, MODERBRUCH_ENTRY, findPath, generateModerbruch, isWalkable } from '../shared/src/index.js';
import { Game } from '../server/src/game.js';

describe('Moderbruch', () => {
  it('wird aus dem Seed immer gleich erzeugt', () => {
    const a = generateModerbruch(1907), b = generateModerbruch(1907);
    expect(Buffer.from(a.walkable)).toEqual(Buffer.from(b.walkable));
    expect(a.trees.length).toBe(b.trees.length);
  });

  it('vom Tor erreicht man Totholzlichtung, Pilzgrund, Weiher, Pilzkreis (über den Steg) – die drei Wege sind versperrt', () => {
    const m = generateModerbruch(1907);
    const { x, y } = MODERBRUCH_ENTRY;
    expect(isWalkable(m, x, y)).toBe(true);
    // dazu Kuno (Hutwerkstatt oben rechts) und der Moosaltar (oben links)
    for (const [tx, ty] of [[32, 30], [11, 30], [22, 52], [52, 56], [62, 11], [10, 13]]) {
      let ok = false;
      for (let d = 0; d <= 2 && !ok; d++) for (const [dx, dy] of [[0, 0], [d, 0], [-d, 0], [0, d], [0, -d]]) if (!ok && isWalkable(m, tx + dx, ty + dy) && findPath(m, x, y, tx + dx, ty + dy)) ok = true;
      expect(ok, `${tx},${ty}`).toBe(true);
    }
    // an den Kartenrändern im Westen, Norden und Süden kommt man nicht hinaus
    for (let i = 0; i < m.width; i++) {
      for (const [cx, cy] of [[i, 0], [0, i], [i, m.height - 1]]) if (isWalkable(m, cx, cy)) expect(findPath(m, x, y, cx, cy), `${cx},${cy}`).toBeNull();
    }
    expect(m.exits.map((e) => e.to)).toEqual(['perseia']);
  });

  it('Gegner leben in ihren Gebieten: Käfer im Totholz, Einsteiger am Tor, Moosglibber am Weiher', () => {
    let s = 3;
    const game = new Game(1907, () => 1000, () => (s = (s * 16807) % 2147483647) / 2147483647, 'moderbruch');
    const mons = [...(game as unknown as { entities: Map<number, { x: number; y: number; mon?: { def: { id: string } } }> }).entities.values()].filter((e) => e.mon);
    const inA = (e: { x: number; y: number }, a: number[]): boolean => e.x >= a[0] && e.x <= a[2] && e.y >= a[1] && e.y <= a[3];
    const of = (id: string) => mons.filter((e) => e.mon!.def.id === id);
    expect(of('kullerkaefer')).toHaveLength(6);
    expect(of('kugelkaefer')).toHaveLength(5);
    for (const e of [...of('kullerkaefer'), ...of('kugelkaefer')]) expect(inA(e, MODERBRUCH_AREAS.deadwood)).toBe(true);
    for (const e of [...of('glibber'), ...of('stachelraupe')]) expect(inA(e, MODERBRUCH_AREAS.east)).toBe(true);
    for (const e of of('moosglibber')) expect(inA(e, MODERBRUCH_AREAS.pond)).toBe(true);
  });
});
