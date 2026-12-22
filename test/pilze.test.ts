import { describe, expect, it } from 'vitest';
import { ITEMS, LORE, MODERBRUCH_AREAS, MONSTER_DEFS, type MonsterForm, type ServerMessage, isWalkable } from '../shared/src/index.js';
import { Game } from '../server/src/game.js';

interface Mon {
  id: number; x: number; y: number; hp: number; maxHp: number; dead: boolean; walk: unknown;
  mon?: { def: (typeof MONSTER_DEFS)[string]; target: number | null; nextMoveAt: number; form: MonsterForm; home: [number, number]; rootAt: number; healAt: number };
  player?: { blindUntil?: number; bleedUntil?: number; bleedKind?: string; rootUntil?: number; target: number | null };
}
type G = { entities: Map<number, Mon> };

function setup(mapId: string, spawns: { id: string; count: number }[] | undefined): { game: Game; g: G; clock: { t: number }; inbox: ServerMessage[]; id: number; me: Mon } {
  const clock = { t: 1000 };
  let s = 5;
  const game = new Game(1907, () => clock.t, () => (s = (s * 16807) % 2147483647) / 2147483647, mapId, spawns);
  const inbox: ServerMessage[] = [];
  const id = game.join({ send: (m) => inbox.push(m) }, { name: 'Pilzsucher' });
  const g = game as unknown as G;
  const me = g.entities.get(id)!;
  me.hp = me.maxHp = 1_000_000;
  return { game, g, clock, inbox, id, me };
}
const run = (game: Game, clock: { t: number }, ms: number): void => {
  for (let i = 0; i < ms / 50; i++) {
    clock.t += 50;
    game.tick();
  }
};
const all = (g: G, id: string): Mon[] => [...g.entities.values()].filter((e) => e.mon?.def.id === id && !e.dead);
/** Gegner auf eine freie Stelle setzen, Figur in Entfernung d daneben. */
function place(game: Game, me: Mon, m: Mon, d: number): void {
  const free = (x: number, y: number): boolean => {
    for (let k = -1; k <= d + 1; k++) if (!isWalkable(game.map, x + k, y)) return false;
    return true;
  };
  if (!free(m.x, m.y)) {
    for (let y = 3; y < game.map.height - 3; y++) for (let x = 3; x < game.map.width - d - 3; x++) if (free(x, y)) {
      m.x = x;
      m.y = y;
      y = game.map.height;
      break;
    }
  }
  m.mon!.home = [m.x, m.y];
  m.walk = null;
  m.mon!.nextMoveAt = Infinity;
  me.x = m.x + d;
  me.y = m.y;
}

describe('Pilzfamilie', () => {
  it('im Moderbruch: Sporlinge im Pilzgrund und am Pilzkreis, getarnte Hutlinge im Pilzgrund', () => {
    const { g } = setup('moderbruch', undefined);
    const inA = (e: Mon, a: number[]): boolean => e.x >= a[0] && e.x <= a[2] && e.y >= a[1] && e.y <= a[3];
    const sp = all(g, 'sporling'), hu = all(g, 'hutling');
    expect(sp).toHaveLength(6);
    expect(sp.filter((e) => inA(e, MODERBRUCH_AREAS.pilzgrund))).toHaveLength(3);
    expect(sp.filter((e) => inA(e, MODERBRUCH_AREAS.pilzkreis))).toHaveLength(3);
    expect(hu).toHaveLength(4);
    for (const h of hu) {
      expect(inA(h, MODERBRUCH_AREAS.pilzgrund)).toBe(true);
      expect(h.mon!.form.hidden).toBe(true);
    }
  });

  it('Hutling bleibt getarnt, bis man auf 2 Felder herankommt – dann springt er auf und greift an', () => {
    const { game, g, clock, inbox, id, me } = setup('moderbruch', [{ id: 'hutling', count: 1 }]);
    const h = all(g, 'hutling')[0];
    place(game, me, h, 4);
    run(game, clock, 3000);
    expect(h.mon!.form.hidden).toBe(true);
    expect(h.mon!.target).toBeNull();
    me.x = h.x + 2;
    run(game, clock, 3000);
    expect(h.mon!.form.hidden).toBeUndefined();
    expect(h.mon!.target).toBe(id);
    expect(inbox.some((m) => m.t === 'hit' && m.src === h.id)).toBe(true);
  });

  it('Sporling: wer ihn trifft, bekommt Sporen ab und trifft kurz schlechter', () => {
    const { game, g, clock, inbox, id, me } = setup('moderbruch', [{ id: 'sporling', count: 1 }]);
    const s = all(g, 'sporling')[0];
    s.hp = s.maxHp = 100_000;
    place(game, me, s, 1);
    for (let t = 0; t < 4000 && !(me.player!.blindUntil! > clock.t); t += 50) {
      game.handle(id, { t: 'attack', target: s.id });
      run(game, clock, 50);
    }
    expect(me.player!.blindUntil).toBeGreaterThan(clock.t);
    expect(inbox.some((m) => m.t === 'effect' && m.kind === 'spores')).toBe(true);
  });

  it('Giftling vergiftet: ein paar Sekunden lang Schaden', () => {
    const { game, g, clock, inbox, id, me } = setup('moderbruch', [{ id: 'giftling', count: 1 }]);
    const gi = all(g, 'giftling')[0];
    gi.mon!.def = { ...gi.mon!.def, hit: 10_000 };
    place(game, me, gi, 1);
    run(game, clock, 4000);
    expect(me.player!.bleedKind).toBe('gift');
    run(game, clock, 2500);
    expect(inbox.filter((m) => m.t === 'hit' && m.dst === id && m.skill === 'gift').length).toBeGreaterThanOrEqual(2);
  });

  it('Leuchtling heilt verletzte Pilze in der Nähe', () => {
    const { game, g, clock } = setup('moderbruch', [{ id: 'leuchtling', count: 1 }, { id: 'sporling', count: 1 }]);
    const l = all(g, 'leuchtling')[0], s = all(g, 'sporling')[0];
    s.x = l.x + 1;
    s.y = l.y;
    s.mon!.home = [s.x, s.y];
    s.mon!.nextMoveAt = Infinity;
    l.mon!.nextMoveAt = Infinity;
    l.walk = s.walk = null;
    s.hp = 10;
    run(game, clock, 9000); // erst aus dem Boden wachsen, dann alle 6 s heilen
    expect(s.hp).toBeGreaterThan(10);
  });

  it('Morchling: Wurzeln halten die Figur fest, sie kann nicht weglaufen', () => {
    const { game, g, clock, id, me } = setup('moderbruch', [{ id: 'morchling', count: 1 }]);
    const mo = all(g, 'morchling')[0];
    place(game, me, mo, 3);
    run(game, clock, 2000); // aus dem Boden wachsen
    mo.mon!.target = id;
    mo.mon!.rootAt = clock.t;
    run(game, clock, 100);
    expect(me.player!.rootUntil).toBeGreaterThan(clock.t);
    const [x, y] = [me.x, me.y];
    game.handle(id, { t: 'move', x: x + 2, y });
    run(game, clock, 600);
    expect([me.x, me.y]).toEqual([x, y]);
  });

  it('jede Pilzbeute steht im Katalog (außer den Kernen, die kommen später); Pilze lassen sie fallen', () => {
    for (const id of ['sporling', 'hutling', 'giftling', 'leuchtling', 'morchling', 'myzelkoenig']) {
      for (const d of MONSTER_DEFS[id].drops) {
        if (d.itemId.endsWith('kern')) continue;
        expect(ITEMS[d.itemId], `${id}: ${d.itemId}`).toBeDefined();
        expect(LORE[d.itemId], `Geschichte zu ${d.itemId}`).toBeTruthy();
      }
    }
    expect(ITEMS.steinpilz.heal).toBe(40);
    expect(ITEMS.morchel.heal).toBe(90);
    expect(ITEMS.leuchtanhaenger.maxSp).toBe(20);
  });
});

