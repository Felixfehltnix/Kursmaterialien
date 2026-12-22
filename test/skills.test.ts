import { describe, expect, it } from 'vitest';
import { type SelfState, type ServerMessage } from '../shared/src/index.js';
import { Game } from '../server/src/game.js';

describe('Skillpunkte', () => {
  const setup = () => {
    const clock = { t: 1000 };
    const game = new Game(1907, () => clock.t, () => 0.5);
    const inbox: ServerMessage[] = [];
    const id = game.join({ send: (m) => inbox.push(m) }, { name: 'Lehrling' });
    const me = (game as unknown as { entities: Map<number, { hp: number; maxHp: number; player: { jobLevel: number; skillPoints: number; sp: number; nextActionAt: number } }> }).entities.get(id)!;
    const self = (): SelfState => (([...inbox].reverse().find((m) => m.t === 'self' || m.t === 'welcome') as { self: SelfState }).self);
    return { game, clock, inbox, id, me, self };
  };

  it('Erste Hilfe ist am Anfang nicht gelernt und lässt sich nicht benutzen', () => {
    const { game, inbox, id, me, self } = setup();
    expect(self().skills).toEqual({});
    me.hp = 10;
    game.handle(id, { t: 'skill', skill: 'firstAid', target: id });
    expect(me.hp).toBe(10);
    expect(inbox.some((m) => m.t === 'info' && m.text.includes('noch nicht gelernt'))).toBe(true);
  });

  it('lernen erst ab Job-Level 3 und nur mit einem freien Punkt', () => {
    const { game, inbox, id, me, self } = setup();
    me.player.jobLevel = 2;
    me.player.skillPoints = 1;
    game.handle(id, { t: 'learnSkill', skill: 'firstAid' });
    expect(me.player.skillPoints).toBe(1);
    expect(inbox.some((m) => m.t === 'info' && m.text.includes('ab Job-Level 3'))).toBe(true);
    me.player.jobLevel = 3;
    game.handle(id, { t: 'learnSkill', skill: 'firstAid' });
    expect(me.player.skillPoints).toBe(0);
    expect(self().skills).toEqual({ firstAid: 1 });
    // voll gelernt: kein zweiter Punkt
    me.player.skillPoints = 1;
    game.handle(id, { t: 'learnSkill', skill: 'firstAid' });
    expect(me.player.skillPoints).toBe(1);
    // jetzt wirkt sie
    me.hp = 10;
    me.player.nextActionAt = 0;
    game.handle(id, { t: 'skill', skill: 'firstAid', target: id });
    expect(me.hp).toBeGreaterThan(10);
  });

  it('gelernte Fertigkeiten werden gespeichert und wieder geladen', () => {
    const { game, id, me } = setup();
    me.player.jobLevel = 4;
    me.player.skillPoints = 3;
    game.handle(id, { t: 'learnSkill', skill: 'firstAid' });
    const saved = game.progressOf(id)!;
    expect(saved.skills).toEqual({ firstAid: 1 });
    expect(saved.skillPoints).toBe(2);
    const id2 = game.join({ send: () => {} }, { name: 'Wieder', progress: { ...saved, skills: { firstAid: 9, unbekannt: 3 } } });
    expect(game.progressOf(id2)!.skills).toEqual({ firstAid: 1 });
  });
});
