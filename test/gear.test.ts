import { describe, expect, it } from 'vitest';
import { ITEMS, MONSTER_DEFS, type SelfState, type ServerMessage, derive } from '../shared/src/index.js';
import { Game } from '../server/src/game.js';

describe('Werte-Boni aus der Ausrüstung', () => {
  it('derive rechnet Boni auf die Werte und feste Max-HP obendrauf', () => {
    const stats = { str: 5, agi: 5, vit: 5, int: 5, dex: 5, luk: 5 };
    const plain = derive({ baseLevel: 10, stats, weaponAtk: 0, armorDef: 0 });
    const more = derive({ baseLevel: 10, stats, weaponAtk: 0, armorDef: 0, bonus: { vit: 3 }, maxHpBonus: 100 });
    const vit8 = derive({ baseLevel: 10, stats: { ...stats, vit: 8 }, weaponAtk: 0, armorDef: 0 });
    expect(more.maxHp).toBe(vit8.maxHp + 100);
    expect(more.softDef).toBe(vit8.softDef);
    expect(more.maxHp).toBeGreaterThan(plain.maxHp);
  });

  it('Borstenkrone gibt VIT +3, Kokonhülle Max-HP +100; ablegen nimmt es wieder weg', () => {
    const game = new Game(1907, () => 1000, () => 0.5);
    const inbox: ServerMessage[] = [];
    const id = game.join({ send: (m) => inbox.push(m) }, { name: 'Trägerin' });
    const me = (game as unknown as { entities: Map<number, { maxHp: number; player: { inventory: { uid: number; itemId: string; count: number }[] } }> }).entities.get(id)!;
    const self = (): SelfState => {
      const m = [...inbox].reverse().find((x) => x.t === 'self')!;
      return (m as { self: SelfState }).self;
    };
    const base = me.maxHp;
    me.player.inventory.push({ uid: 501, itemId: 'kokonhuelle', count: 1 }, { uid: 502, itemId: 'borstenkrone', count: 1 });
    game.handle(id, { t: 'equip', uid: 501 });
    expect(me.maxHp).toBe(base + 100);
    game.handle(id, { t: 'equip', uid: 502 });
    expect(self().bonus).toEqual({ vit: 3 });
    expect(self().stats.vit).toBe(5); // der Grundwert bleibt, die Krone kommt obendrauf
    expect(me.maxHp).toBeGreaterThan(base);
    expect(me.maxHp).toBeLessThan(base + 100); // Kokonhülle wurde gegen die Krone getauscht
    game.handle(id, { t: 'unequip', slot: 'top' });
    expect(me.maxHp).toBe(base);
    expect(self().bonus).toEqual({});
  });

  it('alle Raupen-Beute ist im Katalog und kann fallen', () => {
    for (const id of ['stachelraupe', 'distelraupe', 'rostraupe', 'seidenkokon', 'daemmerfalter', 'daemmerkoenigin']) {
      for (const d of MONSTER_DEFS[id].drops) {
        // Kerne, Seidenband, Handschuh und Flügel kommen erst später
        if (/kern$|seidenband|stachelhandschuh|fluegel$/.test(d.itemId) && d.itemId !== 'fluegelschuppe') continue;
        expect(ITEMS[d.itemId], `${id}: ${d.itemId}`).toBeDefined();
      }
    }
    expect(ITEMS.kokonhuelle.maxHp).toBe(100);
    expect(ITEMS.borstenkrone.bonus).toEqual({ vit: 3 });
  });
});

describe('Schlagtempo in der Animation', () => {
  it('der Server schickt mit jedem Schlag die Pause bis zum nächsten mit, passend zu den Werten', () => {
    const clock = { t: 1000 };
    const game = new Game(1907, () => clock.t, () => 0.5);
    const inbox: ServerMessage[] = [];
    const id = game.join({ send: (m) => inbox.push(m) }, { name: 'Flink' });
    const ents = (game as unknown as { entities: Map<number, { id: number; kind: string; x: number; y: number; player?: { derived: { attackDelay: number }; stats: { agi: number } } }> }).entities;
    const me = ents.get(id)!;
    const dummy = [...ents.values()].find((e) => e.kind === 'dummy')!;
    me.x = dummy.x;
    me.y = dummy.y + 1;
    game.handle(id, { t: 'attack', target: dummy.id });
    for (let i = 0; i < 5; i++) {
      clock.t += 50;
      game.tick();
    }
    const hit = inbox.find((m) => m.t === 'attack' && m.id === id);
    expect(hit && hit.t === 'attack' && hit.ms).toBe(me.player!.derived.attackDelay);
  });
});
