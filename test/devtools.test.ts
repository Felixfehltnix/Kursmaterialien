import { describe, expect, it } from 'vitest';
import { type SelfState, type ServerMessage } from '../shared/src/index.js';
import { Game } from '../server/src/game.js';

function setup(dev: boolean): { game: Game; inbox: ServerMessage[]; id: number; self: () => SelfState } {
  const game = new Game(1907, () => 1000, () => 0.5, 'lichtung', []);
  game.devTools = dev;
  const inbox: ServerMessage[] = [];
  const id = game.join({ send: (m) => inbox.push(m) }, { name: 'Testerin', look: { outfit: 'schwert' } });
  const self = (): SelfState => {
    for (let i = inbox.length - 1; i >= 0; i--) {
      const m = inbox[i];
      if (m.t === 'self') return m.self;
      if (m.t === 'welcome') return m.self;
    }
    throw new Error('kein Zustand');
  };
  return { game, inbox, id, self };
}

describe('Entwickler-Optionen', () => {
  it('sind ohne Freigabe wirkungslos, und das Gewand kommt nie vom Client', () => {
    const { game, id, self } = setup(false);
    expect(self().dev).toBeUndefined();
    expect(game.getEntity(id)!.look!.outfit ?? 'novice').toBe('novice');
    game.handle(id, { t: 'dev', job: 'Schwertkämpfer', baseLevel: 50 });
    expect(self().job).toBe('Novice');
    expect(self().baseLevel).toBe(1);
  });

  it('setzen Klasse, Stufen und Gewand', () => {
    const { game, id, self } = setup(true);
    expect(self().dev).toBe(true);
    const sp0 = self().statPoints;
    game.handle(id, { t: 'dev', baseLevel: 30 });
    expect(self().baseLevel).toBe(30);
    expect(self().statPoints).toBeGreaterThan(sp0 + 80);
    game.handle(id, { t: 'dev', baseLevel: 1 });
    expect(self().statPoints).toBe(sp0);

    game.handle(id, { t: 'dev', jobLevel: 99 });
    expect(self().jobLevel).toBe(10); // Novice endet bei 10
    expect(self().skillPoints).toBe(9);

    game.handle(id, { t: 'dev', job: 'Schwertkämpfer' });
    expect(self().job).toBe('Schwertkämpfer');
    expect(self().jobLevel).toBe(1);
    expect(game.getEntity(id)!.look!.outfit).toBe('schwert');
    game.handle(id, { t: 'dev', jobLevel: 50 });
    expect(self().jobLevel).toBe(50);
    expect(self().jobExpNext).toBe(0);

    // Spielstand merkt sich die Klasse
    expect(game.progressOf(id)!.job).toBe('Schwertkämpfer');
    game.handle(id, { t: 'dev', job: 'Novice' });
    expect(game.getEntity(id)!.look!.outfit ?? 'novice').toBe('novice');
  });
});
