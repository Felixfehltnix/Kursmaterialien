// Lässt die Welt ohne Server schnell laufen und gibt interne Ereignisse und Statistik aus.
// Aufruf: npx tsx scripts/simulate.ts [ticks] [seed] [--quiet]
import { World } from '../server/sim/world.js';
import { describeInvention } from '../server/sim/inventions.js';
import { ACTION_EMOJI } from '../shared/types.js';

const ticks = Number(process.argv[2] ?? 20000);
const seed = Number(process.argv[3] ?? 42);
const quiet = process.argv.includes('--quiet');
const world = World.create({ seed });
if (!quiet) world.onEvent = (line) => console.log(line);
const start = performance.now();

for (let i = 0; i < ticks; i++) {
  world.step();
  // Gedanken sofort mit der Ersatzantwort beantworten (wie bei abgeschaltetem LLM).
  for (const req of world.takeThoughtRequests()) {
    world.submitThought({ requestId: req.id, ...req.fallback, source: 'fallback' });
  }
}

const ms = performance.now() - start;
console.log('\n--- Statistik ---');
console.log(
  `Tag ${world.day}: ${world.agents.size} Figuren, ${world.buildings.size} Bauwerke, ${world.settlements.size} Siedlungen, ` +
    `${world.inventions.size} Erfindungen, Geburten ${world.stats.births}, Tote ${world.stats.deaths} (davon im Kampf ${world.stats.killed})`,
);
const faiths = [...world.agents.values()].map((a) => a.faith);
console.log(`Glaube: ${faiths.filter((f) => f >= 0.3).length} von ${faiths.length} glauben, ${world.wishes.length} verschiedene Wünsche`);
console.log(`${ticks} Ticks in ${ms.toFixed(0)} ms (${((ms / ticks) * 1000).toFixed(0)} µs/Tick)`);
const actions: Record<string, number> = {};
for (const a of world.agents.values()) {
  const k = ACTION_EMOJI[a.task?.kind ?? 'idle'];
  actions[k] = (actions[k] ?? 0) + 1;
}
console.log('Tätigkeiten:', actions);
console.log('Bewährte Erfindungen:');
const counts = new Map<number, number>();
for (const a of world.agents.values()) for (const k of a.knows) counts.set(k, (counts.get(k) ?? 0) + 1);
for (const inv of world.inventions.values()) {
  if (inv.proven) console.log(`  ${inv.emoji} ${describeInvention(inv)} (Stärke ${inv.strength.toFixed(2)}, ${counts.get(inv.id) ?? 0} kennen es)`);
}
console.log('Siedlungen:', [...world.settlements.values()].map((s) => s.name).join(', ') || '–');
const sample = [...world.agents.values()].slice(0, 3);
for (const a of sample) {
  const words = Object.entries(a.lexicon)
    .map(([c, l]) => `${c}=${l.sort((x, y) => y.s - x.s)[0]?.w}`)
    .slice(0, 10)
    .join(' ');
  console.log(`${a.name} (${Math.floor(world.ageYears(a))} J.): ${words}`);
}
(globalThis as { gc?: () => void }).gc?.();
const mem = process.memoryUsage();
console.log(`Speicher: Heap ${Math.round(mem.heapUsed / 1e6)} MB, RSS ${Math.round(mem.rss / 1e6)} MB`);
console.log(`Spielstand: ${Math.round(JSON.stringify(world.toSave()).length / 1024)} KB`);
