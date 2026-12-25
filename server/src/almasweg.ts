// Spielregeln von „Almas Weg“ (Karten und Zahlen in shared/src/almasweg.ts). Jede Figur hat ihren
// eigenen Stand: Mehrere Prüflinge können zugleich im selben Gewölbe sein, ohne einander zu stören.

import {
  CALLS_MAX, CALL_EVERY_MS, CARE_GOAL, CARE_LOST_MAX, DRAUGHTS, DRAUGHT_WARN, GUST_DRAIN, GUST_EVERY_MS, GUST_MS, GUST_WARN_MS,
  LAMPS, LAMP_DRAIN, LAMP_DRAIN_END, LAMP_TEND, NEEDS, NIGHT_MS, type Need, PATIENCE_MS, STANDS, SUPPLIES, type TrialState, type WegMap,
  draughtAt, draughtPhase, inLee,
} from '../../shared/src/index.js';

export interface Walker { id: number; x: number; y: number; /** gerade unterwegs */ walk?: unknown }

export interface TrialHost {
  now(): number;
  rand(): number;
  /** Stand an die Figur schicken; `all`: an alle auf der Karte (die Flamme sieht jeder) */
  send(id: number, state: TrialState, all: boolean): void;
  info(id: number, text: string): void;
  say(npc: number, text: string, to: number): void;
  glow(x: number, y: number): void;
  /** Kennungen der Kranken in der Reihenfolge von PATIENTS */
  patients(): number[];
  /** Dieser Teil ist geschafft */
  passed(id: number): void;
}

interface Call { npc: number; need: Need; text: string; until: number; of: number }
interface Flame { part: 'flamme'; lit: boolean; stands: number; done: boolean; warned: number }
interface Care { part: 'kranke'; carry: Need | null; calls: Call[]; helped: number; lost: number; nextAt: number; last: number; done: boolean }
interface Night { part: 'nacht'; lamps: number[]; gust: { k: number; at: number } | null; startedAt: number | null; nextGust: number; at: number; done: boolean }

const near = (a: Walker, x: number, y: number, r = 1): boolean => Math.max(Math.abs(a.x - x), Math.abs(a.y - y)) <= r;

export class AlmasWeg {
  private readonly states = new Map<number, Flame | Care | Night>();
  private readonly sentAt = new Map<number, number>();

  constructor(private readonly map: WegMap, private readonly host: TrialHost) {}

  enter(id: number): void {
    const now = this.host.now();
    this.states.set(id, this.map === 'gewoelbe' ? { part: 'flamme', lit: false, stands: 1, done: false, warned: 0 }
      : this.map === 'krankenlager' ? { part: 'kranke', carry: null, calls: [], helped: 0, lost: 0, nextAt: now + 3500, last: -1, done: false }
        : { part: 'nacht', lamps: LAMPS.map(() => 0), gust: null, startedAt: null, nextGust: 0, at: now, done: false });
    // die Flammen der anderen zeigen (und die eigene allen)
    for (const k of this.states.keys()) if (k === id || this.map === 'gewoelbe') this.push(k);
  }

  leave(id: number): void {
    this.states.delete(id);
    this.sentAt.delete(id);
  }

  /** Stand zum Anzeigen (und für Tests) */
  view(id: number): TrialState | null {
    const s = this.states.get(id), now = this.host.now();
    if (!s) return null;
    if (s.part === 'flamme') return { part: s.part, lit: s.lit, stands: s.stands, done: s.done };
    if (s.part === 'kranke') return { part: s.part, carry: s.carry, calls: s.calls.map((c) => ({ npc: c.npc, text: c.text, left: Math.max(0, c.until - now), of: c.of })), helped: s.helped, lost: s.lost, done: s.done };
    return { part: s.part, lamps: s.lamps.map((v) => Math.round(v * 100) / 100), gust: s.gust ? s.gust.k : null, left: s.startedAt === null ? null : Math.max(0, s.startedAt + NIGHT_MS - now), done: s.done };
  }

  private push(id: number): void {
    const v = this.view(id);
    if (!v) return;
    this.sentAt.set(id, this.host.now());
    this.host.send(id, v, v.part === 'flamme');
  }

  tick(walkers: Walker[]): void {
    const now = this.host.now();
    for (const w of walkers) {
      const s = this.states.get(w.id);
      if (!s) continue;
      const changed = s.part === 'flamme' ? this.flame(w, s, now) : s.part === 'kranke' ? this.care(w, s, now) : this.night(w, s, now);
      // Balken und Laternen laufen beim Client weiter, ab und zu gleichen wir sie ab
      if (changed || (s.part === 'nacht' && !s.done && now - (this.sentAt.get(w.id) ?? 0) >= 250)) this.push(w.id);
    }
  }

  private flame(w: Walker, s: Flame, now: number): boolean {
    let changed = false;
    if (s.lit && draughtAt(w.x, w.y, now)) {
      s.lit = false;
      changed = true;
      this.host.info(w.id, 'Ein Luftzug bläst deine Flamme aus! Hol dir an der letzten brennenden Laterne neues Feuer.');
    } else if (s.lit) {
      // Vorwarnung nur einmal je Stoß
      const soon = DRAUGHTS.some((d) => w.x >= d.x0 && w.x <= d.x1 && d.period - draughtPhase(d, now) < DRAUGHT_WARN && !inLee(w.x, w.y, d.from));
      if (soon && now - s.warned > 4000) {
        s.warned = now;
        this.host.info(w.id, 'Die Flamme flackert – gleich zieht es. Schnell hinter einen Pfeiler!');
      }
    }
    for (const [k, st] of STANDS.entries()) {
      if (!near(w, st.x, st.y)) continue;
      const burning = !!(s.stands & (1 << k));
      if (!s.lit && burning && !draughtAt(w.x, w.y, now)) {
        s.lit = true;
        changed = true;
        this.host.info(w.id, k === 0 && s.stands === 1 ? 'Du nimmst eine Flamme aus Almas Laterne. Trag sie ans andere Ende des Gewölbes.' : 'Deine Flamme brennt wieder.');
      } else if (s.lit && !burning) {
        s.stands |= 1 << k;
        changed = true;
        this.host.glow(st.x, st.y);
        if (k === STANDS.length - 1) {
          s.done = true;
          this.host.info(w.id, 'Die letzte Laterne brennt! Der Weg zum Krankenlager ist frei.');
          this.host.passed(w.id);
        } else this.host.info(w.id, 'Die Laterne brennt. Hier kannst du dir jederzeit neues Feuer holen.');
      }
    }
    return changed;
  }

  private care(w: Walker, s: Care, now: number): boolean {
    let changed = false;
    // wer an einem Tisch stehen bleibt, nimmt, was darauf liegt (im Vorbeilaufen nicht)
    if (!w.walk) for (const t of SUPPLIES) if (s.carry !== t.need && w.x >= t.x - 1 && w.x <= t.x + 2 && Math.abs(w.y - t.y) <= 1) {
      s.carry = t.need;
      changed = true;
      this.host.info(w.id, `Du nimmst ${NEEDS[t.need].take}.`);
      break;
    }
    if (s.done) return changed;
    for (const c of s.calls.filter((k) => k.until <= now)) {
      s.calls.splice(s.calls.indexOf(c), 1);
      s.lost++;
      changed = true;
      if (s.lost > CARE_LOST_MAX) {
        s.calls = [];
        s.helped = s.lost = 0;
        s.nextAt = now + 4000;
        this.host.info(w.id, 'Zu viele mussten vergeblich warten. Fenja springt ein – atme durch und fang noch einmal an.');
        return true;
      }
      this.host.info(w.id, `Zu spät – Fenja musste einspringen. (${s.lost} von höchstens ${CARE_LOST_MAX})`);
    }
    const calm = s.helped + s.lost + s.calls.length < 2;
    if (now >= s.nextAt && s.calls.length < (calm ? 1 : CALLS_MAX) && s.helped + s.calls.length < CARE_GOAL) {
      const all = this.host.patients();
      const free = all.map((_, k) => k).filter((k) => k !== s.last && !s.calls.some((c) => c.npc === all[k]));
      const k = free[Math.floor(this.host.rand() * free.length)];
      const needs = Object.keys(NEEDS) as Need[], need = needs[Math.floor(this.host.rand() * needs.length)];
      const of = calm ? PATIENCE_MS[2] : PATIENCE_MS[Math.floor(this.host.rand() * PATIENCE_MS.length)];
      const text = NEEDS[need].says[Math.floor(this.host.rand() * NEEDS[need].says.length)];
      s.last = k;
      s.calls.push({ npc: all[k], need, text, until: now + of, of });
      s.nextAt = now + CALL_EVERY_MS;
      changed = true;
    }
    return changed;
  }

  /** Eine Kranke ansprechen; false: hier gibt es gerade nichts zu tun (dann ein gewöhnliches Gespräch) */
  give(id: number, npc: number): boolean {
    const s = this.states.get(id);
    if (s?.part !== 'kranke' || s.done) return false;
    const c = s.calls.find((k) => k.npc === npc);
    if (!c) {
      this.host.say(npc, 'Danke, mir geht es gerade gut.', id);
      return true;
    }
    if (!s.carry) {
      this.host.say(npc, c.text, id);
      return true;
    }
    if (s.carry !== c.need) {
      // das Falsche kostet Zeit
      c.until -= 3000;
      this.host.say(npc, `${NEEDS[s.carry].name}? Nein … ${c.text}`, id);
    } else {
      s.calls.splice(s.calls.indexOf(c), 1);
      s.helped++;
      this.host.say(npc, 'Ah … danke, das tut gut.', id);
      if (s.helped >= CARE_GOAL) {
        s.done = true;
        s.calls = [];
        this.host.info(id, 'Alle sind versorgt. Es wird still im Krankenlager, und die Tür im Norden steht offen.');
        this.host.passed(id);
      }
    }
    s.carry = null;
    this.push(id);
    return true;
  }

  private night(w: Walker, s: Night, now: number): boolean {
    const dt = Math.min(500, now - s.at) / 1000;
    s.at = now;
    if (s.done) return false;
    const at = LAMPS.findIndex((l) => near(w, l.x, l.y));
    if (s.startedAt === null) {
      if (at < 0 || s.lamps[at] === 1) return false;
      s.lamps[at] = 1;
      this.host.glow(LAMPS[at].x, LAMPS[at].y);
      if (s.lamps.every((v) => v > 0)) {
        s.startedAt = now;
        s.nextGust = now + GUST_EVERY_MS;
        this.host.info(w.id, 'Alle drei Laternen brennen. Der Nebel kommt … halte sie am Leben, bis der Morgen graut!');
      }
      return true;
    }
    const t = (now - s.startedAt) / NIGHT_MS;
    if (t >= 1) {
      s.done = true;
      s.gust = null;
      s.lamps = LAMPS.map(() => 1);
      this.host.info(w.id, 'Der Nebel reißt auf, goldenes Licht fällt herein. Du hast die Nacht durchgestanden!');
      for (const l of LAMPS) this.host.glow(l.x, l.y);
      this.host.passed(w.id);
      return true;
    }
    if (s.gust && now >= s.gust.at + GUST_MS) s.gust = null;
    if (now >= s.nextGust) {
      // nie dort, wo man gerade steht
      const free = LAMPS.map((_, k) => k).filter((k) => k !== at);
      s.gust = { k: free[Math.floor(this.host.rand() * free.length)], at: now + GUST_WARN_MS };
      s.nextGust = now + GUST_EVERY_MS;
    }
    const drain = LAMP_DRAIN * (1 + (LAMP_DRAIN_END - 1) * t);
    s.lamps = s.lamps.map((v, k) => {
      if (k === at) return Math.min(1, v + LAMP_TEND * dt);
      return Math.max(0, v - drain * (s.gust?.k === k && now >= s.gust.at ? GUST_DRAIN : 1) * dt);
    });
    if (s.lamps.some((v) => v <= 0)) {
      s.startedAt = null;
      s.gust = null;
      s.lamps = LAMPS.map(() => 0);
      this.host.info(w.id, 'Eine Laterne ist erloschen, und der Nebel verschluckt die anderen. Zünde sie neu an und versuch es noch einmal.');
      return true;
    }
    return false;
  }
}
