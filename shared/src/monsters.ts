// Gegner: Werte, Verhalten, Erfahrung, Beute und wo sie leben.
// Aussehen und Bewegungen stehen im Client (client/src/figure/monsters.ts), hier nur die Spielwerte.

import type { DropEntry } from './drops.js';

export type Behaviour = 'passive' | 'aggressive';

/** Wo eine Art auf der Karte auftaucht. */
export type Habitat = 'meadow' | 'forest' | 'water' | 'clearing';

export interface MonsterDef {
  id: string;
  name: string;
  level: number;
  hp: number;
  atk: [number, number];
  def: number;
  /** Ausweichen und Treffsicherheit wie bei Figuren */
  flee: number;
  hit: number;
  /** Zeit zwischen zwei Angriffen in ms */
  attackDelay: number;
  /** Reichweite des Angriffs in Zellen */
  range: number;
  /** Millisekunden pro gerader Zelle beim Hüpfen (Figuren: 210 – Glibber sind gemächlich) */
  msPerCell: number;
  behaviour: Behaviour;
  /** Artgenossen in der Nähe helfen, wenn einer angegriffen wird */
  assist?: boolean;
  /** Wie weit ein Gegner von zu Hause weg verfolgt, bevor er umkehrt (Zellen) */
  leash: number;
  exp: { base: number; job: number };
  drops: DropEntry[];
  habitat: Habitat;
  /** Wie viele gleichzeitig auf der Karte sind */
  count: number;
  /** Wiederkehr nach dem Umfallen in ms */
  respawnMs: number;
  /**
   * Sammler: hebt auf, was in der Nähe am Boden liegt, und verdaut es langsam. Was noch nicht
   * verdaut ist, fällt beim Umfallen wieder heraus. Im Spiel wird nichts davon angezeigt.
   */
  looter?: { digestMs: number; capacity: number };
  /** Fähigkeiten von Zwischengegnern */
  boss?: { summon: string; summonCount: [number, number]; slam: { everyMs: number; radius: number; factor: number } };
}

/** Chance in Zehntausendsteln, z. B. p(15) = 15 %. */
const p = (percent: number): number => Math.round(percent * 100);

export const MONSTER_DEFS: Record<string, MonsterDef> = {
  glibber: {
    id: 'glibber', name: 'Glibber', level: 1, hp: 45, atk: [7, 10], def: 0, flee: 2, hit: 8,
    attackDelay: 1800, range: 1, msPerCell: 720, behaviour: 'passive', leash: 10,
    exp: { base: 6, job: 4 },
    drops: [{ itemId: 'glibberschleim', chance: p(90) }, { itemId: 'apfel', chance: p(15) }, { itemId: 'grashalm', chance: p(1) }, { itemId: 'glibberkern', chance: 1 }],
    habitat: 'meadow', count: 8, respawnMs: 30_000,
    looter: { digestMs: 20 * 60_000, capacity: 40 },
  },
  moosglibber: {
    id: 'moosglibber', name: 'Moosglibber', level: 5, hp: 140, atk: [16, 22], def: 3, flee: 8, hit: 22,
    attackDelay: 1700, range: 1, msPerCell: 740, behaviour: 'passive', assist: true, leash: 10,
    exp: { base: 24, job: 16 },
    drops: [{ itemId: 'moosschleim', chance: p(60) }, { itemId: 'pilzhut', chance: p(20) }, { itemId: 'apfel', chance: p(10) }, { itemId: 'kappe', chance: p(1) }, { itemId: 'mooskern', chance: 1 }],
    habitat: 'forest', count: 6, respawnMs: 40_000,
    looter: { digestMs: 20 * 60_000, capacity: 40 },
  },
  bachglibber: {
    id: 'bachglibber', name: 'Bachglibber', level: 10, hp: 320, atk: [30, 40], def: 6, flee: 40, hit: 38,
    attackDelay: 1600, range: 1, msPerCell: 660, behaviour: 'passive', leash: 8,
    exp: { base: 70, job: 48 },
    drops: [{ itemId: 'wasserschleim', chance: p(60) }, { itemId: 'seerosenbluete', chance: p(12) }, { itemId: 'apfel', chance: p(10) }, { itemId: 'faustschild', chance: p(0.8) }, { itemId: 'bachkern', chance: 2 }],
    habitat: 'water', count: 4, respawnMs: 60_000,
    looter: { digestMs: 30 * 60_000, capacity: 60 },
  },
  urglibber: {
    id: 'urglibber', name: 'Urglibber', level: 20, hp: 9000, atk: [60, 85], def: 12, flee: 10, hit: 60,
    attackDelay: 2400, range: 2, msPerCell: 900, behaviour: 'aggressive', leash: 9,
    exp: { base: 1400, job: 900 },
    drops: [{ itemId: 'glibberschleim', chance: p(100), min: 5, max: 10 }, { itemId: 'apfel', chance: p(100), min: 3, max: 5 }, { itemId: 'grosser-apfel', chance: p(50) }, { itemId: 'bluetenkrone', chance: p(3) }, { itemId: 'urkern', chance: p(0.5) }],
    habitat: 'clearing', count: 1, respawnMs: 2 * 60 * 60_000,
    looter: { digestMs: 2 * 60 * 60_000, capacity: 300 },
    boss: { summon: 'glibber', summonCount: [2, 4], slam: { everyMs: 9000, radius: 2, factor: 1.5 } },
  },
};

/**
 * Erscheinen: Ein Gegner fließt aus einer Pfütze zusammen (Zerfließen rückwärts). So lange
 * hüpft, sammelt und greift er noch nicht.
 */
export const EMERGE_MS = 1800;

/** So weit (Zellen) sieht ein Sammler Gegenstände am Boden. */
export const LOOT_SIGHT = 5;
/** Wie oft ein Sammler sich nach Gegenständen umschaut (ms, zufällig dazwischen). Gemächlich. */
export const LOOT_SCAN_MS: [number, number] = [3000, 6000];

/** Ab dieser Entfernung (Zellen) bemerken angriffslustige Gegner eine Figur. */
export const AGGRO_RANGE = 5;
