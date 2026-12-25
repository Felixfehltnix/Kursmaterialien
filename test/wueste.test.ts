// Wüste: Wege und Übergänge, Wölfe und Ameisen, Verbrennung und Säure, Königin mit Gefolge.
import { describe, expect, it } from 'vitest';
import { FAMILY_OF, ITEMS, MONSTER_DEFS, type ServerMessage, generateMap, isWalkable } from '../shared/src/index.js';
import { Game } from '../server/src/game.js';

const DESERT = ['glutsaum', 'duenenmeer', 'hoelle1', 'hoelle2', 'hoelle3'] as const;
const WOLVES = ['duenenschakal', 'wuestenwolf', 'glutwolf', 'fahlmaehne'];
const ANTS = ['sandameise', 'feuerameise', 'brutpflegerin', 'saeureameise', 'soldatenameise', 'schwarmameise', 'ameisenkoenigin'];

const reach = (m: ReturnType<typeof generateMap>, x: number, y: number): Set<number> => {
  const seen = new Set([y * m.width + x]), todo = [...seen];
  while (todo.length) {
    const i = todo.pop()!, cx = i % m.width, cy = Math.floor(i / m.width);
    for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const j = (cy + b) * m.width + cx + a;
      if (isWalkable(m, cx + a, cy + b) && !seen.has(j)) {
        seen.add(j);
        todo.push(j);
      }
    }
  }
  return seen;
};

describe('Wüste: Karten', () => {
  it('Lichtung → Glutsaum → Dünenmeer → Ameisenhölle, jeder Übergang führt auf ein freies Feld und zurück', () => {
    for (const [a, b] of [['lichtung', 'glutsaum'], ['glutsaum', 'duenenmeer'], ['duenenmeer', 'hoelle1'], ['hoelle1', 'hoelle2'], ['hoelle2', 'hoelle3']] as const) {
      for (const [from, to] of [[a, b], [b, a]] as const) {
        const e = generateMap(from).exits.find((x) => x.to === to);
        expect(e, `${from} → ${to}`).toBeDefined();
        const m = generateMap(to);
        expect(isWalkable(m, e!.tx, e!.ty), `${from} → ${to}`).toBe(true);
        // man landet nicht gleich wieder auf einem Übergang
        expect(m.exits.some((x) => e!.tx >= x.x0 && e!.tx <= x.x1 && e!.ty >= x.y0 && e!.ty <= x.y1)).toBe(false);
      }
    }
  });

  it('von der Ankunft aus sind alle Ausgänge und jedes Gebiet erreichbar', () => {
    for (const id of DESERT) {
      const m = generateMap(id), ok = reach(m, m.playerSpawn.x, m.playerSpawn.y);
      for (const e of m.exits) expect(ok.has(e.y0 * m.width + e.x0), `${id} → ${e.to}`).toBe(true);
      for (const s of m.spawns ?? []) if (s.area) {
        const [x0, y0, x1, y1] = s.area;
        let n = 0;
        for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) if (ok.has(y * m.width + x)) n++;
        expect(n, `${id}: ${s.id}`).toBeGreaterThan(10 * s.count);
      }
    }
  });

  it('alles ist Level 20 und mehr', () => {
    for (const id of DESERT) for (const s of generateMap(id).spawns ?? []) expect(MONSTER_DEFS[s.id].level, s.id).toBeGreaterThanOrEqual(20);
  });
});

describe('Wölfe und Ameisen', () => {
  it('gehören zu ihren Familien, rufen ihresgleichen und lassen nur bekannte Dinge fallen', () => {
    for (const [list, fam] of [[WOLVES, 'woelfe'], [ANTS, 'ameisen']] as const) for (const id of list) {
      expect(FAMILY_OF[id]).toBe(fam);
      expect(MONSTER_DEFS[id].assistGroup?.group).toBe(fam);
      for (const d of MONSTER_DEFS[id].drops) expect(ITEMS[d.itemId], d.itemId).toBeDefined();
    }
  });

  /** Kampf auf Abstand `gap`; gibt alle Nachrichten zurück */
  const fight = (mapId: string, mon: string, gap: number, seconds: number): { msgs: ServerMessage[]; monId: number; alive: Set<string> } => {
    const clock = { t: 1000 };
    let s = 11;
    const msgs: ServerMessage[] = [];
    const game = new Game(1907, () => clock.t, () => (s = (s * 16807) % 2147483647) / 2147483647, mapId, [{ id: mon, count: 1 }]);
    const id = game.join({ send: (m: ServerMessage) => msgs.push(m) }, { name: 'Wanderer' });
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const g = game as any, m = game.map;
    const me = g.entities.get(id), foe = [...g.entities.values()].find((e) => e.mon);
    let spot: [number, number] | null = null;
    for (let y = 8; y < m.height - 8 && !spot; y++) for (let x = 8; x < m.width - 12 && !spot; x++) if ([0, 1, 2, 3, 4, 5, 6].every((k) => isWalkable(m, x + k, y))) spot = [x, y];
    [me.x, me.y] = spot!;
    [foe.x, foe.y] = [spot![0] + gap, spot![1]];
    me.maxHp = me.hp = 9_999_999;
    Object.assign(foe.mon, { home: [foe.x, foe.y], target: id, activeAt: 0 });
    for (let k = 0; k < seconds * 20; k++) {
      clock.t += 50;
      game.tick();
    }
    return { msgs, monId: foe.id, alive: new Set([...g.entities.values()].filter((e) => e.mon).map((e) => e.mon.def.id)) };
  };

  it('Feuerameise verbrennt: Glut statt Gift', () => {
    const { msgs } = fight('glutsaum', 'feuerameise', 1, 40);
    expect(msgs.some((x) => x.t === 'effect' && x.kind === 'burn')).toBe(true);
    expect(msgs.some((x) => x.t === 'effect' && x.kind === 'poison')).toBe(false);
  });

  it('Säureameise spritzt aus der Entfernung', () => {
    const { msgs, monId } = fight('hoelle1', 'saeureameise', 5, 15);
    expect(msgs.some((x) => x.t === 'attack' && x.id === monId && x.skill === 'saeurewurf')).toBe(true);
  });

  it('Fahlmähne heult, die Königin verströmt Lockduft', () => {
    expect(fight('duenenmeer', 'fahlmaehne', 2, 30).msgs.some((x) => x.t === 'effect' && x.kind === 'howl')).toBe(true);
    expect(fight('hoelle3', 'ameisenkoenigin', 2, 30).msgs.some((x) => x.t === 'effect' && x.kind === 'scent')).toBe(true);
  });
});
