import { describe, expect, it } from 'vitest';
import { ENDURE_HITS, SKILLS, type SelfState, type ServerMessage, isWalkable, learnCheck, provokeDef } from '../shared/src/index.js';
import { Game } from '../server/src/game.js';

interface Ent { id: number; x: number; y: number; hp: number; maxHp: number; dead: boolean; walk: unknown; kind: string; mon?: { def: { id: string; def: number; boss?: unknown; behaviour: string }; target: number | null; provoked?: { until: number; def: number } } }
type Inner = { entities: Map<number, Ent>; flinch(t: Ent, now: number): void };

function setup(spawns: { id: string; count: number }[], rand = (): number => 0.3) {
  const clock = { t: 1000 };
  const game = new Game(1907, () => clock.t, rand, 'lichtung', spawns);
  game.devTools = true;
  const inbox: ServerMessage[] = [];
  const id = game.join({ send: (m) => inbox.push(m) }, { name: 'Klinge' });
  const g = game as unknown as Inner;
  const me = g.entities.get(id)!;
  const self = (): SelfState => {
    const m = [...inbox].reverse().find((x) => x.t === 'self' || x.t === 'welcome')!;
    return m.t === 'self' ? m.self : m.t === 'welcome' ? m.self : (null as never);
  };
  game.handle(id, { t: 'dev', job: 'Schwertkämpfer', baseLevel: 40 });
  game.handle(id, { t: 'dev', jobLevel: 50, points: true });
  game.handle(id, { t: 'dev', points: true });
  const learn = (sk: string, n: number): void => {
    for (let i = 0; i < n; i++) game.handle(id, { t: 'learnSkill', skill: sk });
  };
  const run = (ms: number): void => {
    for (let i = 0; i < ms / 50; i++) {
      clock.t += 50;
      game.tick();
    }
  };
  me.hp = me.maxHp = 1_000_000;
  return { game, g, clock, inbox, id, me, self, learn, run };
}
/** Gegner direkt neben die Figur stellen (auf freie Felder) */
function beside(game: Game, me: Ent, ms: Ent[]): void {
  const spots: [number, number][] = [];
  for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, -1], [1, -1], [-1, 1]]) if (isWalkable(game.map, me.x + dx, me.y + dy)) spots.push([me.x + dx, me.y + dy]);
  ms.forEach((m, i) => ([m.x, m.y] = spots[i]));
}

describe('Fertigkeiten des Schwertkämpfers', () => {
  it('Baum: Voraussetzungen und Klasse werden geprüft', () => {
    expect(learnCheck('flammenstoss', { wuchtschlag: 4 }, 50, 5, 'Schwertkämpfer')).toMatch(/Wuchtschlag auf Stufe 5/);
    expect(learnCheck('flammenstoss', { wuchtschlag: 5 }, 50, 5, 'Schwertkämpfer')).toBe(true);
    expect(learnCheck('wuchtschlag', {}, 10, 5, 'Novice')).toMatch(/nur ein Schwertkämpfer/);
    expect(learnCheck('firstAid', {}, 1, 5, 'Schwertkämpfer')).toBe(true);
  });

  it('Schwertkunde erhöht den Angriff nur mit Dolch oder Schwert', () => {
    const { game, g, id, self, learn } = setup([]);
    const atkClub = self().derived.atk;
    learn('schwertkunde', 10);
    expect(self().skills.schwertkunde).toBe(10);
    expect(self().derived.atk).toBe(atkClub); // Knüppel: keine Wirkung
    const inner = g as unknown as { entities: Map<number, { player?: { inventory: { uid: number; itemId: string; count: number }[]; nextUid: number } }> };
    const p = inner.entities.get(id)!.player!;
    p.inventory.push({ uid: p.nextUid++, itemId: 'kurzschwert', count: 1 });
    game.handle(id, { t: 'equip', uid: p.nextUid - 1 });
    // auf Job-Level 50 kommen 8 % aus den Meilensteinen dazu, auch auf Waffe und Waffenkunde
    const raw = Math.floor(atkClub / 1.08) - 12 + 25 + 40;
    expect(self().derived.atk).toBe(raw + Math.ceil(raw * 0.08));
  });

  it('Wuchtschlag trifft mit Faktor und kostet SP', () => {
    const { game, g, id, me, self, learn, run, inbox } = setup([{ id: 'glibber', count: 1 }]);
    learn('wuchtschlag', 10);
    const mob = [...g.entities.values()].find((e) => e.mon)!;
    beside(game, me, [mob]);
    mob.hp = mob.maxHp = 100000;
    const sp0 = self().sp;
    game.handle(id, { t: 'skill', skill: 'wuchtschlag', target: mob.id });
    run(1500);
    const hit = inbox.find((m) => m.t === 'hit' && m.skill === 'wuchtschlag');
    expect(hit).toBeTruthy();
    expect(self().sp).toBeLessThanOrEqual(sp0 - 15 + 5);
  });

  it('Wuchtschlag passt zwischen zwei normale Schläge (nach einer halben Angriffspause)', () => {
    const { game, g, id, me, self, learn, run, inbox, clock } = setup([{ id: 'glibber', count: 1 }]);
    learn('wuchtschlag', 1);
    const mob = [...g.entities.values()].find((e) => e.mon)!;
    run(2000);
    beside(game, me, [mob]);
    mob.hp = mob.maxHp = 100000;
    const delay = self().derived.attackDelay;
    game.handle(id, { t: 'attack', target: mob.id });
    run(50);
    const firstAt = clock.t;
    expect(inbox.filter((m) => m.t === 'hit' && m.src === id).length).toBe(1);
    game.handle(id, { t: 'skill', skill: 'wuchtschlag', target: mob.id });
    const before = inbox.length;
    let skillAt = 0;
    for (let i = 0; i < 100 && !skillAt; i++) {
      run(50);
      if (inbox.slice(before).some((m) => m.t === 'hit' && m.skill === 'wuchtschlag')) skillAt = clock.t;
    }
    expect(skillAt - firstAt).toBeGreaterThanOrEqual(delay / 2 - 50);
    expect(skillAt - firstAt).toBeLessThan(delay);
  });

  it('Herausfordern: Gegner nimmt die Figur ins Visier und verteidigt sich schlechter; Bosse nicht', () => {
    const { game, g, id, me, learn, run, inbox } = setup([{ id: 'glibber', count: 1 }, { id: 'urglibber', count: 1 }], () => 0.01);
    learn('herausfordern', 10);
    const mob = [...g.entities.values()].find((e) => e.mon && !e.mon.def.boss)!;
    const boss = [...g.entities.values()].find((e) => e.mon?.def.boss)!;
    mob.x = me.x + 3;
    mob.y = me.y;
    (mob.mon as unknown as { home: [number, number] }).home = [mob.x, mob.y];
    mob.mon!.target = null;
    game.handle(id, { t: 'skill', skill: 'herausfordern', target: mob.id });
    run(2000);
    expect(mob.mon!.target).toBe(id);
    expect(mob.mon!.provoked!.def).toBe(provokeDef(10));
    game.handle(id, { t: 'skill', skill: 'herausfordern', target: boss.id });
    expect(inbox.some((m) => m.t === 'info' && /Bosse/.test(m.text))).toBe(true);
  });

  it('Flammenstoß trifft alle rundum und stößt sie zurück', () => {
    const { game, g, id, me, learn, run, inbox } = setup([{ id: 'glibber', count: 3 }]);
    learn('wuchtschlag', 5);
    learn('flammenstoss', 5);
    const mobs = [...g.entities.values()].filter((e) => e.mon);
    beside(game, me, mobs);
    for (const m of mobs) m.hp = m.maxHp = 100000;
    run(2000); // fertig auftauchen
    beside(game, me, mobs);
    game.handle(id, { t: 'skill', skill: 'flammenstoss', target: id });
    const hits = inbox.filter((m) => m.t === 'hit' && m.skill === 'flammenstoss');
    expect(hits.length).toBe(3);
    const hitIds = new Set(hits.filter((h) => h.t === 'hit' && !h.miss).map((h) => (h.t === 'hit' ? h.dst : 0)));
    for (const m of mobs) if (hitIds.has(m.id)) expect(Math.max(Math.abs(m.x - me.x), Math.abs(m.y - me.y))).toBeGreaterThan(1);
  });

  it('Standhaft: kein Anhalten für 7 Treffer, keine Verlangsamung; danach Pause', () => {
    const { game, g, id, me, self, learn, clock } = setup([]);
    learn('herausfordern', 5);
    learn('standhaft', 1);
    game.handle(id, { t: 'skill', skill: 'standhaft', target: id });
    expect(self().buffs?.[0]).toMatchObject({ id: 'standhaft', hits: ENDURE_HITS });
    for (let i = 0; i < ENDURE_HITS; i++) g.flinch(me, clock.t + i);
    expect(self().buffs).toEqual([]);
    game.handle(id, { t: 'skill', skill: 'standhaft', target: id });
    expect(self().buffs).toEqual([]); // noch in der Pause
    expect(SKILLS.standhaft.cooldown).toBe(10_000);
  });

  it('Klassenwechsel zurück zum Novice gibt die Punkte der Klasse zurück', () => {
    const { game, id, self, learn } = setup([]);
    learn('wuchtschlag', 3);
    const pts = self().skillPoints;
    game.handle(id, { t: 'dev', job: 'Novice' });
    expect(self().skills.wuchtschlag).toBeUndefined();
    expect(self().skillPoints).toBeGreaterThanOrEqual(pts + 3 - 49);
  });
});
