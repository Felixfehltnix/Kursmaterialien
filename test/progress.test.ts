import { describe, expect, it } from 'vitest';
import { type ServerMessage, WALK_MS_PER_CELL, baseExpToNext, jobExpToNext } from '../shared/src/index.js';
import { Game } from '../server/src/game.js';

function setup(): { game: Game; clock: { t: number }; inbox: ServerMessage[]; id: number } {
  const clock = { t: 1000 };
  const game = new Game(1907, () => clock.t, () => 0.5);
  const inbox: ServerMessage[] = [];
  const id = game.join({ send: (m) => inbox.push(m) }, { name: 'Test' });
  return { game, clock, inbox, id };
}
const run = (game: Game, clock: { t: number }, ms: number): void => {
  for (let i = 0; i < ms / 50; i++) {
    clock.t += 50;
    game.tick();
  }
};

describe('Laufen', () => {
  it('Richtungswechsel mitten im Schritt springt nicht zurück', () => {
    const { game, clock, inbox, id } = setup();
    const s = game.map.playerSpawn;
    game.handle(id, { t: 'move', x: s.x, y: s.y - 5 });
    run(game, clock, Math.round(WALK_MS_PER_CELL * 1.5)); // mitten im zweiten Schritt
    const first = inbox.filter((m) => m.t === 'walk').at(-1)!;
    game.handle(id, { t: 'move', x: s.x, y: s.y + 2 });
    const second = inbox.filter((m) => m.t === 'walk').at(-1)!;
    if (first.t !== 'walk' || second.t !== 'walk') throw new Error('kein Weg');
    const me = game.getEntity(id)!;
    // neuer Weg beginnt an der aktuellen Zelle, mit dem angefangenen Schritt und dessen Startzeit
    expect(second.walk.from).toEqual([me.x, me.y]);
    expect(second.walk.path[0]).toEqual(first.walk.path[1]);
    expect(second.walk.startedAt).toBeLessThan(clock.t);
    run(game, clock, 4000);
    expect([game.getEntity(id)!.x, game.getEntity(id)!.y]).toEqual([s.x, s.y + 2]);
  });
});

describe('Erste Hilfe', () => {
  it('heilt gegen SP und nur bei Verletzung', () => {
    const { game, inbox, id } = setup();
    const me = game.getEntity(id) as { hp: number; maxHp: number; player: { jobLevel: number; skillPoints: number } };
    // erst lernen (ab Job-Level 3, ein Skillpunkt)
    me.player.jobLevel = 3;
    me.player.skillPoints = 1;
    game.handle(id, { t: 'learnSkill', skill: 'firstAid' });
    game.handle(id, { t: 'skill', skill: 'firstAid', target: id });
    expect(inbox.some((m) => m.t === 'heal')).toBe(false);
    me.hp = 10;
    game.handle(id, { t: 'skill', skill: 'firstAid', target: id });
    const heal = inbox.find((m) => m.t === 'heal');
    expect(heal?.t).toBe('heal');
    if (heal?.t === 'heal') expect(heal.amount).toBe(5 + Math.floor(me.maxHp * 0.04));
    const self = [...inbox].reverse().find((m) => m.t === 'self');
    if (self?.t === 'self') expect(self.self.sp).toBe(self.self.maxSp - 3);
  });
});

describe('Erfahrung', () => {
  it('Stufenaufstieg gibt Statuspunkte und füllt HP, Novice endet bei Job 10', () => {
    const { game, inbox, id } = setup();
    const entity = game.getEntity(id)!;
    game.gainExp(entity as never, baseExpToNext(1) + 3, 10_000);
    const ups = inbox.filter((m) => m.t === 'levelup');
    expect(ups.some((m) => m.t === 'levelup' && m.kind === 'base' && m.level === 2)).toBe(true);
    const self = [...inbox].reverse().find((m) => m.t === 'self');
    expect(self?.t).toBe('self');
    if (self?.t === 'self') {
      expect(self.self.baseLevel).toBe(2);
      expect(self.self.baseExp).toBe(3);
      expect(self.self.statPoints).toBe(30 + 3);
      expect(self.self.jobLevel).toBe(10);
      expect(self.self.jobExpNext).toBe(0);
      expect(self.self.skillPoints).toBe(9);
      expect(self.self.hp).toBe(self.self.maxHp);
    }
    expect(jobExpToNext('Novice', 10)).toBe(0);
  });
});

describe('Umschauen', () => {
  it('erst der Kopf, dann der Körper', async () => {
    const { turnToward } = await import('../shared/src/index.js');
    expect(turnToward(0, 0, 1)).toEqual({ body: 0, head: 1 });
    expect(turnToward(0, 1, 1)).toEqual({ body: 1, head: 1 });
    // nach hinten: Kopf höchstens zwei Achtel, dann dreht der Körper
    expect(turnToward(0, 0, 4)).toEqual({ body: 0, head: 2 });
    expect(turnToward(0, 2, 4)).toEqual({ body: 4, head: 4 });
    expect(turnToward(0, 0, 7)).toEqual({ body: 0, head: 7 });
  });

  it('im Sitzen umschauen, ohne aufzustehen', () => {
    const { game, inbox, id } = setup();
    game.handle(id, { t: 'sit' });
    const body = game.getEntity(id)!.dir;
    const want = (body + 1) % 8;
    game.handle(id, { t: 'face', dir: want });
    let me = game.getEntity(id)!;
    expect(me.sitting).toBe(true);
    expect([me.dir, me.headDir]).toEqual([body, want]);
    game.handle(id, { t: 'face', dir: want });
    me = game.getEntity(id)!;
    expect([me.dir, me.headDir]).toEqual([want, want]);
    expect(inbox.filter((m) => m.t === 'face')).toHaveLength(2);
    game.handle(id, { t: 'face', dir: 9 });
    expect(inbox.filter((m) => m.t === 'face')).toHaveLength(2);
  });
});
