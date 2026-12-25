import { describe, expect, it } from 'vitest';
import { Game } from '../server/src/game.js';
import { isWalkable } from '../shared/src/index.js';

/** Reproduzierbarer Zufall (mulberry32) */
function seeded(a: number): () => number {
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

type Mon = { x: number; y: number; dead: boolean; mon?: { def: { id: string; behaviour: string }; home: [number, number] } };

describe('Server über Stunden', () => {
  it('nach zwei Stunden ziehen alle noch umher, und die Kokons häufen sich nicht an', () => {
    const clock = { t: 10_000 };
    const game = new Game(1907, () => clock.t, seeded(7), 'lichtung');
    const ents = (game as unknown as { entities: Map<number, Mon> }).entities;
    const map = (game as unknown as { map: Parameters<typeof isWalkable>[0] }).map;
    const run = (ms: number): void => {
      for (let i = 0; i < ms / 50; i++) {
        clock.t += 50;
        game.tick();
      }
    };
    run(2 * 3600_000);
    const roamers = [...ents.values()].filter((e) => e.mon && !e.dead && e.mon.def.behaviour !== 'stationary');
    // jedes Zuhause liegt auf begehbarem Boden
    for (const e of roamers) expect(isWalkable(map, e.mon!.home[0], e.mon!.home[1]), `${e.mon!.def.id} bei ${e.mon!.home}`).toBe(true);
    // und in den nächsten Minuten bewegt sich fast jeder
    const before = new Map(roamers.map((e) => [e, `${e.x},${e.y}`]));
    run(5 * 60_000);
    const moved = roamers.filter((e) => !e.dead && before.get(e) !== `${e.x},${e.y}`).length;
    expect(moved).toBeGreaterThanOrEqual(roamers.length - 2);
    const cocoons = [...ents.values()].filter((e) => e.mon?.def.id === 'seidenkokon' && !e.dead).length;
    expect(cocoons).toBeLessThanOrEqual(6);
  }, 60_000);
});
