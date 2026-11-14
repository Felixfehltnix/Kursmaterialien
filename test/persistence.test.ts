import { describe, expect, it } from 'vitest';
import { Persistence } from '../server/persistence.js';
import { World } from '../server/sim/world.js';

function run(world: World, ticks: number): void {
  for (let i = 0; i < ticks; i++) {
    world.step();
    for (const r of world.takeThoughtRequests()) world.submitThought({ requestId: r.id, ...r.fallback, source: 'fallback' });
  }
}

describe('Persistence', () => {
  it('liefert null, wenn noch nichts gespeichert wurde', () => {
    const p = new Persistence(':memory:');
    expect(p.load()).toBeNull();
    p.close();
  });

  it('speichert und lädt eine Welt verlustfrei', () => {
    const p = new Persistence(':memory:');
    const w = World.create({ seed: 21 });
    run(w, 1200);
    p.save(w);
    const loaded = World.fromSave(p.load()!);
    expect(loaded.tick).toBe(w.tick);
    expect(loaded.agents.size).toBe(w.agents.size);
    expect(JSON.stringify(loaded.toSave())).toBe(JSON.stringify(w.toSave()));
    p.close();
  });

  it('überschreibt den Zustand und archiviert die Chronik fortlaufend', () => {
    const p = new Persistence(':memory:');
    const w = World.create({ seed: 22 });
    p.save(w);
    run(w, 3000);
    w.addChronicle('misc', 'Testeintrag');
    p.save(w);
    p.save(w); // doppelt speichern legt keine Duplikate an
    expect(p.load()!.tick).toBe(w.tick);
    const archived = p.chronicleBefore(Number.MAX_SAFE_INTEGER, 200);
    expect(archived[0].text).toBe('Testeintrag');
    expect(new Set(archived.map((e) => e.id)).size).toBe(archived.length);
    expect(archived.length).toBe(w.chronicle.length);
    p.close();
  });

  it('kann zurückgesetzt werden', () => {
    const p = new Persistence(':memory:');
    p.save(World.create({ seed: 23 }));
    p.reset();
    expect(p.load()).toBeNull();
    p.close();
  });
});
