// Clientseitiger Weltzustand, aufgebaut aus Snapshot und Deltas.

import type {
  AgentDetail,
  AgentLite,
  BuildingView,
  ChronicleEntry,
  ClockView,
  DeltaMessage,
  SettlementView,
  SnapshotMessage,
  WorldStats,
} from '../shared/types.js';
import { decodeBytes } from '../shared/types.js';

export interface AgentState extends AgentLite {
  /** Vorherige Position für weiche Bewegung */
  px: number;
  py: number;
  /** Zeitpunkt (performance.now) der letzten Positionsänderung */
  movedAt: number;
}

export class ClientWorld {
  width = 0;
  height = 0;
  tickMs = 1000;
  dayTicks = 240;
  terrain: Uint8Array = new Uint8Array(0);
  resources: Uint8Array = new Uint8Array(0);
  clock: ClockView = { tick: 0, day: 1, year: 1, timeOfDay: 0.4 };
  agents = new Map<number, AgentState>();
  buildings = new Map<number, BuildingView>();
  settlements = new Map<number, SettlementView>();
  chronicle: ChronicleEntry[] = [];
  stats: WorldStats = { population: 0, births: 0, deaths: 0, buildings: 0, settlements: 0 };
  selected: number | null = null;
  detail: AgentDetail | null = null;
  /** Zeitpunkt des letzten Ticks, für die Interpolation der Tageszeit */
  lastTickAt = 0;

  applySnapshot(s: SnapshotMessage): void {
    this.width = s.width;
    this.height = s.height;
    this.tickMs = s.tickMs;
    this.dayTicks = s.dayTicks;
    this.terrain = decodeBytes(s.terrain);
    this.resources = decodeBytes(s.resources);
    this.clock = s.clock;
    this.agents.clear();
    const now = performance.now();
    for (const a of s.agents) this.agents.set(a.id, { ...a, px: a.x, py: a.y, movedAt: now });
    this.buildings = new Map(s.buildings.map((b) => [b.id, b]));
    this.settlements = new Map(s.settlements.map((x) => [x.id, x]));
    this.chronicle = s.chronicle;
    this.stats = s.stats;
    this.lastTickAt = now;
  }

  /** Wendet ein Delta an und gibt die geänderten Rohstofffelder zurück. */
  applyDelta(d: DeltaMessage): number[] {
    const now = performance.now();
    this.clock = d.clock;
    this.lastTickAt = now;
    if (d.agents) {
      for (const a of d.agents) {
        const old = this.agents.get(a.id);
        if (old) {
          const moved = old.x !== a.x || old.y !== a.y;
          // Weiche Bewegung von der aktuell gezeichneten Position aus
          const [cx, cy] = moved ? this.interpolated(old, now) : [old.px, old.py];
          Object.assign(old, a);
          if (moved) {
            old.px = cx;
            old.py = cy;
            old.movedAt = now;
          }
        } else {
          this.agents.set(a.id, { ...a, px: a.x, py: a.y, movedAt: now });
        }
      }
    }
    if (d.removedAgents) for (const id of d.removedAgents) this.agents.delete(id);
    if (d.buildings) for (const b of d.buildings) this.buildings.set(b.id, b);
    if (d.removedBuildings) for (const id of d.removedBuildings) this.buildings.delete(id);
    if (d.settlements) for (const s of d.settlements) this.settlements.set(s.id, s);
    if (d.removedSettlements) for (const id of d.removedSettlements) this.settlements.delete(id);
    if (d.chronicle) {
      this.chronicle.push(...d.chronicle);
      if (this.chronicle.length > 200) this.chronicle.splice(0, this.chronicle.length - 200);
    }
    if (d.stats) this.stats = d.stats;
    const changed: number[] = [];
    if (d.resources) {
      for (let i = 0; i < d.resources.length; i += 2) {
        this.resources[d.resources[i]] = d.resources[i + 1];
        changed.push(d.resources[i]);
      }
    }
    return changed;
  }

  /** Aktuell gezeichnete Position einer Figur (zwischen alter und neuer Position). */
  interpolated(a: AgentState, now: number): [number, number] {
    const t = Math.min(1, (now - a.movedAt) / this.tickMs);
    return [a.px + (a.x - a.px) * t, a.py + (a.y - a.py) * t];
  }

  /** Tageszeit, zwischen den Ticks weich fortgeschrieben */
  smoothTimeOfDay(now: number): number {
    const extra = Math.min(1, (now - this.lastTickAt) / this.tickMs) / this.dayTicks;
    return (this.clock.timeOfDay + extra) % 1;
  }
}
