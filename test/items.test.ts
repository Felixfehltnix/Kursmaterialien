import { describe, expect, it } from 'vitest';
import { type SelfState, type ServerMessage } from '../shared/src/index.js';
import { Game } from '../server/src/game.js';

function setup(): { game: Game; clock: { t: number }; inbox: ServerMessage[]; id: number; self: () => SelfState } {
  const clock = { t: 1000 };
  const game = new Game(1907, () => clock.t, () => 0.5);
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

describe('Inventar und Ausrüstung', () => {
  it('Startausrüstung, Anlegen tauscht, Aussehen und ATK folgen', () => {
    const { game, inbox, id, self } = setup();
    expect(self().equipment.weapon?.itemId).toBe('holzknueppel');
    const atkBefore = self().derived.atk;
    const sword = self().inventory.find((i) => i.itemId === 'kurzschwert')!;
    game.handle(id, { t: 'equip', uid: sword.uid });
    expect(self().equipment.weapon?.itemId).toBe('kurzschwert');
    expect(self().inventory.some((i) => i.itemId === 'holzknueppel')).toBe(true);
    expect(self().derived.atk).toBeGreaterThan(atkBefore);
    const look = [...inbox].reverse().find((m) => m.t === 'look');
    expect(look?.t === 'look' && look.look.weapon).toBe('sword');
  });

  it('Zweihandwaffe nimmt den Schild ab', () => {
    const { game, id, self } = setup();
    game.handle(id, { t: 'equip', uid: self().inventory.find((i) => i.itemId === 'faustschild')!.uid });
    expect(self().equipment.shield?.itemId).toBe('faustschild');
    // Zweihänder liegt an einer Fundstelle; zum Testen direkt aufheben lassen
    const g = (game as unknown as { ground: Map<number, { id: number; itemId: string; x: number; y: number }> }).ground;
    const big = [...g.values()].find((x) => x.itemId === 'zweihaender')!;
    const me = game.getEntity(id) as { x: number; y: number };
    me.x = big.x;
    me.y = big.y;
    game.handle(id, { t: 'pickup', id: big.id });
    game.handle(id, { t: 'equip', uid: self().inventory.find((i) => i.itemId === 'zweihaender')!.uid });
    expect(self().equipment.weapon?.itemId).toBe('zweihaender');
    expect(self().equipment.shield).toBeUndefined();
  });

  it('Wegwerfen legt auf den Boden, Anklicken hebt wieder auf (mit Hinlaufen)', () => {
    const { game, clock, inbox, id, self } = setup();
    game.handle(id, { t: 'drop', slot: 'weapon' });
    expect(self().equipment.weapon).toBeUndefined();
    const added = inbox.find((m) => m.t === 'groundAdd' && m.item.itemId === 'holzknueppel');
    expect(added?.t).toBe('groundAdd');
    if (added?.t !== 'groundAdd') return;
    // wegleufen, dann aufheben lassen
    const s = game.map.playerSpawn;
    game.handle(id, { t: 'move', x: s.x, y: s.y - 4 });
    run(game, clock, 2000);
    game.handle(id, { t: 'pickup', id: added.item.id });
    run(game, clock, 3000);
    expect(inbox.some((m) => m.t === 'groundRemove' && m.id === added.item.id)).toBe(true);
    expect(self().inventory.some((i) => i.itemId === 'holzknueppel')).toBe(true);
  });

  it('Äpfel stapeln sich und heilen', () => {
    const { game, id, self } = setup();
    const apple = self().inventory.find((i) => i.itemId === 'apfel')!;
    expect(apple.count).toBe(5);
    (game.getEntity(id) as { hp: number }).hp = 10;
    game.handle(id, { t: 'useItem', uid: apple.uid });
    expect(self().hp).toBe(26);
    expect(self().inventory.find((i) => i.itemId === 'apfel')!.count).toBe(4);
    game.handle(id, { t: 'drop', uid: apple.uid, count: 2 });
    expect(self().inventory.find((i) => i.itemId === 'apfel')!.count).toBe(2);
  });

  it('Fundstellen liegen bereit und das Gewicht wird gezählt', () => {
    const { self } = setup();
    expect(self().weight).toBeGreaterThan(0);
    expect(self().maxWeight).toBe(800 + 5 * 30);
  });
});
