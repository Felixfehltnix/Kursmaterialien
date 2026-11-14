import type {
  AgentDetail,
  AgentLite,
  BuildingKind,
  BuildingView,
  ChronicleEntry,
  ChronicleKind,
  ClockView,
  DeltaMessage,
  Inventory,
  SettlementView,
  SnapshotMessage,
  WorldStats,
} from '../../shared/types.js';
import { decodeBytes, encodeBytes } from '../../shared/types.js';
import { Agent, addMemory, emptyInventory, freshNeeds, personalityHue, randomPersonality } from './agent.js';
import { agentTick } from './ai.js';
import {
  ADULT_AGE,
  CHRONICLE_KEEP,
  DAY_TICKS,
  INITIAL_SETTLERS,
  MAP_SIZE,
  YEAR_DAYS,
  YEAR_TICKS,
} from './config.js';
import { GameMap, generateMap } from './map.js';
import { generateName } from './names.js';
import { Rng, RngState } from './rng.js';
import { applyThought, dailyLife, personaOf, perTickLife } from './society.js';
import type { ThoughtAnswer, ThoughtKind, ThoughtRequest, ThoughtResult } from './thoughts.js';

export interface Building {
  id: number;
  kind: BuildingKind;
  x: number;
  y: number;
  progress: number;
  ownerId: number | null;
  settlementId: number | null;
  name: string | null;
  /** Tage ohne Nutzung; verlassene Bauwerke verfallen irgendwann */
  abandonedDays: number;
}

export interface Settlement {
  id: number;
  name: string;
  x: number;
  y: number;
  foundedDay: number;
  /** Gemeinsamer Vorrat (nur mit Lager nutzbar) */
  stock: Inventory;
  /** Wurde die Gründung schon in der Chronik verkündet? */
  announced: boolean;
}

export interface WorldOptions {
  seed: number;
  width?: number;
  height?: number;
  settlers?: number;
}

/** Ab diesem Anteil des Tages ist Nacht (vorher bzw. danach). */
const DAWN = 0.22;
const DUSK = 0.86;
/** Die Welt beginnt am Morgen. */
const START_OFFSET = Math.floor(DAY_TICKS * 0.3);

export const SAVE_VERSION = 1;

export interface SavedWorld {
  version: number;
  seed: number;
  tick: number;
  rng: RngState;
  width: number;
  height: number;
  terrain: string;
  resources: string;
  agents: Agent[];
  buildings: Building[];
  settlements: Settlement[];
  chronicle: ChronicleEntry[];
  stats: WorldStats;
  deceased: Record<number, string>;
  nextIds: World['nextIds'];
  pendingThoughts: ThoughtRequest[];
  emptySince: number | null;
}

export class World {
  readonly seed: number;
  readonly map: GameMap;
  readonly rng: Rng;
  tick = 0;

  readonly agents = new Map<number, Agent>();
  readonly buildings = new Map<number, Building>();
  readonly settlements = new Map<number, Settlement>();
  /** Feldindex -> Gebäude-ID */
  readonly buildingAt = new Map<number, number>();
  chronicle: ChronicleEntry[] = [];
  stats: WorldStats = { population: 0, births: 0, deaths: 0, buildings: 0, settlements: 0 };
  /** Namen verstorbener Figuren, damit Beziehungen lesbar bleiben */
  deceased: Record<number, string> = {};
  nextIds = { agent: 1, building: 1, settlement: 1, chronicle: 1, thought: 1 };
  emptySince: number | null = null;

  /** Offene Anfragen an den Gedanken-Worker */
  readonly pendingThoughts = new Map<number, ThoughtRequest>();
  /** Neue Anfragen, die der Server abholt */
  private outbox: ThoughtRequest[] = [];
  /** Antworten, die im nächsten Tick angewendet werden */
  private inbox: ThoughtResult[] = [];

  // --- Änderungsverfolgung für Deltas ---
  private sentLite = new Map<number, string>();
  private removedAgents: number[] = [];
  private dirtyBuildings = new Set<number>();
  private removedBuildings: number[] = [];
  private removedSettlements: number[] = [];
  private dirtySettlements = new Set<number>();
  private newChronicle: ChronicleEntry[] = [];
  private lastStats = '';

  private constructor(seed: number, map: GameMap, rng: Rng) {
    this.seed = seed;
    this.map = map;
    this.rng = rng;
  }

  static create(opts: WorldOptions): World {
    const width = opts.width ?? MAP_SIZE;
    const height = opts.height ?? MAP_SIZE;
    const map = generateMap(opts.seed, width, height);
    const world = new World(opts.seed, map, new Rng(opts.seed));
    world.spawnSettlers(opts.settlers ?? INITIAL_SETTLERS, true);
    world.resetTracking();
    return world;
  }

  static fromSave(save: SavedWorld): World {
    if (save.version !== SAVE_VERSION) throw new Error(`Unbekannte Spielstand-Version ${save.version}`);
    const map = new GameMap(save.width, save.height, decodeBytes(save.terrain), decodeBytes(save.resources));
    const w = new World(save.seed, map, new Rng(save.rng));
    w.tick = save.tick;
    for (const a of save.agents) {
      a.pioneerSite ??= null;
      w.agents.set(a.id, a);
    }
    for (const b of save.buildings) {
      b.abandonedDays ??= 0;
      w.buildings.set(b.id, b);
      w.buildingAt.set(map.idx(b.x, b.y), b.id);
    }
    for (const s of save.settlements) w.settlements.set(s.id, s);
    w.chronicle = save.chronicle;
    w.stats = save.stats;
    w.deceased = save.deceased;
    w.nextIds = save.nextIds;
    w.emptySince = save.emptySince;
    // Offene Gedanken gingen beim Neustart verloren -> mit Ersatzantwort abschließen.
    for (const req of save.pendingThoughts) {
      w.pendingThoughts.set(req.id, req);
      w.inbox.push({ requestId: req.id, ...req.fallback, source: 'fallback' });
    }
    w.resetTracking();
    return w;
  }

  toSave(): SavedWorld {
    return {
      version: SAVE_VERSION,
      seed: this.seed,
      tick: this.tick,
      rng: this.rng.getState(),
      width: this.map.width,
      height: this.map.height,
      terrain: encodeBytes(this.map.terrain),
      resources: encodeBytes(this.map.resources),
      // Kopien, damit späteres Weiterlaufen den Spielstand nicht verändert
      agents: [...this.agents.values()].map((a) => structuredClone(a)),
      buildings: [...this.buildings.values()].map((b) => ({ ...b })),
      settlements: [...this.settlements.values()].map((s) => structuredClone(s)),
      chronicle: [...this.chronicle],
      stats: { ...this.stats },
      deceased: { ...this.deceased },
      nextIds: { ...this.nextIds },
      pendingThoughts: [...this.pendingThoughts.values()],
      emptySince: this.emptySince,
    };
  }

  // ---------------- Zeit ----------------

  get timeOfDay(): number {
    return ((this.tick + START_OFFSET) % DAY_TICKS) / DAY_TICKS;
  }

  get day(): number {
    return Math.floor((this.tick + START_OFFSET) / DAY_TICKS) + 1;
  }

  get isNight(): boolean {
    const t = this.timeOfDay;
    return t < DAWN || t > DUSK;
  }

  clock(): ClockView {
    return {
      tick: this.tick,
      day: this.day,
      year: Math.floor((this.day - 1) / YEAR_DAYS) + 1,
      timeOfDay: this.timeOfDay,
    };
  }

  ageYears(a: Agent): number {
    return (this.tick - a.birthTick) / YEAR_TICKS;
  }

  isChild(a: Agent): boolean {
    return this.ageYears(a) < ADULT_AGE;
  }

  // ---------------- Hauptschleife ----------------

  /** Berechnet einen Tick und gibt die Änderungen als Delta zurück. */
  step(): DeltaMessage {
    this.tick++;

    // 1. Antworten des Gedanken-Workers anwenden
    if (this.inbox.length > 0) {
      const results = this.inbox;
      this.inbox = [];
      for (const r of results) applyThought(this, r);
    }

    // 2. Figuren handeln lassen
    for (const a of [...this.agents.values()]) {
      if (!this.agents.has(a.id)) continue;
      agentTick(this, a);
    }
    perTickLife(this);

    // 3. Tageswechsel
    if ((this.tick + START_OFFSET) % DAY_TICKS === 0) dailyLife(this);

    // 4. Natur
    this.map.regrow(this.rng, 64);

    // 5. Leere Welt neu besiedeln
    if (this.agents.size === 0) {
      if (this.emptySince === null) this.emptySince = this.tick;
      else if (this.tick - this.emptySince >= DAY_TICKS / 2) {
        this.spawnSettlers(this.rng.int(4, 6), false);
        this.emptySince = null;
      }
    }

    return this.collectDelta();
  }

  // ---------------- Figuren ----------------

  spawnSettlers(count: number, initial: boolean): void {
    const spot = this.findSpawnSpot();
    const names: string[] = [];
    for (let i = 0; i < count; i++) {
      let x = spot[0];
      let y = spot[1];
      for (let t = 0; t < 20; t++) {
        const nx = spot[0] + this.rng.int(-3, 3);
        const ny = spot[1] + this.rng.int(-3, 3);
        if (this.map.passable(nx, ny)) {
          x = nx;
          y = ny;
          break;
        }
      }
      const age = this.rng.int(18, 30);
      const a = this.createAgent({
        name: generateName(this.rng),
        x,
        y,
        birthTick: this.tick - age * YEAR_TICKS - this.rng.int(0, YEAR_TICKS - 1),
        personality: randomPersonality(this.rng),
        parents: [],
        generation: 1,
      });
      addMemory(a, 'Kam mit nichts als Hoffnung in diese Gegend.');
      names.push(a.name);
    }
    const list = names.slice(0, -1).join(', ') + ' und ' + names[names.length - 1];
    this.addChronicle(
      'arrival',
      initial
        ? `Die ersten Menschen erreichen das Land: ${list}. Sie besitzen nichts.`
        : `Nach einer Zeit der Stille kommen neue Siedler an: ${list}.`,
    );
  }

  createAgent(init: {
    name: string;
    x: number;
    y: number;
    birthTick: number;
    personality: Agent['personality'];
    parents: number[];
    generation: number;
  }): Agent {
    const a: Agent = {
      id: this.nextIds.agent++,
      name: init.name,
      birthTick: init.birthTick,
      x: init.x,
      y: init.y,
      health: 1,
      personality: init.personality,
      needs: freshNeeds(),
      inventory: emptyInventory(),
      relations: {},
      partnerId: null,
      parents: init.parents,
      children: [],
      memory: [],
      goal: '',
      thought: '',
      task: null,
      homeId: null,
      generation: init.generation,
      lastChildTick: -Infinity,
      pendingThought: null,
      crisisCooldown: this.tick + DAY_TICKS * 2,
      loveCooldown: 0,
      lastAction: 'idle',
      sameActionCount: 0,
      pioneerSite: null,
    };
    // -Infinity ist nicht JSON-fähig
    a.lastChildTick = -1e9;
    this.agents.set(a.id, a);
    this.stats.population = this.agents.size;
    return a;
  }

  removeAgent(a: Agent): void {
    this.agents.delete(a.id);
    this.deceased[a.id] = a.name;
    // Liste der Verstorbenen begrenzen
    const ids = Object.keys(this.deceased);
    if (ids.length > 400) delete this.deceased[Number(ids[0])];
    this.removedAgents.push(a.id);
    this.sentLite.delete(a.id);
    for (const other of this.agents.values()) {
      delete other.relations[a.id];
      if (other.task?.targetId === a.id) other.task = null;
    }
    this.stats.population = this.agents.size;
  }

  nameOf(id: number): string {
    return this.agents.get(id)?.name ?? this.deceased[id] ?? 'Unbekannt';
  }

  private findSpawnSpot(): [number, number] {
    const { width, height } = this.map;
    for (let tries = 0; tries < 500; tries++) {
      const x = this.rng.int(Math.floor(width * 0.25), Math.floor(width * 0.75));
      const y = this.rng.int(Math.floor(height * 0.25), Math.floor(height * 0.75));
      if (this.map.terrainAt(x, y) === 0 /* Gras */) return [x, y];
    }
    for (let i = 0; i < width * height; i++) {
      const x = i % width;
      const y = Math.floor(i / width);
      if (this.map.passable(x, y)) return [x, y];
    }
    return [Math.floor(width / 2), Math.floor(height / 2)];
  }

  // ---------------- Gebäude ----------------

  addBuilding(kind: BuildingKind, x: number, y: number, ownerId: number | null): Building {
    const b: Building = {
      id: this.nextIds.building++,
      kind,
      x,
      y,
      progress: 0,
      ownerId,
      settlementId: null,
      name: null,
      abandonedDays: 0,
    };
    this.buildings.set(b.id, b);
    this.buildingAt.set(this.map.idx(x, y), b.id);
    this.dirtyBuildings.add(b.id);
    return b;
  }

  removeBuilding(b: Building): void {
    this.buildings.delete(b.id);
    this.buildingAt.delete(this.map.idx(b.x, b.y));
    this.dirtyBuildings.delete(b.id);
    this.removedBuildings.push(b.id);
    for (const a of this.agents.values()) if (a.homeId === b.id) a.homeId = null;
  }

  removeSettlement(s: Settlement): void {
    this.settlements.delete(s.id);
    this.dirtySettlements.delete(s.id);
    this.removedSettlements.push(s.id);
    for (const b of this.buildings.values()) {
      if (b.settlementId === s.id) {
        b.settlementId = null;
        this.dirtyBuildings.add(b.id);
      }
    }
    this.stats.settlements = this.settlements.size;
  }

  markBuildingDirty(b: Building): void {
    this.dirtyBuildings.add(b.id);
  }

  addSettlement(name: string, x: number, y: number): Settlement {
    const s: Settlement = {
      id: this.nextIds.settlement++,
      name,
      x,
      y,
      foundedDay: this.day,
      stock: emptyInventory(),
      announced: false,
    };
    this.settlements.set(s.id, s);
    this.dirtySettlements.add(s.id);
    this.stats.settlements = this.settlements.size;
    return s;
  }

  markSettlementDirty(s: Settlement): void {
    this.dirtySettlements.add(s.id);
  }

  // ---------------- Chronik ----------------

  addChronicle(kind: ChronicleKind, text: string): ChronicleEntry {
    const e: ChronicleEntry = { id: this.nextIds.chronicle++, tick: this.tick, day: this.day, kind, text };
    this.chronicle.push(e);
    if (this.chronicle.length > CHRONICLE_KEEP) this.chronicle.splice(0, this.chronicle.length - CHRONICLE_KEEP);
    this.newChronicle.push(e);
    return e;
  }

  // ---------------- Gedanken-Worker ----------------

  requestThought(
    kind: ThoughtKind,
    agent: Agent | null,
    situation: string,
    choices: string[],
    fallback: ThoughtAnswer,
    opts: { wantsName?: boolean; priority?: number; data?: Record<string, number | string> } = {},
  ): ThoughtRequest {
    const req: ThoughtRequest = {
      id: this.nextIds.thought++,
      kind,
      agentId: agent?.id ?? null,
      priority: opts.priority ?? 1,
      persona: agent ? personaOf(this, agent) : null,
      situation,
      choices,
      wantsName: opts.wantsName ?? false,
      fallback,
      data: opts.data ?? {},
    };
    this.pendingThoughts.set(req.id, req);
    this.outbox.push(req);
    if (agent) agent.pendingThought = req.id;
    return req;
  }

  /** Holt neue Anfragen ab (für den Server). */
  takeThoughtRequests(): ThoughtRequest[] {
    const out = this.outbox;
    this.outbox = [];
    return out;
  }

  /** Nimmt eine Antwort entgegen; sie wird im nächsten Tick angewendet. */
  submitThought(result: ThoughtResult): void {
    this.inbox.push(result);
  }

  // ---------------- Ansichten ----------------

  lite(a: Agent): AgentLite {
    return {
      id: a.id,
      name: a.name,
      x: a.x,
      y: a.y,
      action: a.task?.kind ?? 'idle',
      child: this.isChild(a),
      hue: personalityHue(a.personality),
      partnerId: a.partnerId,
      thinking: a.pendingThought !== null,
    };
  }

  detail(id: number): AgentDetail | null {
    const a = this.agents.get(id);
    if (!a) return null;
    const home = a.homeId !== null ? this.buildings.get(a.homeId) : undefined;
    const settlement = home?.settlementId != null ? this.settlements.get(home.settlementId) : undefined;
    const r2 = (v: number): number => Math.round(v * 100) / 100;
    const relations = Object.entries(a.relations)
      .map(([oid, aff]) => ({ id: Number(oid), name: this.nameOf(Number(oid)), affection: r2(aff) }))
      .sort((x, y) => y.affection - x.affection)
      .slice(0, 8);
    return {
      ...this.lite(a),
      ageYears: Math.floor(this.ageYears(a)),
      health: r2(a.health),
      personality: {
        curiosity: r2(a.personality.curiosity),
        diligence: r2(a.personality.diligence),
        sociability: r2(a.personality.sociability),
        melancholy: r2(a.personality.melancholy),
      },
      needs: {
        hunger: r2(a.needs.hunger),
        energy: r2(a.needs.energy),
        loneliness: r2(a.needs.loneliness),
        boredom: r2(a.needs.boredom),
        meaning: r2(a.needs.meaning),
      },
      inventory: { ...a.inventory },
      goal: a.goal,
      thought: a.thought,
      memory: [...a.memory],
      relations,
      parents: a.parents,
      parentNames: a.parents.map((p) => this.nameOf(p)),
      childrenIds: a.children,
      homeId: a.homeId,
      settlementName: settlement?.name ?? null,
      generation: a.generation,
    };
  }

  buildingView(b: Building): BuildingView {
    return {
      id: b.id,
      kind: b.kind,
      x: b.x,
      y: b.y,
      progress: Math.round(b.progress * 100) / 100,
      ownerId: b.ownerId,
      settlementId: b.settlementId,
      name: b.name,
    };
  }

  settlementView(s: Settlement): SettlementView {
    let count = 0;
    for (const b of this.buildings.values()) if (b.settlementId === s.id) count++;
    return { id: s.id, name: s.name, x: s.x, y: s.y, foundedDay: s.foundedDay, buildingCount: count };
  }

  snapshot(tickMs: number): SnapshotMessage {
    return {
      type: 'snapshot',
      width: this.map.width,
      height: this.map.height,
      seed: this.seed,
      tickMs,
      dayTicks: DAY_TICKS,
      terrain: encodeBytes(this.map.terrain),
      resources: encodeBytes(this.map.resources),
      clock: this.clock(),
      agents: [...this.agents.values()].map((a) => this.lite(a)),
      buildings: [...this.buildings.values()].map((b) => this.buildingView(b)),
      settlements: [...this.settlements.values()].map((s) => this.settlementView(s)),
      chronicle: this.chronicle.slice(-60),
      stats: { ...this.stats },
    };
  }

  // ---------------- Deltas ----------------

  private resetTracking(): void {
    this.sentLite.clear();
    for (const a of this.agents.values()) this.sentLite.set(a.id, JSON.stringify(this.lite(a)));
    this.removedAgents = [];
    this.dirtyBuildings.clear();
    this.removedBuildings = [];
    this.removedSettlements = [];
    this.dirtySettlements.clear();
    this.newChronicle = [];
    this.map.dirtyResources.clear();
    this.lastStats = JSON.stringify(this.stats);
  }

  private collectDelta(): DeltaMessage {
    const delta: DeltaMessage = { type: 'delta', clock: this.clock() };

    const changed: AgentLite[] = [];
    for (const a of this.agents.values()) {
      const lite = this.lite(a);
      const key = JSON.stringify(lite);
      if (this.sentLite.get(a.id) !== key) {
        this.sentLite.set(a.id, key);
        changed.push(lite);
      }
    }
    if (changed.length) delta.agents = changed;
    if (this.removedAgents.length) {
      delta.removedAgents = this.removedAgents;
      this.removedAgents = [];
    }

    if (this.dirtyBuildings.size) {
      delta.buildings = [];
      for (const id of this.dirtyBuildings) {
        const b = this.buildings.get(id);
        if (b) delta.buildings.push(this.buildingView(b));
      }
      this.dirtyBuildings.clear();
    }
    if (this.removedBuildings.length) {
      delta.removedBuildings = this.removedBuildings;
      this.removedBuildings = [];
    }
    if (this.removedSettlements.length) {
      delta.removedSettlements = this.removedSettlements;
      this.removedSettlements = [];
    }
    if (this.dirtySettlements.size) {
      delta.settlements = [];
      for (const id of this.dirtySettlements) {
        const s = this.settlements.get(id);
        if (s) delta.settlements.push(this.settlementView(s));
      }
      this.dirtySettlements.clear();
    }

    if (this.map.dirtyResources.size) {
      const res: number[] = [];
      for (const i of this.map.dirtyResources) res.push(i, this.map.resources[i]);
      delta.resources = res;
      this.map.dirtyResources.clear();
    }

    if (this.newChronicle.length) {
      delta.chronicle = this.newChronicle;
      this.newChronicle = [];
    }

    let completed = 0;
    for (const b of this.buildings.values()) if (b.progress >= 1) completed++;
    this.stats.buildings = completed;
    this.stats.population = this.agents.size;
    const statsKey = JSON.stringify(this.stats);
    if (statsKey !== this.lastStats) {
      this.lastStats = statsKey;
      delta.stats = { ...this.stats };
    }
    return delta;
  }
}
