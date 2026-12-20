import { describe, expect, it } from 'vitest';
import { MONSTER_DEFS, type ServerMessage, isWalkable } from '../shared/src/index.js';
import { GROUND_DESPAWN_MS, Game, MAX_GROUND_ITEMS } from '../server/src/game.js';

interface Mon { id: number; kind: string; x: number; y: number; hp: number; dead: boolean; mon?: { def: { id: string }; nextMoveAt: number; home: [number, number]; stomach: { itemId: string; count: number }[] } }
type Internals = { entities: Map<number, Mon>; ground: Map<number, { id: number; itemId: string; spot: number | null }>; spawnGround(itemId: string, count: number, x: number, y: number, despawnAt: number, spot: number | null): { id: number } };

function setup(): { game: Game; g: Internals; clock: { t: number }; inbox: ServerMessage[]; id: number } {
  const clock = { t: 1000 };
  let s = 7;
  const game = new Game(1907, () => clock.t, () => (s = (s * 16807) % 2147483647) / 2147483647);
  const inbox: ServerMessage[] = [];
  const id = game.join({ send: (m) => inbox.push(m) }, { name: 'Test' });
  return { game, g: game as unknown as Internals, clock, inbox, id };
}
const run = (game: Game, clock: { t: number }, ms: number): void => {
  for (let i = 0; i < ms / 50; i++) {
    clock.t += 50;
    game.tick();
  }
};
/** Ein Glibber, der nicht von selbst herumhüpft, und eine freie Zelle zwei Felder daneben. */
function glibberWithSpot(g: Internals): { m: Mon; cell: [number, number] } {
  const m = [...g.entities.values()].find((e) => e.mon?.def.id === 'glibber')!;
  m.mon!.nextMoveAt = Infinity;
  for (const [dx, dy] of [[2, 0], [-2, 0], [0, 2], [0, -2], [2, 2], [-2, -2]]) {
    if (isWalkable((g as unknown as Game).map, m.x + dx, m.y + dy)) return { m, cell: [m.x + dx, m.y + dy] };
  }
  throw new Error('kein Platz');
}

describe('Sammelnde Glibber', () => {
  it('hüpfen gemächlich hin, verschlucken es und lassen es beim Umfallen wieder fallen', () => {
    const { game, g, clock, inbox, id } = setup();
    const { m, cell } = glibberWithSpot(g);
    const item = g.spawnGround('holzschild', 1, cell[0] + 0.5, cell[1] + 0.5, clock.t + GROUND_DESPAWN_MS, null);
    // eine Figur ist viel schneller dort: nach einer Sekunde liegt der Schild noch
    run(game, clock, 1000);
    expect(g.ground.has(item.id)).toBe(true);
    run(game, clock, 12_000);
    expect(g.ground.has(item.id)).toBe(false);
    expect(inbox.some((x) => x.t === 'groundRemove' && x.id === item.id)).toBe(true);
    expect(m.mon!.stomach).toEqual([expect.objectContaining({ itemId: 'holzschild', count: 1 })]);
    // Umhauen: der Schild fliegt wieder heraus
    m.hp = 1;
    const me = game.getEntity(id) as unknown as Mon;
    me.x = m.x + 1;
    me.y = m.y;
    if (!isWalkable(game.map, me.x, me.y)) me.x = m.x - 1;
    game.handle(id, { t: 'attack', target: m.id });
    for (let k = 0; k < 30 && !m.dead; k++) run(game, clock, 500);
    expect(m.dead).toBe(true);
    expect(inbox.some((x) => x.t === 'groundAdd' && x.item.itemId === 'holzschild' && x.item.id !== item.id)).toBe(true);
  });

  it('verdauen langsam: nach der Verdauzeit ist nichts mehr im Bauch', () => {
    const { game, g, clock } = setup();
    const { m, cell } = glibberWithSpot(g);
    g.spawnGround('apfel', 3, cell[0] + 0.5, cell[1] + 0.5, clock.t + GROUND_DESPAWN_MS, null);
    run(game, clock, 13_000);
    expect(m.mon!.stomach[0]?.count).toBe(3);
    run(game, clock, MONSTER_DEFS.glibber.looter!.digestMs + 5000);
    expect(m.mon!.stomach).toEqual([]);
  });

  it('rühren die festen Fundstellen nicht an', () => {
    const { game, g, clock } = setup();
    const { m, cell } = glibberWithSpot(g);
    const spot = g.spawnGround('apfel', 2, cell[0] + 0.5, cell[1] + 0.5, Infinity, 0);
    run(game, clock, 20_000);
    expect(g.ground.has(spot.id)).toBe(true);
    expect(m.mon!.stomach).toEqual([]);
  });
});

describe('Boden', () => {
  it('Gegenstände liegen eine Stunde, bei zu vielen verschwindet das Älteste zuerst', () => {
    const { g, clock } = setup();
    expect(GROUND_DESPAWN_MS).toBe(60 * 60_000);
    const first = g.spawnGround('apfel', 1, 10.5, 10.5, clock.t + GROUND_DESPAWN_MS, null);
    for (let i = 0; i < MAX_GROUND_ITEMS; i++) g.spawnGround('apfel', 1, 10.5, 10.5, clock.t + GROUND_DESPAWN_MS, null);
    expect(g.ground.size).toBeLessThanOrEqual(MAX_GROUND_ITEMS);
    expect(g.ground.has(first.id)).toBe(false);
    // feste Fundstellen bleiben
    expect([...g.ground.values()].some((x) => x.spot !== null)).toBe(true);
  });
});
