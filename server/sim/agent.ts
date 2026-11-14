import type { ActionKind, Inventory, Material, Needs, Personality } from '../../shared/types.js';
import { MEMORY_SIZE } from './config.js';
import type { Lexicon, Phonology } from './language.js';
import { Rng } from './rng.js';

export interface Task {
  kind: ActionKind;
  /** Zielfeld */
  tx: number;
  ty: number;
  /** Verbleibender Weg (ohne aktuelles Feld). null = muss neu berechnet werden. */
  path: [number, number][] | null;
  /** Arbeitsdauer am Ziel in Ticks */
  workTicks: number;
  /** Bereits am Ziel gearbeitete Ticks */
  worked: number;
  /** Danach wird die Aufgabe abgebrochen */
  deadline: number;
  targetId?: number;
  buildingId?: number;
  inventionId?: number;
  material?: Material;
  /** Gesprächspartner wartet auf uns */
  waiting?: boolean;
  /** Wasserfeld beim Fischen */
  wx?: number;
  wy?: number;
}

/** Absicht, die das LLM (oder die Ersatzlogik) für eine Weile festlegt. */
export interface Intent {
  action: ActionKind;
  material?: Material;
  inventionId?: number;
  /** Ziel-Figur (teilen, wegnehmen, angreifen, versöhnen) */
  targetId?: number;
  /** Ziel-Siedlung (Überfall, Frieden) */
  settlementId?: number;
  /** Anzeige, z. B. "🎣" */
  emoji: string;
  until: number;
}

/** Erinnerung: Emoji für die Anzeige, Text für Prompts an das LLM. */
export interface Memory {
  e: string;
  t: string;
}

export interface Agent {
  id: number;
  name: string;
  birthTick: number;
  x: number;
  y: number;
  health: number;
  personality: Personality;
  needs: Needs;
  inventory: Inventory;
  /** Werkzeuge und zubereitetes Essen: Erfindungs-ID -> Anzahl */
  items: Record<number, number>;
  /** Haltung zu anderen Figuren: -1 (Feindschaft) bis 1 (Zuneigung) */
  relations: Record<number, number>;
  partnerId: number | null;
  parents: number[];
  children: number[];
  memory: Memory[];
  /** Letzter Gedanke als Emojis */
  thought: string;
  task: Task | null;
  intent: Intent | null;
  /** Wann die nächste Absicht erfragt wird */
  nextIntentTick: number;
  homeId: number | null;
  generation: number;
  lastChildTick: number;
  /** Ausstehende Anfrage an den Gedanken-Worker */
  pendingThought: number | null;
  loveCooldown: number;
  lastAction: ActionKind;
  sameActionCount: number;
  /** Zuletzt gesammeltes Material (Gesprächsthema) */
  lastMaterial: Material | null;
  /** Bekannte Erfindungen */
  knows: number[];
  /** Erfindung, an der die Figur gerade arbeitet (Material sammeln, bauen, herstellen) */
  project: number | null;
  lexicon: Lexicon;
  phonology: Phonology;
  /** Aktuelle Sprech- und Gedankenblase */
  say: string | null;
  sayUntil: number;
  bubble: string | null;
  bubbleUntil: number;
  /** Ort, an dem die Figur neu anfangen will (selbst gewählt) */
  pioneerSite: [number, number] | null;
  /** Figuren, die sie meidet */
  avoid: number[];
  /** Frühester Tick für die nächste Reaktion auf ein Unrecht */
  reactionCooldown: number;
  /** Teilnahme an einem Überfall */
  raidId: number | null;
  /** Glaube an die Schöpfer: 0 = Zweifel, 1 = fromm */
  faith: number;
  /** Frühester Tick für das nächste Gebet mit Wunsch */
  wishCooldown: number;
}

export function emptyInventory(): Inventory {
  return { wood: 0, stone: 0, fiber: 0, fish: 0, berries: 0 };
}

export function freshNeeds(): Needs {
  return { hunger: 0.2, energy: 0.9, loneliness: 0.3, boredom: 0.3, meaning: 0.7 };
}

export function randomPersonality(rng: Rng): Personality {
  return {
    curiosity: rng.next(),
    diligence: rng.next(),
    sociability: rng.next(),
    melancholy: rng.next() * 0.8,
    temper: rng.next() * 0.9,
  };
}

const clamp01 = (v: number): number => (v < 0 ? 0 : v > 1 ? 1 : v);

/**
 * Kinder erben eine Mischung der Persönlichkeitswerte ihrer Eltern:
 * pro Merkmal ein zufällig gewichtetes Mittel, plus kleine Mutation.
 */
export function inheritPersonality(rng: Rng, a: Personality, b: Personality, mutation = 0.08): Personality {
  const mix = (x: number, y: number): number => {
    const w = rng.next();
    return clamp01(x * w + y * (1 - w) + rng.gauss() * mutation);
  };
  return {
    curiosity: mix(a.curiosity, b.curiosity),
    diligence: mix(a.diligence, b.diligence),
    sociability: mix(a.sociability, b.sociability),
    melancholy: mix(a.melancholy, b.melancholy),
    temper: mix(a.temper, b.temper),
  };
}

/**
 * Begrenzt vom LLM vorgeschlagene Eigenschaften eines Kindes auf einen
 * plausiblen Bereich um die Eltern (Vererbung ist Physik, kein Wunschkonzert).
 */
export function constrainChildTraits(proposed: Personality, a: Personality, b: Personality, slack = 0.2): Personality {
  const fit = (v: number, x: number, y: number): number =>
    clamp01(Math.min(Math.max(v, Math.min(x, y) - slack), Math.max(x, y) + slack));
  return {
    curiosity: fit(proposed.curiosity, a.curiosity, b.curiosity),
    diligence: fit(proposed.diligence, a.diligence, b.diligence),
    sociability: fit(proposed.sociability, a.sociability, b.sociability),
    melancholy: fit(proposed.melancholy, a.melancholy, b.melancholy),
    temper: fit(proposed.temper, a.temper, b.temper),
  };
}

/** Farbton aus der Persönlichkeit, damit ähnliche Figuren ähnlich aussehen. */
export function personalityHue(p: Personality): number {
  return Math.round((p.curiosity * 140 + p.sociability * 120 + p.diligence * 60 + p.melancholy * 40 + p.temper * 30) % 360);
}

export function addMemory(agent: Agent, e: string, t: string): void {
  const last = agent.memory[agent.memory.length - 1];
  if (last && last.e === e) return;
  agent.memory.push({ e, t });
  if (agent.memory.length > MEMORY_SIZE) agent.memory.splice(0, agent.memory.length - MEMORY_SIZE);
}

/** Rohes Essen im Inventar */
export function rawFood(inv: Inventory): number {
  return inv.fish + inv.berries;
}

export function areRelated(a: Agent, b: Agent): boolean {
  if (a.parents.includes(b.id) || b.parents.includes(a.id)) return true;
  return a.parents.some((p) => b.parents.includes(p));
}

export function knows(a: Agent, inventionId: number): boolean {
  return a.knows.includes(inventionId);
}

/** Mehr Erfindungen kann sich eine Figur nicht merken; Neues verdrängt Altes. */
export const MAX_KNOWN = 12;

export function learn(a: Agent, inventionId: number): boolean {
  if (a.knows.includes(inventionId)) return false;
  a.knows.push(inventionId);
  while (a.knows.length > MAX_KNOWN) {
    // Ältestes Wissen vergessen – aber nicht das aktuelle Projekt oder Besitz
    const idx = a.knows.findIndex((k) => k !== a.project && !(a.items[k] > 0) && k !== inventionId);
    if (idx < 0) break;
    a.knows.splice(idx, 1);
  }
  return true;
}

export function forget(a: Agent, inventionId: number): void {
  a.knows = a.knows.filter((k) => k !== inventionId);
  if (a.project === inventionId) a.project = null;
  delete a.items[inventionId];
}
