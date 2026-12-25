import { describe, expect, it } from 'vitest';
import { Ground, INTERIOR_IDS, PERSEIA_EAST_GATE, ROOM_ARRIVAL, ROOM_DOOR, type ServerMessage, findPath, generateMap, generatePerseia, isWalkable } from '../shared/src/index.js';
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
    // beide Ladentüren sind vom Tor aus erreichbar
    const doors = m.exits.filter((x) => x.to !== 'lichtung' && x.to !== 'moderbruch' && x.to !== 'knorrhain');
    expect(doors.map((d) => d.to).sort()).toEqual(['kraeuterstube', 'laternenkirche', 'waffenladen']);
    for (const d of doors) expect(findPath(m, 27, 59, d.x0, d.y0)).not.toBeNull();
    expect(findPath(m, 27, 59, 28, 19)).not.toBeNull(); // Markt nördlich des Brunnens
    // der Bach ist nicht begehbar, die Brücke schon
    const bridge = m.structures.find((s) => s.kind === 'bridge' && s.x <= 27 && s.x + s.w > 27)!;
    expect(bridge).toBeDefined();
    expect(isWalkable(m, 27, bridge.y)).toBe(true);
    expect(m.ground[bridge.y * m.width + 21]).toBe(Ground.Water);
    expect(isWalkable(m, 21, bridge.y + 1)).toBe(false);
  });

  it('die Mauer ist der Kartenrand: Mauer und Türme sperren, Süd-, West- und Osttor sind offen', () => {
    const m = generatePerseia(1907);
    for (let x = 0; x < m.width; x++) {
      expect(isWalkable(m, x, 0)).toBe(false);
      if (x < 26 || x > 29) expect(isWalkable(m, x, m.height - 1)).toBe(false);
    }
    for (let y = 0; y < m.height; y++) {
      if (y < 26 || y > 29) expect(isWalkable(m, 0, y)).toBe(false);
      if (y < PERSEIA_EAST_GATE.y0 || y > PERSEIA_EAST_GATE.y1) expect(isWalkable(m, m.width - 1, y)).toBe(false);
    }
    // das Osttor führt in den Knorrhain
    const east = m.exits.find((x) => x.to === 'knorrhain')!;
    expect(east.x0).toBe(m.width - 1);
    expect([...Array(east.y1 - east.y0 + 1).keys()].some((k) => isWalkable(m, east.x0, east.y0 + k))).toBe(true);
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
  type Pd = { gambila: number; sp: number; inventory: { uid: number; itemId: string; count: number }[]; weaponAtk: number; derived: { maxSp: number } };
  const setup = (mapId: string) => {
    const clock = { t: 1000 };
    const realm = new Realm(1907, () => clock.t, () => 0.5);
    const game = realm.games.get(mapId)!;
    const inbox: ServerMessage[] = [];
    const id = game.join({ send: (m) => inbox.push(m) }, { name: 'Kundin' });
    const all = [...(game as unknown as { entities: Map<number, Ent & { player?: Pd }> }).entities.values()];
    const me = all.find((e) => e.id === id)!;
    const tick = (n: number): void => {
      for (let i = 0; i < n; i++) {
        clock.t += 50;
        game.tick();
      }
    };
    return { game, inbox, id, me, pd: me.player!, npcs: all.filter((e) => e.kind === 'npc'), tick };
  };

  it('Brom und Selma stehen in ihren Läden hinter der Theke, draußen steht niemand', () => {
    expect(setup('waffenladen').npcs.map((n) => n.name)).toEqual(['Brom']);
    expect(setup('kraeuterstube').npcs.map((n) => n.name)).toEqual(['Selma']);
    expect(setup('perseia').npcs).toEqual([]);
    // (nur die Läden; Gildenhalle und Kirche haben keine Theke)
    for (const id of INTERIOR_IDS.filter((i) => i !== 'gildenhalle' && i !== 'laternenkirche')) {
      const m = generateMap(id);
      const n = m.npcs[0];
      // die Theke steht zwischen Händler und Kundschaft
      expect(isWalkable(m, n.x, n.y + 1)).toBe(false);
      expect(isWalkable(m, ROOM_ARRIVAL.x, ROOM_ARRIVAL.y)).toBe(true);
    }
  }, 20_000); // baut dreimal die ganze Welt auf

  it('Laternenkirche: Portal, Altar, Luke und Krankenstube sind erreichbar, alle drei Figuren reden', () => {
    const city = generateMap('perseia'), m = generateMap('laternenkirche');
    const enter = city.exits.find((x) => x.to === 'laternenkirche')!, leave = m.exits[0];
    expect(isWalkable(m, enter.tx, enter.ty)).toBe(true);
    expect([leave.to, leave.tx, leave.ty]).toEqual(['perseia', enter.x0, enter.y0 + 1]);
    expect(isWalkable(city, leave.tx, leave.ty)).toBe(true);
    // vom Portal führt Pflaster bis zum Markt und zur Gasse am Westtor
    const paved = [Ground.Cobble, Ground.Plaza];
    for (const [x, y] of [[20, 17], [12, 26]]) {
      const path = findPath(city, leave.tx, leave.ty, x, y)!;
      expect(path).not.toBeNull();
      for (const [px, py] of path) expect(paved).toContain(city.ground[py * city.width + px]);
    }
    const s = setup('laternenkirche');
    expect(s.npcs.map((n) => n.name)).toEqual(['Mutter Isolde', 'Bruder Anselm', 'Fenja']);
    for (const n of s.npcs) {
      const near = [-1, 0, 1].flatMap((dx) => [-1, 0, 1].map((dy) => [n.x + dx, n.y + dy])).filter(([x, y]) => isWalkable(m, x, y));
      expect(near.some(([x, y]) => findPath(m, enter.tx, enter.ty, x, y))).toBe(true);
      s.inbox.length = 0;
      s.game.handle(s.id, { t: 'talk', id: n.id });
      s.tick(160);
      expect(s.inbox.find((x) => x.t === 'dialog')).toMatchObject({ name: n.name });
    }
  });

  it('Händler über die Theke hinweg ansprechen: die Figur läuft vor die Theke, der Laden geht auf', () => {
    const { game, inbox, id, npcs, tick } = setup('kraeuterstube');
    game.handle(id, { t: 'talk', id: npcs[0].id });
    tick(80);
    expect(inbox.find((m) => m.t === 'shop')).toEqual({ t: 'shop', shop: 'kraeuterstube', npc: npcs[0].id });
  });

  it('Tränke kaufen und trinken: Rot heilt HP, Blau gibt SP zurück', () => {
    const { game, id, me, pd, npcs, tick } = setup('kraeuterstube');
    game.handle(id, { t: 'talk', id: npcs[0].id });
    tick(80);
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
  });

  it('eine Waffe bei Brom kaufen und anlegen', () => {
    const { game, id, pd, npcs, tick } = setup('waffenladen');
    game.handle(id, { t: 'talk', id: npcs[0].id });
    tick(80);
    pd.gambila = 700;
    game.handle(id, { t: 'buy', items: [{ itemId: 'kurzschwert', count: 1 }] });
    expect(pd.gambila).toBe(600);
    game.handle(id, { t: 'equip', uid: pd.inventory.find((i) => i.itemId === 'kurzschwert')!.uid });
    expect(pd.weaponAtk).toBe(25);
  });

  it('durch die Ladentür hinein und wieder hinaus', () => {
    const clock = { t: 1000 };
    const realm = new Realm(1907, () => clock.t, () => 0.5);
    const t = realm.join({ send: () => {} }, { name: 'Gast' });
    const tick = (n: number): void => {
      for (let i = 0; i < n; i++) {
        clock.t += 50;
        realm.tick();
      }
    };
    // nach Perseia, vor die Tür des Waffenladens
    const city = realm.games.get('perseia')!;
    const door = city.map.exits.find((x) => x.to === 'waffenladen')!;
    const out = generateMap('waffenladen').exits[0];
    realm.leave(t);
    const t2 = { game: city, id: city.join({ send: () => {} }, { name: 'Gast', at: { x: out.tx, y: out.ty, dir: out.dir } }) };
    (realm as unknown as { tickets: Set<typeof t2> }).tickets.add(t2);
    city.handle(t2.id, { t: 'move', x: door.x0, y: door.y0 });
    tick(40);
    expect(t2.game.map.id).toBe('waffenladen');
    const inside = ents(t2.game).find((e) => e.id === t2.id)!;
    expect([inside.x, inside.y]).toEqual([ROOM_ARRIVAL.x, ROOM_ARRIVAL.y]);
    // ein Schritt in den Laden, dann zur Tür: wieder draußen vor der Tür
    t2.game.handle(t2.id, { t: 'move', x: ROOM_ARRIVAL.x, y: ROOM_ARRIVAL.y - 1 });
    tick(20);
    t2.game.handle(t2.id, { t: 'move', x: ROOM_DOOR.x, y: ROOM_DOOR.y });
    tick(40);
    expect(t2.game.map.id).toBe('perseia');
    const back = ents(t2.game).find((e) => e.id === t2.id)!;
    expect([back.x, back.y]).toEqual([out.tx, out.ty]);
  });

  it('Westtor: hinaus in den Moderbruch und wieder zurück in den Torbogen', () => {
    const clock = { t: 1000 };
    const realm = new Realm(1907, () => clock.t, () => 0.5);
    const inbox: ServerMessage[] = [];
    const t = realm.join({ send: (msg) => inbox.push(msg) }, { name: 'Wanderer' });
    const run = (ms: number): void => {
      for (let i = 0; i < ms / 50; i++) {
        clock.t += 50;
        realm.tick();
      }
    };
    // in Perseia, mitten in der Westgasse
    const city = realm.games.get('perseia')!;
    realm.leave(t);
    const t2 = { game: city, id: city.join({ send: (msg) => inbox.push(msg) }, { name: 'Wanderer', at: { x: 4, y: 27, dir: 2 } }) };
    (realm as unknown as { tickets: Set<unknown> }).tickets.add(t2);
    city.handle(t2.id, { t: 'move', x: 0, y: 27 });
    run(3000);
    expect(t2.game.map.id).toBe('moderbruch');
    const me = ents(t2.game).find((e) => e.id === t2.id)!;
    expect(me.x).toBeGreaterThan(60);
    // zurück: auf den Ausgang am Ostrand
    const exit = t2.game.map.exits.find((x) => x.to === 'perseia')!;
    t2.game.handle(t2.id, { t: 'move', x: exit.x0, y: exit.y0 + 1 });
    run(3000);
    expect(t2.game.map.id).toBe('perseia');
    expect(ents(t2.game).find((e) => e.id === t2.id)!.x).toBeLessThanOrEqual(2);
  });
});

