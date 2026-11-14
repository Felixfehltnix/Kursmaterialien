// Lässt die Welt ohne Server schnell laufen und gibt Chronik und Statistik aus.
// Aufruf: npx tsx scripts/simulate.ts [ticks] [seed]
import { World } from '../server/sim/world.js';
import { ACTION_LABELS } from '../shared/types.js';

const ticks = Number(process.argv[2] ?? 20000);
const seed = Number(process.argv[3] ?? 42);
const world = World.create({ seed });
const start = performance.now();
let chronicleSeen = 0;

for (let i = 0; i < ticks; i++) {
  world.step();
  // Gedanken sofort mit Ersatzantwort beantworten (wie bei abgeschaltetem LLM).
  for (const req of world.takeThoughtRequests()) {
    world.submitThought({ requestId: req.id, ...req.fallback, source: 'fallback' });
  }
  if (world.chronicle.length > 0) {
    const last = world.chronicle[world.chronicle.length - 1];
    if (last.id > chronicleSeen) {
      for (const e of world.chronicle.filter((c) => c.id > chronicleSeen)) console.log(`Tag ${e.day}: ${e.text}`);
      chronicleSeen = last.id;
    }
  }
}

const ms = performance.now() - start;
console.log('\n--- Statistik ---');
console.log(world.stats, `Tag ${world.day}`);
console.log(`${ticks} Ticks in ${ms.toFixed(0)} ms (${((ms / ticks) * 1000).toFixed(0)} µs/Tick)`);
const actions: Record<string, number> = {};
for (const a of world.agents.values()) {
  const k = ACTION_LABELS[a.task?.kind ?? 'idle'];
  actions[k] = (actions[k] ?? 0) + 1;
}
console.log(actions);
for (const a of [...world.agents.values()].slice(0, 5)) {
  console.log(a.name, Math.floor(world.ageYears(a)), JSON.stringify(a.needs, (_k, v) => (typeof v === 'number' ? Math.round(v * 100) / 100 : v)), a.inventory);
}
(globalThis as { gc?: () => void }).gc?.();
const mem = process.memoryUsage();
console.log(`Speicher: Heap ${Math.round(mem.heapUsed / 1e6)} MB, RSS ${Math.round(mem.rss / 1e6)} MB`);
console.log(`Spielstand: ${Math.round(JSON.stringify(world.toSave()).length / 1024)} KB`);
