import { describe, expect, it } from 'vitest';
import { ALL_SPAWNS, HATCH_MS, MONSTER_DEFS, SPIN_MS, type ServerMessage, isWalkable } from '../shared/src/index.js';
import { Game } from '../server/src/game.js';

interface Mon {
  id: number; kind: string; x: number; y: number; hp: number; maxHp: number; dead: boolean; walk: unknown;
  mon?: { def: (typeof MONSTER_DEFS)[string]; target: number | null; nextMoveAt: number; hatchAt: number; transform: unknown; home: [number, number] };
  player?: { slowUntil?: number; blindUntil?: number; target: number | null };
}
type G = { entities: Map<number, Mon>; respawns: { defId: string; at: number }[]; spawnMonster(id: string, at?: [number, number], minion?: boolean): Mon | null };

function setup(): { game: Game; g: G; clock: { t: number }; inbox: ServerMessage[]; id: number; me: Mon } {
  const clock = { t: 1000 };
  let s = 11;
  // alle Gegner (auch Boss und stärkere Raupen), damit jede Mechanik prüfbar bleibt
  const game = new Game(1907, () => clock.t, () => (s = (s * 16807) % 2147483647) / 2147483647, 'lichtung', ALL_SPAWNS);
  const inbox: ServerMessage[] = [];
  const id = game.join({ send: (m) => inbox.push(m) }, { name: 'Test' });
  const g = game as unknown as G;
  return { game, g, clock, inbox, id, me: g.entities.get(id)! };
}
const run = (game: Game, clock: { t: number }, ms: number): void => {
  for (let i = 0; i < ms / 50; i++) {
    clock.t += 50;
    game.tick();
  }
};
const all = (g: G, id: string): Mon[] => [...g.entities.values()].filter((e) => e.mon?.def.id === id && !e.dead);
/** Figur direkt neben einen Gegner stellen und robust machen. */
function next(game: Game, me: Mon, m: Mon): void {
  for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, -1]]) {
    if (isWalkable(game.map, m.x + dx, m.y + dy)) {
      me.x = m.x + dx;
      me.y = m.y + dy;
      break;
    }
  }
  me.hp = me.maxHp = 1_000_000;
}

describe('Raupen-Familie', () => {
  it('tauchen in ihren Lebensräumen auf; Falter und Bossgestalten gibt es nicht von selbst', () => {
    const { g } = setup();
    expect(all(g, 'stachelraupe')).toHaveLength(7);
    expect(all(g, 'distelraupe')).toHaveLength(5);
    expect(all(g, 'rostraupe')).toHaveLength(4);
    expect(all(g, 'seidenkokon')).toHaveLength(3);
    expect(all(g, 'borstenmutter')).toHaveLength(1);
    expect(all(g, 'daemmerfalter')).toHaveLength(0);
    expect(all(g, 'riesenkokon')).toHaveLength(0);
  });

  it('eine Raupe spinnt sich ein; der Kokon schlüpft nach fünf Minuten zum Falter', () => {
    const { game, g, clock, inbox } = setup();
    run(game, clock, 2000);
    const r = all(g, 'stachelraupe')[0];
    // nur diese eine Raupe verwandelt sich sofort
    r.mon!.def = { ...r.mon!.def, metamorph: { chancePerMin: 10_000, into: 'seidenkokon', ms: SPIN_MS } };
    r.mon!.nextMoveAt = Infinity;
    r.walk = null;
    const [x, y] = [r.x, r.y];
    run(game, clock, 100);
    expect(inbox.some((m) => m.t === 'transform' && m.id === r.id && m.kind === 'spin')).toBe(true);
    run(game, clock, SPIN_MS + 100);
    expect(g.entities.has(r.id)).toBe(false);
    const k = all(g, 'seidenkokon').find((c) => c.x === x && c.y === y)!;
    expect(k).toBeDefined();
    expect(k.mon!.hatchAt).toBeGreaterThan(clock.t);
    expect(inbox.some((m) => m.t === 'spawn' && m.e.id === k.id && m.quiet)).toBe(true);
    // die Raupe wächst anderswo nach
    expect(g.respawns.some((s) => s.defId === 'stachelraupe')).toBe(true);
    run(game, clock, MONSTER_DEFS.seidenkokon.hatch!.afterMs + HATCH_MS + 500);
    expect(g.entities.has(k.id)).toBe(false);
    expect(all(g, 'daemmerfalter')).toHaveLength(1);
  });

  it('Kokons von Anfang an schlüpfen nie und wehren sich nie', () => {
    const { game, g, clock, inbox, id, me } = setup();
    const k = all(g, 'seidenkokon')[0];
    next(game, me, k);
    game.handle(id, { t: 'attack', target: k.id });
    run(game, clock, 8000);
    expect(inbox.some((m) => m.t === 'hit' && m.src === k.id)).toBe(false);
    expect(k.mon!.hatchAt).toBe(0);
    expect(g.entities.has(k.id)).toBe(true);
  });
});

describe('Borstenmutter', () => {
  it('drei Gestalten mit gemeinsamen HP; die letzte lässt die erste wiederkehren', () => {
    const { game, g, clock, inbox, id, me } = setup();
    const b = all(g, 'borstenmutter')[0];
    run(game, clock, 2000);
    b.mon!.nextMoveAt = Infinity;
    next(game, me, b);
    b.hp = Math.floor(b.maxHp * 0.5) + 5;
    game.handle(id, { t: 'attack', target: b.id });
    for (let k = 0; k < 40 && !b.mon!.transform; k++) run(game, clock, 250);
    expect(inbox.some((m) => m.t === 'transform' && m.id === b.id && m.kind === 'spin')).toBe(true);
    const hpAtSpin = b.hp;
    expect(hpAtSpin).toBeGreaterThan(0);
    run(game, clock, SPIN_MS + 100);
    const kokon = all(g, 'riesenkokon')[0];
    expect(kokon).toBeDefined();
    expect(kokon.hp).toBeLessThanOrEqual(hpAtSpin);
    expect(kokon.maxHp).toBe(b.maxHp);
    // Helfer eilen herbei
    expect(all(g, 'stachelraupe').length + all(g, 'distelraupe').length).toBeGreaterThan(7 + 5);
    // die Figur schlägt automatisch auf die neue Gestalt weiter; der Kokon nimmt kaum Schaden
    expect(me.player!.target).toBe(kokon.id);
    const before = kokon.hp;
    run(game, clock, 6000);
    const hits = inbox.filter((m) => m.t === 'hit' && m.dst === kokon.id && !m.miss);
    expect(hits.length).toBeGreaterThan(0);
    for (const h of hits) expect(h.t === 'hit' && h.damage).toBeLessThan(12);
    expect(kokon.hp).toBeLessThan(before);
    run(game, clock, 20_000 + HATCH_MS);
    const queen = all(g, 'daemmerkoenigin')[0];
    expect(queen).toBeDefined();
    expect(queen.maxHp).toBe(b.maxHp);
    // umhauen: die Borstenmutter kommt in zwei Stunden wieder
    queen.hp = 1;
    me.player!.target = queen.id;
    for (let k = 0; k < 120 && !queen.dead; k++) run(game, clock, 500);
    expect(queen.dead).toBe(true);
    run(game, clock, 3000);
    expect(g.respawns.some((s) => s.defId === 'borstenmutter' && s.at > clock.t + 60 * 60_000)).toBe(true);
  });

  it('Seidenspucke verlangsamt, Flügelstaub lässt schlechter treffen', () => {
    const { game, g, clock, id, me, inbox } = setup();
    const b = all(g, 'borstenmutter')[0];
    run(game, clock, 2000);
    next(game, me, b);
    b.mon!.target = id;
    for (let k = 0; k < 100 && !inbox.some((m) => m.t === 'effect' && m.kind === 'silk'); k++) run(game, clock, 100);
    expect(inbox.some((m) => m.t === 'effect' && m.kind === 'silk')).toBe(true);
    expect(me.player!.slowUntil).toBeGreaterThan(clock.t);
    game.handle(id, { t: 'move', x: me.x, y: me.y + 2 });
    const walk = [...inbox].reverse().find((m) => m.t === 'walk' && m.id === id);
    expect(walk?.t === 'walk' && walk.walk.msPerCell).toBeGreaterThan(210);
    // Flügelstaub der Königin
    const q = g.spawnMonster('daemmerkoenigin', [b.x, b.y], true)!;
    run(game, clock, 2000);
    q.mon!.target = id;
    q.x = me.x;
    q.y = me.y + 1;
    for (let k = 0; k < 100 && !inbox.some((m) => m.t === 'effect' && m.kind === 'dust'); k++) run(game, clock, 100);
    expect(inbox.some((m) => m.t === 'effect' && m.kind === 'dust')).toBe(true);
    expect(me.player!.blindUntil).toBeGreaterThan(clock.t);
  });
});
