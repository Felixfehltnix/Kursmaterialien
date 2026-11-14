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

// ---------- Materialien und Erfindungen ----------

export type Material = 'wood' | 'stone' | 'fiber' | 'fish' | 'berries';
export const MATERIALS: readonly Material[] = ['wood', 'stone', 'fiber', 'fish', 'berries'];
export const MATERIAL_EMOJI: Record<Material, string> = {
  wood: '🪵',
  stone: '🪨',
  fiber: '🌾',
  fish: '🐟',
  berries: '🫐',
};

/** Bauwerk (steht in der Welt), Werkzeug (wird getragen), Essen (wird verzehrt) */
export type InventionKind = 'structure' | 'tool' | 'food';

/** Wozu eine Erfindung gedacht ist. Ob sie dafür taugt, entscheidet die Physik. */
export type Purpose =
  | 'shelter'
  | 'warmth'
  | 'storage'
  | 'fishing'
  | 'gathering'
  | 'carrying'
  | 'community'
  | 'beauty'
  | 'food'
  | 'weapon'
  | 'defense';

export const PURPOSES: readonly Purpose[] = [
  'shelter',
  'warmth',
  'storage',
  'fishing',
  'gathering',
  'carrying',
  'community',
  'beauty',
  'food',
  'weapon',
  'defense',
];

export const PURPOSE_EMOJI: Record<Purpose, string> = {
  shelter: '⛺',
  warmth: '🔥',
  storage: '📦',
  fishing: '🎣',
  gathering: '🪓',
  carrying: '🧺',
  community: '⭕',
  beauty: '🗿',
  food: '🍲',
  weapon: '🗡️',
  defense: '🛡️',
};

export type MaterialMap = Partial<Record<Material, number>>;

export interface InventionView {
  id: number;
  emoji: string;
  kind: InventionKind;
  purpose: Purpose;
  materials: MaterialMap;
}

// ---------- Figuren ----------

export type ActionKind =
  | 'wander'
  | 'explore'
  | 'gather'
  | 'fish'
  | 'forage'
  | 'eat'
  | 'sleep'
  | 'talk'
  | 'idle'
  | 'think'
  | 'build'
  | 'craft'
  | 'fight'
  | 'flee'
  | 'steal'
  | 'give'
  | 'raid'
  | 'pray';

export const ACTION_EMOJI: Record<ActionKind, string> = {
  wander: '🚶',
  explore: '🧭',
  gather: '🤲',
  fish: '🎣',
  forage: '🫐',
  eat: '😋',
  sleep: '😴',
  talk: '💬',
  idle: '🍃',
  think: '💭',
  build: '🔨',
  craft: '🛠️',
  fight: '⚔️',
  flee: '💨',
  steal: '🫳',
  give: '🎁',
  raid: '🚩',
  pray: '🙏',
};

export interface Personality {
  curiosity: number; // Neugier
  diligence: number; // Fleiß
  sociability: number; // Geselligkeit
  melancholy: number; // Melancholie
  temper: number; // Reizbarkeit
}

export interface Needs {
  hunger: number; // 0 = satt, 1 = verhungert fast
  energy: number; // 1 = ausgeruht, 0 = erschöpft
  loneliness: number; // 0 = verbunden, 1 = sehr einsam
  boredom: number; // 0 = beschäftigt, 1 = sehr gelangweilt
  meaning: number; // Sinn: 1 = erfüllt, 0 = leer
}

export type Inventory = Record<Material, number>;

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
  /** Wartet auf eine Antwort des Gedanken-Workers */
  thinking: boolean;
  /** Was die Figur gerade sagt (Emojis und eigene Wörter) */
  say: string | null;
  /** Gedankenblase (Emojis) */
  bubble: string | null;
  /** Farbton der eigenen Gruppe (Siedlung) oder null */
  groupHue: number | null;
  /** Verletzt (geringe Gesundheit) */
  hurt: boolean;
}

export interface RelationView {
  id: number;
  name: string;
  /** -1 (Feindschaft) bis 1 (Zuneigung) */
  affection: number;
}

export interface WordView {
  emoji: string;
  word: string;
}

/** Ausführliche Ansicht – nur für die ausgewählte Figur. */
export interface AgentDetail extends AgentLite {
  ageYears: number;
  health: number;
  personality: Personality;
  needs: Needs;
  inventory: Inventory;
  /** Getragene Werkzeuge und Essen (Erfindungs-ID -> Anzahl) */
  items: { inventionId: number; count: number }[];
  thought: string;
  intent: string | null;
  memory: string[];
  relations: RelationView[];
  parents: number[];
  parentNames: string[];
  childrenIds: number[];
  /** Bekannte Erfindungen */
  knows: number[];
  project: number | null;
  words: WordView[];
  /** Glaube an die Schöpfer, 0 (Zweifel) bis 1 (fromm) */
  faith: number;
  generation: number;
  settlementName: string | null;
}

export interface BuildingView {
  id: number;
  inventionId: number;
  x: number;
  y: number;
  /** 0–1, 1 = fertig gebaut */
  progress: number;
  ownerId: number | null;
  settlementId: number | null;
}

export interface SettlementView {
  id: number;
  /** Ein Wort aus der Sprache der Gründer */
  name: string;
  x: number;
  y: number;
  /** Farbe der Gruppe */
  hue: number;
}

/** Spuren in der Welt, die keine Erfindung sind (z. B. Gräber) */
export interface MarkerView {
  id: number;
  kind: 'grave';
  x: number;
  y: number;
}

export interface ClockView {
  tick: number;
  day: number;
  year: number;
  /** 0–1, Anteil des Tages (0 = Mitternacht, 0.5 = Mittag) */
  timeOfDay: number;
}

// ---------- Wünsche an die Schöpfer ----------

export type WishTopic =
  | 'nahrung'
  | 'tiere'
  | 'wetter'
  | 'material'
  | 'fähigkeit'
  | 'gemeinschaft'
  | 'frieden'
  | 'schönheit'
  | 'sinn'
  | 'sonstiges';

export const WISH_TOPICS: readonly WishTopic[] = [
  'nahrung',
  'tiere',
  'wetter',
  'material',
  'fähigkeit',
  'gemeinschaft',
  'frieden',
  'schönheit',
  'sinn',
  'sonstiges',
];

export interface WishView {
  id: number;
  /** Was die Figur "betet" – nur Emojis */
  emojis: string;
  /** Deutung als Umsetzungsidee für die Schöpfer */
  text: string;
  topic: WishTopic;
  /** Wie oft dieser Wunsch geäußert wurde */
  count: number;
  firstDay: number;
  lastDay: number;
  /** Namen der Betenden (zuletzt zuerst, höchstens 5) */
  by: string[];
}

// ---------- Nachrichten Server -> Client ----------

export interface SnapshotMessage {
  type: 'snapshot';
  width: number;
  height: number;
  seed: number;
  tickMs: number;
  dayTicks: number;
  /** Base64-kodiertes Uint8Array, ein Byte pro Feld (Terrain). */
  terrain: string;
  /** Base64-kodiertes Uint8Array, Rohstoffmenge pro Feld (0–255). */
  resources: string;
  clock: ClockView;
  agents: AgentLite[];
  buildings: BuildingView[];
  settlements: SettlementView[];
  inventions: InventionView[];
  markers: MarkerView[];
}

export interface DeltaMessage {
  type: 'delta';
  clock: ClockView;
  agents?: AgentLite[];
  removedAgents?: number[];
  buildings?: BuildingView[];
  removedBuildings?: number[];
  settlements?: SettlementView[];
  removedSettlements?: number[];
  inventions?: InventionView[];
  removedInventions?: number[];
  markers?: MarkerView[];
  removedMarkers?: number[];
  /** Flache Liste [index, wert, index, wert, …] geänderter Rohstofffelder */
  resources?: number[];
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
