// Gegner: Werte, Verhalten, Erfahrung, Beute und wo sie leben.
// Aussehen und Bewegungen stehen im Client (client/src/figure/monsters.ts), hier nur die Spielwerte.

import type { DropEntry } from './drops.js';

/** passive: wehrt sich nur; aggressive: greift von selbst an; stationary: bewegt sich nie und wehrt sich nie (Kokon). */
export type Behaviour = 'passive' | 'aggressive' | 'stationary';

/** Wo eine Art auf der Karte auftaucht. */
/** edge: Wiese am Waldrand; edgeFar: Waldrand weit weg vom Start (Lichtung des Raupenbosses). */
export type Habitat = 'meadow' | 'forest' | 'water' | 'clearing' | 'edge' | 'edgeFar';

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
  /** Richtwert, wie viele gleichzeitig auf einer Karte leben (wo und wie viele, legt die Karte fest: MapData.spawns) */
  count: number;
  /** Wiederkehr nach dem Umfallen in ms */
  respawnMs: number;
  /**
   * Sammler: hebt auf, was in der Nähe am Boden liegt, und verdaut es langsam. Was noch nicht
   * verdaut ist, fällt beim Umfallen wieder heraus. Im Spiel wird nichts davon angezeigt.
   */
  looter?: { digestMs: number; capacity: number };
  /** Fähigkeiten von Zwischengegnern */
  boss?: { summon: string; summonCount: [number, number]; slam?: { everyMs: number; radius: number; factor: number } };
  /** Verwandlung von selbst (Raupe → Kokon): Chance pro Minute, nur in Ruhe */
  metamorph?: { chancePerMin: number; into: string; ms: number };
  /** Schlüpfen (nur bei Kokons, die aus einer Verwandlung entstanden sind) */
  hatch?: { afterMs: number; into: string; ms: number; maxAlive: number };
  /** Gestaltwechsel im Kampf: bei einem HP-Anteil oder nach einer Zeit; HP und Schaden gehen mit */
  phase?: { atShare?: number; afterMs?: number; into: string; kind: 'spin' | 'hatch'; ms: number };
  /** Nimmt nur diesen Anteil des Schadens (Riesenkokon) */
  damageTaken?: number;
  /** Beim Erscheinen Helfer rufen (Riesenkokon) */
  onEnterSummon?: { ids: string[]; count: [number, number] };
  /** Seidenspucke: klebriger Fleck unter einer Figur in Reichweite, verlangsamt kurz */
  spit?: { everyMs: number; range: number; slowMs: number; slowFactor: number };
  /** Flügelstaub: Figuren in der Nähe treffen kurz schlechter */
  dust?: { everyMs: number; radius: number; hitPenalty: number; ms: number };
  /** Nach dem Umfallen kehrt stattdessen diese Art wieder (letzte Gestalt eines Bosses) */
  respawnAs?: string;
}

/** So lange dauern Einspinnen und Schlüpfen (ms); der Client zeigt die Bildfolge in dieser Zeit. */
export const SPIN_MS = 2600;
export const HATCH_MS = 2200;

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

// ---------------------------------------------------------------- Raupen-Familie

const RAUPE_METAMORPH = { chancePerMin: 0.01, into: 'seidenkokon', ms: SPIN_MS };

Object.assign(MONSTER_DEFS, {
  stachelraupe: {
    id: 'stachelraupe', name: 'Stachelraupe', level: 2, hp: 60, atk: [8, 11], def: 0, flee: 4, hit: 10,
    attackDelay: 1900, range: 1, msPerCell: 900, behaviour: 'passive', leash: 8,
    exp: { base: 9, job: 6 },
    drops: [{ itemId: 'raupenborste', chance: p(65) }, { itemId: 'apfel', chance: p(12) }, { itemId: 'seidenfaden', chance: p(3) }, { itemId: 'raupenkern', chance: 1 }],
    habitat: 'meadow', count: 7, respawnMs: 30_000, metamorph: RAUPE_METAMORPH,
  },
  distelraupe: {
    id: 'distelraupe', name: 'Distelraupe', level: 4, hp: 110, atk: [12, 16], def: 2, flee: 6, hit: 16,
    attackDelay: 1800, range: 1, msPerCell: 860, behaviour: 'passive', leash: 8,
    exp: { base: 18, job: 13 },
    drops: [{ itemId: 'distelborste', chance: p(60) }, { itemId: 'distelbluete', chance: p(15) }, { itemId: 'apfel', chance: p(10) }, { itemId: 'seidenfaden', chance: p(4) }, { itemId: 'distelkern', chance: 1 }],
    habitat: 'edge', count: 5, respawnMs: 40_000, metamorph: RAUPE_METAMORPH,
  },
  rostraupe: {
    id: 'rostraupe', name: 'Rostraupe', level: 7, hp: 230, atk: [22, 30], def: 8, flee: 6, hit: 28,
    attackDelay: 1900, range: 1, msPerCell: 900, behaviour: 'passive', leash: 8,
    exp: { base: 38, job: 28 },
    drops: [{ itemId: 'rostborste', chance: p(60) }, { itemId: 'harzklumpen', chance: p(15) }, { itemId: 'apfel', chance: p(10) }, { itemId: 'stachelhandschuh', chance: p(0.8) }, { itemId: 'rostkern', chance: 1 }],
    habitat: 'forest', count: 4, respawnMs: 50_000, metamorph: RAUPE_METAMORPH,
  },
  seidenkokon: {
    id: 'seidenkokon', name: 'Seidenkokon', level: 5, hp: 200, atk: [0, 0], def: 40, flee: 0, hit: 0,
    attackDelay: 60_000, range: 0, msPerCell: 1000, behaviour: 'stationary', leash: 0,
    exp: { base: 14, job: 26 },
    drops: [{ itemId: 'seidenfaden', chance: p(55) }, { itemId: 'kokonhuelle', chance: p(5) }, { itemId: 'seidenband', chance: p(1) }, { itemId: 'kokonkern', chance: 1 }],
    habitat: 'edge', count: 3, respawnMs: 60_000,
    hatch: { afterMs: 5 * 60_000, into: 'daemmerfalter', ms: HATCH_MS, maxAlive: 2 },
  },
  daemmerfalter: {
    id: 'daemmerfalter', name: 'Dämmerfalter', level: 9, hp: 260, atk: [26, 34], def: 4, flee: 60, hit: 40,
    attackDelay: 1500, range: 1, msPerCell: 420, behaviour: 'passive', leash: 12,
    exp: { base: 120, job: 90 },
    drops: [{ itemId: 'falterstaub', chance: p(60) }, { itemId: 'fluegelschuppe', chance: p(30) }, { itemId: 'daemmerfluegel', chance: p(2) }, { itemId: 'falterkern', chance: 5 }],
    // entsteht nur durch Schlüpfen, kommt nicht von selbst wieder
    habitat: 'edge', count: 0, respawnMs: 0,
  },
  // Familienboss in drei Gestalten mit gemeinsamen HP
  borstenmutter: {
    id: 'borstenmutter', name: 'Borstenmutter', level: 15, hp: 6000, atk: [45, 60], def: 10, flee: 6, hit: 50,
    attackDelay: 2600, range: 2, msPerCell: 1000, behaviour: 'aggressive', leash: 9,
    exp: { base: 2400, job: 1600 }, drops: [],
    habitat: 'edgeFar', count: 1, respawnMs: 2 * 60 * 60_000,
    boss: { summon: 'stachelraupe', summonCount: [2, 3] },
    spit: { everyMs: 7000, range: 5, slowMs: 3000, slowFactor: 1.8 },
    phase: { atShare: 0.5, into: 'riesenkokon', kind: 'spin', ms: SPIN_MS },
  },
  riesenkokon: {
    id: 'riesenkokon', name: 'Riesenkokon', level: 15, hp: 6000, atk: [0, 0], def: 0, flee: 0, hit: 0,
    attackDelay: 60_000, range: 0, msPerCell: 1000, behaviour: 'stationary', leash: 0,
    exp: { base: 2400, job: 1600 }, drops: [],
    habitat: 'edgeFar', count: 0, respawnMs: 0, damageTaken: 0.1,
    onEnterSummon: { ids: ['stachelraupe', 'distelraupe'], count: [3, 5] },
    phase: { afterMs: 20_000, into: 'daemmerkoenigin', kind: 'hatch', ms: HATCH_MS },
  },
  daemmerkoenigin: {
    id: 'daemmerkoenigin', name: 'Dämmerkönigin', level: 15, hp: 6000, atk: [50, 65], def: 6, flee: 90, hit: 70,
    attackDelay: 1500, range: 1, msPerCell: 380, behaviour: 'aggressive', leash: 10,
    exp: { base: 2400, job: 1600 },
    drops: [{ itemId: 'seidenfaden', chance: p(100), min: 5, max: 10 }, { itemId: 'apfel', chance: p(100), min: 3, max: 5 }, { itemId: 'borstenkrone', chance: p(3) }, { itemId: 'koeniginnenfluegel', chance: p(2) }, { itemId: 'mutterkern', chance: p(0.5) }],
    habitat: 'edgeFar', count: 0, respawnMs: 2 * 60 * 60_000, respawnAs: 'borstenmutter',
    dust: { everyMs: 8000, radius: 3, hitPenalty: 30, ms: 6000 },
  },
} satisfies Record<string, MonsterDef>);

/** Ab dieser Entfernung (Zellen) bemerken angriffslustige Gegner eine Figur. */
export const AGGRO_RANGE = 5;

/** Alle Gegner mit ihrem Richtwert (z. B. für Tests oder eine Karte, auf der alles lebt) */
export const ALL_SPAWNS: { id: string; count: number }[] = Object.values(MONSTER_DEFS)
  .filter((d) => d.count > 0)
  .map((d) => ({ id: d.id, count: d.count }));
