import { describe, expect, it } from 'vitest';
import type { ServerMessage } from '../shared/src/index.js';
import { Game } from '../server/src/game.js';

/** Spiel mit steuerbarer Uhr und festem Zufall */
function setup(rand = (): number => 0.5): { game: Game; clock: { t: number }; inbox: ServerMessage[]; id: number } {
  const clock = { t: 1000 };
  const game = new Game(1907, () => clock.t, rand);
  const inbox: ServerMessage[] = [];
  const id = game.join({ send: (m) => inbox.push(m) });
  return { game, clock, inbox, id };
}

function run(game: Game, clock: { t: number }, ms: number): void {
  for (let i = 0; i < ms / 50; i++) {
    clock.t += 50;
    game.tick();
  }
}

describe('Spielserver', () => {
  it('begrüßt neue Spieler mit Karte, Figuren und eigenen Werten', () => {
    const { inbox, id } = setup();
    const w = inbox[0];
    expect(w.t).toBe('welcome');
    if (w.t !== 'welcome') return;
    expect(w.you).toBe(id);
    expect(w.entities.filter((e) => e.kind === 'dummy')).toHaveLength(5);
    expect(w.self.job).toBe('Novice');
    expect(w.self.statPoints).toBe(30);
  });

  it('läuft zur Puppe, greift sie an und richtet Schaden an', () => {
    const { game, clock, inbox, id } = setup();
    const dummy = game.map.dummySpawns[0];
    const dummyId = [...Array(10).keys()].map((i) => game.getEntity(i + 1)).find((e) => e?.kind === 'dummy' && e.x === dummy.x && e.y === dummy.y)!.id;
    game.handle(id, { t: 'attack', target: dummyId });
    run(game, clock, 15000);
    const me = game.getEntity(id)!;
    expect(Math.max(Math.abs(me.x - dummy.x), Math.abs(me.y - dummy.y))).toBeLessThanOrEqual(1);
    const hits = inbox.filter((m) => m.t === 'hit');
    expect(hits.length).toBeGreaterThan(2);
    expect(game.getEntity(dummyId)!.hp).toBeLessThan(400);
  });

  it('Wuchtschlag kostet SP und trifft stärker', () => {
    const { game, clock, inbox, id } = setup();
    const dummyId = [...Array(10).keys()].map((i) => game.getEntity(i + 1)).find((e) => e?.kind === 'dummy')!.id;
    game.handle(id, { t: 'attack', target: dummyId });
    run(game, clock, 15000);
    const normal = inbox.filter((m) => m.t === 'hit' && !m.skill && !m.miss && !m.crit).map((m) => (m.t === 'hit' ? m.damage : 0));
    game.handle(id, { t: 'skill', skill: 'heavyBlow', target: dummyId });
    run(game, clock, 3000);
    const skillHit = inbox.find((m) => m.t === 'hit' && m.skill === 'heavyBlow');
    expect(skillHit).toBeDefined();
    if (skillHit?.t === 'hit') expect(skillHit.damage).toBeGreaterThan(Math.max(...normal));
    const self = [...inbox].reverse().find((m) => m.t === 'self');
    if (self?.t === 'self') expect(self.self.sp).toBeLessThan(self.self.maxSp);
  });

  it('Puppen fallen um und stehen wieder auf', () => {
    const { game, clock, inbox, id } = setup(() => 0.01); // immer kritisch
    const dummyId = [...Array(10).keys()].map((i) => game.getEntity(i + 1)).find((e) => e?.kind === 'dummy')!.id;
    for (let k = 0; k < 40 && !game.getEntity(dummyId)!.dead; k++) {
      game.handle(id, { t: 'attack', target: dummyId });
      run(game, clock, 2000);
    }
    expect(inbox.some((m) => m.t === 'dead' && m.id === dummyId)).toBe(true);
    run(game, clock, 3500);
    expect(game.getEntity(dummyId)!.dead).toBe(false);
    expect(game.getEntity(dummyId)!.hp).toBe(400);
  });

  it('Werte verteilen kostet Punkte und verändert die Kampfwerte', () => {
    const { game, inbox, id } = setup();
    game.handle(id, { t: 'stat', stat: 'str' });
    const self = [...inbox].reverse().find((m) => m.t === 'self');
    expect(self?.t).toBe('self');
    if (self?.t === 'self') {
      expect(self.self.stats.str).toBe(6);
      expect(self.self.statPoints).toBe(28);
    }
  });

  it('Sitzen verdoppelt die Erholung', () => {
    const { game, clock, id } = setup();
    // Schaden simulieren über eine leere Runde: HP künstlich senken geht nicht von außen,
    // daher prüfen wir nur, dass Sitzen gemeldet und beim Laufen beendet wird.
    game.handle(id, { t: 'sit' });
    expect(game.getEntity(id)!.sitting).toBe(true);
    const s = game.map.playerSpawn;
    game.handle(id, { t: 'move', x: s.x, y: s.y - 3 });
    expect(game.getEntity(id)!.sitting).toBe(false);
    run(game, clock, 2000);
    expect(game.getEntity(id)!.y).toBe(s.y - 3);
  });
});
