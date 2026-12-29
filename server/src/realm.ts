// Die Welt aus mehreren Karten: Jede Karte ist ein eigenes Spiel mit eigenem Takt. Betritt eine
// Figur einen Kartenausgang, nimmt die Welt sie aus der einen Karte heraus und setzt sie mit
// Fortschritt, HP und SP auf der anderen am Ankunftsort ein. Der Client bekommt dabei ein neues
// `welcome` und baut die neue Karte auf.

import { type CharacterProgress, type ClientMessage, MAP_IDS, type PartyMember } from '../../shared/src/index.js';
import { type Connection, Game } from './game.js';

/** Wo eine Figur gerade ist. Bleibt über Kartenwechsel dasselbe Objekt. */
export interface Ticket {
  game: Game;
  id: number;
}

/** Höchstens so viele Figuren in einer Gruppe */
export const PARTY_MAX = 12;
/** So lange gilt eine Einladung */
export const INVITE_MS = 30_000;

interface Party {
  members: Ticket[];
  leader: Ticket;
}

export class Realm {
  readonly games = new Map<string, Game>();
  private readonly tickets = new Set<Ticket>();
  /** Gruppen: Figur → ihre Gruppe. Über Kartenwechsel hinweg, weil der Ticket derselbe bleibt. */
  private readonly parties = new Map<Ticket, Party>();
  /** Offene Einladungen: eingeladene Figur → wer eingeladen hat, bis wann */
  private readonly invites = new Map<Ticket, { from: Ticket; until: number }>();
  /** Zuletzt an jede Figur geschickte Gruppenanzeige (nur Änderungen schicken) */
  private readonly partySent = new Map<Ticket, string>();
  private partyCheckAt = 0;

  constructor(
    seed = 1907,
    private readonly now: () => number = Date.now,
    rand: () => number = Math.random,
  ) {
    for (const id of MAP_IDS) {
      const g = new Game(seed, now, rand, id);
      g.partyMates = (eid) => {
        const t = this.ticketOf(g, eid);
        const party = t && this.parties.get(t);
        return party ? party.members.filter((m) => m.game === g).map((m) => m.id) : null;
      };
      this.games.set(id, g);
    }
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
    this.leaveParty(t, 'hat das Spiel verlassen');
    this.invites.delete(t);
    for (const [k, inv] of this.invites) if (inv.from === t) this.invites.delete(k);
    this.partySent.delete(t);
    t.game.leave(t.id);
    this.tickets.delete(t);
  }

  /** Nachricht einer Figur in der Welt: Gruppen regelt die Welt, alles andere die Karte. */
  handle(t: Ticket, msg: ClientMessage): void {
    if (!this.tickets.has(t)) return;
    switch (msg.t) {
      case 'partyInvite':
        this.invite(t, msg.target);
        return;
      case 'partyAnswer':
        this.answer(t, msg.accept === true);
        return;
      case 'partyLeave':
        if (this.parties.has(t)) this.leaveParty(t, 'hat die Gruppe verlassen');
        return;
      default:
        t.game.handle(t.id, msg);
    }
  }

  private ticketOf(g: Game, id: number): Ticket | null {
    for (const t of this.tickets) if (t.game === g && t.id === id) return t;
    return null;
  }

  private info(t: Ticket, text: string): void {
    t.game.playerInfo(t.id)?.conn.send({ t: 'info', text });
  }

  private nameOf(t: Ticket): string {
    return t.game.playerInfo(t.id)?.name ?? '?';
  }

  private invite(from: Ticket, target: number): void {
    const to = this.ticketOf(from.game, target);
    const toInfo = to && to.game.playerInfo(to.id);
    if (!to || to === from || !toInfo) return;
    const party = this.parties.get(from);
    if (party && party.leader !== from) {
      this.info(from, 'Nur die Gruppenleitung kann einladen.');
      return;
    }
    if (party && party.members.length >= PARTY_MAX) {
      this.info(from, `Die Gruppe ist voll (höchstens ${PARTY_MAX}).`);
      return;
    }
    if (this.parties.has(to)) {
      this.info(from, `${toInfo.name} ist schon in einer Gruppe.`);
      return;
    }
    const open = this.invites.get(to);
    if (open && open.until > this.now() && open.from !== from) {
      this.info(from, `${toInfo.name} hat gerade schon eine andere Einladung.`);
      return;
    }
    this.invites.set(to, { from, until: this.now() + INVITE_MS });
    toInfo.conn.send({ t: 'partyAsk', from: this.nameOf(from) });
    this.info(from, `Du hast ${toInfo.name} in deine Gruppe eingeladen.`);
  }

  private answer(t: Ticket, accept: boolean): void {
    const inv = this.invites.get(t);
    this.invites.delete(t);
    if (!inv) return;
    const name = this.nameOf(t);
    if (inv.until < this.now() || !this.tickets.has(inv.from)) {
      this.info(t, 'Die Einladung gilt nicht mehr.');
      return;
    }
    if (!accept) {
      this.info(inv.from, `${name} hat die Einladung abgelehnt.`);
      return;
    }
    if (this.parties.has(t)) return;
    let party = this.parties.get(inv.from);
    if (party && party.leader !== inv.from) {
      this.info(t, 'Die Einladung gilt nicht mehr.');
      return;
    }
    if (party && party.members.length >= PARTY_MAX) {
      this.info(t, 'Die Gruppe ist schon voll.');
      return;
    }
    if (!party) {
      party = { members: [inv.from], leader: inv.from };
      this.parties.set(inv.from, party);
    }
    party.members.push(t);
    this.parties.set(t, party);
    for (const m of party.members) this.info(m, m === t ? `Du bist der Gruppe von ${this.nameOf(party.leader)} beigetreten. Erfahrung wird jetzt geteilt.` : `${name} ist der Gruppe beigetreten.`);
    this.pushParties(true);
  }

  private leaveParty(t: Ticket, why: string): void {
    const party = this.parties.get(t);
    if (!party) return;
    const name = this.nameOf(t);
    party.members = party.members.filter((m) => m !== t);
    this.parties.delete(t);
    t.game.playerInfo(t.id)?.conn.send({ t: 'party', members: null });
    this.partySent.delete(t);
    if (party.members.length < 2) {
      // allein ist keine Gruppe mehr
      for (const m of party.members) {
        this.parties.delete(m);
        this.partySent.delete(m);
        this.info(m, `${name} ${why}. Die Gruppe hat sich aufgelöst.`);
        m.game.playerInfo(m.id)?.conn.send({ t: 'party', members: null });
      }
      return;
    }
    const handover = party.leader === t;
    if (handover) party.leader = party.members[0];
    for (const m of party.members) this.info(m, `${name} ${why}.` + (handover ? (m === party.leader ? ' Du leitest jetzt die Gruppe.' : ` ${this.nameOf(party.leader)} leitet jetzt die Gruppe.`) : ''));
    this.pushParties(true);
  }

  /** Gruppenanzeige an alle Mitglieder schicken, wenn sich etwas geändert hat. */
  private pushParties(force = false): void {
    const now = this.now();
    if (!force && now < this.partyCheckAt) return;
    this.partyCheckAt = now + 400;
    for (const [t, party] of this.parties) {
      const info = t.game.playerInfo(t.id);
      if (!info) continue;
      const members: PartyMember[] = [];
      for (const m of party.members) {
        const mi = m.game.playerInfo(m.id);
        if (!mi) continue;
        members.push({ name: mi.name, map: m.game.map.id, mapName: m.game.map.name, id: m.id, hp: mi.hp, maxHp: mi.maxHp, level: mi.level, job: mi.job, dead: mi.dead, leader: m === party.leader, you: m === t });
      }
      const key = JSON.stringify(members);
      if (this.partySent.get(t) === key) continue;
      this.partySent.set(t, key);
      info.conn.send({ t: 'party', members });
    }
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
        ticket.id = dest.join(out.conn, { name: out.name, look: out.look, progress: out.progress, at: { x: exit.tx, y: exit.ty, dir: exit.dir }, hp: out.hp, sp: out.sp, blessings: out.blessings, coreReady: out.coreReady });
        // neue Karte: Die Gruppenanzeige kommt frisch (der Client hat beim Kartenwechsel alles neu aufgebaut)
        this.partySent.delete(ticket);
      }
    }
    this.pushParties();
  }
}
