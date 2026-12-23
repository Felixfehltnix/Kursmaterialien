import { describe, expect, it } from 'vitest';
import { isWalkable } from '../shared/src/index.js';
import { Realm } from '../server/src/realm.js';

describe('Ort, HP und SP werden gespeichert', () => {
  it('nach dem Neustart steht die Figur wieder auf derselben Karte und demselben Feld', () => {
    const before = new Realm(1907);
    const t = before.join({ send: () => {} }, { name: 'Wanderer' });
    // auf eine andere Karte und ein freies Feld setzen
    const other = [...before.games.values()].find((g) => g.map.id !== 'lichtung')!;
    let spot: [number, number] | null = null;
    for (let y = 2; y < other.map.height - 2 && !spot; y++) for (let x = 2; x < other.map.width - 2 && !spot; x++) if (isWalkable(other.map, x, y) && (x + y) % 7 === 3) spot = [x, y];
    before.leave(t);
    const progress = { ...t.game.progressOf(t.id) };
    // Fortschritt wie beim Speichern, aber mit Ort auf der anderen Karte und angeschlagen
    const tt = before.join({ send: () => {} }, { name: 'Wanderer', progress: { ...(progress as never), place: { map: other.map.id, x: spot![0], y: spot![1], dir: 2 }, hp: 17, sp: 3 } });
    expect(tt.game.map.id).toBe(other.map.id);
    const saved = tt.game.progressOf(tt.id)!;
    expect(saved.place).toEqual({ map: other.map.id, x: spot![0], y: spot![1], dir: 2 });
    expect(saved.hp).toBe(17);
    expect(saved.sp).toBe(3);

    // neuer Server, gleicher Spielstand
    const after = new Realm(1907);
    const back = after.join({ send: () => {} }, { name: 'Wanderer', progress: saved });
    expect(back.game.map.id).toBe(other.map.id);
    expect(back.game.progressOf(back.id)!.place).toEqual(saved.place);
    expect(back.game.progressOf(back.id)!.hp).toBe(17);
  });

  it('unbekannte Karte oder unbegehbares Feld: Start auf der Lichtung', () => {
    const realm = new Realm(1907);
    const t = realm.join({ send: () => {} }, { name: 'Verirrt' });
    const base = t.game.progressOf(t.id)!;
    const a = realm.join({ send: () => {} }, { name: 'A', progress: { ...base, place: { map: 'gibtsnicht', x: 5, y: 5, dir: 0 } } });
    expect(a.game.map.id).toBe('lichtung');
    const b = realm.join({ send: () => {} }, { name: 'B', progress: { ...base, place: { map: 'lichtung', x: -3, y: 9999, dir: 0 } } });
    const p = b.game.progressOf(b.id)!.place!;
    expect([p.x, p.y]).toEqual([b.game.map.playerSpawn.x, b.game.map.playerSpawn.y]);
  });
});
