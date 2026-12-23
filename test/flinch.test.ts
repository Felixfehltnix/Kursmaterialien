import { describe, expect, it } from 'vitest';
import { MONSTER_DEFS, type ServerMessage, isWalkable } from '../shared/src/index.js';
import { Game, flinchMs } from '../server/src/game.js';

interface Walk { path: [number, number][]; next: number }
interface Ent { id: number; x: number; y: number; walk: Walk | null; dead: boolean; flinchFreeUntil?: number; canMoveAt?: number; mon?: { def: { id: string; boss?: unknown } } }
interface Inner { entities: Map<number, Ent>; flinch(t: Ent, now: number): void; walkTo(e: Ent, x: number, y: number): void }

function setup(spawns: { id: string; count: number }[] = []): { game: Game; g: Inner; clock: { t: number }; inbox: ServerMessage[]; me: Ent } {
  const clock = { t: 1000 };
  const game = new Game(1907, () => clock.t, () => 0.5, 'lichtung', spawns);
  const inbox: ServerMessage[] = [];
  const id = game.join({ send: (m) => inbox.push(m) }, { name: 'Zucker' });
  const g = game as unknown as Inner;
  return { game, g, clock, inbox, me: g.entities.get(id)! };
}
/** Ein Ziel mindestens 8 Felder weit in gerader Linie */
function farCell(game: Game, e: Ent): [number, number] {
  for (let d = 12; d >= 8; d--) for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
    let ok = true;
    for (let k = 1; k <= d; k++) if (!isWalkable(game.map, e.x + dx * k, e.y + dy * k)) ok = false;
    if (ok) return [e.x + dx * d, e.y + dy * d];
  }
  throw new Error('kein freier Weg');
}

describe('Zurückzucken', () => {
  it('Trefferzeit der Figur: 800 ms, mit AGI kürzer, nie unter 400 ms', () => {
    expect(flinchMs(1)).toBe(796);
    expect(flinchMs(50)).toBe(600);
    expect(flinchMs(99)).toBe(404);
    expect(flinchMs(120)).toBe(400);
  });

  it('ein Treffer hält eine laufende Figur am nächsten Feld an; danach ist sie kurz davor geschützt', () => {
    const { game, g, clock, me } = setup();
    const [tx, ty] = farCell(game, me);
    g.walkTo(me, tx, ty);
    expect(me.walk!.path.length).toBeGreaterThan(5);
    g.flinch(me, clock.t);
    expect(me.walk!.path.length).toBe(me.walk!.next + 1);
    // Figuren dürfen sofort weiterlaufen
    g.walkTo(me, tx, ty);
    expect(me.walk!.path.length).toBeGreaterThan(5);
    // innerhalb der doppelten Trefferzeit hält der nächste Treffer nicht an
    const len = me.walk!.path.length;
    g.flinch(me, clock.t + 100);
    expect(me.walk!.path.length).toBe(len);
    g.flinch(me, clock.t + 2 * flinchMs(5) + 1);
    expect(me.walk!.path.length).toBe(me.walk!.next + 1);
  });

  it('Gegner warten nach dem Zurückzucken ihre Trefferzeit ab; Bosse zucken nicht', () => {
    const { game, g, clock } = setup([{ id: 'glibber', count: 1 }, { id: 'urglibber', count: 1 }]);
    const mons = [...g.entities.values()].filter((e) => e.mon);
    const mob = mons.find((e) => !e.mon!.def.boss)!, boss = mons.find((e) => e.mon!.def.boss)!;
    expect(MONSTER_DEFS.urglibber.boss).toBeTruthy();
    g.flinch(mob, clock.t);
    expect(mob.canMoveAt).toBe(clock.t + 480);
    const [tx, ty] = farCell(game, mob);
    mob.walk = null;
    g.walkTo(mob, tx, ty);
    expect(mob.walk).toBeNull();
    clock.t += 500;
    g.walkTo(mob, tx, ty);
    expect(mob.walk).not.toBeNull();
    g.flinch(boss, clock.t);
    expect(boss.canMoveAt).toBeUndefined();
  });
});
