import type {
  AgentDetail,
  AgentLite,
  BuildingView,
  ClockView,
  DeltaMessage,
  Inventory,
  InventionView,
  MarkerView,
  SettlementView,
  SnapshotMessage,
} from '../../shared/types.js';
import { decodeBytes, encodeBytes } from '../../shared/types.js';
import { Agent, emptyInventory, freshNeeds, personalityHue } from './agent.js';
import { agentTick } from './ai.js';
import { ADULT_AGE, DAY_TICKS, INITIAL_SETTLERS, MAP_SIZE, YEAR_DAYS, YEAR_TICKS } from './config.js';
import type { Wish } from './faith.js';
import { type Invention, inventionView } from './inventions.js';
import { BASE_CONCEPTS, bestWord, conceptEmoji, type Lexicon, type Phonology } from './language.js';
import { GameMap, generateMap } from './map.js';
import { Rng, RngState } from './rng.js';
import { applyThought, dailyLife, personaOf, perTickLife, spawnAgent } from './society.js';
import type { ThoughtAnswer, ThoughtKind, ThoughtRequest, ThoughtResult } from './thoughts.js';

export interface Building {
  id: number;
  inventionId: number;
  x: number;
  y: number;
  progress: number;
  ownerId: number | null;
  settlementId: number | null;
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
  /** Farbe der Gruppe (von der Gründerfigur) */
  hue: number;
}

/** Ein gemeinsamer Überfall einer Gruppe auf eine andere Siedlung */
export interface Raid {
  id: number;
  leaderId: number;
  fromSettlement: number | null;
  targetSettlement: number;
  members: number[];
  startTick: number;
  endTick: number;
}

export interface Marker {
  id: number;
  kind: 'grave';
  x: number;
  y: number;
  tick: number;
}

export interface WorldOptions {
  seed: number;
  width?: number;
  height?: number;
  settlers?: number;
}

export interface WorldStats {
  births: number;
  deaths: number;
  killed: number;
}

const DAWN = 0.22;
const DUSK = 0.86;
/** Die Welt beginnt am Morgen. */
const START_OFFSET = Math.floor(DAY_TICKS * 0.3);
/** So lange bleiben Sprech- und Gedankenblasen sichtbar (Ticks) */
const SAY_TICKS = 4;
const BUBBLE_TICKS = 6;

export const SAVE_VERSION = 4;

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
  inventions: Invention[];
  raids: Raid[];
  markers: Marker[];
  wishes: Wish[];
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
  readonly inventions = new Map<number, Invention>();
  readonly raids = new Map<number, Raid>();
  readonly markers = new Map<number, Marker>();
  /** Wünsche an die Schöpfer (gesammelt, nicht Teil der Zuschaueransicht) */
  wishes: Wish[] = [];
  /** Feldindex -> Gebäude-ID */
  readonly buildingAt = new Map<number, number>();
  stats: WorldStats = { births: 0, deaths: 0, killed: 0 };
  deceased: Record<number, string> = {};
  nextIds = { agent: 1, building: 1, settlement: 1, invention: 1, thought: 1, raid: 1, marker: 1, wish: 1 };
  emptySince: number | null = null;

  /** Interne Ereignisse – nur für Server-Logs und das Simulationsskript, nicht für Zuschauer */
  readonly events: string[] = [];
  /** Optionaler Empfänger für Ereignisse (z. B. console.log) */
  onEvent: ((text: string) => void) | null = null;

  readonly pendingThoughts = new Map<number, ThoughtRequest>();
  private outbox: ThoughtRequest[] = [];
  private inbox: ThoughtResult[] = [];

  // --- Änderungsverfolgung für Deltas ---
  private sentLite = new Map<number, string>();
  private removedAgents: number[] = [];
  private dirtyBuildings = new Set<number>();
  private removedBuildings: number[] = [];
  private dirtySettlements = new Set<number>();
  private removedSettlements: number[] = [];
  private dirtyInventions = new Set<number>();
  private removedInventions: number[] = [];
  private dirtyMarkers = new Set<number>();
  private removedMarkers: number[] = [];

  private constructor(seed: number, map: GameMap, rng: Rng) {
    this.seed = seed;
    this.map = map;
    this.rng = rng;
  }

  static create(opts: WorldOptions): World {
    const map = generateMap(opts.seed, opts.width ?? MAP_SIZE, opts.height ?? MAP_SIZE);
    const world = new World(opts.seed, map, new Rng(opts.seed));
    world.spawnSettlers(opts.settlers ?? INITIAL_SETTLERS);
    world.resetTracking();
    return world;
  }

  static fromSave(save: SavedWorld): World {
    if (save.version !== SAVE_VERSION) throw new Error(`Unbekannte Spielstand-Version ${save.version}`);
    const map = new GameMap(save.width, save.height, decodeBytes(save.terrain), decodeBytes(save.resources));
    const w = new World(save.seed, map, new Rng(save.rng));
    w.tick = save.tick;
    for (const a of save.agents) w.agents.set(a.id, a);
    for (const b of save.buildings) {
      w.buildings.set(b.id, b);
      w.buildingAt.set(map.idx(b.x, b.y), b.id);
    }
    for (const s of save.settlements) w.settlements.set(s.id, s);
    for (const i of save.inventions) w.inventions.set(i.id, i);
    for (const r of save.raids) w.raids.set(r.id, r);
    for (const m of save.markers) w.markers.set(m.id, m);
    w.wishes = save.wishes;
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
      agents: [...this.agents.values()].map((a) => structuredClone(a)),
      buildings: [...this.buildings.values()].map((b) => ({ ...b })),
      settlements: [...this.settlements.values()].map((s) => structuredClone(s)),
      inventions: [...this.inventions.values()].map((i) => structuredClone(i)),
      raids: [...this.raids.values()].map((r) => structuredClone(r)),
      markers: [...this.markers.values()].map((m) => ({ ...m })),
      wishes: this.wishes.map((x) => ({ ...x, by: [...x.by] })),
      stats: { ...this.stats },
      deceased: { ...this.deceased },
      nextIds: { ...this.nextIds },
      pendingThoughts: [...this.pendingThoughts.values()].map((r) => structuredClone(r)),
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
    return { tick: this.tick, day: this.day, year: Math.floor((this.day - 1) / YEAR_DAYS) + 1, timeOfDay: this.timeOfDay };
  }

  ageYears(a: Agent): number {
    return (this.tick - a.birthTick) / YEAR_TICKS;
  }

  isChild(a: Agent): boolean {
    return this.ageYears(a) < ADULT_AGE;
  }

  // ---------------- Hauptschleife ----------------

  step(): DeltaMessage {
    this.tick++;

    if (this.inbox.length > 0) {
      const results = this.inbox;
      this.inbox = [];
      for (const r of results) applyThought(this, r);
    }

    for (const a of [...this.agents.values()]) {
      if (this.agents.has(a.id)) agentTick(this, a);
    }
    perTickLife(this);

    if ((this.tick + START_OFFSET) % DAY_TICKS === 0) dailyLife(this);

    this.map.regrow(this.rng, 64);

    if (this.agents.size === 0) {
      if (this.emptySince === null) this.emptySince = this.tick;
      else if (this.tick - this.emptySince >= DAY_TICKS / 2) {
        this.spawnSettlers(INITIAL_SETTLERS);
        this.emptySince = null;
      }
    }

    return this.collectDelta();
  }

  // ---------------- Figuren ----------------

  spawnSettlers(count: number): void {
    const spot = this.findSpawnSpot();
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
      spawnAgent(this, x, y, this.rng.int(18, 30) + this.rng.next(), null);
    }
    this.log(`👣 ${count} Menschen kommen ohne Besitz und ohne Sprache an`);
  }

  createAgent(init: {
    name: string;
    x: number;
    y: number;
    birthTick: number;
    personality: Agent['personality'];
    parents: number[];
    generation: number;
    phonology: Phonology;
    lexicon: Lexicon;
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
      items: {},
      relations: {},
      partnerId: null,
      parents: init.parents,
      children: [],
      memory: [],
      thought: '',
      task: null,
      intent: null,
      nextIntentTick: this.tick + this.rng.int(5, 60),
      homeId: null,
      generation: init.generation,
      lastChildTick: -1e9,
      pendingThought: null,
      loveCooldown: 0,
      lastAction: 'idle',
      sameActionCount: 0,
      lastMaterial: null,
      knows: [],
      project: null,
      lexicon: init.lexicon,
      phonology: init.phonology,
      say: null,
      sayUntil: 0,
      bubble: null,
      bubbleUntil: 0,
      pioneerSite: null,
      avoid: [],
      reactionCooldown: 0,
      raidId: null,
      faith: 0.5,
      wishCooldown: this.tick + DAY_TICKS,
    };
    this.agents.set(a.id, a);
    return a;
  }

  removeAgent(a: Agent): void {
    this.agents.delete(a.id);
    this.deceased[a.id] = a.name;
    const ids = Object.keys(this.deceased);
    if (ids.length > 400) delete this.deceased[Number(ids[0])];
    this.removedAgents.push(a.id);
    this.sentLite.delete(a.id);
    for (const other of this.agents.values()) {
      delete other.relations[a.id];
      if (other.task?.targetId === a.id) other.task = null;
    }
  }

  nameOf(id: number): string {
    return this.agents.get(id)?.name ?? this.deceased[id] ?? '?';
  }

  showSay(a: Agent, text: string): void {
    a.say = text;
    a.sayUntil = this.tick + SAY_TICKS;
  }

  showBubble(a: Agent, text: string): void {
    a.bubble = text;
    a.bubbleUntil = this.tick + BUBBLE_TICKS;
  }

  log(text: string): void {
    const line = `Tag ${this.day}: ${text}`;
    this.events.push(line);
    if (this.events.length > 100) this.events.splice(0, this.events.length - 100);
    this.onEvent?.(line);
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

  // ---------------- Bauwerke, Siedlungen, Erfindungen ----------------

  addBuilding(inventionId: number, x: number, y: number, ownerId: number | null): Building {
    const b: Building = {
      id: this.nextIds.building++,
      inventionId,
      x,
      y,
      progress: 0,
      ownerId,
      settlementId: null,
      abandonedDays: 0,
    };
    this.buildings.set(b.id, b);
    this.buildingAt.set(this.map.idx(x, y), b.id);
    this.dirtyBuildings.add(b.id);
    return b;
  }

  removeBuilding(b: Building): void {
    this.buildings.delete(b.id);
    if (this.buildingAt.get(this.map.idx(b.x, b.y)) === b.id) this.buildingAt.delete(this.map.idx(b.x, b.y));
    this.dirtyBuildings.delete(b.id);
    this.removedBuildings.push(b.id);
    for (const a of this.agents.values()) if (a.homeId === b.id) a.homeId = null;
  }

  markBuildingDirty(b: Building): void {
    this.dirtyBuildings.add(b.id);
  }

  addSettlement(name: string, x: number, y: number, hue = 30): Settlement {
    const s: Settlement = { id: this.nextIds.settlement++, name, x, y, foundedDay: this.day, stock: emptyInventory(), hue };
    this.settlements.set(s.id, s);
    this.dirtySettlements.add(s.id);
    return s;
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
  }

  addMarker(kind: Marker['kind'], x: number, y: number): Marker {
    const m: Marker = { id: this.nextIds.marker++, kind, x, y, tick: this.tick };
    this.markers.set(m.id, m);
    this.dirtyMarkers.add(m.id);
    return m;
  }

  removeMarker(m: Marker): void {
    this.markers.delete(m.id);
    this.dirtyMarkers.delete(m.id);
    this.removedMarkers.push(m.id);
  }

  /** Gruppe (Siedlung) einer Figur über ihr Zuhause */
  groupOf(a: Agent): number | null {
    const home = a.homeId !== null ? this.buildings.get(a.homeId) : undefined;
    return home?.settlementId ?? null;
  }

  addInvention(inv: Invention): void {
    this.inventions.set(inv.id, inv);
    this.dirtyInventions.add(inv.id);
  }

  removeInvention(inv: Invention): void {
    this.inventions.delete(inv.id);
    this.dirtyInventions.delete(inv.id);
    this.removedInventions.push(inv.id);
  }

  // ---------------- Gedanken-Worker ----------------

  requestThought(
    kind: ThoughtKind,
    agent: Agent | null,
    situation: string,
    choices: string[],
    fallback: ThoughtAnswer,
    opts: { priority?: number; data?: Record<string, number | string> } = {},
  ): ThoughtRequest {
    const req: ThoughtRequest = {
      id: this.nextIds.thought++,
      kind,
      agentId: agent?.id ?? null,
      priority: opts.priority ?? 1,
      persona: agent ? personaOf(this, agent) : null,
      situation,
      choices,
      fallback,
      data: opts.data ?? {},
    };
    this.pendingThoughts.set(req.id, req);
    this.outbox.push(req);
    if (agent) agent.pendingThought = req.id;
    return req;
  }

  takeThoughtRequests(): ThoughtRequest[] {
    const out = this.outbox;
    this.outbox = [];
    return out;
  }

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
      say: a.sayUntil >= this.tick ? a.say : null,
      bubble: a.bubbleUntil >= this.tick ? a.bubble : null,
      groupHue: this.groupHue(a),
      hurt: a.health < 0.4,
    };
  }

  private groupHue(a: Agent): number | null {
    const g = this.groupOf(a);
    return g !== null ? (this.settlements.get(g)?.hue ?? null) : null;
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
    const emojiOf = (c: string): string => conceptEmoji(c, (iid) => this.inventions.get(iid)?.emoji);
    const words = Object.keys(a.lexicon)
      .filter((c) => c.startsWith('inv:') || BASE_CONCEPTS.some((b) => b.id === c))
      .map((c) => ({ emoji: emojiOf(c), word: bestWord(a.lexicon, c) ?? '' }))
      .filter((x) => x.word)
      .slice(0, 16);
    return {
      ...this.lite(a),
      ageYears: Math.floor(this.ageYears(a)),
      health: r2(a.health),
      personality: {
        curiosity: r2(a.personality.curiosity),
        diligence: r2(a.personality.diligence),
        sociability: r2(a.personality.sociability),
        melancholy: r2(a.personality.melancholy),
        temper: r2(a.personality.temper),
      },
      needs: {
        hunger: r2(a.needs.hunger),
        energy: r2(a.needs.energy),
        loneliness: r2(a.needs.loneliness),
        boredom: r2(a.needs.boredom),
        meaning: r2(a.needs.meaning),
      },
      inventory: { ...a.inventory },
      items: Object.entries(a.items).map(([iid, count]) => ({ inventionId: Number(iid), count })),
      thought: a.thought,
      intent: a.intent?.emoji ?? null,
      memory: a.memory.map((m) => m.e),
      relations,
      parents: a.parents,
      parentNames: a.parents.map((p) => this.nameOf(p)),
      childrenIds: a.children,
      knows: [...a.knows],
      project: a.project,
      words,
      faith: r2(a.faith),
      generation: a.generation,
      settlementName: settlement?.name ?? null,
    };
  }

  buildingView(b: Building): BuildingView {
    return {
      id: b.id,
      inventionId: b.inventionId,
      x: b.x,
      y: b.y,
      progress: Math.round(b.progress * 100) / 100,
      ownerId: b.ownerId,
      settlementId: b.settlementId,
    };
  }

  settlementView(s: Settlement): SettlementView {
    return { id: s.id, name: s.name, x: s.x, y: s.y, hue: s.hue };
  }

  markerView(m: Marker): MarkerView {
    return { id: m.id, kind: m.kind, x: m.x, y: m.y };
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
      inventions: [...this.inventions.values()].map((i) => inventionView(i)),
      markers: [...this.markers.values()].map((m) => this.markerView(m)),
    };
  }

  // ---------------- Deltas ----------------

  private resetTracking(): void {
    this.sentLite.clear();
    for (const a of this.agents.values()) this.sentLite.set(a.id, JSON.stringify(this.lite(a)));
    this.removedAgents = [];
    this.dirtyBuildings.clear();
    this.removedBuildings = [];
    this.dirtySettlements.clear();
    this.removedSettlements = [];
    this.dirtyInventions.clear();
    this.removedInventions = [];
    this.dirtyMarkers.clear();
    this.removedMarkers = [];
    this.map.dirtyResources.clear();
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
    // Erfindungen vor Bauwerken, damit der Client sie zuordnen kann
    if (this.dirtyInventions.size) {
      const list: InventionView[] = [];
      for (const id of this.dirtyInventions) {
        const inv = this.inventions.get(id);
        if (inv) list.push(inventionView(inv));
      }
      delta.inventions = list;
      this.dirtyInventions.clear();
    }
    if (this.removedInventions.length) {
      delta.removedInventions = this.removedInventions;
      this.removedInventions = [];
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
    if (this.dirtySettlements.size) {
      delta.settlements = [];
      for (const id of this.dirtySettlements) {
        const s = this.settlements.get(id);
        if (s) delta.settlements.push(this.settlementView(s));
      }
      this.dirtySettlements.clear();
    }
    if (this.removedSettlements.length) {
      delta.removedSettlements = this.removedSettlements;
      this.removedSettlements = [];
    }
    if (this.dirtyMarkers.size) {
      delta.markers = [];
      for (const id of this.dirtyMarkers) {
        const m = this.markers.get(id);
        if (m) delta.markers.push(this.markerView(m));
      }
      this.dirtyMarkers.clear();
    }
    if (this.removedMarkers.length) {
      delta.removedMarkers = this.removedMarkers;
      this.removedMarkers = [];
    }
    if (this.map.dirtyResources.size) {
      const res: number[] = [];
      for (const i of this.map.dirtyResources) res.push(i, this.map.resources[i]);
      delta.resources = res;
      this.map.dirtyResources.clear();
    }
    return delta;
  }
}
