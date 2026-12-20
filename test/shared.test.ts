import { describe, expect, it } from 'vitest';
import {
  Ground,
  derive,
  directionTo,
  findPath,
  generateForestClearing,
  hitChance,
  isWalkable,
  physicalAttack,
  statCost,
} from '../shared/src/index.js';

describe('Karte: Lichtung am Moosbach', () => {
  const map = generateForestClearing(1907);

  it('ist mit gleichem Seed identisch', () => {
    const again = generateForestClearing(1907);
    expect(again.ground).toEqual(map.ground);
    expect(again.walkable).toEqual(map.walkable);
    expect(again.trees.length).toBe(map.trees.length);
  });

  it('hat viel Wald, einen Weg und Wasser', () => {
    expect(map.trees.length).toBeGreaterThan(400);
    expect(map.ground.includes(Ground.Path)).toBe(true);
    expect(map.ground.includes(Ground.Water)).toBe(true);
  });

  it('der Start liegt auf dem Weg und alle Übungspuppen sind erreichbar', () => {
    const s = map.playerSpawn;
    expect(map.ground[s.y * map.width + s.x]).toBe(Ground.Path);
    expect(map.dummySpawns).toHaveLength(5);
    for (const d of map.dummySpawns) {
      expect(isWalkable(map, d.x, d.y)).toBe(true);
      const path = findPath(map, s.x, s.y, d.x, d.y);
      expect(path).not.toBeNull();
      expect(path![path!.length - 1]).toEqual([d.x, d.y]);
    }
  });
});

describe('Wegfindung', () => {
  const map = generateForestClearing(1907);

  it('geht nur über begehbare Zellen und macht nur Nachbarschritte', () => {
    const s = map.playerSpawn;
    const d = map.dummySpawns[2];
    const path = findPath(map, s.x, s.y, d.x, d.y)!;
    let [px, py] = [s.x, s.y];
    for (const [x, y] of path) {
      expect(isWalkable(map, x, y)).toBe(true);
      expect(Math.max(Math.abs(x - px), Math.abs(y - py))).toBe(1);
      [px, py] = [x, y];
    }
  });

  it('steuert bei blockiertem Ziel die Zelle daneben an', () => {
    const s = map.playerSpawn;
    // Ein Baum, dessen Nachbarzelle vom Start aus erreichbar ist
    const reachable = (x: number, y: number): boolean => {
      const p = findPath(map, s.x, s.y, x, y);
      return p !== null && p.length > 0 && p[p.length - 1][0] === x && p[p.length - 1][1] === y;
    };
    const tree = map.trees.find((t) => {
      const x = Math.floor(t.x);
      const y = Math.floor(t.y);
      return Math.abs(y - s.y) < 12 && [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) => isWalkable(map, x + dx, y + dy) && reachable(x + dx, y + dy));
    })!;
    const tx = Math.floor(tree.x);
    const ty = Math.floor(tree.y);
    expect(isWalkable(map, tx, ty)).toBe(false);
    const path = findPath(map, s.x, s.y, tx, ty)!;
    const [lx, ly] = path[path.length - 1];
    expect(Math.max(Math.abs(lx - tx), Math.abs(ly - ty))).toBeLessThanOrEqual(1);
  });

  it('Blickrichtungen: 0 = Süden, im Uhrzeigersinn', () => {
    expect(directionTo(5, 5, 5, 6)).toBe(0);
    expect(directionTo(5, 5, 4, 5)).toBe(2);
    expect(directionTo(5, 5, 5, 4)).toBe(4);
    expect(directionTo(5, 5, 6, 5)).toBe(6);
  });
});

describe('Werte und Kampf', () => {
  const base = { baseLevel: 1, weaponAtk: 12, armorDef: 1, stats: { str: 5, agi: 5, vit: 5, int: 5, dex: 5, luk: 5 } };

  it('Werte werden mit steigender Höhe teurer', () => {
    expect(statCost(1)).toBe(2);
    expect(statCost(10)).toBe(2);
    expect(statCost(11)).toBe(3);
    expect(statCost(91)).toBe(11);
  });

  it('STR erhöht den Angriff, AGI das Tempo, VIT die Lebenspunkte', () => {
    const d = derive(base);
    expect(derive({ ...base, stats: { ...base.stats, str: 30 } }).atk).toBeGreaterThan(d.atk);
    expect(derive({ ...base, stats: { ...base.stats, agi: 40 } }).attackDelay).toBeLessThan(d.attackDelay);
    expect(derive({ ...base, stats: { ...base.stats, vit: 40 } }).maxHp).toBeGreaterThan(d.maxHp);
  });

  it('Waffen bringen ihr Grundtempo mit, AGI und DEX verkürzen die Pause', () => {
    const slow = derive({ ...base, weapon: 'bigclub' }), quick = derive({ ...base, weapon: 'dagger' });
    expect(slow.attackDelay).toBeGreaterThan(quick.attackDelay);
    const agi = derive({ ...base, weapon: 'bigclub', stats: { ...base.stats, agi: 99 } });
    expect(agi.attackDelay).toBeLessThan(slow.attackDelay * 0.65);
    expect(derive({ ...base, stats: { ...base.stats, dex: 60 } }).attackDelay).toBeLessThan(derive(base).attackDelay);
    // keine feste Obergrenze beim Tempo: mit Tempo-Boni (später Kerne) wird es beliebig schnell
    const wild = derive({ ...base, weapon: 'dagger', stats: { ...base.stats, agi: 99, dex: 99 }, speedBonus: 0.8 });
    expect(wild.attackDelay).toBeLessThan(150);
    expect(wild.aspd).toBeGreaterThan(190);
  });

  it('STR wächst überproportional, DEX hebt den unteren Waffenwurf an', () => {
    const s99 = derive({ ...base, stats: { ...base.stats, str: 99, dex: 0, luk: 0 } });
    expect(s99.statusAtk).toBe(99 + 81);
    expect(derive({ ...base, stats: { ...base.stats, dex: 3 } }).minWeaponAtk).toBe(3);
    expect(derive({ ...base, stats: { ...base.stats, dex: 50 } }).minWeaponAtk).toBe(base.weaponAtk);
  });

  it('Rüstung zieht Prozent ab, VIT einen gewürfelten Rest', () => {
    const d = derive(base);
    const r = (): number => 0.5;
    const plain = physicalAttack({ ...d, crit: 0 }, { def: 0, flee: 0 }, r).damage;
    expect(physicalAttack({ ...d, crit: 0 }, { def: 50, flee: 0 }, r).damage).toBe(Math.round(plain / 2));
    expect(physicalAttack({ ...d, crit: 0 }, { def: 0, flee: 0, vit: 40 }, r).damage).toBeLessThan(plain);
  });

  it('Trefferchance liegt immer zwischen 5 und 95 %', () => {
    expect(hitChance(0, 500)).toBe(5);
    expect(hitChance(500, 0)).toBe(95);
  });

  it('kritische Treffer ignorieren die Verteidigung, Fehlschläge machen keinen Schaden', () => {
    const d = derive(base);
    const crit = physicalAttack({ ...d, crit: 100 }, { def: 1000, flee: 0 }, () => 0.5);
    expect(crit.crit).toBe(true);
    expect(crit.damage).toBeGreaterThan(1);
    const seq = [0.99, 0.99];
    const miss = physicalAttack({ ...d, crit: 0, hit: 0 }, { def: 0, flee: 200 }, () => seq.shift() ?? 0.99);
    expect(miss).toEqual({ damage: 0, crit: false, miss: true });
  });

  it('ein Skill-Faktor erhöht den Schaden', () => {
    const d = derive(base);
    const r = (): number => 0.5;
    expect(physicalAttack({ ...d, crit: 0 }, { def: 0, flee: 0 }, r, 1.6).damage).toBeGreaterThan(
      physicalAttack({ ...d, crit: 0 }, { def: 0, flee: 0 }, r, 1).damage,
    );
  });
});
