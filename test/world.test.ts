import { describe, expect, it } from 'vitest';
import { bearChild, canHaveChild, compatibility, decayBuildings } from '../server/sim/society.js';
import { sanitizeName } from '../server/sim/names.js';
import { World } from '../server/sim/world.js';
import { YEAR_TICKS } from '../server/sim/config.js';

/** Lässt die Welt laufen und beantwortet Gedanken sofort mit der Ersatzantwort. */
function run(world: World, ticks: number): void {
  for (let i = 0; i < ticks; i++) {
    world.step();
    for (const r of world.takeThoughtRequests()) world.submitThought({ requestId: r.id, ...r.fallback, source: 'fallback' });
  }
}

describe('World', () => {
  it('startet mit Siedlern, die nichts besitzen', () => {
    const w = World.create({ seed: 1 });
    expect(w.agents.size).toBe(8);
    for (const a of w.agents.values()) {
      expect(a.inventory).toEqual({ wood: 0, stone: 0, fish: 0, berries: 0 });
      expect(w.map.passable(a.x, a.y)).toBe(true);
    }
    expect(w.chronicle[0].kind).toBe('arrival');
  });

  it('ist mit gleichem Seed deterministisch', () => {
    const a = World.create({ seed: 11 });
    const b = World.create({ seed: 11 });
    run(a, 1500);
    run(b, 1500);
    expect(JSON.stringify(a.toSave())).toBe(JSON.stringify(b.toSave()));
  });

  it('entwickelt sich: Figuren sammeln und bauen', () => {
    const w = World.create({ seed: 42 });
    run(w, 3000);
    expect(w.buildings.size).toBeGreaterThan(0);
    expect(w.chronicle.some((e) => e.kind === 'building')).toBe(true);
  });

  it('läuft nach Speichern und Laden identisch weiter', () => {
    const a = World.create({ seed: 5 });
    run(a, 800);
    const save = JSON.parse(JSON.stringify(a.toSave()));
    const b = World.fromSave(save);
    run(a, 800);
    run(b, 800);
    expect(JSON.stringify(b.toSave())).toBe(JSON.stringify(a.toSave()));
  });

  it('schickt im ersten Delta nur Änderungen', () => {
    const w = World.create({ seed: 3 });
    const d = w.step();
    expect(d.type).toBe('delta');
    expect(d.clock.tick).toBe(1);
    // Figuren, die sich nicht verändert haben, fehlen im Delta.
    expect((d.agents ?? []).length).toBeLessThanOrEqual(w.agents.size);
    const d2 = w.step();
    for (const a of d2.agents ?? []) expect(w.agents.has(a.id)).toBe(true);
  });

  it('liefert Snapshot und Details für die Darstellung', () => {
    const w = World.create({ seed: 4 });
    const snap = w.snapshot(1000);
    expect(snap.width).toBe(128);
    expect(snap.agents).toHaveLength(8);
    const id = snap.agents[0].id;
    const d = w.detail(id)!;
    expect(d.name).toBe(snap.agents[0].name);
    expect(d.ageYears).toBeGreaterThanOrEqual(18);
    expect(w.detail(9999)).toBeNull();
  });

  it('lässt Paare Kinder bekommen, die einen Namen und Eltern haben', () => {
    const w = World.create({ seed: 8 });
    const [a, b] = [...w.agents.values()];
    a.partnerId = b.id;
    b.partnerId = a.id;
    const hut = w.addBuilding('hut', a.x, a.y, a.id);
    hut.progress = 1;
    a.homeId = hut.id;
    b.homeId = hut.id;
    expect(canHaveChild(w, a, b)).toBe(true);
    const child = bearChild(w, a, b);
    expect(child.parents).toEqual([a.id, b.id]);
    expect(child.generation).toBe(2);
    expect(w.isChild(child)).toBe(true);
    expect(canHaveChild(w, a, b)).toBe(false); // Abstand zwischen Geburten
    run(w, 2);
    expect(w.chronicle.some((e) => e.kind === 'birth' && e.text.includes(child.name))).toBe(true);
  });

  it('lässt Figuren an Altersschwäche sterben und schreibt es in die Chronik', () => {
    const w = World.create({ seed: 9 });
    const a = [...w.agents.values()][0];
    a.birthTick = w.tick - 90 * YEAR_TICKS;
    run(w, 241);
    expect(w.agents.has(a.id)).toBe(false);
    expect(w.chronicle.some((e) => e.kind === 'death' && e.text.includes(a.name))).toBe(true);
    expect(w.stats.deaths).toBe(1);
  });

  it('besiedelt eine leere Welt neu', () => {
    const w = World.create({ seed: 10 });
    for (const a of [...w.agents.values()]) w.removeAgent(a);
    run(w, 200);
    expect(w.agents.size).toBeGreaterThan(0);
  });
});

describe('compatibility', () => {
  it('ist für ähnliche Persönlichkeiten höher', () => {
    const w = World.create({ seed: 12 });
    const [a, b] = [...w.agents.values()];
    b.personality = { ...a.personality };
    const same = compatibility(a, b);
    b.personality = {
      curiosity: 1 - a.personality.curiosity,
      diligence: 1 - a.personality.diligence,
      sociability: 1 - a.personality.sociability,
      melancholy: 1 - a.personality.melancholy,
    };
    expect(same).toBeGreaterThan(compatibility(a, b));
  });
});

describe('sanitizeName', () => {
  it('bereinigt LLM-Ausgaben', () => {
    expect(sanitizeName('  "mira"  ')).toBe('Mira');
    expect(sanitizeName('Eichen-Tal!')).toBe('Eichen-Tal');
    expect(sanitizeName('die Sonne', 24, false)).toBe('die Sonne');
    expect(sanitizeName('')).toBeNull();
    expect(sanitizeName(42)).toBeNull();
    expect(sanitizeName('x'.repeat(40))).toBeNull();
  });
});

describe('Verfall', () => {
  it('lässt verlassene Hütten verfallen und gibt leere Siedlungen auf', () => {
    const w = World.create({ seed: 13 });
    const hut = w.addBuilding('hut', 10, 10, null);
    hut.progress = 1;
    const fire = w.addBuilding('campfire', 12, 10, null);
    fire.progress = 1;
    const s = w.addSettlement('Testdorf', 11, 10);
    hut.settlementId = s.id;
    fire.settlementId = s.id;
    // Direkt aufrufen statt laufen lassen – sonst ziehen womöglich Siedler ein.
    for (let day = 0; day < 40; day++) decayBuildings(w);
    expect(w.buildings.has(hut.id)).toBe(false);
    expect(w.buildings.has(fire.id)).toBe(false);
    expect(w.settlements.has(s.id)).toBe(false);
    expect(w.chronicle.some((e) => e.text.includes('Testdorf ist verlassen'))).toBe(true);
  });

  it('erhält bewohnte Hütten', () => {
    const w = World.create({ seed: 14 });
    const a = [...w.agents.values()][0];
    const hut = w.addBuilding('hut', a.x, a.y, a.id);
    hut.progress = 1;
    a.homeId = hut.id;
    run(w, 240 * 20);
    if (w.agents.has(a.id)) expect(w.buildings.has(hut.id)).toBe(true);
  });
});
