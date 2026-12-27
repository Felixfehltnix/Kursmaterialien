// Jede Gegnerart lebt irgendwo, jede Karte steht auf der Weltkarte, und die Adler stürzen herab.
import { describe, expect, it } from 'vitest';
import { ATLAS, DUNGEONS, FAMILY_OF, ITEMS, MAP_IDS, MONSTER_DEFS, type ServerMessage, atlasPlace, dungeonOf, generateMap, isBoss, isWalkable, levelRange } from '../shared/src/index.js';
import { Game } from '../server/src/game.js';

const maps = new Map(MAP_IDS.map((id) => [id, generateMap(id)]));

describe('Tierwelt', () => {
  it('jede Gegnerart lebt auf einer Karte oder entsteht aus einer, die dort lebt', () => {
    const alive = new Set([...maps.values()].flatMap((m) => (m.monsters ? (m.spawns ?? []).map((s) => s.id) : [])));
    for (let grew = true; grew; ) {
      grew = false;
      for (const id of [...alive]) {
        const d = MONSTER_DEFS[id];
        for (const next of [d.metamorph?.into, d.hatch?.into, d.phase?.into]) if (next && !alive.has(next)) grew = !!alive.add(next);
      }
    }
    for (const id of Object.keys(MONSTER_DEFS)) expect(alive.has(id), `${id} lebt nirgends`).toBe(true);
  });

  it('jedes Gebiet hat genug begehbaren Platz', () => {
    for (const [id, m] of maps) for (const s of m.spawns ?? []) {
      expect(MONSTER_DEFS[s.id], s.id).toBeDefined();
      if (!s.area) continue;
      const [x0, y0, x1, y1] = s.area;
      let free = 0;
      for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) if (isWalkable(m, x, y)) free++;
      expect(free, `${id}: ${s.id}`).toBeGreaterThan(10 * s.count);
    }
  });

  it('Käferwald und Pilzwelt hängen am Moderbruch, hin und zurück', () => {
    const mb = maps.get('moderbruch')!;
    for (const id of ['kaeferwald', 'pilzwelt']) {
      expect(mb.exits.some((e) => e.to === id)).toBe(true);
      expect(maps.get(id)!.exits.map((e) => e.to).filter((e) => e !== 'irrlichtmoor')).toEqual(['moderbruch']);
    }
  });

  it('Adler: Familie und bekannte Beute', () => {
    for (const id of ['jungadler', 'felsadler', 'seeadler', 'sturmkoenig']) {
      expect(FAMILY_OF[id]).toBe('adler');
      for (const d of MONSTER_DEFS[id].drops) expect(ITEMS[d.itemId], d.itemId).toBeDefined();
    }
  });
});

describe('Weltkarte (Atlas)', () => {
  it('kennt jede Karte und verteilt sie ohne Überschneidung', () => {
    for (const id of MAP_IDS) expect(atlasPlace(id), id).toBeDefined();
    for (const p of ATLAS) expect(MAP_IDS).toContain(p.id);
    expect(new Set(ATLAS.map((p) => `${p.x},${p.y}`)).size).toBe(ATLAS.length);
  });

  it('Dungeons stehen nicht im Raster, sondern hängen an der Karte mit dem Eingang', () => {
    for (const d of DUNGEONS) {
      for (const f of d.floors) {
        expect(MAP_IDS).toContain(f.id);
        expect(ATLAS.some((p) => p.id === f.id), f.id).toBe(false);
        expect(dungeonOf(f.id)).toBe(d);
        expect(atlasPlace(f.id)?.id).toBe(d.entrance);
      }
      // der Eingang führt wirklich hinein, jede Ebene in die nächste
      // (Almas Weg beginnt an der Luke in der Kirche und lässt jederzeit dorthin zurück)
      if (d.id === 'almasweg') {
        for (const f of d.floors) expect(maps.get(f.id)!.exits.some((e) => e.to === 'laternenkirche'), f.id).toBe(true);
        continue;
      }
      const chain = [d.entrance, ...d.floors.map((f) => f.id)];
      for (let i = 1; i < chain.length; i++) expect(maps.get(chain[i])!.exits.some((e) => e.to === chain[i - 1]), chain[i]).toBe(true);
    }
  });

  it('Level-Spanne ohne Bosse', () => {
    expect(isBoss('kugelkoenig')).toBe(true);
    expect(isBoss('mooswaelzer')).toBe(false);
    expect(levelRange(maps.get('pilzwelt')!)).toEqual([4, 15]);
    expect(levelRange(maps.get('perseia')!)).toBeNull();
  });
});

describe('Sturzflug', () => {
  it('ein Felsadler schießt aus der Entfernung heran und schlägt hart zu', () => {
    const clock = { t: 1000 };
    let s = 11;
    const inbox: ServerMessage[] = [];
    const game = new Game(1907, () => clock.t, () => (s = (s * 16807) % 2147483647) / 2147483647, 'adlerstieg', [{ id: 'felsadler', count: 1 }]);
    const id = game.join({ send: (m: ServerMessage) => inbox.push(m) }, { name: 'Kletterer' });
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const g = game as any;
    const me = g.entities.get(id), adler = [...g.entities.values()].find((e) => e.mon);
    const m = game.map;
    // eine freie Strecke von sechs Feldern suchen
    let spot: [number, number] | null = null;
    for (let y = 30; y < 60 && !spot; y++) for (let x = 25; x < 50 && !spot; x++) if ([0, 1, 2, 3, 4, 5, 6].every((k) => isWalkable(m, x + k, y))) spot = [x, y];
    [me.x, me.y] = spot!;
    [adler.x, adler.y] = [spot![0] + 6, spot![1]];
    me.maxHp = me.hp = 99_999;
    adler.mon.home = [adler.x, adler.y];
    adler.mon.target = id;
    adler.mon.activeAt = 0;
    adler.mon.swoopAt = 1;
    game.tick();
    expect(adler.mon.speed).toBeLessThan(200);
    for (let k = 0; k < 60; k++) {
      clock.t += 50;
      game.tick();
    }
    expect(inbox.some((x) => x.t === 'attack' && x.id === adler.id && x.skill === 'sturzflug')).toBe(true);
    // danach fliegt er wieder normal schnell
    expect(adler.mon.speed).toBeUndefined();
  });
});
