// Ablauf einer Verbindung: anmelden (oder registrieren), Figur wählen, spielen.
// Ohne Anmeldepflicht (Entwicklung) geht es wie bisher direkt mit `join` in die Welt.

import type { ClientMessage, ServerMessage } from '../../shared/src/index.js';
import type { AccountStore } from './accounts.js';
import type { Realm, Ticket } from './realm.js';

interface Conn {
  send(msg: ServerMessage): void;
}

/** Nach so vielen Fehlversuchen wird jede weitere Anmeldung kurz gesperrt. */
const FREE_ATTEMPTS = 5;

export class Sessions {
  /** Figuren in der Welt: Figur → Sitzung (jede Figur nur einmal gleichzeitig) */
  private readonly playing = new Map<string, Session>();

  constructor(
    readonly realm: Realm,
    readonly store: AccountStore,
    readonly requireLogin: boolean,
    readonly now: () => number = Date.now,
  ) {}

  open(conn: Conn & { version?: string }): Session {
    conn.send({ t: 'hello', login: this.requireLogin, ...(conn.version ? { version: conn.version } : {}) });
    return new Session(this, conn);
  }

  /** Alle Figuren in der Welt sichern (regelmäßig und beim Beenden). */
  saveAll(): void {
    for (const s of this.playing.values()) s.save();
  }

  /** @internal */
  claim(charId: string, s: Session): boolean {
    if (this.playing.has(charId)) return false;
    this.playing.set(charId, s);
    return true;
  }

  /** @internal */
  release(charId: string): void {
    this.playing.delete(charId);
  }
}

export class Session {
  private account: string | null = null;
  private charId: string | null = null;
  /** Figur in der Welt (Karte und Kennung, wechselt mit der Karte) */
  private ticket: Ticket | null = null;
  private busy = false;
  private failures = 0;
  private blockedUntil = 0;

  constructor(
    private readonly s: Sessions,
    private readonly conn: Conn,
  ) {}

  async handle(msg: ClientMessage): Promise<void> {
    const { realm, store } = this.s;
    if (this.ticket !== null) {
      this.ticket.game.handle(this.ticket.id, msg);
      return;
    }
    if (!this.s.requireLogin) {
      if (msg.t === 'join') this.ticket = realm.join(this.conn, { name: msg.name, look: msg.look });
      return;
    }
    if (this.busy) return;
    switch (msg.t) {
      case 'register':
      case 'login': {
        if (this.s.now() < this.blockedUntil) {
          this.conn.send({ t: 'authError', text: 'Zu viele Versuche. Bitte einen Moment warten.' });
          return;
        }
        this.busy = true;
        try {
          const res = msg.t === 'register' ? await store.register(msg.account, msg.password) : await store.login(msg.account, msg.password);
          if (!res.ok) {
            this.failures++;
            if (this.failures >= FREE_ATTEMPTS) this.blockedUntil = this.s.now() + Math.min(60_000, 1000 * 2 ** (this.failures - FREE_ATTEMPTS));
            this.conn.send({ t: 'authError', text: res.error });
            return;
          }
          this.failures = 0;
          this.signIn(res.value);
        } finally {
          this.busy = false;
        }
        return;
      }
      case 'resume': {
        const acc = store.resume(msg.token);
        if (acc) this.signIn(acc, msg.token);
        else this.conn.send({ t: 'authError', text: 'Bitte neu anmelden.' });
        return;
      }
    }
    // ab hier nur angemeldet
    const acc = this.account;
    if (!acc) return;
    switch (msg.t) {
      case 'createChar': {
        const res = store.createCharacter(acc, msg.slot, msg.name, msg.look);
        if (!res.ok) this.conn.send({ t: 'authError', text: res.error });
        this.conn.send({ t: 'chars', characters: store.characters(acc) });
        return;
      }
      case 'deleteChar':
        store.deleteCharacter(acc, msg.id);
        this.conn.send({ t: 'chars', characters: store.characters(acc) });
        return;
      case 'play': {
        const c = store.character(acc, msg.id);
        if (!c) return;
        if (!this.s.claim(c.id, this)) {
          this.conn.send({ t: 'authError', text: 'Diese Figur ist schon in der Welt.' });
          return;
        }
        this.charId = c.id;
        this.ticket = realm.join(this.conn, { name: c.name, look: c.look, progress: c.progress ?? undefined });
        return;
      }
    }
  }

  private signIn(account: string, token?: string): void {
    const { store } = this.s;
    this.account = account;
    this.conn.send({ t: 'auth', account: store.displayName(account), token: token ?? store.issueToken(account), characters: store.characters(account) });
  }

  /** Fortschritt der Figur in der Welt sichern. */
  save(): void {
    if (this.ticket === null || !this.account || !this.charId) return;
    const progress = this.ticket.game.progressOf(this.ticket.id);
    if (progress) this.s.store.saveProgress(this.account, this.charId, progress);
  }

  close(): void {
    this.save();
    if (this.charId) this.s.release(this.charId);
    if (this.ticket !== null) this.s.realm.leave(this.ticket);
    this.ticket = null;
  }
}
