// Startet den Spielserver: WebSocket unter /ws, im Produktionsbetrieb auch die Client-Dateien.

import { createReadStream, existsSync, statSync } from 'node:fs';
import { createServer } from 'node:http';
import { extname, join, normalize, resolve, sep } from 'node:path';
import { WebSocket, WebSocketServer } from 'ws';
import { type ClientMessage, SERVER_PORT, type ServerMessage, TICK_MS } from '../../shared/src/index.js';
import { Game } from './game.js';

const port = Number(process.env.PORT ?? SERVER_PORT);
const publicDir = resolve(process.env.PUBLIC_DIR ?? 'dist/client');
const game = new Game(Number(process.env.SEED ?? 1907));

const TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
};

const server = createServer((req, res) => {
  const url = new URL(req.url ?? '/', 'http://x');
  if (url.pathname === '/health') {
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ ok: true, entities: game.entityCount }));
    return;
  }
  // Gebaute Client-Dateien (npm run build); im Entwicklungsmodus liefert Vite den Client.
  let path = decodeURIComponent(url.pathname);
  if (path.endsWith('/')) path += 'index.html';
  const file = normalize(join(publicDir, path));
  if (!file.startsWith(publicDir + sep) || !existsSync(file) || !statSync(file).isFile()) {
    res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' }).end('Nicht gefunden – im Entwicklungsmodus läuft der Client unter http://localhost:5173');
    return;
  }
  res.writeHead(200, { 'Content-Type': TYPES[extname(file)] ?? 'application/octet-stream' });
  createReadStream(file).pipe(res);
});

const wss = new WebSocketServer({ server, path: '/ws', maxPayload: 4096 });
wss.on('connection', (ws) => {
  // Die Figur betritt die Welt erst mit der ersten Nachricht `join` (Name und Aussehen).
  let id: number | null = null;
  const conn = {
    send: (msg: ServerMessage) => {
      if (ws.readyState === WebSocket.OPEN) ws.send(JSON.stringify(msg));
    },
  };
  ws.on('message', (data) => {
    try {
      const msg = JSON.parse(String(data)) as ClientMessage;
      if (id === null) {
        if (msg.t === 'join') id = game.join(conn, { name: msg.name, look: msg.look });
        return;
      }
      game.handle(id, msg);
    } catch {
      // Ungültige Nachricht ignorieren
    }
  });
  ws.on('close', () => {
    if (id !== null) game.leave(id);
  });
});

setInterval(() => game.tick(), TICK_MS);
server.listen(port, () => console.log(`Swift-Tuttle-Server läuft auf Port ${port}`));
