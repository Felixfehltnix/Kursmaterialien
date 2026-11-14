// Einstiegspunkt: Welt laden bzw. erzeugen, Tick-Schleife starten,
// statische Seite und WebSocket ausliefern, regelmäßig speichern.

import { createServer, type ServerResponse } from 'node:http';
import { loadConfig } from './config.js';
import { Hub } from './hub.js';
import { OpenAiCompatibleClient } from './llm/client.js';
import { ThoughtQueue } from './llm/queue.js';
import { Persistence } from './persistence.js';
import { serveStatic } from './static.js';
import { BELIEVER, wishViews } from './sim/faith.js';
import { World } from './sim/world.js';

const config = loadConfig();
const persistence = new Persistence(config.dataDir);

if (process.env.WORLD_RESET === '1') {
  persistence.reset();
  console.log('WORLD_RESET=1: gespeicherte Welt wurde verworfen.');
}

function loadOrCreate(): World {
  const saved = persistence.load();
  if (saved) {
    try {
      const w = World.fromSave(saved);
      console.log(`Welt geladen: Seed ${w.seed}, Tag ${w.day}, ${w.agents.size} Bewohner.`);
      return w;
    } catch (err) {
      console.error('Spielstand konnte nicht geladen werden, erzeuge neue Welt:', err);
    }
  }
  const w = World.create({ seed: config.seed });
  console.log(`Neue Welt mit Seed ${config.seed} erzeugt.`);
  return w;
}

const world = loadOrCreate();
// Ereignisse nur ins Server-Log (Zuschauer sehen keine Chronik)
if (process.env.LOG_EVENTS !== '0') world.onEvent = (line) => console.log(line);

// Gedanken-Worker: ohne LLM (LLM_MODE=off) wird sofort die Ersatzantwort verwendet.
const llmClient =
  config.llm.mode === 'off'
    ? null
    : new OpenAiCompatibleClient({
        url: config.llm.url,
        apiKey: config.llm.apiKey,
        model: config.llm.model,
        llamaCpp: config.llm.mode === 'llamacpp',
      });
const thoughts = new ThoughtQueue(llmClient, (r) => world.submitThought(r), {
  maxQueue: config.llm.maxQueue,
  timeoutMs: config.llm.timeoutMs,
  maxTokens: config.llm.maxTokens,
  log: (m) => console.log(m),
});
console.log(llmClient ? `LLM aktiv (${config.llm.mode}, ${config.llm.url}).` : 'LLM abgeschaltet – regelbasierte Gedanken.');
let lastTickMs = 0;
let lastSaveMs = 0;

function json(res: ServerResponse, status: number, body: unknown): void {
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
  res.end(JSON.stringify(body));
}

const server = createServer((req, res) => {
  const url = new URL(req.url ?? '/', 'http://x');
  if (url.pathname === '/health') {
    const mem = process.memoryUsage();
    json(res, 200, {
      ok: true,
      tick: world.tick,
      day: world.day,
      population: world.agents.size,
      inventions: world.inventions.size,
      buildings: world.buildings.size,
      clients: hub.clientCount,
      tickMs: Math.round(lastTickMs * 100) / 100,
      saveMs: Math.round(lastSaveMs),
      rssMb: Math.round(mem.rss / 1e6),
      heapMb: Math.round(mem.heapUsed / 1e6),
      llm: { mode: config.llm.mode, ...thoughts.getStats() },
    });
    return;
  }
  if (url.pathname === '/api/wishes') {
    const agents = [...world.agents.values()];
    const believers = agents.filter((a) => a.faith >= BELIEVER).length;
    const topics: Record<string, number> = {};
    for (const w of world.wishes) topics[w.topic] = (topics[w.topic] ?? 0) + w.count;
    json(res, 200, { day: world.day, population: agents.length, believers, topics, wishes: wishViews(world, 150) });
    return;
  }
  serveStatic(config.publicDir, req, res);
});

const hub = new Hub(server, () => world, config.tickMs, config.maxClients);

function tick(): void {
  const start = performance.now();
  const delta = world.step();
  for (const req of world.takeThoughtRequests()) thoughts.enqueue(req);
  hub.broadcast(delta);
  lastTickMs = performance.now() - start;
}

function save(): void {
  try {
    lastSaveMs = persistence.save(world);
  } catch (err) {
    console.error('Speichern fehlgeschlagen:', err);
  }
}

const tickTimer = setInterval(tick, config.tickMs);
const saveTimer = setInterval(save, config.saveIntervalMs);

server.listen(config.port, config.host, () => {
  console.log(`Welt-Simulation läuft auf http://${config.host}:${config.port} (Tick ${config.tickMs} ms)`);
});

let shuttingDown = false;
function shutdown(reason: string, code = 0): void {
  if (shuttingDown) return;
  shuttingDown = true;
  console.log(`${reason} – speichere und fahre herunter …`);
  clearInterval(tickTimer);
  clearInterval(saveTimer);
  thoughts.stop();
  save();
  persistence.close();
  hub.close();
  server.close(() => process.exit(code));
  setTimeout(() => process.exit(code), 3000).unref();
}

process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('uncaughtException', (err) => {
  console.error('Unerwarteter Fehler:', err);
  shutdown('Absturz', 1);
});
