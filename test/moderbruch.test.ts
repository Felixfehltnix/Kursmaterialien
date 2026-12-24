import { describe, expect, it } from 'vitest';
import { Ground, HUTMAKER_SPOT, MODERBRUCH_ENTRY, type ServerMessage, findPath, generateModerbruch, isWalkable } from '../shared/src/index.js';
import { Game } from '../server/src/game.js';

describe('Moderbruch', () => {
  it('wird aus dem Seed immer gleich erzeugt', () => {
    const a = generateModerbruch(1907), b = generateModerbruch(1907);
    expect(Buffer.from(a.walkable)).toEqual(Buffer.from(b.walkable));
    expect(a.trees.length).toBe(b.trees.length);
  });

  it('vom Tor erreicht man Totholzlichtung, Pilzgrund, Weiher, Pilzkreis (über den Steg) – die drei Wege sind versperrt', () => {
    const m = generateModerbruch(1907);
    const { x, y } = MODERBRUCH_ENTRY;
    expect(isWalkable(m, x, y)).toBe(true);
    // dazu Kuno (Hutwerkstatt oben rechts) und der Moosaltar (oben links)
    for (const [tx, ty] of [[32, 30], [11, 30], [22, 52], [52, 56], [62, 11], [10, 13]]) {
      let ok = false;
      for (let d = 0; d <= 2 && !ok; d++) for (const [dx, dy] of [[0, 0], [d, 0], [-d, 0], [0, d], [0, -d]]) if (!ok && isWalkable(m, tx + dx, ty + dy) && findPath(m, x, y, tx + dx, ty + dy)) ok = true;
      expect(ok, `${tx},${ty}`).toBe(true);
    }
    // an den Kartenrändern im Westen, Norden und Süden kommt man nicht hinaus
    for (let i = 0; i < m.width; i++) {
      for (const [cx, cy] of [[i, 0], [0, i], [i, m.height - 1]]) if (isWalkable(m, cx, cy)) expect(findPath(m, x, y, cx, cy), `${cx},${cy}`).toBeNull();
    }
    expect(m.exits.map((e) => e.to)).toEqual(['kanal1', 'perseia']);
  });

  it('Gegner sind über die ganze Karte verteilt, halten sich aber am liebsten in ihrem Gelände auf', () => {
    let s = 3;
    const game = new Game(1907, () => 1000, () => (s = (s * 16807) % 2147483647) / 2147483647, 'moderbruch');
    const mons = [...(game as unknown as { entities: Map<number, { x: number; y: number; mon?: { def: { id: string } } }> }).entities.values()].filter((e) => e.mon);
    const of = (id: string) => mons.filter((e) => e.mon!.def.id === id);
    const counts: Record<string, number> = { glibber: 6, stachelraupe: 6, kullerkaefer: 7, kugelkaefer: 6, moosglibber: 4, sporling: 7, hutling: 5 };
    for (const [id, n] of Object.entries(counts)) {
      const list = of(id);
      expect(list, id).toHaveLength(n);
      // kein Klumpen: jede Art überspannt einen großen Teil der Karte
      const span = Math.max(Math.max(...list.map((e) => e.x)) - Math.min(...list.map((e) => e.x)), Math.max(...list.map((e) => e.y)) - Math.min(...list.map((e) => e.y)));
      expect(span, id).toBeGreaterThan(20);
    }
    // Käfer fühlen sich im Wald wohl: die meisten stehen auf Waldboden oder Moos
    const beetles = [...of('kullerkaefer'), ...of('kugelkaefer')];
    const inForest = beetles.filter((e) => [Ground.Forest, Ground.Moss].includes(game.map.ground[e.y * game.map.width + e.x] as 2 | 5)).length;
    expect(inForest).toBeGreaterThan(beetles.length / 2);
  });

  it('Gegner ziehen mit der Zeit über die Karte', () => {
    let s = 4;
    const clock = { t: 1000 };
    const game = new Game(1907, () => clock.t, () => (s = (s * 16807) % 2147483647) / 2147483647, 'moderbruch', [{ id: 'glibber', count: 6 }]);
    const mons = [...(game as unknown as { entities: Map<number, { x: number; y: number; mon?: unknown }> }).entities.values()].filter((e) => e.mon);
    const start = mons.map((e) => [e.x, e.y]);
    for (let i = 0; i < (5 * 60_000) / 50; i++) {
      clock.t += 50;
      game.tick();
    }
    const far = mons.filter((e, i) => Math.max(Math.abs(e.x - start[i][0]), Math.abs(e.y - start[i][1])) > 8).length;
    expect(far).toBeGreaterThanOrEqual(3);
  });

  it('Bosse erscheinen irgendwo auf der Karte, weit weg vom Startpunkt – jedes Mal woanders', () => {
    for (const boss of ['urglibber', 'kugelkoenig', 'myzelkoenig']) {
      const spots = new Set<string>();
      for (let seed = 1; seed <= 6; seed++) {
        let s = seed * 7919;
        const game = new Game(1907, () => 1000, () => (s = (s * 16807) % 2147483647) / 2147483647, 'lichtung', [{ id: boss, count: 1 }]);
        const b = [...(game as unknown as { entities: Map<number, { x: number; y: number; mon?: unknown }> }).entities.values()].find((e) => e.mon)!;
        const sp = game.map.playerSpawn;
        expect(Math.max(Math.abs(b.x - sp.x), Math.abs(b.y - sp.y)), boss).toBeGreaterThanOrEqual(15);
        spots.add(`${Math.round(b.x / 10)},${Math.round(b.y / 10)}`);
      }
      expect(spots.size, boss).toBeGreaterThanOrEqual(4);
    }
  });

  it('Weglaufen: ist die Figur über 12 Felder weg, hört der Gegner auf zu verfolgen', () => {
    let s = 4;
    const clock = { t: 1000 };
    const game = new Game(1907, () => clock.t, () => (s = (s * 16807) % 2147483647) / 2147483647, 'moderbruch', [{ id: 'kullerkaefer', count: 1 }]);
    const id = game.join({ send: () => {} }, { name: 'Flitzer' });
    const ents = (game as unknown as { entities: Map<number, { x: number; y: number; hp: number; maxHp: number; mon?: { target: number | null } }> }).entities;
    const me = ents.get(id)!;
    me.hp = me.maxHp = 1e6;
    const k = [...ents.values()].find((e) => e.mon)!;
    for (let i = 0; i < 60; i++) {
      clock.t += 50;
      game.tick();
    }
    k.mon!.target = id;
    me.x = k.x + 6;
    me.y = k.y;
    clock.t += 50;
    game.tick();
    expect(k.mon!.target).toBe(id);
    me.x = k.x + 14;
    clock.t += 50;
    game.tick();
    expect(k.mon!.target).toBeNull();
  });

  it('Hutmacher Kuno fertigt aus 30 Panzerschalen einen Schalenhelm', () => {
    const inbox: ServerMessage[] = [];
    const game = new Game(1907, () => 1000, () => 0.5, 'moderbruch', []);
    const id = game.join({ send: (m) => inbox.push(m) }, { name: 'Sammler', at: { x: HUTMAKER_SPOT.x, y: HUTMAKER_SPOT.y + 1, dir: 4 } });
    const p = (game as unknown as { entities: Map<number, { player: { inventory: { uid: number; itemId: string; count: number }[] } }> }).entities.get(id)!.player;
    const count = (itemId: string): number => p.inventory.filter((i) => i.itemId === itemId).reduce((a, i) => a + i.count, 0);
    // 29 reichen nicht
    p.inventory.push({ uid: 900, itemId: 'panzerschale', count: 29 });
    game.handle(id, { t: 'craft', index: 0 });
    expect(count('schalenhelm')).toBe(0);
    expect(count('panzerschale')).toBe(29);
    expect(inbox.some((m) => m.t === 'info' && m.text.includes('fehlen noch 1'))).toBe(true);
    // 35 (auf zwei Stapel verteilt): Helm, 5 Schalen bleiben
    p.inventory.push({ uid: 901, itemId: 'panzerschale', count: 6 });
    game.handle(id, { t: 'craft', index: 0 });
    expect(count('schalenhelm')).toBe(1);
    expect(count('panzerschale')).toBe(5);
    // weit weg von Kuno geht es nicht
    p.inventory.push({ uid: 902, itemId: 'panzerschale', count: 30 });
    const me = (game as unknown as { entities: Map<number, { x: number; y: number }> }).entities.get(id)!;
    me.x = 40;
    me.y = 30;
    game.handle(id, { t: 'craft', index: 0 });
    expect(count('schalenhelm')).toBe(1);
  });

  it('Apfelbäume auf Lichtung und Moderbruch: höchstens 5 Äpfel darunter, nach dem Aufheben fällt wieder einer', () => {
    for (const mapId of ['lichtung', 'moderbruch']) {
      const clock = { t: 1000 };
      let s = 9;
      const game = new Game(1907, () => clock.t, () => (s = (s * 16807) % 2147483647) / 2147483647, mapId, []);
      const trees = game.map.appleTrees ?? [];
      expect(trees.length, mapId).toBe(3);
      for (const t of trees) expect(isWalkable(game.map, t.x, t.y)).toBe(false);
      const ground = (): { id: number; itemId: string; spot: number | null }[] => [...(game as unknown as { ground: Map<number, { id: number; itemId: string; spot: number | null }> }).ground.values()];
      const under = (i: number): number => ground().filter((g) => g.spot === i).length;
      expect(under(0)).toBe(2);
      for (let k = 0; k < 20 * 60 * 10; k++) {
        clock.t += 50;
        game.tick();
      }
      for (let i = 0; i < trees.length; i++) expect(under(i), `${mapId} Baum ${i}`).toBe(5);
    }
  });
});

