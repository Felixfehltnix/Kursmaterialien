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
  /** Trefferzeit beim Zurückzucken in ms (Standard 480) */
  dMotion?: number;
  /** Ganze Gruppe hilft (z. B. alle Käfer, egal welche Art), bis zu dieser Entfernung in Feldern */
  assistGroup?: { group: string; range: number };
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
  boss?: { summon: string; summonCount: [number, number]; /** bei welchen HP-Anteilen er ruft (Standard 70 % und 35 %) */ summonAt?: number[]; slam?: { everyMs: number; radius: number; factor: number; /** so lange kündigt er ihn an (steht still, der Kehlsack leuchtet) */ windupMs?: number } };
  /** Verwandlung von selbst (Raupe → Kokon): Chance pro Minute, nur in Ruhe */
  metamorph?: { chancePerMin: number; into: string; ms: number };
  /** Schlüpfen (nur bei Kokons, die aus einer Verwandlung entstanden sind) */
  hatch?: { afterMs: number; into: string; ms: number; maxAlive: number };
  /** Gestaltwechsel im Kampf: bei einem HP-Anteil oder nach einer Zeit; HP und Schaden gehen mit */
  phase?: { atShare?: number; afterMs?: number; into: string; kind: TransformKind; ms: number };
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
  /**
   * Käfer: graben sich ein und wandern als Erdhügel unter der Erde (wie Maulwürfe). Chance pro
   * Minute in Ruhe; bei wenig HP graben sie sich ein und fliehen. Unter der Erde trifft sie nichts.
   */
  burrow?: { tunnelPerMin: number; fleeShare?: number };
  /** Kullerkäfer: lässt bei einem Treffer sein Bällchen fallen, flieht und holt es später zurück */
  ballDrop?: { fleeMs: number };
  /** Einrollen: bei einem HP-Anteil (einmal) oder mit einer Chance je Treffer; danach rollt er weg */
  curl?: { atShare?: number; onHit?: number; ms: number; damageTaken: number; rollCells: number };
  /** Ballenstoß: rollt den Ballen in gerader Linie auf das Ziel; verlangsamt oder lässt bluten */
  ballShot?: { everyMs: number; range: number; factor: number; slowMs?: number; bleed?: { ms: number; perSec: number } };
  /** Rollangriff: rollt eingerollt auf das Ziel zu und stößt es */
  rollCharge?: { everyMs: number; range: number; factor: number };
  /** Sturzflug (Adler): schießt aus der Entfernung auf das Ziel herab und schlägt die Fänge hinein */
  swoop?: { everyMs: number; range: number; factor: number };
  /** Kugelmauer: ruft Artgenossen, die sich zwischen ihm und dem Ziel einrollen */
  wall?: { everyMs: number; id: string; count: number };
  /** Pilze: Sporenwolke, wenn man ihn trifft – Figuren in der Nähe treffen kurz schlechter */
  spores?: { radius: number; hitPenalty: number; ms: number };
  /** Hutling: getarnt wie ein gewöhnlicher Pilz, springt erst auf, wenn eine Figur so nah ist */
  disguise?: { range: number };
  /** Giftling: Treffer vergiften (Schaden je Sekunde) */
  poison?: { ms: number; perSec: number; burn?: boolean };
  /** Leuchtling: heilt Pilze in der Nähe um einen Anteil ihrer HP */
  healAura?: { everyMs: number; radius: number; share: number };
  /** Morchling, Myzelkönig: Wurzeln halten Figuren fest (alle in Reichweite, wenn `aoe`) */
  roots?: { everyMs: number; range: number; ms: number; aoe?: boolean; line?: boolean };
  /** Bemerkt Figuren erst ab dieser Nähe statt AGGRO_RANGE (Rindenwicht: wer ihm zu nahe kommt) */
  aggroRange?: number;
  /** Fernkämpfer: wirft (die Bezeichnung sagt der Client, was fliegt) und weicht zurück, wer näher als `keepAway` kommt */
  missile?: { kind: 'eichel' | 'saeure' | 'knochen'; keepAway: number };
  /** Moosknorz: heilt sich selbst, wenn ihn eine Weile niemand trifft (Anteil der HP je Sekunde) */
  regen?: { afterMs: number; sharePerSec: number };
  /** Laubsturm oder Kreischen statt Flügelstaub: dieselbe Wirkung, anderes Bild */
  dustKind?: 'leaves' | 'scream' | 'gust' | 'howl' | 'scent' | 'glare';
  /** Schlamm statt Seide spucken: dieselbe Wirkung, anderes Bild */
  spitKind?: 'mud';
  /** Kröten: schnappt mit der Zunge nach dem Ziel und zieht es zu sich heran */
  tongue?: { everyMs: number; range: number; factor: number };
  /** Irrlicht: erlischt einmal bei diesem HP-Anteil und leuchtet ein paar Felder weiter wieder auf */
  blink?: { atShare: number; ms: number; cells: [number, number] };
  /** Irrlicht: zeigt sich Figuren in dieser Entfernung und weicht lockend in Richtung seines Verstecks zurück */
  lure?: { range: number };
  /** Geröllechse: duckt sich mit dieser Chance bei einem Treffer; Schläge prallen dann ab, Zauber nicht */
  duck?: { onHit: number; ms: number; damageTaken: number };
  /** Klapperbein: setzt sich nach dem Umfallen mit dieser Chance einmal wieder zusammen (Anteil der HP) */
  rebuild?: { chance: number; ms: number; share: number };
  /** Schwanzfeger: trifft alle Figuren ringsum und stößt sie weg */
  sweep?: { everyMs: number; radius: number; factor: number; cells: number };
  /** Sturzflug gilt dem, der am weitesten weg steht (Schluchtharpyie) */
  farthest?: boolean;
  /** Flügelschlag: nach einer Ankündigung fegt er alle weg, die dann noch laufen; wer steht, hält sich fest */
  wingbeat?: { everyMs: number; radius: number; cells: number; factor: number; windupMs: number };
  /** Blutsauger: heilt sich um diesen Anteil des Schadens, den er macht */
  drain?: number;
}

/** Art eines Gestaltwechsels; der Client zeigt die passende Bildfolge. */
export type TransformKind = 'spin' | 'hatch' | 'burst';

/** Käfer: so lange dauern Eingraben und Auftauchen (ms). */
export const DIG_IN_MS = 1000;
export const DIG_OUT_MS = 1200;
/** Käfer: so schnell rollen Ballen und eingerollte Käfer (ms pro Zelle). */
export const BALL_MS_PER_CELL = 110;
export const ROLL_MS_PER_CELL = 150;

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
    drops: [{ itemId: 'glibberschleim', chance: p(90) }, { itemId: 'apfel', chance: p(15) }, { itemId: 'grashalm', chance: p(1) }, { itemId: 'glibberkern', chance: p(0.1) }],
    habitat: 'meadow', count: 8, respawnMs: 30_000,
    looter: { digestMs: 20 * 60_000, capacity: 40 },
  },
  moosglibber: {
    id: 'moosglibber', name: 'Moosglibber', level: 5, hp: 140, atk: [16, 22], def: 3, flee: 8, hit: 22,
    attackDelay: 1700, range: 1, msPerCell: 740, behaviour: 'passive', assist: true, leash: 10,
    exp: { base: 24, job: 16 },
    drops: [{ itemId: 'moosschleim', chance: p(60) }, { itemId: 'pilzhut', chance: p(20) }, { itemId: 'apfel', chance: p(10) }, { itemId: 'kappe', chance: p(1) }, { itemId: 'mooskern', chance: p(0.1) }],
    habitat: 'forest', count: 6, respawnMs: 40_000,
    looter: { digestMs: 20 * 60_000, capacity: 40 },
  },
  bachglibber: {
    id: 'bachglibber', name: 'Bachglibber', level: 10, hp: 320, atk: [30, 40], def: 6, flee: 40, hit: 38,
    attackDelay: 1600, range: 1, msPerCell: 660, behaviour: 'passive', leash: 8,
    exp: { base: 70, job: 48 },
    drops: [{ itemId: 'wasserschleim', chance: p(60) }, { itemId: 'seerosenbluete', chance: p(12) }, { itemId: 'apfel', chance: p(10) }, { itemId: 'faustschild', chance: p(0.8) }, { itemId: 'bachkern', chance: p(0.1) }],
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
    drops: [{ itemId: 'raupenborste', chance: p(65) }, { itemId: 'apfel', chance: p(12) }, { itemId: 'seidenfaden', chance: p(3) }, { itemId: 'raupenkern', chance: p(0.1) }],
    habitat: 'meadow', count: 7, respawnMs: 30_000, metamorph: RAUPE_METAMORPH,
  },
  distelraupe: {
    id: 'distelraupe', name: 'Distelraupe', level: 4, hp: 110, atk: [12, 16], def: 2, flee: 6, hit: 16,
    attackDelay: 1800, range: 1, msPerCell: 860, behaviour: 'passive', leash: 8,
    exp: { base: 18, job: 13 },
    drops: [{ itemId: 'distelborste', chance: p(60) }, { itemId: 'distelbluete', chance: p(15) }, { itemId: 'apfel', chance: p(10) }, { itemId: 'seidenfaden', chance: p(4) }, { itemId: 'distelkern', chance: p(0.1) }],
    habitat: 'edge', count: 5, respawnMs: 40_000, metamorph: RAUPE_METAMORPH,
  },
  rostraupe: {
    id: 'rostraupe', name: 'Rostraupe', level: 7, hp: 230, atk: [22, 30], def: 8, flee: 6, hit: 28,
    attackDelay: 1900, range: 1, msPerCell: 900, behaviour: 'passive', leash: 8,
    exp: { base: 38, job: 28 },
    drops: [{ itemId: 'rostborste', chance: p(60) }, { itemId: 'harzklumpen', chance: p(15) }, { itemId: 'apfel', chance: p(10) }, { itemId: 'stachelhandschuh', chance: p(0.8) }, { itemId: 'rostkern', chance: p(0.1) }],
    habitat: 'forest', count: 4, respawnMs: 50_000, metamorph: RAUPE_METAMORPH,
  },
  seidenkokon: {
    id: 'seidenkokon', name: 'Seidenkokon', level: 5, hp: 200, atk: [0, 0], def: 40, flee: 0, hit: 0,
    attackDelay: 60_000, range: 0, msPerCell: 1000, behaviour: 'stationary', leash: 0,
    exp: { base: 14, job: 26 },
    drops: [{ itemId: 'seidenfaden', chance: p(55) }, { itemId: 'kokonhuelle', chance: p(5) }, { itemId: 'seidenband', chance: p(1) }, { itemId: 'kokonkern', chance: p(0.1) }],
    habitat: 'edge', count: 3, respawnMs: 60_000,
    hatch: { afterMs: 5 * 60_000, into: 'daemmerfalter', ms: HATCH_MS, maxAlive: 2 },
  },
  daemmerfalter: {
    id: 'daemmerfalter', name: 'Dämmerfalter', level: 9, hp: 260, atk: [26, 34], def: 4, flee: 60, hit: 40,
    attackDelay: 1500, range: 1, msPerCell: 420, behaviour: 'passive', leash: 12,
    exp: { base: 120, job: 90 },
    drops: [{ itemId: 'falterstaub', chance: p(60) }, { itemId: 'fluegelschuppe', chance: p(30) }, { itemId: 'daemmerfluegel', chance: p(2) }, { itemId: 'falterkern', chance: p(0.1) }],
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

// ---------------------------------------------------------------- Käfer: zwei Familien

// Tunnel in Ruhe etwa alle paar Minuten
const BURROW = { tunnelPerMin: 0.3 };
// Greift man einen Käfer an, kommen alle Käfer im Umkreis von 8 Feldern zu Hilfe
const KAEFER_HELP = { group: 'kaefer', range: 8 };

Object.assign(MONSTER_DEFS, {
  // Kullerkäfer-Familie: rollen Ballen
  kullerkaefer: {
    assistGroup: KAEFER_HELP,
    id: 'kullerkaefer', name: 'Kullerkäfer', level: 4, hp: 120, atk: [12, 16], def: 6, flee: 3, hit: 15,
    attackDelay: 1800, range: 1, msPerCell: 520, behaviour: 'passive', leash: 10,
    exp: { base: 18, job: 13 },
    drops: [{ itemId: 'moosbaellchen', chance: p(60) }, { itemId: 'chitinsplitter', chance: p(25) }, { itemId: 'apfel', chance: p(8) }, { itemId: 'fuehlerreif', chance: p(0.5) }, { itemId: 'kullerkern', chance: p(0.1) }],
    habitat: 'forest', count: 6, respawnMs: 35_000, burrow: BURROW,
    // wehrt sich mit seinem Moosbällchen: rollt es aus ein paar Feldern auf den Angreifer
    ballShot: { everyMs: 5000, range: 4, factor: 1.1 },
  },
  mooswaelzer: {
    assistGroup: KAEFER_HELP,
    id: 'mooswaelzer', name: 'Mooswälzer', level: 10, hp: 360, atk: [30, 40], def: 14, flee: 4, hit: 36,
    attackDelay: 2100, range: 1, msPerCell: 600, behaviour: 'aggressive', leash: 10,
    exp: { base: 75, job: 52 },
    drops: [{ itemId: 'waelzerballen', chance: p(50) }, { itemId: 'chitinsplitter', chance: p(35) }, { itemId: 'moosbaellchen', chance: p(20) }, { itemId: 'moospanzer', chance: p(0.4) }, { itemId: 'waelzerkern', chance: p(0.1) }],
    habitat: 'forest', count: 4, respawnMs: 50_000, burrow: { ...BURROW, fleeShare: 0.15 },
    ballShot: { everyMs: 6000, range: 6, factor: 1.3, slowMs: 2500 },
  },
  dornwaelzer: {
    assistGroup: KAEFER_HELP,
    id: 'dornwaelzer', name: 'Dornwälzer', level: 16, hp: 700, atk: [48, 62], def: 18, flee: 5, hit: 52,
    attackDelay: 2100, range: 1, msPerCell: 600, behaviour: 'aggressive', leash: 10,
    exp: { base: 210, job: 150 },
    drops: [{ itemId: 'klette', chance: p(50) }, { itemId: 'chitinsplitter', chance: p(35) }, { itemId: 'dornenschild', chance: p(0.5) }, { itemId: 'dornkern', chance: p(0.1) }],
    habitat: 'forest', count: 4, respawnMs: 60_000, burrow: { ...BURROW, fleeShare: 0.15 },
    ballShot: { everyMs: 6500, range: 6, factor: 1.2, bleed: { ms: 5000, perSec: 9 } },
  },
  // Familienboss in zwei Gestalten mit gemeinsamen HP: mit Ballen, dann ohne
  alterwaelzer: {
    assistGroup: KAEFER_HELP,
    id: 'alterwaelzer', name: 'Der Alte Wälzer', level: 24, hp: 12_000, atk: [80, 105], def: 22, flee: 6, hit: 80,
    attackDelay: 2600, range: 2, msPerCell: 800, behaviour: 'aggressive', leash: 10,
    exp: { base: 4200, job: 2800 }, drops: [],
    habitat: 'clearing', count: 1, respawnMs: 2 * 60 * 60_000, damageTaken: 0.6,
    ballShot: { everyMs: 5000, range: 7, factor: 1.5, slowMs: 3000 },
    phase: { atShare: 0.5, into: 'alterwaelzer_wild', kind: 'burst', ms: 1400 },
  },
  alterwaelzer_wild: {
    assistGroup: KAEFER_HELP,
    id: 'alterwaelzer_wild', name: 'Der Alte Wälzer', level: 24, hp: 12_000, atk: [90, 115], def: 16, flee: 8, hit: 86,
    attackDelay: 1700, range: 1, msPerCell: 520, behaviour: 'aggressive', leash: 10,
    exp: { base: 4200, job: 2800 },
    drops: [{ itemId: 'waelzerballen', chance: p(100), min: 3, max: 5 }, { itemId: 'chitinsplitter', chance: p(100), min: 4, max: 8 }, { itemId: 'waelzerhelm', chance: p(3) }, { itemId: 'uralter_kern', chance: p(0.5) }],
    habitat: 'clearing', count: 0, respawnMs: 2 * 60 * 60_000, respawnAs: 'alterwaelzer',
    onEnterSummon: { ids: ['kullerkaefer'], count: [3, 5] },
  },
  // Kugelkäfer-Familie: rollen sich ein
  kugelkaefer: {
    assistGroup: KAEFER_HELP,
    id: 'kugelkaefer', name: 'Kugelkäfer', level: 5, hp: 160, atk: [14, 19], def: 10, flee: 2, hit: 18,
    attackDelay: 2000, range: 1, msPerCell: 700, behaviour: 'passive', leash: 10,
    exp: { base: 26, job: 18 },
    drops: [{ itemId: 'panzerschale', chance: p(55) }, { itemId: 'chitinsplitter', chance: p(30) }, { itemId: 'chitinschild', chance: p(0.5) }, { itemId: 'kugelkern', chance: p(0.1) }],
    habitat: 'forest', count: 5, respawnMs: 35_000, burrow: BURROW,
    curl: { atShare: 0.35, ms: 3000, damageTaken: 0.2, rollCells: 4 },
  },
  panzerkugler: {
    assistGroup: KAEFER_HELP,
    id: 'panzerkugler', name: 'Panzerkugler', level: 11, hp: 400, atk: [32, 42], def: 20, flee: 2, hit: 38,
    attackDelay: 2200, range: 1, msPerCell: 720, behaviour: 'aggressive', leash: 10,
    exp: { base: 85, job: 60 },
    drops: [{ itemId: 'panzerplatte', chance: p(50) }, { itemId: 'chitinsplitter', chance: p(35) }, { itemId: 'asselhelm', chance: p(0.6) }, { itemId: 'panzerkern', chance: p(0.1) }],
    habitat: 'forest', count: 4, respawnMs: 50_000, burrow: BURROW,
    curl: { onHit: 0.2, ms: 2000, damageTaken: 0.25, rollCells: 0 },
    rollCharge: { everyMs: 7000, range: 6, factor: 1.4 },
  },
  steinkugler: {
    assistGroup: KAEFER_HELP,
    id: 'steinkugler', name: 'Steinkugler', level: 17, hp: 780, atk: [50, 64], def: 30, flee: 1, hit: 50,
    attackDelay: 2600, range: 1, msPerCell: 950, behaviour: 'passive', leash: 10,
    exp: { base: 230, job: 165 },
    drops: [{ itemId: 'steinplatte', chance: p(50) }, { itemId: 'chitinsplitter', chance: p(35) }, { itemId: 'steinpanzer', chance: p(0.4) }, { itemId: 'steinkern', chance: p(0.1) }],
    habitat: 'forest', count: 3, respawnMs: 60_000, burrow: BURROW,
    curl: { atShare: 0.4, ms: 4000, damageTaken: 0.15, rollCells: 5 },
    rollCharge: { everyMs: 9000, range: 7, factor: 1.6 },
  },
  kugelkoenig: {
    assistGroup: KAEFER_HELP,
    id: 'kugelkoenig', name: 'Der Kugelkönig', level: 25, hp: 13_000, atk: [85, 110], def: 34, flee: 2, hit: 84,
    attackDelay: 2600, range: 2, msPerCell: 800, behaviour: 'aggressive', leash: 10,
    exp: { base: 4500, job: 3000 },
    drops: [{ itemId: 'panzerplatte', chance: p(100), min: 3, max: 5 }, { itemId: 'chitinsplitter', chance: p(100), min: 4, max: 8 }, { itemId: 'koenigspanzer', chance: p(3) }, { itemId: 'koenigskern', chance: p(0.5) }],
    habitat: 'clearing', count: 1, respawnMs: 2 * 60 * 60_000,
    boss: { summon: 'kugelkaefer', summonCount: [2, 3] },
    curl: { onHit: 0.08, ms: 2000, damageTaken: 0.3, rollCells: 0 },
    rollCharge: { everyMs: 6000, range: 8, factor: 1.8 },
    wall: { everyMs: 15_000, id: 'kugelkaefer', count: 3 },
  },
} satisfies Record<string, MonsterDef>);

// ---------------------------------------------------------------- Pilzfamilie

// Greift man einen Pilz an, kommen die Pilze im Umkreis von 8 Feldern zu Hilfe
const PILZ_HELP = { group: 'pilz', range: 8 };
const SPORES = { radius: 1, hitPenalty: 25, ms: 3500 };

Object.assign(MONSTER_DEFS, {
  sporling: {
    assistGroup: PILZ_HELP,
    id: 'sporling', name: 'Sporling', level: 4, hp: 110, atk: [11, 15], def: 3, flee: 6, hit: 15,
    attackDelay: 1800, range: 1, msPerCell: 560, behaviour: 'passive', leash: 10,
    exp: { base: 17, job: 12 },
    drops: [{ itemId: 'sporenbeutel', chance: p(55) }, { itemId: 'pilzstiel', chance: p(20) }, { itemId: 'apfel', chance: p(6) }, { itemId: 'pilzhut', chance: p(0.5) }, { itemId: 'sporlingskern', chance: p(0.1) }],
    habitat: 'forest', count: 6, respawnMs: 35_000, spores: SPORES,
  },
  hutling: {
    assistGroup: PILZ_HELP,
    id: 'hutling', name: 'Hutling', level: 6, hp: 200, atk: [18, 24], def: 6, flee: 4, hit: 22,
    attackDelay: 2000, range: 1, msPerCell: 620, behaviour: 'aggressive', leash: 10,
    exp: { base: 34, job: 24 },
    drops: [{ itemId: 'hutlingskappe', chance: p(50) }, { itemId: 'steinpilz', chance: p(15) }, { itemId: 'hutschild', chance: p(0.5) }, { itemId: 'hutlingskern', chance: p(0.1) }],
    habitat: 'forest', count: 4, respawnMs: 45_000, disguise: { range: 2 },
  },
  giftling: {
    assistGroup: PILZ_HELP,
    id: 'giftling', name: 'Giftling', level: 10, hp: 340, atk: [28, 36], def: 9, flee: 8, hit: 34,
    attackDelay: 1900, range: 1, msPerCell: 600, behaviour: 'aggressive', leash: 10,
    exp: { base: 80, job: 56 },
    drops: [{ itemId: 'giftsporen', chance: p(50) }, { itemId: 'pilzstiel', chance: p(30) }, { itemId: 'giftlingskappe', chance: p(0.5) }, { itemId: 'giftkern', chance: p(0.1) }],
    habitat: 'forest', count: 4, respawnMs: 50_000, poison: { ms: 5000, perSec: 7 },
  },
  leuchtling: {
    assistGroup: PILZ_HELP,
    id: 'leuchtling', name: 'Leuchtling', level: 12, hp: 380, atk: [26, 34], def: 8, flee: 14, hit: 38,
    attackDelay: 2000, range: 1, msPerCell: 640, behaviour: 'passive', leash: 10,
    exp: { base: 110, job: 78 },
    drops: [{ itemId: 'leuchtstaub', chance: p(50) }, { itemId: 'leuchtanhaenger', chance: p(0.4) }, { itemId: 'leuchtkern', chance: p(0.1) }],
    habitat: 'forest', count: 3, respawnMs: 55_000, healAura: { everyMs: 6000, radius: 4, share: 0.1 },
  },
  morchling: {
    assistGroup: PILZ_HELP,
    id: 'morchling', name: 'Morchling', level: 15, hp: 650, atk: [44, 56], def: 14, flee: 6, hit: 48,
    attackDelay: 2200, range: 1, msPerCell: 700, behaviour: 'aggressive', leash: 10,
    exp: { base: 190, job: 135 },
    drops: [{ itemId: 'morchel', chance: p(30) }, { itemId: 'wurzelfaser', chance: p(50) }, { itemId: 'wurzelstiefel', chance: p(0.4) }, { itemId: 'morchelkern', chance: p(0.1) }],
    habitat: 'forest', count: 3, respawnMs: 60_000, roots: { everyMs: 7000, range: 4, ms: 2000 },
  },
  myzelkoenig: {
    id: 'myzelkoenig', name: 'Der Myzelkönig', level: 24, hp: 12_500, atk: [82, 106], def: 20, flee: 4, hit: 82,
    attackDelay: 2600, range: 2, msPerCell: 820, behaviour: 'aggressive', leash: 10,
    exp: { base: 4300, job: 2900 },
    drops: [{ itemId: 'sporenbeutel', chance: p(100), min: 5, max: 8 }, { itemId: 'myzelkrone', chance: p(3) }, { itemId: 'pilzkoenigskern', chance: p(0.5) }],
    habitat: 'clearing', count: 1, respawnMs: 2 * 60 * 60_000,
    boss: { summon: 'sporling', summonCount: [2, 4] },
    dust: { everyMs: 8000, radius: 4, hitPenalty: 30, ms: 5000 },
    roots: { everyMs: 9000, range: 6, ms: 1800, aoe: true },
  },
} satisfies Record<string, MonsterDef>);

// ---------------------------------------------------------------- Holzwesen (Knorrhain)

// Zweiglinge rufen einander zu Hilfe, Umkreis 6 Felder
const ZWEIG_HELP = { group: 'zweig', range: 6 };
/** Eicheln fliegen so schnell (ms pro Zelle) */
export const MISSILE_MS_PER_CELL = 70;

Object.assign(MONSTER_DEFS, {
  zweigling: {
    assistGroup: ZWEIG_HELP,
    id: 'zweigling', name: 'Zweigling', level: 7, hp: 190, atk: [17, 23], def: 5, flee: 14, hit: 26,
    attackDelay: 1600, range: 1, msPerCell: 420, behaviour: 'passive', leash: 10,
    exp: { base: 46, job: 32 },
    drops: [{ itemId: 'trockenzweig', chance: p(55) }, { itemId: 'apfel', chance: p(10) }, { itemId: 'zweigkranz', chance: p(0.8) }, { itemId: 'zweigkern', chance: p(0.1) }],
    habitat: 'forest', count: 8, respawnMs: 35_000,
  },
  eichling: {
    id: 'eichling', name: 'Eichling', level: 9, hp: 250, atk: [20, 27], def: 6, flee: 12, hit: 32,
    attackDelay: 2100, range: 5, msPerCell: 480, behaviour: 'passive', leash: 10,
    exp: { base: 64, job: 45 },
    drops: [{ itemId: 'eichel', chance: p(60) }, { itemId: 'eichelbrot', chance: p(8) }, { itemId: 'eichelhut', chance: p(0.6) }, { itemId: 'eichelkern', chance: p(0.1) }],
    habitat: 'forest', count: 5, respawnMs: 40_000, missile: { kind: 'eichel', keepAway: 2 },
  },
  rindenwicht: {
    id: 'rindenwicht', name: 'Rindenwicht', level: 12, hp: 560, atk: [36, 46], def: 24, flee: 2, hit: 40,
    attackDelay: 2400, range: 1, msPerCell: 760, behaviour: 'aggressive', leash: 8, aggroRange: 3,
    exp: { base: 128, job: 90 },
    drops: [{ itemId: 'rindenstueck', chance: p(50) }, { itemId: 'harzklumpen', chance: p(15) }, { itemId: 'rindenschild', chance: p(0.5) }, { itemId: 'rindenkern', chance: p(0.1) }],
    habitat: 'forest', count: 4, respawnMs: 55_000,
  },
  moosknorz: {
    id: 'moosknorz', name: 'Moosknorz', level: 14, hp: 760, atk: [38, 50], def: 14, flee: 4, hit: 44,
    attackDelay: 2300, range: 1, msPerCell: 680, behaviour: 'passive', leash: 10,
    exp: { base: 170, job: 120 },
    drops: [{ itemId: 'moospolster', chance: p(55) }, { itemId: 'waldhonig', chance: p(10) }, { itemId: 'moosmantel', chance: p(0.4) }, { itemId: 'knorzkern', chance: p(0.1) }],
    habitat: 'water', count: 3, respawnMs: 60_000, regen: { afterMs: 4000, sharePerSec: 0.03 },
  },
  altknorr: {
    id: 'altknorr', name: 'Der Altknorr', level: 22, hp: 11_000, atk: [74, 96], def: 26, flee: 2, hit: 76,
    attackDelay: 2700, range: 2, msPerCell: 880, behaviour: 'aggressive', leash: 10,
    exp: { base: 3600, job: 2500 },
    drops: [{ itemId: 'knorrholz', chance: p(100), min: 5, max: 8 }, { itemId: 'knorrkrone', chance: p(3) }, { itemId: 'altknorrstab', chance: p(2) }, { itemId: 'herzholz', chance: p(0.5) }],
    habitat: 'clearing', count: 1, respawnMs: 2 * 60 * 60_000,
    boss: { summon: 'zweigling', summonCount: [2, 4] },
    roots: { everyMs: 8000, range: 7, ms: 2000, line: true },
    dust: { everyMs: 11_000, radius: 4, hitPenalty: 30, ms: 5000 }, dustKind: 'leaves',
  },
} satisfies Record<string, MonsterDef>);

// ---------------------------------------------------------------- Abwasserkanäle: Ratten und Fledermäuse

// Greift man eine Ratte an, kommt das Rudel im Umkreis von 5 Feldern; Fledermäuse helfen sich auf 6
const RATTEN_HELP = { group: 'ratten', range: 5 };
const FLEDER_HELP = { group: 'fledermaeuse', range: 6 };

Object.assign(MONSTER_DEFS, {
  kanalratte: {
    assistGroup: RATTEN_HELP,
    id: 'kanalratte', name: 'Kanalratte', level: 11, hp: 380, atk: [28, 36], def: 6, flee: 20, hit: 34,
    attackDelay: 1600, range: 1, msPerCell: 420, behaviour: 'passive', leash: 10,
    exp: { base: 150, job: 105 },
    drops: [{ itemId: 'rattenschwanz', chance: p(55) }, { itemId: 'kaeserinde', chance: p(12) }, { itemId: 'rattenzahnkette', chance: p(0.2) }, { itemId: 'dolch', chance: p(0.5), sockets: 2 }, { itemId: 'rattenkern', chance: p(0.1) }],
    habitat: 'meadow', count: 0, respawnMs: 40_000,
  },
  rattenlaeufer: {
    assistGroup: RATTEN_HELP,
    id: 'rattenlaeufer', name: 'Rattenläufer', level: 13, hp: 430, atk: [30, 38], def: 5, flee: 35, hit: 40,
    attackDelay: 1500, range: 1, msPerCell: 330, behaviour: 'passive', leash: 12,
    exp: { base: 180, job: 125 },
    drops: [{ itemId: 'rattenschwanz', chance: p(35) }, { itemId: 'kaeserinde', chance: p(15) }, { itemId: 'laeuferschuhe', chance: p(0.3) }, { itemId: 'kurzschwert', chance: p(0.4), sockets: 2 }, { itemId: 'laeuferkern', chance: p(0.1) }],
    habitat: 'meadow', count: 0, respawnMs: 45_000,
    // Langfinger: hebt liegende Beute auf; wer ihn erwischt, bekommt alles zurück
    looter: { digestMs: 20 * 60_000, capacity: 40 },
  },
  pestratte: {
    assistGroup: RATTEN_HELP,
    id: 'pestratte', name: 'Pestratte', level: 17, hp: 820, atk: [46, 58], def: 10, flee: 22, hit: 50,
    attackDelay: 1700, range: 1, msPerCell: 460, behaviour: 'aggressive', leash: 10, aggroRange: 4,
    exp: { base: 320, job: 220 },
    drops: [{ itemId: 'pestfell', chance: p(45) }, { itemId: 'kaeserinde', chance: p(10) }, { itemId: 'pestmaske', chance: p(0.3) }, { itemId: 'streitkolben', chance: p(0.3), sockets: 2 }, { itemId: 'pestkern', chance: p(0.1) }],
    habitat: 'meadow', count: 0, respawnMs: 55_000,
    poison: { ms: 5000, perSec: 10 },
  },
  rattenkoenig: {
    assistGroup: RATTEN_HELP,
    id: 'rattenkoenig', name: 'Der Rattenkönig', level: 26, hp: 16_000, atk: [90, 118], def: 20, flee: 10, hit: 90,
    attackDelay: 2200, range: 2, msPerCell: 600, behaviour: 'aggressive', leash: 9,
    exp: { base: 4400, job: 3100 },
    drops: [
      { itemId: 'koenigsknoten', chance: p(100), min: 3, max: 5 }, { itemId: 'rattenschwanz', chance: p(100), min: 5, max: 8 },
      { itemId: 'rattenzahndolch', chance: p(3) }, { itemId: 'streitkolben', chance: p(5), sockets: 3 }, { itemId: 'kurzschwert', chance: p(5), sockets: 3 },
      { itemId: 'koenigsherz', chance: p(0.5) },
    ],
    habitat: 'clearing', count: 0, respawnMs: 2 * 60 * 60_000,
    boss: { summon: 'kanalratte', summonCount: [3, 5], slam: { everyMs: 9000, radius: 2, factor: 1.5 } },
    poison: { ms: 5000, perSec: 14 },
  },
  flederling: {
    assistGroup: FLEDER_HELP,
    id: 'flederling', name: 'Flederling', level: 10, hp: 240, atk: [24, 32], def: 3, flee: 40, hit: 36,
    attackDelay: 1400, range: 1, msPerCell: 360, behaviour: 'passive', leash: 12,
    exp: { base: 120, job: 85 },
    drops: [{ itemId: 'fledermausfluegel', chance: p(55) }, { itemId: 'fledermauszahn', chance: p(20) }, { itemId: 'flederhaube', chance: p(0.3) }, { itemId: 'dolch', chance: p(0.4), sockets: 2 }, { itemId: 'flederkern', chance: p(0.1) }],
    habitat: 'meadow', count: 0, respawnMs: 40_000,
  },
  kreischer: {
    assistGroup: FLEDER_HELP,
    id: 'kreischer', name: 'Kreischer', level: 15, hp: 520, atk: [38, 48], def: 6, flee: 45, hit: 46,
    attackDelay: 1500, range: 1, msPerCell: 380, behaviour: 'aggressive', leash: 12,
    exp: { base: 240, job: 170 },
    drops: [{ itemId: 'fledermausfluegel', chance: p(50) }, { itemId: 'fledermauszahn', chance: p(15) }, { itemId: 'lauscherohren', chance: p(0.4) }, { itemId: 'kreischkern', chance: p(0.1) }],
    habitat: 'meadow', count: 0, respawnMs: 50_000,
    dust: { everyMs: 7000, radius: 4, hitPenalty: 25, ms: 4000 }, dustKind: 'scream',
  },
  saugflatterer: {
    assistGroup: FLEDER_HELP,
    id: 'saugflatterer', name: 'Saugflatterer', level: 19, hp: 760, atk: [50, 64], def: 8, flee: 50, hit: 56,
    attackDelay: 1500, range: 1, msPerCell: 380, behaviour: 'aggressive', leash: 12,
    exp: { base: 380, job: 265 },
    drops: [{ itemId: 'blutzahn', chance: p(45) }, { itemId: 'oranger_trank', chance: p(8) }, { itemId: 'kurzschwert', chance: p(0.3), sockets: 2 }, { itemId: 'saugkern', chance: p(0.1) }],
    habitat: 'meadow', count: 0, respawnMs: 55_000,
    drain: 0.5,
  },
  nachtschwinge: {
    assistGroup: FLEDER_HELP,
    id: 'nachtschwinge', name: 'Die Alte Nachtschwinge', level: 28, hp: 18_000, atk: [95, 125], def: 16, flee: 70, hit: 96,
    attackDelay: 1800, range: 2, msPerCell: 420, behaviour: 'aggressive', leash: 10,
    exp: { base: 5200, job: 3600 },
    drops: [
      { itemId: 'schwingenhaut', chance: p(100), min: 3, max: 5 }, { itemId: 'fledermausfluegel', chance: p(100), min: 4, max: 8 },
      { itemId: 'lauscherohren', chance: p(3) }, { itemId: 'nachtumhang', chance: p(3) }, { itemId: 'beil', chance: p(5), sockets: 3 }, { itemId: 'dolch', chance: p(5), sockets: 3 },
      { itemId: 'nachtherz', chance: p(0.5) },
    ],
    habitat: 'clearing', count: 0, respawnMs: 2 * 60 * 60_000,
    boss: { summon: 'flederling', summonCount: [3, 5], slam: { everyMs: 8000, radius: 3, factor: 1.4 } },
    dust: { everyMs: 10_000, radius: 5, hitPenalty: 35, ms: 5000 }, dustKind: 'scream',
    drain: 0.2,
  },
  // Kanalkäfer: gehören zu den Käfern und rufen sie zu Hilfe
  schlammwaelzer: {
    assistGroup: KAEFER_HELP,
    id: 'schlammwaelzer', name: 'Schlammwälzer', level: 13, hp: 520, atk: [34, 44], def: 14, flee: 4, hit: 40,
    attackDelay: 2000, range: 1, msPerCell: 580, behaviour: 'passive', leash: 10,
    exp: { base: 190, job: 130 },
    drops: [{ itemId: 'schlammklumpen', chance: p(55) }, { itemId: 'chitinsplitter', chance: p(25) }, { itemId: 'schlammstiefel', chance: p(0.3) }, { itemId: 'beil', chance: p(0.3), sockets: 2 }, { itemId: 'schlammkern', chance: p(0.1) }],
    habitat: 'meadow', count: 0, respawnMs: 45_000,
    ballShot: { everyMs: 6000, range: 6, factor: 1.2, slowMs: 3000 },
  },
  rohrkugler: {
    assistGroup: KAEFER_HELP,
    id: 'rohrkugler', name: 'Rohrkugler', level: 15, hp: 600, atk: [38, 50], def: 24, flee: 2, hit: 44,
    attackDelay: 2200, range: 1, msPerCell: 700, behaviour: 'passive', leash: 10,
    exp: { base: 230, job: 160 },
    drops: [{ itemId: 'gruenspanplatte', chance: p(50) }, { itemId: 'kupferdraht', chance: p(20) }, { itemId: 'rohrschild', chance: p(0.4) }, { itemId: 'holzschild', chance: p(1), sockets: 1 }, { itemId: 'rohrkern', chance: p(0.1) }],
    habitat: 'meadow', count: 0, respawnMs: 50_000,
    curl: { atShare: 0.4, ms: 3000, damageTaken: 0.5, rollCells: 4 },
  },
} satisfies Record<string, MonsterDef>);

// ---------------------------------------------------------------- Hochland: Adler

// Wer einen Adler angreift, hat die anderen im Umkreis von 6 Feldern am Hals.
// Eigene Beute und Kerne der Familie stehen noch aus; bis dahin tragen sie, was in ihren Horsten
// liegt: Zweige, Glänzendes und Reste ihrer Jagd.
const ADLER_HELP = { group: 'adler', range: 6 };

Object.assign(MONSTER_DEFS, {
  jungadler: {
    id: 'jungadler', name: 'Jungadler', level: 9, hp: 250, atk: [22, 29], def: 4, flee: 26, hit: 34,
    attackDelay: 1600, range: 1, msPerCell: 380, behaviour: 'passive', leash: 12,
    assistGroup: ADLER_HELP,
    exp: { base: 105, job: 72 },
    drops: [{ itemId: 'trockenzweig', chance: p(45) }, { itemId: 'raupenborste', chance: p(25) }, { itemId: 'waldhonig', chance: p(3) }, { itemId: 'dolch', chance: p(0.3), sockets: 2 }, { itemId: 'adlerei', chance: p(5) }],
    habitat: 'meadow', count: 0, respawnMs: 40_000,
  },
  felsadler: {
    id: 'felsadler', name: 'Felsadler', level: 13, hp: 480, atk: [34, 44], def: 7, flee: 36, hit: 44,
    attackDelay: 1600, range: 1, msPerCell: 330, behaviour: 'passive', leash: 14,
    assistGroup: ADLER_HELP,
    exp: { base: 195, job: 135 },
    drops: [{ itemId: 'trockenzweig', chance: p(35) }, { itemId: 'chitinsplitter', chance: p(25) }, { itemId: 'kupferdraht', chance: p(8) }, { itemId: 'oranger_trank', chance: p(4) }, { itemId: 'kurzschwert', chance: p(0.3), sockets: 2 }, { itemId: 'adlerei', chance: p(9) }, { itemId: 'adlerkern', chance: p(0.1) }],
    habitat: 'meadow', count: 0, respawnMs: 50_000,
    swoop: { everyMs: 7000, range: 7, factor: 1.4 },
  },
  seeadler: {
    id: 'seeadler', name: 'Seeadler', level: 17, hp: 760, atk: [46, 59], def: 9, flee: 40, hit: 54,
    attackDelay: 1600, range: 1, msPerCell: 330, behaviour: 'aggressive', leash: 14,
    assistGroup: ADLER_HELP,
    exp: { base: 330, job: 230 },
    drops: [{ itemId: 'trockenzweig', chance: p(30) }, { itemId: 'panzerschale', chance: p(20) }, { itemId: 'kupferdraht', chance: p(15) }, { itemId: 'oranger_trank', chance: p(8) }, { itemId: 'beil', chance: p(0.3), sockets: 2 }, { itemId: 'adlerei', chance: p(12) }],
    habitat: 'meadow', count: 0, respawnMs: 55_000,
    swoop: { everyMs: 6500, range: 7, factor: 1.4 },
  },
  sturmkoenig: {
    id: 'sturmkoenig', name: 'Der Sturmkönig', level: 27, hp: 17_000, atk: [92, 120], def: 18, flee: 55, hit: 94,
    attackDelay: 1900, range: 2, msPerCell: 360, behaviour: 'aggressive', leash: 11,
    assistGroup: ADLER_HELP,
    exp: { base: 4800, job: 3350 },
    drops: [
      { itemId: 'trockenzweig', chance: p(100), min: 5, max: 9 }, { itemId: 'kupferdraht', chance: p(100), min: 3, max: 5 }, { itemId: 'gelber_trank', chance: p(60), min: 1, max: 3 },
      { itemId: 'kurzschwert', chance: p(6), sockets: 3 }, { itemId: 'streitkolben', chance: p(5), sockets: 3 }, { itemId: 'beil', chance: p(5), sockets: 3 },
      { itemId: 'adlerei', chance: p(100), min: 2, max: 4 }, { itemId: 'sturmfeder', chance: p(4) }, { itemId: 'sturmherz', chance: p(0.5) },
    ],
    habitat: 'clearing', count: 0, respawnMs: 2 * 60 * 60_000,
    boss: { summon: 'seeadler', summonCount: [2, 3], slam: { everyMs: 9000, radius: 3, factor: 1.4 } },
    swoop: { everyMs: 8000, range: 9, factor: 1.6 },
    dust: { everyMs: 11_000, radius: 5, hitPenalty: 30, ms: 5000 }, dustKind: 'gust',
  },
} satisfies Record<string, MonsterDef>);

// Die Wüste, alles ab Level 20. Wölfe jagen im Rudel und springen aus der Entfernung; Ameisen rufen
// einander zu Hilfe.
const WOLF_HELP = { group: 'woelfe', range: 7 };
const ANT_HELP = { group: 'ameisen', range: 5 };

Object.assign(MONSTER_DEFS, {
  duenenschakal: {
    id: 'duenenschakal', name: 'Dünenschakal', level: 20, hp: 860, atk: [52, 67], def: 9, flee: 44, hit: 58,
    attackDelay: 1400, range: 1, msPerCell: 260, behaviour: 'passive', leash: 14,
    assistGroup: WOLF_HELP,
    exp: { base: 420, job: 290 },
    drops: [{ itemId: 'klette', chance: p(35) }, { itemId: 'trockenzweig', chance: p(25) }, { itemId: 'kupferdraht', chance: p(10) }, { itemId: 'oranger_trank', chance: p(8) }, { itemId: 'dolch', chance: p(0.4), sockets: 2 }, { itemId: 'kaktusfeige', chance: p(15) }],
    habitat: 'meadow', count: 0, respawnMs: 45_000,
  },
  wuestenwolf: {
    id: 'wuestenwolf', name: 'Wüstenwolf', level: 22, hp: 1120, atk: [62, 79], def: 11, flee: 46, hit: 64,
    attackDelay: 1500, range: 1, msPerCell: 250, behaviour: 'aggressive', leash: 14,
    assistGroup: WOLF_HELP,
    exp: { base: 530, job: 370 },
    drops: [{ itemId: 'klette', chance: p(40) }, { itemId: 'kupferdraht', chance: p(15) }, { itemId: 'oranger_trank', chance: p(10) }, { itemId: 'kurzschwert', chance: p(0.4), sockets: 2 }, { itemId: 'kaktusfeige', chance: p(12) }, { itemId: 'wolfskern', chance: p(0.1) }],
    habitat: 'meadow', count: 0, respawnMs: 50_000,
    swoop: { everyMs: 7000, range: 6, factor: 1.35 },
  },
  glutwolf: {
    id: 'glutwolf', name: 'Glutwolf', level: 25, hp: 1520, atk: [73, 94], def: 13, flee: 48, hit: 72,
    attackDelay: 1500, range: 1, msPerCell: 250, behaviour: 'aggressive', leash: 14,
    assistGroup: WOLF_HELP,
    exp: { base: 700, job: 490 },
    drops: [{ itemId: 'klette', chance: p(30) }, { itemId: 'harzklumpen', chance: p(25) }, { itemId: 'gelber_trank', chance: p(6) }, { itemId: 'beil', chance: p(0.4), sockets: 2 }, { itemId: 'kaktusfeige', chance: p(12) }],
    habitat: 'meadow', count: 0, respawnMs: 55_000,
    swoop: { everyMs: 7000, range: 6, factor: 1.35 },
    poison: { ms: 4000, perSec: 14, burn: true },
  },
  fahlmaehne: {
    id: 'fahlmaehne', name: 'Fahlmähne', level: 30, hp: 21_000, atk: [106, 138], def: 20, flee: 60, hit: 102,
    attackDelay: 1700, range: 2, msPerCell: 270, behaviour: 'aggressive', leash: 12,
    assistGroup: WOLF_HELP,
    exp: { base: 6100, job: 4250 },
    drops: [
      { itemId: 'klette', chance: p(100), min: 5, max: 9 }, { itemId: 'kupferdraht', chance: p(100), min: 3, max: 6 }, { itemId: 'gelber_trank', chance: p(80), min: 2, max: 4 },
      { itemId: 'kurzschwert', chance: p(7), sockets: 3 }, { itemId: 'dolch', chance: p(7), sockets: 3 }, { itemId: 'beil', chance: p(6), sockets: 3 },
      { itemId: 'kaktusfeige', chance: p(100), min: 3, max: 6 }, { itemId: 'fahlzahn', chance: p(3) }, { itemId: 'maehnenherz', chance: p(0.5) },
    ],
    habitat: 'clearing', count: 0, respawnMs: 2 * 60 * 60_000,
    boss: { summon: 'wuestenwolf', summonCount: [2, 3], slam: { everyMs: 9500, radius: 2, factor: 1.35 } },
    swoop: { everyMs: 7500, range: 8, factor: 1.6 },
    dust: { everyMs: 12_000, radius: 6, hitPenalty: 30, ms: 5000 }, dustKind: 'howl',
  },
  sandameise: {
    id: 'sandameise', name: 'Sandameise', level: 20, hp: 940, atk: [50, 64], def: 14, flee: 30, hit: 56,
    attackDelay: 1600, range: 1, msPerCell: 380, behaviour: 'passive', leash: 12,
    assistGroup: ANT_HELP,
    exp: { base: 415, job: 290 },
    drops: [{ itemId: 'chitinsplitter', chance: p(45) }, { itemId: 'trockenzweig', chance: p(20) }, { itemId: 'waldhonig', chance: p(5) }, { itemId: 'oranger_trank', chance: p(6) }, { itemId: 'holzschild', chance: p(0.4), sockets: 2 }, { itemId: 'honigtau', chance: p(6) }],
    habitat: 'meadow', count: 0, respawnMs: 40_000,
    looter: { digestMs: 20 * 60_000, capacity: 40 },
  },
  feuerameise: {
    id: 'feuerameise', name: 'Feuerameise', level: 22, hp: 1080, atk: [60, 77], def: 14, flee: 36, hit: 64,
    attackDelay: 1500, range: 1, msPerCell: 330, behaviour: 'aggressive', leash: 12,
    assistGroup: ANT_HELP,
    exp: { base: 525, job: 365 },
    drops: [{ itemId: 'chitinsplitter', chance: p(45) }, { itemId: 'harzklumpen', chance: p(15) }, { itemId: 'oranger_trank', chance: p(10) }, { itemId: 'dolch', chance: p(0.4), sockets: 2 }, { itemId: 'glutkern', chance: p(0.1) }],
    habitat: 'meadow', count: 0, respawnMs: 45_000,
    poison: { ms: 4000, perSec: 11, burn: true },
  },
  brutpflegerin: {
    id: 'brutpflegerin', name: 'Brutpflegerin', level: 23, hp: 1450, atk: [46, 59], def: 12, flee: 34, hit: 62,
    attackDelay: 1800, range: 1, msPerCell: 400, behaviour: 'passive', leash: 10,
    assistGroup: ANT_HELP,
    exp: { base: 560, job: 390 },
    drops: [{ itemId: 'chitinsplitter', chance: p(30) }, { itemId: 'waldhonig', chance: p(20) }, { itemId: 'gelber_trank', chance: p(5) }, { itemId: 'streitkolben', chance: p(0.3), sockets: 2 }, { itemId: 'honigtau', chance: p(15) }, { itemId: 'koeniginnengelee', chance: p(1) }],
    habitat: 'meadow', count: 0, respawnMs: 50_000,
    healAura: { everyMs: 9000, radius: 4, share: 0.08 },
  },
  saeureameise: {
    id: 'saeureameise', name: 'Säureameise', level: 24, hp: 1180, atk: [64, 82], def: 12, flee: 38, hit: 70,
    attackDelay: 1900, range: 6, msPerCell: 360, behaviour: 'aggressive', leash: 12,
    assistGroup: ANT_HELP,
    exp: { base: 630, job: 440 },
    drops: [{ itemId: 'chitinsplitter', chance: p(40) }, { itemId: 'giftsporen', chance: p(20) }, { itemId: 'gelber_trank', chance: p(5) }, { itemId: 'streitkolben', chance: p(0.4), sockets: 2 }, { itemId: 'honigtau', chance: p(8) }],
    habitat: 'meadow', count: 0, respawnMs: 50_000,
    missile: { kind: 'saeure', keepAway: 2 },
  },
  soldatenameise: {
    id: 'soldatenameise', name: 'Soldatenameise', level: 26, hp: 2100, atk: [82, 105], def: 24, flee: 32, hit: 76,
    attackDelay: 1800, range: 1, msPerCell: 420, behaviour: 'aggressive', leash: 12,
    assistGroup: ANT_HELP,
    exp: { base: 830, job: 580 },
    drops: [{ itemId: 'panzerplatte', chance: p(35) }, { itemId: 'chitinsplitter', chance: p(40) }, { itemId: 'gelber_trank', chance: p(8) }, { itemId: 'beil', chance: p(0.5), sockets: 2 }, { itemId: 'holzschild', chance: p(0.4), sockets: 3 }, { itemId: 'koeniginnengelee', chance: p(0.5) }, { itemId: 'ameisenkern', chance: p(0.1) }],
    habitat: 'meadow', count: 0, respawnMs: 55_000,
  },
  schwarmameise: {
    id: 'schwarmameise', name: 'Schwarmameise', level: 27, hp: 1620, atk: [78, 100], def: 14, flee: 58, hit: 82,
    attackDelay: 1500, range: 1, msPerCell: 290, behaviour: 'aggressive', leash: 14,
    assistGroup: ANT_HELP,
    exp: { base: 820, job: 575 },
    drops: [{ itemId: 'fluegelschuppe', chance: p(30) }, { itemId: 'chitinsplitter', chance: p(40) }, { itemId: 'gelber_trank', chance: p(8) }, { itemId: 'kurzschwert', chance: p(0.5), sockets: 2 }],
    habitat: 'meadow', count: 0, respawnMs: 55_000,
    swoop: { everyMs: 6500, range: 7, factor: 1.35 },
  },
  ameisenkoenigin: {
    id: 'ameisenkoenigin', name: 'Die Ameisenkönigin', level: 34, hp: 32_000, atk: [124, 160], def: 26, flee: 52, hit: 116,
    attackDelay: 1900, range: 2, msPerCell: 420, behaviour: 'aggressive', leash: 12,
    assistGroup: ANT_HELP,
    exp: { base: 9000, job: 6300 },
    drops: [
      { itemId: 'panzerplatte', chance: p(100), min: 4, max: 7 }, { itemId: 'waldhonig', chance: p(100), min: 3, max: 6 }, { itemId: 'gelber_trank', chance: p(100), min: 2, max: 5 },
      { itemId: 'streitkolben', chance: p(8), sockets: 3 }, { itemId: 'kurzschwert', chance: p(8), sockets: 3 }, { itemId: 'holzschild', chance: p(8), sockets: 3 },
      { itemId: 'koeniginnengelee', chance: p(100), min: 2, max: 3 }, { itemId: 'bernsteinzepter', chance: p(3) }, { itemId: 'koeniginnenherz', chance: p(0.5) },
    ],
    habitat: 'clearing', count: 0, respawnMs: 2 * 60 * 60_000,
    boss: { summon: 'soldatenameise', summonCount: [2, 3], slam: { everyMs: 9000, radius: 3, factor: 1.35 } },
    dust: { everyMs: 12_000, radius: 5, hitPenalty: 30, ms: 5000 }, dustKind: 'scent',
  },
} satisfies Record<string, MonsterDef>);

/** Ab dieser Entfernung (Zellen) bemerken angriffslustige Gegner eine Figur. */
export const AGGRO_RANGE = 5;

/** Alle Gegner mit ihrem Richtwert (z. B. für Tests oder eine Karte, auf der alles lebt) */
export const ALL_SPAWNS: { id: string; count: number }[] = Object.values(MONSTER_DEFS)
  .filter((d) => d.count > 0)
  .map((d) => ({ id: d.id, count: d.count }));

// Das Irrlichtmoor. Kröten ziehen mit der Zunge heran, wer sich fernhält; Irrlichter und Moorlaternen
// kommen einander zu Hilfe.
const KROETEN_HELP = { group: 'kroeten', range: 5 };
const LICHTER_HELP = { group: 'irrlichter', range: 7 };

Object.assign(MONSTER_DEFS, {
  moorkroete: {
    id: 'moorkroete', name: 'Moorkröte', level: 11, hp: 420, atk: [28, 37], def: 9, flee: 12, hit: 40,
    attackDelay: 1800, range: 1, msPerCell: 620, behaviour: 'passive', leash: 9,
    exp: { base: 145, job: 100 },
    drops: [{ itemId: 'kroetenschleim', chance: p(55) }, { itemId: 'seerosentrank', chance: p(8) }, { itemId: 'kroetenkern', chance: p(0.1) }],
    habitat: 'meadow', count: 0, respawnMs: 40_000,
    tongue: { everyMs: 6000, range: 3, factor: 0.7 },
  },
  irrlicht: {
    id: 'irrlicht', name: 'Irrlicht', level: 13, hp: 340, atk: [33, 42], def: 3, flee: 46, hit: 45,
    attackDelay: 1500, range: 1, msPerCell: 360, behaviour: 'aggressive', aggroRange: 2, leash: 13,
    assistGroup: LICHTER_HELP,
    exp: { base: 200, job: 142 },
    drops: [{ itemId: 'irrlichtfunke', chance: p(30) }, { itemId: 'blauer_trank', chance: p(3) }, { itemId: 'irrlichtkern', chance: p(0.1) }],
    habitat: 'meadow', count: 0, respawnMs: 45_000,
    lure: { range: 8 }, blink: { atShare: 0.5, ms: 1500, cells: [3, 5] },
  },
  feuerunke: {
    id: 'feuerunke', name: 'Feuerunke', level: 15, hp: 560, atk: [40, 52], def: 9, flee: 28, hit: 50,
    attackDelay: 1500, range: 1, msPerCell: 400, behaviour: 'aggressive', leash: 11,
    assistGroup: KROETEN_HELP,
    exp: { base: 260, job: 182 },
    drops: [{ itemId: 'unkengift', chance: p(45) }, { itemId: 'oranger_trank', chance: p(5) }, { itemId: 'dolch', chance: p(0.4), sockets: 2 }, { itemId: 'unkenkern', chance: p(0.1) }],
    habitat: 'meadow', count: 0, respawnMs: 50_000,
    poison: { ms: 4000, perSec: 9, burn: true },
  },
  moorlaterne: {
    id: 'moorlaterne', name: 'Moorlaterne', level: 17, hp: 780, atk: [47, 60], def: 13, flee: 32, hit: 56,
    attackDelay: 1700, range: 1, msPerCell: 480, behaviour: 'aggressive', leash: 12,
    assistGroup: LICHTER_HELP,
    exp: { base: 340, job: 238 },
    drops: [{ itemId: 'laternenglas', chance: p(45) }, { itemId: 'irrlichtfunke', chance: p(15) }, { itemId: 'kopflaterne', chance: p(0.4) }, { itemId: 'laternenkern', chance: p(0.1) }],
    habitat: 'meadow', count: 0, respawnMs: 55_000,
    dust: { everyMs: 10_000, radius: 3, hitPenalty: 20, ms: 4000 }, dustKind: 'glare',
  },
  schlammschlucker: {
    id: 'schlammschlucker', name: 'Der Alte Schlammschlucker', level: 27, hp: 17_000, atk: [92, 120], def: 20, flee: 24, hit: 92,
    attackDelay: 2100, range: 2, msPerCell: 640, behaviour: 'aggressive', leash: 9,
    assistGroup: KROETEN_HELP,
    exp: { base: 4800, job: 3350 },
    drops: [
      { itemId: 'kroetenschleim', chance: p(100), min: 5, max: 9 }, { itemId: 'seerosentrank', chance: p(100), min: 3, max: 5 }, { itemId: 'irrlichtfunke', chance: p(60), min: 3, max: 6 },
      { itemId: 'schilfstab', chance: p(4) }, { itemId: 'mooskrone', chance: p(5) }, { itemId: 'schlundherz', chance: p(0.5) },
    ],
    habitat: 'clearing', count: 0, respawnMs: 2 * 60 * 60_000,
    boss: { summon: 'moorkroete', summonCount: [2, 3], slam: { everyMs: 9500, radius: 3, factor: 1.9, windupMs: 1500 } },
    tongue: { everyMs: 8000, range: 6, factor: 0.8 },
    spit: { everyMs: 7000, range: 7, slowMs: 3500, slowFactor: 1.8 }, spitKind: 'mud',
  },
} satisfies Record<string, MonsterDef>);

// ---------------------------------------------------------------- Klapperschlucht: Echsen, Gerippe, Harpyie

const GERIPPE_HELP = { group: 'gerippe', range: 6 };

Object.assign(MONSTER_DEFS, {
  geroellechse: {
    id: 'geroellechse', name: 'Geröllechse', level: 17, hp: 820, atk: [46, 58], def: 22, flee: 18, hit: 56,
    attackDelay: 1800, range: 1, msPerCell: 560, behaviour: 'passive', leash: 9,
    exp: { base: 335, job: 235 },
    drops: [{ itemId: 'panzerstein', chance: p(50) }, { itemId: 'oranger_trank', chance: p(5) }, { itemId: 'geroellkern', chance: p(0.1) }],
    habitat: 'meadow', count: 0, respawnMs: 45_000,
    duck: { onHit: 0.22, ms: 2600, damageTaken: 0.35 },
  },
  klapperbein: {
    id: 'klapperbein', name: 'Klapperbein', level: 18, hp: 740, atk: [50, 64], def: 10, flee: 34, hit: 60,
    attackDelay: 1450, range: 1, msPerCell: 420, behaviour: 'aggressive', leash: 12,
    assistGroup: GERIPPE_HELP,
    exp: { base: 385, job: 270 },
    drops: [{ itemId: 'klapperknochen', chance: p(50) }, { itemId: 'raeuberzwieback', chance: p(8) }, { itemId: 'raeuberband', chance: p(0.4) }, { itemId: 'klapperkern', chance: p(0.1) }],
    habitat: 'meadow', count: 0, respawnMs: 50_000,
    rebuild: { chance: 0.35, ms: 2400, share: 0.4 },
  },
  knochenschuetze: {
    id: 'knochenschuetze', name: 'Knochenschütze', level: 20, hp: 690, atk: [52, 66], def: 8, flee: 38, hit: 70,
    attackDelay: 1800, range: 6, msPerCell: 420, behaviour: 'aggressive', leash: 12,
    assistGroup: GERIPPE_HELP,
    exp: { base: 450, job: 315 },
    drops: [{ itemId: 'klapperknochen', chance: p(55) }, { itemId: 'raeuberzwieback', chance: p(8) }, { itemId: 'schlapphut', chance: p(0.4) }, { itemId: 'schuetzenkern', chance: p(0.1) }],
    habitat: 'meadow', count: 0, respawnMs: 55_000,
    missile: { kind: 'knochen', keepAway: 3 },
  },
  kluftwaran: {
    id: 'kluftwaran', name: 'Kluftwaran', level: 21, hp: 1350, atk: [58, 74], def: 20, flee: 26, hit: 66,
    attackDelay: 1800, range: 1, msPerCell: 400, behaviour: 'aggressive', leash: 12,
    exp: { base: 620, job: 430 },
    drops: [{ itemId: 'glutzacke', chance: p(50) }, { itemId: 'gelber_trank', chance: p(3) }, { itemId: 'zackenklinge', chance: p(0.4) }, { itemId: 'warankern', chance: p(0.1) }],
    habitat: 'meadow', count: 0, respawnMs: 60_000,
    sweep: { everyMs: 8000, radius: 1, factor: 1.4, cells: 2 },
  },
  schluchtharpyie: {
    id: 'schluchtharpyie', name: 'Die Schluchtharpyie', level: 30, hp: 21_000, atk: [102, 134], def: 18, flee: 44, hit: 104,
    attackDelay: 1700, range: 2, msPerCell: 300, behaviour: 'aggressive', leash: 9,
    exp: { base: 6000, job: 4200 },
    drops: [
      { itemId: 'gelber_trank', chance: p(100), min: 2, max: 4 }, { itemId: 'blauer_trank', chance: p(60), min: 1, max: 3 }, { itemId: 'klapperknochen', chance: p(100), min: 4, max: 8 },
      { itemId: 'sturmfeder', chance: p(4) }, { itemId: 'federkrone', chance: p(5) }, { itemId: 'windstab', chance: p(4) }, { itemId: 'sturmklinge', chance: p(4) }, { itemId: 'harpyienherz', chance: p(0.5) },
    ],
    habitat: 'clearing', count: 0, respawnMs: 2 * 60 * 60_000,
    boss: { summon: 'klapperbein', summonCount: [2, 3], summonAt: [0.5] },
    swoop: { everyMs: 9000, range: 11, factor: 1.7 }, farthest: true,
    dust: { everyMs: 14_000, radius: 5, hitPenalty: 25, ms: 4000 }, dustKind: 'scream',
    wingbeat: { everyMs: 12_000, radius: 7, cells: 4, factor: 0.8, windupMs: 1700 },
  },
} satisfies Record<string, MonsterDef>);
