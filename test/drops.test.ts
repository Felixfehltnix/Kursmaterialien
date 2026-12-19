import { describe, expect, it } from 'vitest';
import { DROP_TABLES, ITEMS, formatChance, rollDrops } from '../shared/src/index.js';

describe('Droptabellen', () => {
  it('jeder Eintrag wird einzeln ausgewürfelt', () => {
    const table = [{ itemId: 'apfel', chance: 4000 }, { itemId: 'holzschild', chance: 500 }];
    expect(rollDrops(table, () => 0.01)).toEqual([{ itemId: 'apfel', count: 1 }, { itemId: 'holzschild', count: 1 }]);
    expect(rollDrops(table, () => 0.2)).toEqual([{ itemId: 'apfel', count: 1 }]);
    expect(rollDrops(table, () => 0.99)).toEqual([]);
  });

  it('trifft die Chancen über viele Würfe', () => {
    let s = 7;
    const rand = (): number => (s = (s * 16807) % 2147483647) / 2147483647;
    let apples = 0, shields = 0;
    const N = 20_000;
    for (let i = 0; i < N; i++)
      for (const d of rollDrops(DROP_TABLES.uebungspuppe, rand)) {
        if (d.itemId === 'apfel') apples++;
        else shields++;
      }
    expect(apples / N).toBeGreaterThan(0.38);
    expect(apples / N).toBeLessThan(0.42);
    expect(shields / N).toBeGreaterThan(0.04);
    expect(shields / N).toBeLessThan(0.06);
  });

  it('Mengen liegen zwischen min und max, unbekannte Gegenstände fallen nie', () => {
    const counts = new Set<number>();
    let k = 0;
    for (let i = 0; i < 200; i++) for (const d of rollDrops([{ itemId: 'apfel', chance: 10_000, min: 2, max: 4 }], () => (k++ % 10) / 10)) counts.add(d.count);
    expect([...counts].sort()).toEqual([2, 3, 4]);
    expect(rollDrops([{ itemId: 'gibtsnicht', chance: 10_000 }], () => 0)).toEqual([]);
  });

  it('alle Tabellen verweisen auf echte Gegenstände', () => {
    for (const table of Object.values(DROP_TABLES)) for (const d of table) expect(ITEMS[d.itemId], d.itemId).toBeDefined();
    expect(formatChance(500)).toBe('5 %');
    expect(formatChance(25)).toBe('0,25 %');
  });
});
