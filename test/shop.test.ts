import { describe, expect, it } from 'vitest';
import { ITEMS, SHOPS, type SelfState, type ServerMessage, generateForestClearing, isWalkable } from '../shared/src/index.js';
import { Game } from '../server/src/game.js';

interface Ent { id: number; kind: string; name: string; x: number; y: number }
interface Pd { gambila: number; inventory: { uid: number; itemId: string; count: number }[] }

function setup(): { game: Game; clock: { t: number }; inbox: ServerMessage[]; id: number; marla: Ent; me: Ent; pd: Pd; self: () => SelfState } {
  const clock = { t: 1000 };
  const game = new Game(1907, () => clock.t, () => 0.5);
  const inbox: ServerMessage[] = [];
  const id = game.join({ send: (m) => inbox.push(m) }, { name: 'Test' });
  const ents = [...(game as unknown as { entities: Map<number, Ent & { player?: Pd }> }).entities.values()];
  const marla = ents.find((e) => e.kind === 'npc')!;
  const meFull = ents.find((e) => e.id === id)!;
  const self = (): SelfState => {
    const m = [...inbox].reverse().find((x) => x.t === 'self' || x.t === 'welcome')!;
    return m.t === 'self' || m.t === 'welcome' ? m.self : (null as never);
  };
  return { game, clock, inbox, id, marla, me: meFull, pd: meFull.player!, self };
}
const run = (game: Game, clock: { t: number }, ms: number): void => {
  for (let i = 0; i < ms / 50; i++) {
    clock.t += 50;
    game.tick();
  }
};
/** Figur direkt vor die Händlerin stellen. */
const standAt = (me: Ent, marla: Ent): void => {
  me.x = marla.x;
  me.y = marla.y + 1;
};

describe('Obststand', () => {
  it('steht am Nordende des Wegs, Marla steht daneben und die Zellen darunter sind gesperrt', () => {
    const map = generateForestClearing(1907);
    expect(map.shop).toBeDefined();
    const s = map.shop!;
    expect(s.y).toBeLessThan(12);
    for (let x = s.x - 1; x <= s.x + 2; x++) expect(isWalkable(map, x, s.y)).toBe(false);
    expect(isWalkable(map, s.npc.x, s.npc.y)).toBe(false);
    expect(isWalkable(map, s.npc.x, s.npc.y + 1)).toBe(true);
    expect(map.trees.some((t) => Math.hypot(t.x - s.x - 0.5, t.y - s.y - 1) < 3)).toBe(false);
  });

  it('Marla ansprechen: die Figur läuft hin und das Ladenfenster geht auf', () => {
    const { game, clock, inbox, id, marla } = setup();
    expect(marla.name).toBe('Marla');
    game.handle(id, { t: 'talk', id: marla.id });
    expect(inbox.some((m) => m.t === 'shop')).toBe(false);
    run(game, clock, 40_000);
    const open = inbox.find((m) => m.t === 'shop');
    expect(open).toEqual({ t: 'shop', shop: 'obststand', npc: marla.id });
  });

  it('verkauft Glibberschleim und Äpfel, aber nichts Angelegtes, und nur am Stand', () => {
    const { game, id, marla, me, pd, self } = setup();
    pd.inventory.push({ uid: 900, itemId: 'glibberschleim', count: 10 });
    const apples = pd.inventory.find((i) => i.itemId === 'apfel')!;
    // fern vom Stand passiert nichts
    game.handle(id, { t: 'sell', items: [{ uid: 900, count: 10 }] });
    expect(pd.gambila).toBe(0);
    standAt(me, marla);
    game.handle(id, { t: 'sell', items: [{ uid: 900, count: 10 }, { uid: apples.uid, count: 2 }, { uid: 1, count: 1 }] });
    expect(pd.gambila).toBe(10 * ITEMS.glibberschleim.sell! + 2 * ITEMS.apfel.sell!);
    expect(self().gambila).toBe(pd.gambila);
    expect(pd.inventory.some((i) => i.itemId === 'glibberschleim')).toBe(false);
    expect(apples.count).toBe(3);
    // die angelegte Waffe (uid 1) bleibt, wo sie ist
    expect(self().equipment.right?.itemId).toBe('holzknueppel');
  });

  it('lässt keine erfundenen Mengen oder Gegenstände durch', () => {
    const { game, id, marla, me, pd } = setup();
    standAt(me, marla);
    const apples = pd.inventory.find((i) => i.itemId === 'apfel')!;
    game.handle(id, { t: 'sell', items: [{ uid: apples.uid, count: -5 }, { uid: apples.uid, count: 1.5 }, { uid: 12345, count: 1 }] });
    expect(pd.gambila).toBe(0);
    game.handle(id, { t: 'sell', items: [{ uid: apples.uid, count: 999 }] });
    expect(pd.gambila).toBe(5 * ITEMS.apfel.sell!);
    expect(pd.inventory.some((i) => i.itemId === 'apfel')).toBe(false);
  });

  it('kauft Äpfel nur mit genug Gambila', () => {
    const { game, id, marla, me, pd, inbox } = setup();
    standAt(me, marla);
    const price = SHOPS.obststand.sells[0].price;
    game.handle(id, { t: 'buy', items: [{ itemId: 'apfel', count: 1 }] });
    expect(inbox.some((m) => m.t === 'info' && m.text.includes('reichen'))).toBe(true);
    pd.gambila = price * 3;
    game.handle(id, { t: 'buy', items: [{ itemId: 'apfel', count: 2 }, { itemId: 'holzschild', count: 1 }] });
    expect(pd.gambila).toBe(price);
    expect(pd.inventory.find((i) => i.itemId === 'apfel')!.count).toBe(7);
    expect(pd.inventory.some((i) => i.itemId === 'holzschild')).toBe(false);
  });
});
