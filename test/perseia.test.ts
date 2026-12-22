import { describe, expect, it } from 'vitest';
import { Ground, type ServerMessage, findPath, generateMap, generatePerseia, isWalkable } from '../shared/src/index.js';
import { Realm } from '../server/src/realm.js';

interface Ent { id: number; kind: string; name: string; x: number; y: number; hp: number; maxHp: number; mon?: unknown }
const ents = (g: unknown): Ent[] => [...(g as { entities: Map<number, Ent> }).entities.values()];

describe('Perseia', () => {
  it('wird aus dem Seed immer gleich erzeugt', () => {
    const a = generatePerseia(1907), b = generatePerseia(1907);
    expect(Buffer.from(a.walkable)).toEqual(Buffer.from(b.walkable));
    expect(a.structures).toEqual(b.structures);
  });

  it('vom Südtor kommt man zum Markt, zu beiden Läden und über die Brücke', () => {
    const m = generatePerseia(1907);
    expect(isWalkable(m, 27, 59)).toBe(true); // im Torbogen
    for (const n of m.npcs) {
      // vor jedem Händler ist Platz zum Stehen, und man kommt hin
      const free = [[1, 0], [-1, 0], [0, 1], [0, -1]].map(([dx, dy]) => [n.x + dx, n.y + dy]).find(([x, y]) => isWalkable(m, x, y));
      expect(free).toBeDefined();
      expect(findPath(m, 27, 59, free![0], free![1])).not.toBeNull();
    }
    expect(findPath(m, 27, 59, 28, 19)).not.toBeNull(); // Markt nördlich des Brunnens
    // der Bach ist nicht begehbar, die Brücke schon
    const bridge = m.structures.find((s) => s.kind === 'bridge' && s.x <= 27 && s.x + s.w > 27)!;
    expect(bridge).toBeDefined();
    expect(isWalkable(m, 27, bridge.y)).toBe(true);
    expect(m.ground[bridge.y * m.width + 21]).toBe(Ground.Water);
    expect(isWalkable(m, 21, bridge.y + 1)).toBe(false);
  });

  it('die Mauer ist der Kartenrand: Mauer, Türme und geschlossene Tore sperren, nur das Südtor ist offen', () => {
    const m = generatePerseia(1907);
    for (let x = 0; x < m.width; x++) {
      expect(isWalkable(m, x, 0)).toBe(false);
      if (x < 26 || x > 29) expect(isWalkable(m, x, m.height - 1)).toBe(false);
    }
    for (let y = 0; y < m.height; y++) {
      expect(isWalkable(m, 0, y)).toBe(false);
      expect(isWalkable(m, m.width - 1, y)).toBe(false);
    }
    for (let x = 26; x <= 29; x++) expect(isWalkable(m, x, m.height - 1)).toBe(true);
  });

  it('die Lichtung hat einen Ausgang nach Norden, Perseia einen nach Süden', () => {
    const l = generateMap('lichtung', 1907), p = generateMap('perseia', 1907);
    const north = l.exits.find((e) => e.to === 'perseia')!;
    expect(north.y0).toBe(0);
    for (let x = north.x0; x <= north.x1; x++) expect(isWalkable(l, x, 0)).toBe(true);
    expect(isWalkable(p, north.tx, north.ty)).toBe(true);
    const south = p.exits.find((e) => e.to === 'lichtung')!;
    expect(south.y1).toBe(p.height - 1);
    // man kommt im Torbogen an
    expect(north.tx >= south.x0 && north.tx <= south.x1 && north.ty >= south.y0 && north.ty <= south.y1).toBe(true);
    expect(isWalkable(l, south.tx, south.ty)).toBe(true);
  });
});

describe('Kartenwechsel', () => {
  it('am Nordrand der Lichtung geht es nach Perseia und zurück; HP, Werte und Taschen bleiben', () => {
    const clock = { t: 1000 };
    const realm = new Realm(1907, () => clock.t, () => 0.5);
    const inbox: ServerMessage[] = [];
    const t = realm.join({ send: (m) => inbox.push(m) }, { name: 'Wanderer' });
    const lichtung = t.game;
    const me = ents(lichtung).find((e) => e.id === t.id)!;
    me.hp = 20;
    // in die Nähe des Ausgangs stellen und hinlaufen
    const exit = lichtung.map.exits[0];
    me.x = exit.x0;
    me.y = 3;
    lichtung.handle(t.id, { t: 'move', x: exit.x0, y: 0 });
    for (let i = 0; i < 60; i++) {
      clock.t += 50;
      realm.tick();
    }
    expect(t.game.map.id).toBe('perseia');
    expect(ents(lichtung).some((e) => e.name === 'Wanderer')).toBe(false);
    const there = ents(t.game).find((e) => e.id === t.id)!;
    expect([there.x, there.y]).toEqual([exit.tx, exit.ty]);
    // HP bleiben (unterwegs erholt sie sich höchstens ein wenig)
    expect(there.hp).toBeGreaterThanOrEqual(20);
    expect(there.hp).toBeLessThan(25);
    const welcome = [...inbox].reverse().find((m) => m.t === 'welcome');
    expect(welcome && welcome.t === 'welcome' && welcome.mapId).toBe('perseia');
    // in der Stadt gibt es keine Gegner, aber die beiden Händler
    expect(ents(t.game).some((e) => e.kind === 'monster')).toBe(false);
    const tick = (n: number): void => {
      for (let i = 0; i < n; i++) {
        clock.t += 50;
        realm.tick();
      }
    };
    // im Torbogen herumgehen löst nichts aus
    t.game.handle(t.id, { t: 'move', x: exit.tx - 1, y: exit.ty + 1 });
    tick(40);
    expect(t.game.map.id).toBe('perseia');
    // in die Stadt hinein und wieder in den Torbogen: zurück vor die Stadt
    t.game.handle(t.id, { t: 'move', x: exit.tx, y: exit.ty - 3 });
    tick(80);
    expect(t.game.map.id).toBe('perseia');
    t.game.handle(t.id, { t: 'move', x: exit.tx, y: exit.ty });
    tick(80);
    expect(t.game.map.id).toBe('lichtung');
    const back = ents(t.game).find((e) => e.id === t.id)!;
    expect(back.y).toBe(1);
    realm.leave(t);
  });
});

describe('Läden in Perseia', () => {
  const setup = () => {
    const clock = { t: 1000 };
    const realm = new Realm(1907, () => clock.t, () => 0.5);
    const game = realm.games.get('perseia')!;
    const inbox: ServerMessage[] = [];
    const id = game.join({ send: (m) => inbox.push(m) }, { name: 'Kundin' });
    const all = [...(game as unknown as { entities: Map<number, Ent & { player?: { gambila: number; sp: number; inventory: { uid: number; itemId: string; count: number }[]; weaponAtk: number; derived: { maxSp: number } } }> }).entities.values()];
    const me = all.find((e) => e.id === id)!;
    return { game, clock, inbox, id, me, pd: me.player!, npcs: all.filter((e) => e.kind === 'npc') };
  };

  it('Brom und Selma stehen vor ihren Läden', () => {
    const { npcs } = setup();
    expect(npcs.map((n) => n.name).sort()).toEqual(['Brom', 'Selma']);
  });

  it('Tränke kaufen und trinken: Rot heilt HP, Blau gibt SP zurück', () => {
    const { game, id, me, pd, npcs } = setup();
    const selma = npcs.find((n) => n.name === 'Selma')!;
    const brom = npcs.find((n) => n.name === 'Brom')!;
    // zwischen beiden Händlern: es gilt der Laden, den man zuletzt geöffnet hat
    me.x = Math.round((selma.x + brom.x) / 2);
    me.y = selma.y - 1;
    game.handle(id, { t: 'talk', id: selma.id });
    game.tick();
    pd.gambila = 1000;
    game.handle(id, { t: 'buy', items: [{ itemId: 'roter_trank', count: 2 }, { itemId: 'blauer_trank', count: 1 }] });
    expect(pd.gambila).toBe(1000 - 2 * 50 - 400);
    const red = pd.inventory.find((i) => i.itemId === 'roter_trank')!;
    expect(red.count).toBe(2);
    me.hp = 5;
    game.handle(id, { t: 'useItem', uid: red.uid });
    expect(me.hp).toBe(Math.min(me.maxHp, 50));
    pd.sp = 0;
    game.handle(id, { t: 'useItem', uid: pd.inventory.find((i) => i.itemId === 'blauer_trank')!.uid });
    expect(pd.sp).toBe(Math.min(pd.derived.maxSp, 30));
    expect(pd.inventory.some((i) => i.itemId === 'blauer_trank')).toBe(false);
  });

  it('eine Waffe bei Brom kaufen und anlegen', () => {
    const { game, id, me, pd, npcs } = setup();
    const brom = npcs.find((n) => n.name === 'Brom')!;
    me.x = brom.x + 1;
    me.y = brom.y;
    pd.gambila = 700;
    game.handle(id, { t: 'buy', items: [{ itemId: 'streitkolben', count: 1 }] });
    expect(pd.gambila).toBe(80);
    const mace = pd.inventory.find((i) => i.itemId === 'streitkolben')!;
    game.handle(id, { t: 'equip', uid: mace.uid });
    expect(pd.weaponAtk).toBe(37);
    // Glibberschleim kauft Brom nicht an, Waffen schon
    expect(() => game.handle(id, { t: 'sell', items: [{ uid: mace.uid, count: 1 }] })).not.toThrow();
  });
});
