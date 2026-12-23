// Einzelspieler-Modus: Der Spielserver läuft direkt im Browser, ohne Netzwerk.
// Gleiche Schnittstelle wie Net, damit der Rest des Clients nichts davon merkt.
// Gedacht zum Ausprobieren ohne eigenen Server (z. B. als statische Seite).

import type { ClientMessage, ServerMessage } from '../../shared/src/index.js';
import { TICK_MS } from '../../shared/src/index.js';
import { Realm, type Ticket } from '../../server/src/realm.js';

export class LocalNet {
  clockOffset = 0;
  private realm: Realm | null = null;
  private ticket: Ticket | null = null;

  constructor(
    private readonly onMessage: (msg: ServerMessage) => void,
    private readonly onStatus: (online: boolean) => void,
    private readonly onOpen: () => void = () => {},
  ) {}

  connect(): void {
    if (!this.realm) {
      this.realm = new Realm(1907);
      // Einzelspieler: Entwickler-Optionen immer erlaubt
      this.realm.devTools = true;
      // zum Ausprobieren: ?gegner=kullerkaefer:3,kugelkaefer:2 setzt zusätzliche Gegner auf die Lichtung
      const extra = new URLSearchParams(location.search).get('gegner');
      if (extra) this.realm.start.addSpawns(extra.split(',').map((p) => {
        const [id, n] = p.split(':');
        return { id, count: Math.min(20, Math.max(1, Number(n) || 1)) };
      }));
      setInterval(() => this.realm?.tick(), TICK_MS);
    }
    this.onStatus(true);
    this.onOpen();
    // Einzelspieler: nie eine Anmeldung
    queueMicrotask(() => this.onMessage({ t: 'hello', login: false }));
  }

  serverNow(): number {
    return Date.now();
  }

  send(msg: ClientMessage): void {
    const realm = this.realm;
    if (!realm) return;
    // Wie über das Netz: Antworten kommen erst nach der aktuellen Aufgabe an
    const deliver = (m: ServerMessage): void => {
      const copy = JSON.parse(JSON.stringify(m)) as ServerMessage;
      queueMicrotask(() => this.onMessage(copy));
    };
    if (this.ticket === null) {
      if (msg.t === 'join') this.ticket = realm.join({ send: deliver }, { name: msg.name, look: msg.look });
      return;
    }
    this.ticket.game.handle(this.ticket.id, JSON.parse(JSON.stringify(msg)) as ClientMessage);
  }
}
