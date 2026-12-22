import { describe, expect, it } from 'vitest';
import { DIG_IN_MS, DIG_OUT_MS, ITEMS, MONSTER_DEFS, type MonsterForm, type ServerMessage, isWalkable } from '../shared/src/index.js';
import { Game } from '../server/src/game.js';

interface Mon {
  id: number; kind: string; x: number; y: number; hp: number; maxHp: number; dead: boolean; walk: unknown;
  mon?: { def: (typeof MONSTER_DEFS)[string]; target: number | null; nextMoveAt: number; form: MonsterForm; home: [number, number]; shotAt: number; rollAt: number; wallAt: number; activeAt: number };
  player?: { slowUntil?: number; bleedUntil?: number; target: number | null; nextActionAt: number };
}
type G = { entities: Map<number, Mon>; respawns: { defId: string; at: number }[] };

const BEETLES = ['kullerkaefer', 'mooswaelzer', 'dornwaelzer', 'alterwaelzer', 'kugelkaefer', 'panzerkugler', 'steinkugler', 'kugelkoenig'];

function setup(spawns: { id: string; count: number }[]): { game: Game; g: G; clock: { t: number }; inbox: ServerMessage[]; id: number; me: Mon } {
  const clock = { t: 1000 };
  let s = 7;
  const game = new Game(1907, () => clock.t, () => (s = (s * 16807) % 2147483647) / 2147483647, 'lichtung', spawns);
  const inbox: ServerMessage[] = [];
  const id = game.join({ send: (m) => inbox.push(m) }, { name: 'Test' });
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
const first = (g: G, id: string): Mon => [...g.entities.values()].find((e) => e.mon?.def.id === id && !e.dead)!;
/** Gegner auf eine freie Stelle setzen und die Figur in Entfernung `d` in gerader Linie daneben. */
function place(game: Game, me: Mon, m: Mon, d: number): void {
  const free = (x: number, y: number): boolean => {
    // die Linie samt Reihe darüber und darunter (Platz für Mauern, Ausweichen)
    for (let k = -1; k <= d + 1; k++) for (let r = -1; r <= 1; r++) if (!isWalkable(game.map, x + k, y + r)) return false;
    return true;
  };
  if (!free(m.x, m.y)) {
    let best: [number, number] | null = null, bd = Infinity;
    for (let y = 2; y < game.map.height - 2; y++) {
      for (let x = 2; x < game.map.width - d - 2; x++) {
        const dd = Math.abs(x - m.x) + Math.abs(y - m.y);
        if (dd < bd && free(x, y)) {
          bd = dd;
          best = [x, y];
        }
      }
    }
    if (!best) throw new Error('kein Platz');
    m.x = best[0];
    m.y = best[1];
    m.mon!.home = [m.x, m.y];
  }
  m.walk = null;
  me.x = m.x + d;
  me.y = m.y;
}
/** Angriff der Figur auf einen Gegner, bis `cond` gilt oder die Zeit um ist. */
function hitUntil(game: Game, clock: { t: number }, id: number, m: Mon, cond: () => boolean, ms = 20_000): void {
  for (let t = 0; t < ms && !cond(); t += 50) {
    game.handle(id, { t: 'attack', target: m.id });
    clock.t += 50;
    game.tick();
  }
}

describe('Käfer', () => {
  it('alle acht Arten haben Werte; Level wie besprochen; Bosse mit zweiter Gestalt', () => {
    for (const id of BEETLES) expect(MONSTER_DEFS[id]).toBeDefined();
    expect(MONSTER_DEFS.kullerkaefer.level).toBe(4);
    expect(MONSTER_DEFS.kugelkaefer.level).toBe(5);
    expect(MONSTER_DEFS.alterwaelzer.phase?.into).toBe('alterwaelzer_wild');
    expect(MONSTER_DEFS.alterwaelzer_wild.respawnAs).toBe('alterwaelzer');
  });

  it('leben auf keiner Karte, solange sie dort nicht eingetragen sind', () => {
    const { g } = setup(undefined as unknown as { id: string; count: number }[]);
    for (const id of BEETLES) expect(first(g, id)).toBeUndefined();
  });

  it('graben sich in Ruhe ein, wandern als Erdhügel und tauchen wieder auf; unter der Erde trifft nichts', () => {
    const { game, g, clock, inbox, id, me } = setup([{ id: 'kugelkaefer', count: 1 }]);
    const k = first(g, 'kugelkaefer');
    k.mon!.def = { ...k.mon!.def, burrow: { tunnelPerMin: 100_000 } };
    run(game, clock, 2500);
    expect(k.mon!.form.burrow).toBe('in');
    const at = [k.x, k.y];
    // eingegraben: Schläge gehen ins Leere
    place(game, me, k, 1);
    game.handle(id, { t: 'attack', target: k.id });
    run(game, clock, 100);
    const hit = inbox.filter((m) => m.t === 'hit' && m.dst === k.id);
    expect(hit.length).toBeGreaterThan(0);
    expect(hit.every((m) => m.t === 'hit' && m.miss)).toBe(true);
    game.handle(id, { t: 'stop' } as never);
    me.player!.target = null;
    run(game, clock, DIG_IN_MS + 100);
    expect(k.mon!.form.burrow).toBe('under');
    run(game, clock, 9000);
    expect(['out', undefined]).toContain(k.mon!.form.burrow);
    run(game, clock, DIG_OUT_MS + 100);
    expect(k.mon!.form.burrow).toBeUndefined();
    expect([k.x, k.y]).not.toEqual(at);
    expect(inbox.some((m) => m.t === 'form' && m.id === k.id && m.form.burrow === 'under')).toBe(true);
  });

  it('Kullerkäfer wehrt sich und rollt dabei sein Moosbällchen auf den Angreifer', () => {
    const { game, g, clock, inbox, id, me } = setup([{ id: 'kullerkaefer', count: 1 }]);
    const k = first(g, 'kullerkaefer');
    k.mon!.def = { ...k.mon!.def, burrow: undefined };
    run(game, clock, 2000);
    place(game, me, k, 3);
    me.player!.target = null;
    k.mon!.target = id;
    k.mon!.shotAt = clock.t;
    run(game, clock, 50);
    expect(inbox.some((m) => m.t === 'ballshot' && m.id === k.id)).toBe(true);
    run(game, clock, 1000);
    expect(inbox.some((m) => m.t === 'hit' && m.src === k.id && m.skill === 'ballenstoss')).toBe(true);
    // er flieht nicht, sondern bleibt beim Angreifer und schlägt zurück
    run(game, clock, 4000);
    expect(k.mon!.target).toBe(id);
    expect(k.mon!.form.ball).toBeUndefined();
  });

  it('greift man einen Käfer an, kommen alle Käfer im Umkreis von 8 Feldern zu Hilfe – auch andere Arten', () => {
    const { game, g, clock, id, me } = setup([{ id: 'kullerkaefer', count: 3 }, { id: 'kugelkaefer', count: 3 }]);
    run(game, clock, 2500);
    const all = [...g.entities.values()].filter((e) => e.mon);
    const k = all[0];
    place(game, me, k, 1);
    // die anderen: vier in der Nähe (bis 8 Felder), einer weiter weg (12 Felder)
    const others = all.filter((o) => o !== k);
    others.forEach((o, i) => {
      o.walk = null;
      o.mon!.nextMoveAt = Infinity;
      o.x = k.x - (i === others.length - 1 ? 12 : [2, 4, 6, 8][i]);
      o.y = k.y;
      o.mon!.home = [o.x, o.y];
      o.mon!.def = { ...o.mon!.def, burrow: undefined };
    });
    k.mon!.def = { ...k.mon!.def, burrow: undefined };
    game.handle(id, { t: 'attack', target: k.id });
    run(game, clock, 150);
    others.forEach((o, i) => expect(o.mon!.target, `${o.mon!.def.id} #${i}`).toBe(i === others.length - 1 ? null : id));
  });

  it('Kugelkäfer rollt sich bei wenig HP ein: kaum Schaden, dann rollt er weg', () => {
    const { game, g, clock, inbox, id, me } = setup([{ id: 'kugelkaefer', count: 1 }]);
    const k = first(g, 'kugelkaefer');
    k.mon!.def = { ...k.mon!.def, burrow: undefined };
    run(game, clock, 2000);
    k.walk = null;
    place(game, me, k, 1);
    k.hp = Math.round(k.maxHp * 0.36);
    hitUntil(game, clock, id, k, () => !!k.mon!.form.curl);
    expect(k.mon!.form.curl).toBe(true);
    const before = inbox.length;
    hitUntil(game, clock, id, k, () => false, 1500);
    const dmg = inbox.slice(before).filter((m) => m.t === 'hit' && m.dst === k.id && !m.miss).map((m) => (m.t === 'hit' ? m.damage : 0));
    expect(dmg.length).toBeGreaterThan(0);
    expect(Math.max(...dmg)).toBeLessThan(10);
    me.player!.target = null;
    run(game, clock, 3000);
    expect(inbox.some((m) => m.t === 'form' && m.id === k.id && m.form.roll)).toBe(true);
  });

  it('Mooswälzer stößt seinen Ballen auf eine Figur in Reichweite: Schaden und kurz langsamer', () => {
    const { game, g, clock, inbox, id, me } = setup([{ id: 'mooswaelzer', count: 1 }]);
    const w = first(g, 'mooswaelzer');
    w.mon!.def = { ...w.mon!.def, burrow: undefined };
    run(game, clock, 2000);
    w.walk = null;
    place(game, me, w, 4);
    me.player!.target = null;
    w.mon!.target = id;
    w.mon!.shotAt = clock.t;
    run(game, clock, 50);
    expect(inbox.some((m) => m.t === 'ballshot' && m.id === w.id)).toBe(true);
    expect(w.mon!.form.ballAway).toBe(true);
    run(game, clock, 1200);
    const hits = inbox.filter((m) => m.t === 'hit' && m.src === w.id && m.skill === 'ballenstoss');
    expect(hits.length).toBe(1);
    if (hits[0].t === 'hit' && !hits[0].miss) expect(me.player!.slowUntil).toBeGreaterThan(clock.t);
    run(game, clock, 1000);
    expect(w.mon!.form.ballAway).toBeUndefined();
  });

  it('Dornwälzer: Treffer mit dem Klettenballen lassen bluten', () => {
    const { game, g, clock, inbox, id, me } = setup([{ id: 'dornwaelzer', count: 1 }]);
    const w = first(g, 'dornwaelzer');
    w.mon!.def = { ...w.mon!.def, burrow: undefined, hit: 10_000 };
    run(game, clock, 2000);
    w.walk = null;
    place(game, me, w, 3);
    me.player!.target = null;
    w.mon!.target = id;
    w.mon!.shotAt = clock.t;
    run(game, clock, 800);
    expect(me.player!.bleedUntil).toBeGreaterThan(clock.t);
    run(game, clock, 3000);
    expect(inbox.filter((m) => m.t === 'hit' && m.dst === id && m.skill === 'bluten').length).toBeGreaterThanOrEqual(2);
  });

  it('Panzerkugler rollt eingerollt auf eine Figur zu und stößt sie', () => {
    const { game, g, clock, inbox, id, me } = setup([{ id: 'panzerkugler', count: 1 }]);
    const k = first(g, 'panzerkugler');
    k.mon!.def = { ...k.mon!.def, burrow: undefined, hit: 10_000 };
    run(game, clock, 2000);
    k.walk = null;
    place(game, me, k, 4);
    me.player!.target = null;
    k.mon!.target = id;
    k.mon!.rollAt = clock.t;
    run(game, clock, 50);
    expect(k.mon!.form.curl && k.mon!.form.roll).toBe(true);
    run(game, clock, 2000);
    expect(inbox.some((m) => m.t === 'hit' && m.src === k.id && m.skill === 'rollangriff')).toBe(true);
    run(game, clock, 1500);
    expect(k.mon!.form.curl).toBeUndefined();
  });

  it('Der Alte Wälzer: Ballen zerplatzt bei halber HP, Kullerkäfer krabbeln heraus', () => {
    const { game, g, clock, inbox, id, me } = setup([{ id: 'alterwaelzer', count: 1 }]);
    const b = first(g, 'alterwaelzer');
    run(game, clock, 2000);
    b.walk = null;
    place(game, me, b, 1);
    b.hp = Math.round(b.maxHp * 0.5) + 5;
    hitUntil(game, clock, id, b, () => inbox.some((m) => m.t === 'transform' && m.id === b.id));
    expect(inbox.some((m) => m.t === 'transform' && m.id === b.id && m.kind === 'burst')).toBe(true);
    run(game, clock, 2000);
    const wild = first(g, 'alterwaelzer_wild');
    expect(wild).toBeDefined();
    expect(wild.hp).toBeLessThanOrEqual(wild.maxHp * 0.5 + 5);
    expect([...g.entities.values()].filter((e) => e.mon?.def.id === 'kullerkaefer').length).toBeGreaterThanOrEqual(3);
  });

  it('Der Kugelkönig ruft eine Mauer aus eingerollten Kugelkäfern', () => {
    const { game, g, clock, id, me } = setup([{ id: 'kugelkoenig', count: 1 }]);
    const b = first(g, 'kugelkoenig');
    b.mon!.def = { ...b.mon!.def, rollCharge: undefined, boss: undefined };
    run(game, clock, 2000);
    b.walk = null;
    place(game, me, b, 5);
    me.player!.target = null;
    b.mon!.target = id;
    b.mon!.wallAt = clock.t;
    run(game, clock, 100);
    const wall = [...g.entities.values()].filter((e) => e.mon?.def.id === 'kugelkaefer');
    expect(wall.length).toBeGreaterThanOrEqual(2);
    expect(wall.every((e) => e.mon!.form.curl)).toBe(true);
  });

  it('jedes Teil aus den Droptabellen der Käfer gibt es im Katalog (außer den Kernen)', () => {
    for (const id of [...BEETLES, 'alterwaelzer_wild']) {
      for (const d of MONSTER_DEFS[id].drops) if (!d.itemId.endsWith('kern')) expect(ITEMS[d.itemId], `${id}: ${d.itemId}`).toBeDefined();
    }
  });

  it('Schalen-Ausrüstung: Schild, Kopfteil und Brustpanzer zählen zur Verteidigung und zeigen sich an der Figur', () => {
    const { game, id, g } = setup([]);
    const me = g.entities.get(id)! as unknown as { look: { shield: string; top: string }; player: { inventory: { uid: number; itemId: string; count: number }[]; armorDef: number } };
    me.player.inventory.push({ uid: 901, itemId: 'chitinschild', count: 1 }, { uid: 902, itemId: 'asselhelm', count: 1 }, { uid: 903, itemId: 'koenigspanzer', count: 1 });
    for (const uid of [901, 902, 903]) game.handle(id, { t: 'equip', uid });
    expect(me.player.armorDef).toBe(4 + 4 + 10);
    expect(me.look.shield).toBe('chitin');
    expect(me.look.top).toBe('asselhelm');
  });
});
