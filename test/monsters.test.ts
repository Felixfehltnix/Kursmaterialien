import { describe, expect, it } from 'vitest';
import { ALL_SPAWNS, EMERGE_MS, MONSTER_DEFS, type SelfState, type ServerMessage, isWalkable } from '../shared/src/index.js';
import { Game, RESPAWN_PROTECT_MS } from '../server/src/game.js';

interface Ent { id: number; kind: string; x: number; y: number; hp: number; maxHp: number; dead: boolean; mon?: { def: { id: string }; target: number | null; home: [number, number] } }

function setup(rand = (): number => 0.5): { game: Game; clock: { t: number }; inbox: ServerMessage[]; id: number; ents: () => Ent[]; self: () => SelfState } {
  const clock = { t: 1000 };
  let s = 12345;
  const r = rand === undefined ? (): number => (s = (s * 16807) % 2147483647) / 2147483647 : rand;
  // alle Gegner auf einer Karte, damit jede Mechanik prüfbar bleibt (die Lichtung hat nur Anfänger)
  const game = new Game(1907, () => clock.t, r, 'lichtung', ALL_SPAWNS);
  const inbox: ServerMessage[] = [];
  const id = game.join({ send: (m) => inbox.push(m) }, { name: 'Test' });
  const ents = (): Ent[] => [...(game as unknown as { entities: Map<number, Ent> }).entities.values()];
  const self = (): SelfState => {
    const m = [...inbox].reverse().find((x) => x.t === 'self' || x.t === 'welcome')!;
    return m.t === 'self' ? m.self : m.t === 'welcome' ? m.self : (null as never);
  };
  return { game, clock, inbox, id, ents, self };
}
const run = (game: Game, clock: { t: number }, ms: number): void => {
  for (let i = 0; i < ms / 50; i++) {
    clock.t += 50;
    game.tick();
  }
};
/** Pseudozufall mit fester Folge, damit Gegner nicht alle auf einem Fleck landen */
const seeded = (seed = 7): (() => number) => {
  let s = seed;
  return () => (s = (s * 16807) % 2147483647) / 2147483647;
};
/** Figur direkt neben einen Gegner stellen. */
function placeNext(game: Game, id: number, m: Ent): void {
  const me = game.getEntity(id) as unknown as Ent;
  for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, -1]]) {
    if (isWalkable(game.map, m.x + dx, m.y + dy)) {
      me.x = m.x + dx;
      me.y = m.y + dy;
      return;
    }
  }
}
/** Gegner festhalten (kein Herumhüpfen), damit Tests nicht vom Zufall abhängen. */
const hold = (m: Ent): void => void ((m.mon as unknown as { nextMoveAt: number }).nextMoveAt = Infinity);

describe('Gegner auf der Lichtung', () => {
  it('am Anfang nur Level 1–3, dazu drei Moosglibber (Level 5) und drei Kokons', () => {
    const game = new Game(1907, () => 1000, () => 0.5);
    const mons = [...(game as unknown as { entities: Map<number, Ent> }).entities.values()].filter((e) => e.kind === 'monster');
    const count = (id: string): number => mons.filter((m) => m.mon!.def.id === id).length;
    expect(count('glibber')).toBe(10);
    expect(count('stachelraupe')).toBe(9);
    expect(count('moosglibber')).toBe(3);
    expect(count('seidenkokon')).toBe(3);
    expect(mons).toHaveLength(25);
    for (const m of mons) expect(MONSTER_DEFS[m.mon!.def.id].level).toBeLessThanOrEqual(5);
  });
});

describe('Gegner auf der Karte', () => {
  it('tauchen in der richtigen Zahl und im richtigen Lebensraum auf', () => {
    const { game, ents } = setup(seeded());
    const mons = ents().filter((e) => e.kind === 'monster');
    for (const def of Object.values(MONSTER_DEFS)) expect(mons.filter((m) => m.mon!.def.id === def.id)).toHaveLength(def.count);
    const s = game.map.playerSpawn;
    for (const m of mons) {
      expect(isWalkable(game.map, m.x, m.y)).toBe(true);
      expect(Math.max(Math.abs(m.x - s.x), Math.abs(m.y - s.y))).toBeGreaterThanOrEqual(5);
    }
    // über die Karte verteilt statt in einem Klumpen
    const gl = mons.filter((x) => x.mon!.def.id === 'glibber');
    const spanX = Math.max(...gl.map((m) => m.x)) - Math.min(...gl.map((m) => m.x)), spanY = Math.max(...gl.map((m) => m.y)) - Math.min(...gl.map((m) => m.y));
    expect(Math.max(spanX, spanY)).toBeGreaterThan(15);
  });
});

describe('Verhalten', () => {
  it('friedliche Glibber greifen nicht von selbst an, schlagen aber zurück', () => {
    const { game, clock, inbox, id, ents } = setup(seeded());
    const g = ents().find((e) => e.mon?.def.id === 'glibber')!;
    // zäh genug, dass er den Schlagabtausch übersteht (die Würfelfolge hängt von der Karte ab)
    g.hp = g.maxHp = 100_000;
    // nicht zu herumliegenden Äpfeln hüpfen
    (g.mon as unknown as { def: object }).def = { ...g.mon!.def, looter: undefined };
    hold(g);
    placeNext(game, id, g);
    // robuste Testfigur: auf der Testkarte leben alle Gegner, auch angriffslustige in der Nähe
    const me = game.getEntity(id) as unknown as Ent;
    me.hp = me.maxHp = 1_000_000;
    run(game, clock, 5000);
    expect(inbox.some((m) => m.t === 'hit' && m.src === g.id)).toBe(false);
    game.handle(id, { t: 'attack', target: g.id });
    run(game, clock, 4000);
    expect(inbox.some((m) => m.t === 'hit' && m.src === g.id && m.dst === id)).toBe(true);
  });

  it('Moosglibber helfen einander', () => {
    const { game, clock, id, ents } = setup(seeded());
    const moss = ents().filter((e) => e.mon?.def.id === 'moosglibber');
    const a = moss[0];
    // einen zweiten direkt daneben stellen
    const b = moss[1];
    b.x = a.x;
    b.y = a.y;
    b.mon!.home = [a.x, a.y]; // sonst kehrt er sofort zu seinem weit entfernten Zuhause zurück
    hold(a);
    hold(b);
    placeNext(game, id, a);
    // robuste Testfigur, sonst werfen die beiden sie um und lassen danach (richtigerweise) ab
    const me = game.getEntity(id) as unknown as Ent;
    me.hp = me.maxHp = 100_000;
    game.handle(id, { t: 'attack', target: a.id });
    run(game, clock, 2000);
    expect(b.mon!.target).toBe(id);
  });

  it('der Urglibber greift von selbst an und ruft bei wenig HP Glibber herbei', () => {
    const { game, clock, id, ents } = setup(seeded());
    const boss = ents().find((e) => e.mon?.def.id === 'urglibber')!;
    hold(boss);
    placeNext(game, id, boss);
    // robuste Testfigur: der Urglibber wirft eine frische Figur sonst mit einem Schlag um
    const me = game.getEntity(id) as unknown as Ent;
    me.hp = me.maxHp = 100_000;
    // solange er noch zusammenfließt, tut er nichts
    run(game, clock, 200);
    expect(boss.mon!.target).toBeNull();
    // danach bemerkt er die Figur sofort
    run(game, clock, EMERGE_MS);
    expect(boss.mon!.target).toBe(id);
    const before = ents().filter((e) => e.mon?.def.id === 'glibber').length;
    boss.hp = Math.floor(boss.maxHp * 0.6);
    run(game, clock, 200);
    expect(ents().filter((e) => e.mon?.def.id === 'glibber').length).toBeGreaterThanOrEqual(before + 2);
  });
});

describe('Kampf und Folgen', () => {
  it('Umfallen gibt Erfahrung, wirft Beute aus und der Gegner kommt wieder', () => {
    const { game, clock, inbox, id, ents, self } = setup(() => 0.01); // trifft immer kritisch, Beute fällt immer
    const g = ents().find((e) => e.mon?.def.id === 'glibber')!;
    hold(g);
    // andere Sammler sollen die Beute hier nicht wegschlucken
    for (const o of ents()) if (o.mon) (o.mon as unknown as { nextLootScanAt: number }).nextLootScanAt = Infinity;
    placeNext(game, id, g);
    // robuste Testfigur: bei festem Zufall stehen alle Gegner beieinander
    const meT = game.getEntity(id) as unknown as Ent;
    meT.hp = meT.maxHp = 1_000_000;
    const exp = self().baseExp;
    for (let k = 0; k < 20 && !g.dead; k++) {
      game.handle(id, { t: 'attack', target: g.id });
      run(game, clock, 1000);
    }
    expect(g.dead).toBe(true);
    expect(self().baseExp).toBe(exp + MONSTER_DEFS.glibber.exp.base);
    const loot = inbox.flatMap((m) => (m.t === 'groundAdd' && m.item.toss?.[0] === g.x + 0.5 && m.item.toss?.[1] === g.y + 0.5 ? [m.item] : []));
    // Zufall steht fest auf 0,5: Glibberschleim (90 %) und Apfel (15 % → nein) – also nur der Schleim
    expect(loot.map((l) => l.itemId)).toContain('glibberschleim');
    // Kein Vorrecht: eine zweite Figur darf die Beute sofort aufheben
    const other: ServerMessage[] = [];
    const id2 = game.join({ send: (m) => other.push(m) }, { name: 'Zweiter' });
    const me2 = game.getEntity(id2) as unknown as Ent;
    const slime = loot.find((l) => l.itemId === 'glibberschleim')!;
    me2.x = Math.floor(slime.x);
    me2.y = Math.floor(slime.y);
    game.handle(id2, { t: 'pickup', id: slime.id });
    expect(other.some((m) => m.t === 'groundRemove' && m.id === slime.id)).toBe(true);
    run(game, clock, 3200);
    expect(inbox.some((m) => m.t === 'despawn' && m.id === g.id)).toBe(true);
    run(game, clock, MONSTER_DEFS.glibber.respawnMs + 500);
    expect(ents().filter((e) => e.mon?.def.id === 'glibber' && !e.dead)).toHaveLength(MONSTER_DEFS.glibber.count);
    // der neue Glibber wird allen gemeldet (sonst bliebe er unsichtbar)
    const fresh = ents().filter((e) => e.mon?.def.id === 'glibber').sort((a, b) => b.id - a.id)[0];
    expect(inbox.some((m) => m.t === 'spawn' && m.e.id === fresh.id && m.e.monster === 'glibber')).toBe(true);
  });

  it('die Figur kann umfallen und wird am Startpunkt wiederbelebt', () => {
    const { game, clock, inbox, id, ents, self } = setup(seeded());
    const g = ents().find((e) => e.mon?.def.id === 'moosglibber')!;
    hold(g);
    placeNext(game, id, g);
    (game.getEntity(id) as unknown as Ent).hp = 1;
    const before = self();
    const pd = (game.getEntity(id) as unknown as { player: { baseExp: number; jobExp: number } }).player;
    pd.baseExp = before.baseExpNext - 1;
    pd.jobExp = 0;
    game.handle(id, { t: 'attack', target: g.id });
    for (let k = 0; k < 20 && !(game.getEntity(id) as unknown as Ent).dead; k++) run(game, clock, 1000);
    expect((game.getEntity(id) as unknown as Ent).dead).toBe(true);
    expect(inbox.some((m) => m.t === 'dead' && m.id === id)).toBe(true);
    expect(g.mon!.target).toBeNull();
    // 1 % der Erfahrung zum nächsten Level geht verloren, aber nie unter 0
    expect(self().baseExp).toBe(before.baseExpNext - 1 - Math.ceil(before.baseExpNext * 0.01));
    expect(self().jobExp).toBe(0);
    // Angreifen geht nicht mehr, Wiederbeleben schon
    game.handle(id, { t: 'attack', target: g.id });
    game.handle(id, { t: 'respawn' });
    const me = game.getEntity(id) as unknown as Ent;
    expect(me.dead).toBe(false);
    expect([me.x, me.y]).toEqual([game.map.playerSpawn.x, game.map.playerSpawn.y]);
    expect(self().hp).toBe(Math.round(self().maxHp * 0.5));
  });

  it('nach dem Aufstehen übersehen angriffslustige Gegner die Figur kurz', () => {
    const { game, clock, id, ents } = setup(seeded());
    const u = ents().find((e) => e.mon?.def.id === 'urglibber')!;
    const me = game.getEntity(id) as unknown as Ent;
    me.hp = 0;
    me.dead = true;
    game.handle(id, { t: 'respawn' });
    me.hp = me.maxHp = 100_000; // robust, damit der erste Schlag nicht gleich wieder umwirft
    // Der Urglibber steht direkt neben dem Startpunkt
    hold(u);
    u.x = me.x + 2;
    u.y = me.y;
    u.mon!.home = [u.x, u.y];
    run(game, clock, 1000);
    expect(u.mon!.target).toBeNull();
    run(game, clock, RESPAWN_PROTECT_MS);
    expect(u.mon!.target).toBe(id);
  });
});
