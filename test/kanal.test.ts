import { describe, expect, it } from 'vitest';
import { CORES, FAMILY_OF, ITEMS, LORE, MONSTER_DEFS, generateMap, isWalkable } from '../shared/src/index.js';

const KANAL_MONSTERS = ['kanalratte', 'rattenlaeufer', 'pestratte', 'rattenkoenig', 'flederling', 'kreischer', 'saugflatterer', 'nachtschwinge', 'schlammwaelzer', 'rohrkugler'];

describe('Abwasserkanäle im Spiel', () => {
  it('der Kanaleingang im Moderbruch führt hinunter, und die Leiter wieder hinauf', () => {
    const mb = generateMap('moderbruch');
    const down = mb.exits.find((e) => e.to === 'kanal1');
    expect(down).toBeDefined();
    const k1 = generateMap('kanal1');
    expect(isWalkable(k1, down!.tx, down!.ty)).toBe(true);
    const up = k1.exits.find((e) => e.to === 'moderbruch')!;
    expect(isWalkable(mb, up.tx, up.ty)).toBe(true);
    // man kommt nicht direkt wieder auf dem Ausgang an
    expect(up.tx === down!.x0 && up.ty === down!.y0).toBe(false);
  });

  it('beide Ebenen haben Gegner, und jeder Spawn liegt auf begehbarem Boden', () => {
    for (const id of ['kanal1', 'kanal2']) {
      const m = generateMap(id);
      expect(m.monsters).toBe(true);
      expect(m.spawns?.length).toBeGreaterThan(0);
      for (const s of m.spawns!) {
        expect(MONSTER_DEFS[s.id], s.id).toBeDefined();
        const [x0, y0, x1, y1] = s.area!;
        let free = 0;
        for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) if (isWalkable(m, x, y)) free++;
        expect(free, `${id}: ${s.id}`).toBeGreaterThanOrEqual(s.count);
      }
    }
  });

  it('die beiden Bosse leben unten, einmal je Ebene', () => {
    const k2 = generateMap('kanal2');
    for (const b of ['rattenkoenig', 'nachtschwinge']) expect(k2.spawns!.filter((s) => s.id === b).map((s) => s.count)).toEqual([1]);
  });

  it('jeder Kanalgegner hat Familie, Kern und nur bekannte Beute mit Geschichte', () => {
    for (const id of KANAL_MONSTERS) {
      const d = MONSTER_DEFS[id];
      expect(FAMILY_OF[id], id).toBeDefined();
      for (const dr of d.drops) {
        expect(ITEMS[dr.itemId], `${id}: ${dr.itemId}`).toBeDefined();
        expect(LORE[dr.itemId], dr.itemId).toBeTruthy();
      }
      expect(d.drops.some((dr) => CORES[dr.itemId]), `${id} ohne Kern`).toBe(true);
    }
  });
});
