// Einzelspieler-Modus: Der Spielserver läuft direkt im Browser, ohne Netzwerk.
// Gleiche Schnittstelle wie Net, damit der Rest des Clients nichts davon merkt.
// Gedacht zum Ausprobieren ohne eigenen Server (z. B. als statische Seite).

import type { ClientMessage, ServerMessage } from '../../shared/src/index.js';
import { TICK_MS } from '../../shared/src/index.js';
import { Game } from '../../server/src/game.js';

export class LocalNet {
  clockOffset = 0;
  private game: Game | null = null;
  private id: number | null = null;

  constructor(
    private readonly onMessage: (msg: ServerMessage) => void,
    private readonly onStatus: (online: boolean) => void,
    private readonly onOpen: () => void = () => {},
  ) {}

  connect(): void {
    if (!this.game) {
      this.game = new Game(1907);
      setInterval(() => this.game?.tick(), TICK_MS);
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
    const game = this.game;
    if (!game) return;
    // Wie über das Netz: Antworten kommen erst nach der aktuellen Aufgabe an
    const deliver = (m: ServerMessage): void => {
      const copy = JSON.parse(JSON.stringify(m)) as ServerMessage;
      queueMicrotask(() => this.onMessage(copy));
    };
    if (this.id === null) {
      if (msg.t === 'join') this.id = game.join({ send: deliver }, { name: msg.name, look: msg.look });
      return;
    }
    game.handle(this.id, JSON.parse(JSON.stringify(msg)) as ClientMessage);
  }
}
