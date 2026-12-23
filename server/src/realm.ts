// Die Welt aus mehreren Karten: Jede Karte ist ein eigenes Spiel mit eigenem Takt. Betritt eine
// Figur einen Kartenausgang, nimmt die Welt sie aus der einen Karte heraus und setzt sie mit
// Fortschritt, HP und SP auf der anderen am Ankunftsort ein. Der Client bekommt dabei ein neues
// `welcome` und baut die neue Karte auf.

import { type CharacterProgress, MAP_IDS } from '../../shared/src/index.js';
import { type Connection, Game } from './game.js';

/** Wo eine Figur gerade ist. Bleibt über Kartenwechsel dasselbe Objekt. */
export interface Ticket {
  game: Game;
  id: number;
}

export class Realm {
  readonly games = new Map<string, Game>();
  private readonly tickets = new Set<Ticket>();

  constructor(
    seed = 1907,
    now: () => number = Date.now,
    rand: () => number = Math.random,
  ) {
    for (const id of MAP_IDS) this.games.set(id, new Game(seed, now, rand, id));
  }

  /** Entwickler-Optionen auf allen Karten erlauben */
  set devTools(on: boolean) {
    for (const g of this.games.values()) g.devTools = on;
  }

  /** Startkarte für neue Figuren */
  get start(): Game {
    return this.games.get('lichtung')!;
  }

  get entityCount(): number {
    let n = 0;
    for (const g of this.games.values()) n += g.entityCount;
    return n;
  }

  join(conn: Connection, opts: { name?: unknown; look?: unknown; progress?: CharacterProgress } = {}): Ticket {
    // Gespeicherter Ort: dort weitermachen, wenn es die Karte noch gibt (sonst am Start)
    const pl = opts.progress?.place;
    const saved = pl && typeof pl.map === 'string' && this.games.has(pl.map) && Number.isInteger(pl.x) && Number.isInteger(pl.y) ? pl : null;
    const game = saved ? this.games.get(saved.map)! : this.start;
    const num = (v: unknown): number | undefined => (typeof v === 'number' && Number.isFinite(v) ? v : undefined);
    const at = saved ? { x: saved.x, y: saved.y, dir: Number.isInteger(saved.dir) ? ((saved.dir % 8) + 8) % 8 : 4 } : undefined;
    const t: Ticket = { game, id: game.join(conn, { ...opts, at, hp: num(opts.progress?.hp), sp: num(opts.progress?.sp) }) };
    this.tickets.add(t);
    return t;
  }

  leave(t: Ticket): void {
    t.game.leave(t.id);
    this.tickets.delete(t);
  }

  tick(): void {
    for (const g of this.games.values()) g.tick();
    for (const g of this.games.values()) {
      while (g.transfers.length) {
        const { id, exit } = g.transfers.shift()!;
        const dest = this.games.get(exit.to);
        const ticket = [...this.tickets].find((t) => t.game === g && t.id === id);
        if (!dest || !ticket) continue;
        const out = g.takeOut(id);
        if (!out) continue;
        ticket.game = dest;
        ticket.id = dest.join(out.conn, { name: out.name, look: out.look, progress: out.progress, at: { x: exit.tx, y: exit.ty, dir: exit.dir }, hp: out.hp, sp: out.sp });
      }
    }
  }
}
