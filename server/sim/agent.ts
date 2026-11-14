import type { ActionKind, BuildingKind, Inventory, Needs, Personality } from '../../shared/types.js';
import { MEMORY_SIZE } from './config.js';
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
  /** Maximale Lebensdauer der Aufgabe, danach wird sie abgebrochen */
  deadline: number;
  targetId?: number;
  buildingId?: number;
  buildKind?: BuildingKind;
  /** Gesprächspartner wartet auf uns (wir laufen nicht) */
  waiting?: boolean;
  /** Wasserfeld beim Fischen */
  wx?: number;
  wy?: number;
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
  /** Zuneigung zu anderen Figuren, 0–1 */
  relations: Record<number, number>;
  partnerId: number | null;
  parents: number[];
  children: number[];
  memory: string[];
  goal: string;
  thought: string;
  task: Task | null;
  homeId: number | null;
  generation: number;
  lastChildTick: number;
  /** Ausstehende Anfrage an den Gedanken-Worker */
  pendingThought: number | null;
  /** Frühester Tick für die nächste Lebenskrise */
  crisisCooldown: number;
  /** Frühester Tick für das nächste Liebesgeständnis */
  loveCooldown: number;
  /** Letzte abgeschlossene Tätigkeit und wie oft sie in Folge gemacht wurde (für Monotonie) */
  lastAction: ActionKind;
  sameActionCount: number;
  /** Ort, an dem die Figur eine neue Siedlung gründen will */
  pioneerSite: [number, number] | null;
}

export function emptyInventory(): Inventory {
  return { wood: 0, stone: 0, fish: 0, berries: 0 };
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
  };
}

/** Farbton aus der Persönlichkeit, damit ähnliche Figuren ähnlich aussehen. */
export function personalityHue(p: Personality): number {
  return Math.round((p.curiosity * 140 + p.sociability * 120 + p.diligence * 60 + p.melancholy * 40) % 360);
}

export function addMemory(agent: Agent, text: string): void {
  if (agent.memory[agent.memory.length - 1] === text) return;
  agent.memory.push(text);
  if (agent.memory.length > MEMORY_SIZE) agent.memory.splice(0, agent.memory.length - MEMORY_SIZE);
}

export function foodCount(inv: Inventory): number {
  return inv.fish + inv.berries;
}

export function affection(agent: Agent, otherId: number): number {
  return agent.relations[otherId] ?? 0;
}

/** Sind zwei Figuren eng verwandt (Eltern, Kinder, Geschwister)? */
export function areRelated(a: Agent, b: Agent): boolean {
  if (a.parents.includes(b.id) || b.parents.includes(a.id)) return true;
  return a.parents.some((p) => b.parents.includes(p));
}
