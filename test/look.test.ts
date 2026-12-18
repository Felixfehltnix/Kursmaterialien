import { describe, expect, it } from 'vitest';
import type { ServerMessage } from '../shared/src/index.js';
import { defaultLook, sanitizeLook, sanitizeName } from '../shared/src/look.js';
import { Game } from '../server/src/game.js';

describe('Aussehen und Namen', () => {
  it('übernimmt gültige Werte und ersetzt ungültige', () => {
    const look = sanitizeLook({ sex: 'f', build: 'strong', hair: 'twin', hue: 725, weapon: 'axe', shield: 'kite', top: 'hat', mid: 'quatsch', low: 'pipe' });
    expect(look).toEqual({ sex: 'f', build: 'strong', hair: 'twin', hue: 5, weapon: 'axe', shield: 'kite', top: 'hat', mid: 'none', low: 'pipe' });
    expect(sanitizeLook(null)).toEqual(defaultLook('m'));
    expect(sanitizeLook({ sex: 'f' }).hair).toBe('long');
  });

  it('Zweihandwaffen lassen keinen Schild zu', () => {
    expect(sanitizeLook({ weapon: 'greatsword', shield: 'buckler' }).shield).toBe('none');
    expect(sanitizeLook({ weapon: 'bow', shield: 'kite' }).shield).toBe('none');
    expect(sanitizeLook({ weapon: 'sword', shield: 'kite' }).shield).toBe('kite');
  });

  it('prüft Namen', () => {
    expect(sanitizeName('  Mira   von Moos ')).toBe('Mira von Moos');
    expect(sanitizeName('Jörg_2')).toBe('Jörg_2');
    expect(sanitizeName('A')).toBeNull();
    expect(sanitizeName('<script>')).toBeNull();
    expect(sanitizeName('x'.repeat(17))).toBeNull();
    expect(sanitizeName(42)).toBeNull();
  });
});

describe('Beitritt und Probeausrüstung', () => {
  it('Name und Aussehen kommen bei allen an, Ausrüstung lässt sich wechseln', () => {
    const game = new Game(1907, () => 1000, () => 0.5);
    const a: ServerMessage[] = [];
    const b: ServerMessage[] = [];
    const ida = game.join({ send: (m) => a.push(m) }, { name: 'Mira', look: { sex: 'f', hair: 'bun', hue: 200, weapon: 'dagger' } });
    game.join({ send: (m) => b.push(m) }, { name: 'Tom' });
    const welcome = b[0];
    expect(welcome.t).toBe('welcome');
    const mira = welcome.t === 'welcome' ? welcome.entities.find((e) => e.id === ida) : undefined;
    expect(mira?.name).toBe('Mira');
    expect(mira?.look).toMatchObject({ sex: 'f', hair: 'bun', hue: 200, weapon: 'dagger' });

    // Probeausrüstung: Waffe und Kopfschmuck ändern sich, Geschlecht und Frisur bleiben
    game.handle(ida, { t: 'look', look: { ...defaultLook('m'), hair: 'mane', weapon: 'bigclub', shield: 'kite', top: 'cap' } });
    const msg = b.find((m) => m.t === 'look');
    expect(msg?.t).toBe('look');
    if (msg?.t === 'look') {
      expect(msg.id).toBe(ida);
      expect(msg.look).toMatchObject({ sex: 'f', hair: 'bun', hue: 200, weapon: 'bigclub', shield: 'none', top: 'cap' });
    }
  });

  it('ungültiger Name wird ersetzt', () => {
    const game = new Game(1907, () => 1000, () => 0.5);
    const inbox: ServerMessage[] = [];
    const id = game.join({ send: (m) => inbox.push(m) }, { name: '<b>' });
    expect(game.getEntity(id)!.name).toMatch(/^Novice \d+$/);
  });
});
