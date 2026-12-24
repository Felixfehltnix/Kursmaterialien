import { describe, expect, it } from 'vitest';
import { ITEMS, LORE, MONSTER_DEFS, type MonsterForm, type ServerMessage, isWalkable } from '../shared/src/index.js';
import { Game } from '../server/src/game.js';

interface Mon {
  id: number; x: number; y: number; hp: number; maxHp: number; dead: boolean; walk: unknown;
  mon?: { def: (typeof MONSTER_DEFS)[string]; target: number | null; nextMoveAt: number; form: MonsterForm; home: [number, number]; rootAt: number; healAt: number; hurtAt: number; dustAt: number };
  player?: { blindUntil?: number; bleedUntil?: number; bleedKind?: string; rootUntil?: number; target: number | null };
}
type G = { entities: Map<number, Mon> };

function setup(mapId: string, spawns: { id: string; count: number }[] | undefined): { game: Game; g: G; clock: { t: number }; inbox: ServerMessage[]; id: number; me: Mon } {
  const clock = { t: 1000 };
  let s = 5;
  const game = new Game(1907, () => clock.t, () => (s = (s * 16807) % 2147483647) / 2147483647, mapId, spawns);
  const inbox: ServerMessage[] = [];
  const id = game.join({ send: (m) => inbox.push(m) }, { name: 'Holzsammler' });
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
const cheb = (a: { x: number; y: number }, b: { x: number; y: number }): number => Math.max(Math.abs(a.x - b.x), Math.abs(a.y - b.y));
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

describe('Holzwesen', () => {
  it('im Knorrhain: alle Holzwesen samt Altknorr an der Knorreiche', () => {
    const { g } = setup('knorrhain', undefined);
    expect(all(g, 'zweigling')).toHaveLength(10);
    expect(all(g, 'eichling')).toHaveLength(7);
    expect(all(g, 'rindenwicht')).toHaveLength(5);
    expect(all(g, 'moosknorz')).toHaveLength(3);
    const [a] = all(g, 'altknorr');
    expect(a).toBeDefined();
    expect(Math.hypot(a.x - 36.5, a.y - 54.5)).toBeLessThan(13);
  });

  it('Rindenwicht greift erst an, wenn man ihm auf 3 Felder nahe kommt', () => {
    const { game, g, clock, id, me } = setup('knorrhain', [{ id: 'rindenwicht', count: 1 }]);
    const r = all(g, 'rindenwicht')[0];
    place(game, me, r, 4);
    run(game, clock, 3000);
    expect(r.mon!.target).toBeNull();
    me.x = r.x + 3;
    run(game, clock, 300);
    expect(r.mon!.target).toBe(id);
  });

  it('Eichling wirft Eicheln aus der Ferne; der Treffer kommt erst beim Aufprall', () => {
    const { game, g, clock, inbox, id, me } = setup('knorrhain', [{ id: 'eichling', count: 1 }]);
    const e = all(g, 'eichling')[0];
    place(game, me, e, 4);
    run(game, clock, 2000);
    e.mon!.target = id;
    let thrownAt = 0;
    for (let t = 0; t < 4000 && !thrownAt; t += 50) {
      run(game, clock, 50);
      if (inbox.some((m) => m.t === 'attack' && m.id === e.id && m.skill === 'eichelwurf')) thrownAt = clock.t;
    }
    expect(thrownAt).toBeGreaterThan(0);
    expect(cheb(e, me)).toBeGreaterThan(1);
    expect(inbox.some((m) => m.t === 'hit' && m.src === e.id)).toBe(false);
    run(game, clock, 400);
    expect(inbox.some((m) => m.t === 'hit' && m.src === e.id && m.skill === 'eichelwurf')).toBe(true);
  });

  it('Eichling weicht zurück, wenn man ihm zu nahe kommt', () => {
    const { game, g, clock, id, me } = setup('knorrhain', [{ id: 'eichling', count: 1 }]);
    const e = all(g, 'eichling')[0];
    place(game, me, e, 1);
    run(game, clock, 2000);
    e.mon!.target = id;
    run(game, clock, 1500);
    expect(cheb(e, me)).toBeGreaterThanOrEqual(2);
  });

  it('Moosknorz wächst wieder zusammen, wenn ihn 4 Sekunden niemand trifft', () => {
    const { game, g, clock } = setup('knorrhain', [{ id: 'moosknorz', count: 1 }]);
    const m = all(g, 'moosknorz')[0];
    run(game, clock, 2000);
    m.hp = 300;
    m.mon!.hurtAt = clock.t;
    run(game, clock, 3500);
    expect(m.hp).toBe(300);
    run(game, clock, 1500);
    expect(m.hp).toBeGreaterThan(300);
  });

  it('Altknorr: Wurzelschlag hält fest, wer auf der Linie steht, aber nicht daneben', () => {
    const { game, g, clock, id, me } = setup('knorrhain', [{ id: 'altknorr', count: 1 }]);
    const a = all(g, 'altknorr')[0];
    place(game, me, a, 4);
    const id2 = game.join({ send: () => {} }, { name: 'Daneben' });
    const other = g.entities.get(id2)!;
    other.hp = other.maxHp = 1_000_000;
    other.x = a.x + 3;
    other.y = a.y + 2;
    run(game, clock, 2000);
    a.mon!.target = id;
    a.mon!.rootAt = clock.t;
    run(game, clock, 100);
    expect(me.player!.rootUntil).toBeGreaterThan(clock.t);
    expect(other.player!.rootUntil ?? 0).toBeLessThan(clock.t);
  });

  it('Altknorr: Laubsturm – wer nahe steht, trifft schlechter', () => {
    const { game, g, clock, inbox, id, me } = setup('knorrhain', [{ id: 'altknorr', count: 1 }]);
    const a = all(g, 'altknorr')[0];
    place(game, me, a, 2);
    run(game, clock, 2000);
    a.mon!.target = id;
    a.mon!.dustAt = clock.t;
    run(game, clock, 100);
    expect(inbox.some((m) => m.t === 'effect' && m.kind === 'leaves')).toBe(true);
    expect(me.player!.blindUntil).toBeGreaterThan(clock.t);
  });

  it('Holzbeute steht im Katalog (Ausrüstung und Kerne folgen später)', () => {
    const later = ['zweigkranz', 'eichelhut', 'rindenschild', 'moosmantel', 'knorrkrone', 'altknorrstab'];
    for (const id of ['zweigling', 'eichling', 'rindenwicht', 'moosknorz', 'altknorr']) {
      for (const d of MONSTER_DEFS[id].drops) {
        if (d.itemId.endsWith('kern') || later.includes(d.itemId)) continue;
        expect(ITEMS[d.itemId], `${id}: ${d.itemId}`).toBeDefined();
        expect(LORE[d.itemId], `Geschichte zu ${d.itemId}`).toBeTruthy();
      }
    }
    expect(ITEMS.eichelbrot.heal).toBe(60);
    expect(ITEMS.waldhonig.heal).toBe(120);
  });
});
