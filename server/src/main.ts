// Startet den Spielserver: WebSocket unter /ws, im Produktionsbetrieb auch die Client-Dateien.

import { createReadStream, existsSync, statSync } from 'node:fs';
import { createServer } from 'node:http';
import { extname, join, normalize, resolve, sep } from 'node:path';
import { WebSocket, WebSocketServer } from 'ws';
import { type ClientMessage, SERVER_PORT, type ServerMessage, TICK_MS } from '../../shared/src/index.js';
import { AccountStore } from './accounts.js';
import { Realm } from './realm.js';
import { Sessions } from './session.js';

const port = Number(process.env.PORT ?? SERVER_PORT);
const publicDir = resolve(process.env.PUBLIC_DIR ?? 'dist/client');
const realm = new Realm(Number(process.env.SEED ?? 1907));
// Entwickler-Optionen (Klasse und Stufen per Klick) nur, wenn ausdrücklich erlaubt
realm.devTools = process.env.SWIFT_DEV === '1';
// Konten und Figuren liegen in der Datenbank DATA_DIR/swift-tuttle.db (SQLite). Anmeldepflicht nur
// mit SWIFT_LOGIN=1 – solange wir entwickeln, geht es ohne Anmeldung direkt ins Spiel.
const store = new AccountStore(join(resolve(process.env.DATA_DIR ?? 'data'), 'swift-tuttle.db'));
const sessions = new Sessions(realm, store, process.env.SWIFT_LOGIN === '1');
const AUTOSAVE_MS = 60_000;

const TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.mp3': 'audio/mpeg',
};

const server = createServer((req, res) => {
  const url = new URL(req.url ?? '/', 'http://x');
  if (url.pathname === '/health') {
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ ok: true, entities: realm.entityCount }));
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
  // Erst `hello` (Anmeldung nötig?), dann je nach Modus anmelden und Figur wählen oder direkt `join`.
  const session = sessions.open({
    send: (msg: ServerMessage) => {
      if (ws.readyState === WebSocket.OPEN) ws.send(JSON.stringify(msg));
    },
  });
  ws.on('message', (data) => {
    let msg: ClientMessage;
    try {
      msg = JSON.parse(String(data)) as ClientMessage;
    } catch {
      return; // Ungültige Nachricht ignorieren
    }
    session.handle(msg).catch((err: unknown) => console.error('Fehler in der Sitzung:', err));
  });
  ws.on('close', () => session.close());
});

setInterval(() => realm.tick(), TICK_MS);
setInterval(() => sessions.saveAll(), AUTOSAVE_MS);
// Beim Beenden alles sichern
for (const sig of ['SIGINT', 'SIGTERM'] as const) {
  process.on(sig, () => {
    sessions.saveAll();
    store.close();
    process.exit(0);
  });
}
server.listen(port, () => console.log(`Swift-Tuttle-Server läuft auf Port ${port}${sessions.requireLogin ? ' (mit Anmeldung)' : ' (ohne Anmeldung, Entwicklung)'}`));
