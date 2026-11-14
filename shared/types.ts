// Gemeinsame Typen für Server und Client.
// Alles hier muss JSON-serialisierbar bleiben.

export const Terrain = {
  Grass: 0,
  Forest: 1,
  Water: 2,
  Rock: 3,
  Sand: 4,
} as const;
export type Terrain = (typeof Terrain)[keyof typeof Terrain];

export const TERRAIN_NAMES = ['Gras', 'Wald', 'Wasser', 'Fels', 'Sand'] as const;

export type ActionKind =
  | 'wander'
  | 'explore'
  | 'gatherWood'
  | 'gatherStone'
  | 'fish'
  | 'forage'
  | 'eat'
  | 'sleep'
  | 'talk'
  | 'idle'
  | 'build';

export const ACTION_LABELS: Record<ActionKind, string> = {
  wander: 'wandert umher',
  explore: 'erkundet',
  gatherWood: 'sammelt Holz',
  gatherStone: 'sammelt Steine',
  fish: 'fischt',
  forage: 'pflückt Beeren',
  eat: 'isst',
  sleep: 'schläft',
  talk: 'redet',
  idle: 'tut nichts',
  build: 'baut',
};

export type BuildingKind = 'campfire' | 'hut' | 'storage' | 'dock' | 'statue';

export const BUILDING_LABELS: Record<BuildingKind, string> = {
  campfire: 'Feuerstelle',
  hut: 'Hütte',
  storage: 'Lager',
  dock: 'Steg',
  statue: 'Statue',
};

export interface Personality {
  curiosity: number; // Neugier
  diligence: number; // Fleiß
  sociability: number; // Geselligkeit
  melancholy: number; // Melancholie
}

export interface Needs {
  hunger: number; // 0 = satt, 1 = verhungert fast
  energy: number; // 1 = ausgeruht, 0 = erschöpft
  loneliness: number; // 0 = verbunden, 1 = sehr einsam
  boredom: number; // 0 = beschäftigt, 1 = sehr gelangweilt
  meaning: number; // Sinn: 1 = erfüllt, 0 = Lebenskrise
}

export interface Inventory {
  wood: number;
  stone: number;
  fish: number;
  berries: number;
}

/** Kompakte Ansicht einer Figur, wird bei Änderungen in jedem Tick gesendet. */
export interface AgentLite {
  id: number;
  name: string;
  x: number;
  y: number;
  action: ActionKind;
  child: boolean;
  /** Farbton 0–360 für die Darstellung, aus der Persönlichkeit abgeleitet. */
  hue: number;
  partnerId: number | null;
  /** true, solange die Figur auf eine Antwort des Gedanken-Workers wartet. */
  thinking: boolean;
}

export interface RelationView {
  id: number;
  name: string;
  affection: number;
}

/** Ausführliche Ansicht für die Seitenleiste – nur für die ausgewählte Figur. */
export interface AgentDetail extends AgentLite {
  ageYears: number;
  health: number;
  personality: Personality;
  needs: Needs;
  inventory: Inventory;
  goal: string;
  thought: string;
  memory: string[];
  relations: RelationView[];
  parents: number[];
  /** Namen der Eltern (auch verstorbener) */
  parentNames: string[];
  childrenIds: number[];
  homeId: number | null;
  settlementName: string | null;
  generation: number;
}

export interface BuildingView {
  id: number;
  kind: BuildingKind;
  x: number;
  y: number;
  /** 0–1, 1 = fertig gebaut */
  progress: number;
  ownerId: number | null;
  settlementId: number | null;
  name: string | null;
}

export interface SettlementView {
  id: number;
  name: string;
  x: number;
  y: number;
  foundedDay: number;
  buildingCount: number;
}

export type ChronicleKind =
  | 'birth'
  | 'death'
  | 'love'
  | 'building'
  | 'settlement'
  | 'statue'
  | 'crisis'
  | 'arrival'
  | 'diary'
  | 'misc';

export interface ChronicleEntry {
  id: number;
  tick: number;
  day: number;
  kind: ChronicleKind;
  text: string;
}

export interface WorldStats {
  population: number;
  births: number;
  deaths: number;
  buildings: number;
  settlements: number;
}

export interface ClockView {
  tick: number;
  day: number;
  year: number;
  /** 0–1, Anteil des Tages (0 = Mitternacht, 0.5 = Mittag) */
  timeOfDay: number;
}

// ---------- Nachrichten Server -> Client ----------

export interface SnapshotMessage {
  type: 'snapshot';
  width: number;
  height: number;
  seed: number;
  tickMs: number;
  /** Ticks pro Spieltag */
  dayTicks: number;
  /** Base64-kodiertes Uint8Array, ein Byte pro Feld (Terrain). */
  terrain: string;
  /** Base64-kodiertes Uint8Array, Rohstoffmenge pro Feld (0–255). */
  resources: string;
  clock: ClockView;
  agents: AgentLite[];
  buildings: BuildingView[];
  settlements: SettlementView[];
  chronicle: ChronicleEntry[];
  stats: WorldStats;
}

export interface DeltaMessage {
  type: 'delta';
  clock: ClockView;
  /** Neue oder geänderte Figuren */
  agents?: AgentLite[];
  /** Entfernte Figuren (gestorben) */
  removedAgents?: number[];
  buildings?: BuildingView[];
  removedBuildings?: number[];
  removedSettlements?: number[];
  settlements?: SettlementView[];
  /** Flache Liste [index, wert, index, wert, …] geänderter Rohstofffelder */
  resources?: number[];
  chronicle?: ChronicleEntry[];
  stats?: WorldStats;
}

export interface AgentDetailMessage {
  type: 'agentDetail';
  agent: AgentDetail | null;
}

export type ServerMessage = SnapshotMessage | DeltaMessage | AgentDetailMessage;

// ---------- Nachrichten Client -> Server ----------

export interface SelectMessage {
  type: 'select';
  id: number | null;
}

export type ClientMessage = SelectMessage;

// ---------- Hilfsfunktionen ----------

export function encodeBytes(bytes: Uint8Array): string {
  if (typeof Buffer !== 'undefined') {
    return Buffer.from(bytes.buffer, bytes.byteOffset, bytes.byteLength).toString('base64');
  }
  let s = '';
  for (let i = 0; i < bytes.length; i++) s += String.fromCharCode(bytes[i]);
  return btoa(s);
}

export function decodeBytes(b64: string): Uint8Array {
  if (typeof Buffer !== 'undefined') {
    return new Uint8Array(Buffer.from(b64, 'base64'));
  }
  const s = atob(b64);
  const out = new Uint8Array(s.length);
  for (let i = 0; i < s.length; i++) out[i] = s.charCodeAt(i);
  return out;
}
