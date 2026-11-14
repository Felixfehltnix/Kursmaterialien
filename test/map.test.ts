import { describe, expect, it } from 'vitest';
import { Terrain } from '../shared/types.js';
import { GameMap, generateMap } from '../server/sim/map.js';
import { findPath } from '../server/sim/pathfinding.js';
import { Rng } from '../server/sim/rng.js';

describe('generateMap', () => {
  it('ist mit gleichem Seed identisch', () => {
    const a = generateMap(42, 64, 64);
    const b = generateMap(42, 64, 64);
    expect(a.terrain).toEqual(b.terrain);
    expect(a.resources).toEqual(b.resources);
  });

  it('unterscheidet sich bei anderem Seed', () => {
    expect(generateMap(1, 64, 64).terrain).not.toEqual(generateMap(2, 64, 64).terrain);
  });

  it('enthält alle Geländetypen in sinnvoller Mischung', () => {
    const m = generateMap(7, 128, 128);
    const count = [0, 0, 0, 0, 0];
    for (const t of m.terrain) count[t]++;
    const n = m.terrain.length;
    expect(count[Terrain.Water] / n).toBeGreaterThan(0.3);
    expect(count[Terrain.Water] / n).toBeLessThan(0.5);
    expect(count[Terrain.Grass]).toBeGreaterThan(0);
    expect(count[Terrain.Forest]).toBeGreaterThan(0);
    expect(count[Terrain.Rock]).toBeGreaterThan(0);
  });
});

describe('GameMap', () => {
  it('lässt Rohstoffe nachwachsen und merkt sich geänderte Felder', () => {
    const m = new GameMap(4, 4);
    m.terrain.fill(Terrain.Forest);
    const rng = new Rng(1);
    for (let i = 0; i < 200; i++) m.regrow(rng, 16);
    expect(Math.max(...m.resources)).toBeGreaterThan(0);
    expect(m.dirtyResources.size).toBeGreaterThan(0);
  });

  it('nimmt höchstens so viel, wie vorhanden ist', () => {
    const m = new GameMap(2, 2);
    m.resources[0] = 1;
    expect(m.take(0, 0, 3)).toBe(1);
    expect(m.resourceAt(0, 0)).toBe(0);
  });
});

describe('findPath', () => {
  function mapFrom(rows: string[]): GameMap {
    const m = new GameMap(rows[0].length, rows.length);
    rows.forEach((row, y) => [...row].forEach((c, x) => (m.terrain[m.idx(x, y)] = c === '~' ? Terrain.Water : Terrain.Grass)));
    return m;
  }

  it('findet einen Weg um Wasser herum', () => {
    const m = mapFrom(['.....', '.~~~.', '.~.~.', '.~.~.', '.....']);
    const path = findPath(m, 0, 2, 4, 2)!;
    expect(path).not.toBeNull();
    expect(path[path.length - 1]).toEqual([4, 2]);
    for (const [x, y] of path) expect(m.passable(x, y)).toBe(true);
  });

  it('macht nur Schritte zu Nachbarfeldern', () => {
    const m = mapFrom(['......', '......', '......']);
    const path = findPath(m, 0, 0, 5, 2)!;
    let [px, py] = [0, 0];
    for (const [x, y] of path) {
      expect(Math.max(Math.abs(x - px), Math.abs(y - py))).toBe(1);
      [px, py] = [x, y];
    }
  });

  it('schneidet keine Ecken an Wasser', () => {
    const m = mapFrom(['.~', '~.']);
    expect(findPath(m, 0, 0, 1, 1)).toBeNull();
  });

  it('gibt null zurück, wenn das Ziel unerreichbar ist', () => {
    const m = mapFrom(['..~..', '..~..', '..~..']);
    expect(findPath(m, 0, 0, 4, 0)).toBeNull();
  });

  it('gibt einen leeren Weg zurück, wenn Start = Ziel', () => {
    expect(findPath(mapFrom(['...']), 1, 0, 1, 0)).toEqual([]);
  });
});
