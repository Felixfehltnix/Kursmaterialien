import { describe, expect, it } from 'vitest';
import { YEAR_TICKS } from '../server/sim/config.js';
import { applyIdea, randomIdea, registerIdea } from '../server/sim/inventions.js';
import { bearChild, canHaveChild, compatibility, decayBuildings, intentOptions } from '../server/sim/society.js';
import { World } from '../server/sim/world.js';

/** Lässt die Welt laufen und beantwortet Gedanken sofort mit der Ersatzantwort. */
function run(world: World, ticks: number): void {
  for (let i = 0; i < ticks; i++) {
    world.step();
    for (const r of world.takeThoughtRequests()) world.submitThought({ requestId: r.id, ...r.fallback, source: 'fallback' });
  }
}

describe('World', () => {
  it('startet mit nur zwei Figuren ohne Besitz, ohne Wissen und ohne Wörter', () => {
    const w = World.create({ seed: 1 });
    expect(w.agents.size).toBe(2);
    for (const a of w.agents.values()) {
      expect(Object.values(a.inventory).every((v) => v === 0)).toBe(true);
      expect(a.knows).toEqual([]);
      expect(a.lexicon).toEqual({});
      expect(w.map.passable(a.x, a.y)).toBe(true);
    }
    expect(w.inventions.size).toBe(0);
    expect(w.buildings.size).toBe(0);
  });

  it('fragt für jede neue Figur ihre Eigenschaften beim Gedanken-Worker an', () => {
    const w = World.create({ seed: 2 });
    const reqs = w.takeThoughtRequests();
    expect(reqs.filter((r) => r.kind === 'traits')).toHaveLength(2);
  });

  it('ist mit gleichem Seed deterministisch', () => {
    const a = World.create({ seed: 11 });
    const b = World.create({ seed: 11 });
    run(a, 1500);
    run(b, 1500);
    expect(JSON.stringify(a.toSave())).toBe(JSON.stringify(b.toSave()));
  });

  it('entwickelt sich von selbst: Ideen, Erfindungen und Bauwerke entstehen', () => {
    const w = World.create({ seed: 42 });
    run(w, 6000);
    expect(w.inventions.size).toBeGreaterThan(0);
    expect([...w.inventions.values()].some((i) => i.proven)).toBe(true);
    expect(w.buildings.size).toBeGreaterThan(0);
  });

  it('entwickelt eine Sprache: Figuren teilen Wörter', () => {
    const w = World.create({ seed: 42 });
    run(w, 6000);
    const lexicons = [...w.agents.values()].map((a) => a.lexicon);
    expect(lexicons.some((l) => Object.keys(l).length > 3)).toBe(true);
  });

  it('läuft nach Speichern und Laden identisch weiter', () => {
    const a = World.create({ seed: 5 });
    run(a, 1200);
    const b = World.fromSave(JSON.parse(JSON.stringify(a.toSave())));
    run(a, 800);
    run(b, 800);
    expect(JSON.stringify(b.toSave())).toBe(JSON.stringify(a.toSave()));
  });

  it('schickt in Deltas nur Änderungen und keine Chronik', () => {
    const w = World.create({ seed: 3 });
    const d = w.step();
    expect(d.type).toBe('delta');
    expect(d.clock.tick).toBe(1);
    expect('chronicle' in d).toBe(false);
  });

  it('liefert Snapshot und Details für die Darstellung', () => {
    const w = World.create({ seed: 4 });
    const snap = w.snapshot(1000);
    expect(snap.width).toBe(128);
    expect(snap.agents).toHaveLength(2);
    const d = w.detail(snap.agents[0].id)!;
    expect(d.name).toBe(snap.agents[0].name);
    expect(d.ageYears).toBeGreaterThanOrEqual(18);
    expect(w.detail(9999)).toBeNull();
  });
});

describe('Erfindungen', () => {
  it('eine Idee wird registriert und von der Physik bewertet', () => {
    const w = World.create({ seed: 30 });
    const a = [...w.agents.values()][0];
    applyIdea(w, a, { emoji: '⛺', kind: 'structure', purpose: 'shelter', materials: { wood: 6, stone: 2 } }, '💡⛺');
    const inv = w.inventions.get(a.project!)!;
    expect(inv.strength).toBeGreaterThan(0);
    expect(a.knows).toContain(inv.id);
    // Gleichartige Idee -> dieselbe Erfindung
    const again = registerIdea(w, a, { emoji: '🏠', kind: 'structure', purpose: 'shelter', materials: { wood: 9, stone: 1 } });
    expect(again.id).toBe(inv.id);
  });

  it('unsinnige Ideen funktionieren nicht (Stärke 0)', () => {
    const w = World.create({ seed: 31 });
    const a = [...w.agents.values()][0];
    const inv = registerIdea(w, a, { emoji: '🫐', kind: 'structure', purpose: 'shelter', materials: { berries: 12 } });
    expect(inv.strength).toBe(0);
  });

  it('Zufallsideen sind gültig geformt', () => {
    const w = World.create({ seed: 32 });
    const a = [...w.agents.values()][0];
    for (let i = 0; i < 50; i++) {
      const idea = randomIdea(w, a);
      expect(Object.keys(idea.materials).length).toBeGreaterThan(0);
      expect(idea.emoji.length).toBeGreaterThan(0);
    }
  });

  it('bekannte Erfindungen erscheinen als Optionen für Absichten', () => {
    const w = World.create({ seed: 33 });
    const a = [...w.agents.values()][0];
    applyIdea(w, a, { emoji: '🔥', kind: 'structure', purpose: 'warmth', materials: { wood: 5 } }, '💡');
    expect(intentOptions(w, a).some((o) => o.label === '🔥 bauen')).toBe(true);
  });
});

describe('Lebenszyklus', () => {
  it('Paare bekommen Kinder mit gemischten Lauten und Wörtern', () => {
    const w = World.create({ seed: 8 });
    const [a, b] = [...w.agents.values()];
    a.partnerId = b.id;
    b.partnerId = a.id;
    a.lexicon.fish = [{ w: 'buta', s: 0.9 }];
    expect(canHaveChild(w, a, b)).toBe(true);
    const child = bearChild(w, a, b);
    expect(child.parents).toEqual([a.id, b.id]);
    expect(child.generation).toBe(2);
    expect(w.isChild(child)).toBe(true);
    expect(child.lexicon.fish?.[0].w).toBe('buta');
    expect(canHaveChild(w, a, b)).toBe(false);
  });

  it('LLM-Eigenschaften eines Kindes bleiben nahe an den Eltern', () => {
    const w = World.create({ seed: 9 });
    const [a, b] = [...w.agents.values()];
    a.personality = { curiosity: 0.2, diligence: 0.2, sociability: 0.2, melancholy: 0.2, temper: 0.2 };
    b.personality = { curiosity: 0.3, diligence: 0.3, sociability: 0.3, melancholy: 0.3, temper: 0.3 };
    w.takeThoughtRequests();
    const child = bearChild(w, a, b);
    const req = w.takeThoughtRequests().find((r) => r.kind === 'traits')!;
    w.submitThought({
      requestId: req.id,
      choice: null,
      thought: '👶',
      idea: null,
      traits: { curiosity: 1, diligence: 1, sociability: 1, melancholy: 1, temper: 1 },
      source: 'llm',
    });
    w.step();
    expect(child.personality.curiosity).toBeLessThanOrEqual(0.5 + 1e-9);
  });

  it('Figuren sterben an Altersschwäche', () => {
    const w = World.create({ seed: 10 });
    const a = [...w.agents.values()][0];
    a.birthTick = w.tick - 90 * YEAR_TICKS;
    run(w, 241);
    expect(w.agents.has(a.id)).toBe(false);
    expect(w.stats.deaths).toBe(1);
  });

  it('eine leere Welt wird neu besiedelt', () => {
    const w = World.create({ seed: 12 });
    for (const a of [...w.agents.values()]) w.removeAgent(a);
    run(w, 200);
    expect(w.agents.size).toBeGreaterThan(0);
  });

  it('ähnliche Persönlichkeiten passen besser zusammen', () => {
    const w = World.create({ seed: 13, settlers: 4 });
    const [a, b] = [...w.agents.values()];
    b.personality = { ...a.personality };
    const same = compatibility(a, b);
    b.personality = {
      curiosity: 1 - a.personality.curiosity,
      diligence: 1 - a.personality.diligence,
      sociability: 1 - a.personality.sociability,
      melancholy: 1 - a.personality.melancholy,
      temper: 1 - a.personality.temper,
    };
    expect(same).toBeGreaterThan(compatibility(a, b));
  });
});

describe('Verfall', () => {
  it('verlassene Bauwerke verfallen, leere Siedlungen werden aufgegeben', () => {
    const w = World.create({ seed: 14 });
    const a = [...w.agents.values()][0];
    const inv = registerIdea(w, a, { emoji: '🔥', kind: 'structure', purpose: 'warmth', materials: { wood: 5 } });
    const fire = w.addBuilding(inv.id, 10, 10, null);
    fire.progress = 1;
    const s = w.addSettlement('Testdorf', 10, 10);
    fire.settlementId = s.id;
    for (let day = 0; day < 40; day++) decayBuildings(w);
    expect(w.buildings.has(fire.id)).toBe(false);
    expect(w.settlements.has(s.id)).toBe(false);
  });
});
