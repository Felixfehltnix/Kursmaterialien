// Einstiegspunkt: Welt erzeugen bzw. laden, Tick-Schleife starten,
// statische Seite und WebSocket ausliefern.

import { createServer } from 'node:http';
import { loadConfig } from './config.js';
import { Hub } from './hub.js';
import { serveStatic } from './static.js';
import { World } from './sim/world.js';

const config = loadConfig();
const world = World.create({ seed: config.seed });
console.log(`Neue Welt mit Seed ${config.seed} erzeugt.`);

const server = createServer((req, res) => {
  if (req.url === '/health') {
    const mem = process.memoryUsage();
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(
      JSON.stringify({
        ok: true,
        tick: world.tick,
        day: world.day,
        population: world.agents.size,
        clients: hub.clientCount,
        rssMb: Math.round(mem.rss / 1e6),
        heapMb: Math.round(mem.heapUsed / 1e6),
      }),
    );
    return;
  }
  serveStatic(config.publicDir, req, res);
});

const hub = new Hub(server, () => world, config.tickMs, config.maxClients);

const loop = setInterval(() => {
  const delta = world.step();
  // Vorläufig: Gedanken sofort mit der regelbasierten Ersatzantwort beantworten.
  for (const req of world.takeThoughtRequests()) {
    world.submitThought({ requestId: req.id, ...req.fallback, source: 'fallback' });
  }
  hub.broadcast(delta);
}, config.tickMs);

server.listen(config.port, config.host, () => {
  console.log(`Welt-Simulation läuft auf http://${config.host}:${config.port} (Tick ${config.tickMs} ms)`);
});

function shutdown(signal: string): void {
  console.log(`${signal} empfangen, fahre herunter …`);
  clearInterval(loop);
  hub.close();
  server.close(() => process.exit(0));
  setTimeout(() => process.exit(0), 3000).unref();
}
process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));
