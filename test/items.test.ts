import { describe, expect, it } from 'vitest';
import { type GroundItem, type SelfState, type ServerMessage, TOSS_RANGE, groundCell, isWalkable } from '../shared/src/index.js';
import { Game } from '../server/src/game.js';

function setup(rand = (): number => 0.5): { game: Game; clock: { t: number }; inbox: ServerMessage[]; id: number; self: () => SelfState } {
  const clock = { t: 1000 };
  const game = new Game(1907, () => clock.t, rand);
  const inbox: ServerMessage[] = [];
  const id = game.join({ send: (m) => inbox.push(m) }, { name: 'Test' });
  const self = (): SelfState => {
    const m = [...inbox].reverse().find((x) => x.t === 'self' || x.t === 'welcome')!;
    return m.t === 'self' ? m.self : m.t === 'welcome' ? m.self : (null as never);
  };
  return { game, clock, inbox, id, self };
}
const run = (game: Game, clock: { t: number }, ms: number): void => {
  for (let i = 0; i < ms / 50; i++) {
    clock.t += 50;
    game.tick();
  }
};
const added = (inbox: ServerMessage[]): GroundItem[] => inbox.flatMap((m) => (m.t === 'groundAdd' ? [m.item] : []));

describe('Holzschild', () => {
  it('kommt in die linke Hand, gibt DEF und ist an der Figur zu sehen', () => {
    const { game, inbox, id, self } = setup();
    const g = (game as unknown as { tossItem: (i: string, c: number, x: number, y: number) => GroundItem }).tossItem.bind(game);
    const me = game.getEntity(id)!;
    const shield = g('holzschild', 1, me.x + 0.5, me.y + 0.5);
    game.handle(id, { t: 'pickup', id: shield.id });
    const def = self().derived.def;
    const uid = self().inventory.find((i) => i.itemId === 'holzschild')!.uid;
    game.handle(id, { t: 'equip', uid });
    expect(self().equipment.left?.itemId).toBe('holzschild');
    expect(self().equipment.right?.itemId).toBe('holzknueppel');
    expect(self().derived.def).toBe(def + 3);
    const look = [...inbox].reverse().find((m) => m.t === 'look');
    expect(look?.t === 'look' && look.look.shield).toBe('round');
  });
});

describe('Inventar und Hände', () => {
  it('Start: Holzknüppel in der rechten Hand, Äpfel in den Taschen', () => {
    const { self } = setup();
    expect(self().equipment.right?.itemId).toBe('holzknueppel');
    expect(self().equipment.left).toBeUndefined();
    expect(self().inventory.find((i) => i.itemId === 'apfel')?.count).toBe(5);
  });

  it('Ablegen und wieder anlegen ändern ATK und Aussehen', () => {
    const { game, inbox, id, self } = setup();
    const atk = self().derived.atk;
    game.handle(id, { t: 'unequip', slot: 'right' });
    expect(self().derived.atk).toBeLessThan(atk);
    const lookOff = [...inbox].reverse().find((m) => m.t === 'look');
    expect(lookOff?.t === 'look' && lookOff.look.weapon).toBe('none');
    game.handle(id, { t: 'equip', uid: self().inventory.find((i) => i.itemId === 'holzknueppel')!.uid });
    expect(self().equipment.right?.itemId).toBe('holzknueppel');
    expect(self().derived.atk).toBe(atk);
  });

  it('Äpfel kann man nicht anlegen, aber essen', () => {
    const { game, id, self } = setup();
    const apple = self().inventory.find((i) => i.itemId === 'apfel')!;
    game.handle(id, { t: 'equip', uid: apple.uid });
    expect(self().inventory.find((i) => i.itemId === 'apfel')!.count).toBe(5);
    (game.getEntity(id) as { hp: number }).hp = 10;
    game.handle(id, { t: 'useItem', uid: apple.uid });
    expect(self().hp).toBe(26);
    expect(self().inventory.find((i) => i.itemId === 'apfel')!.count).toBe(4);
  });
});

describe('Fallenlassen und Aufheben', () => {
  it('Fallengelassenes fliegt 0–1,5 m weit auf eine begehbare Stelle', () => {
    let k = 0;
    const seq = [0.1, 0.9, 0.35, 0.6, 0.8, 0.2, 0.55, 0.05];
    const { game, inbox, id, self } = setup(() => seq[k++ % seq.length]);
    const me = game.getEntity(id)!;
    const apple = self().inventory.find((i) => i.itemId === 'apfel')!;
    for (let n = 0; n < 3; n++) game.handle(id, { t: 'drop', uid: apple.uid, count: 1 });
    const drops = added(inbox).filter((g) => g.toss);
    expect(drops).toHaveLength(3);
    for (const g of drops) {
      expect(g.toss).toEqual([me.x + 0.5, me.y + 0.5]);
      expect(Math.hypot(g.x - g.toss![0], g.y - g.toss![1])).toBeLessThanOrEqual(TOSS_RANGE + 1e-9);
      expect(isWalkable(game.map, ...groundCell(g))).toBe(true);
    }
    // nicht alle an derselben Stelle
    expect(new Set(drops.map((g) => `${g.x.toFixed(2)},${g.y.toFixed(2)}`)).size).toBeGreaterThan(1);
  });

  it('Anklicken hebt auf, auch aus der Entfernung (mit Hinlaufen)', () => {
    const { game, clock, inbox, id, self } = setup();
    game.handle(id, { t: 'drop', slot: 'right' });
    const club = added(inbox).find((g) => g.itemId === 'holzknueppel')!;
    const s = game.map.playerSpawn;
    game.handle(id, { t: 'move', x: s.x, y: s.y - 5 });
    run(game, clock, 2500);
    game.handle(id, { t: 'pickup', id: club.id });
    run(game, clock, 3000);
    expect(inbox.some((m) => m.t === 'groundRemove' && m.id === club.id)).toBe(true);
    expect(self().inventory.some((i) => i.itemId === 'holzknueppel')).toBe(true);
  });

  it('Übungspuppen werfen Beute nach ihrer Droptabelle aus, jeden Fund für sich', () => {
    const { game, clock, inbox, id } = setup(() => 0.01); // immer kritisch, jeder Eintrag fällt
    const dummyId = [...Array(10).keys()].map((i) => game.getEntity(i + 1)).find((e) => e?.kind === 'dummy')!.id;
    const d = game.getEntity(dummyId)!;
    for (let k = 0; k < 40 && !game.getEntity(dummyId)!.dead; k++) {
      game.handle(id, { t: 'attack', target: dummyId });
      run(game, clock, 2000);
    }
    const loot = added(inbox).filter((g) => g.toss);
    expect(loot.map((g) => g.itemId).sort()).toEqual(['apfel', 'holzschild']);
    for (const g of loot) expect(g.toss).toEqual([d.x + 0.5, d.y + 0.5]);
  });
});
