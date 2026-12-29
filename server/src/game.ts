// Der Spielserver ist die einzige Instanz, die den Zustand ändert.
// Clients schicken nur Wünsche (laufen, angreifen, …); der Server prüft und entscheidet.

import { AlmasWeg } from './almasweg.js';
import { dialogFor } from './dialogs.js';
import {
  type AttackResult,
  BLOWHOLES,
  BLOWHOLE_REACH,
  BREAKERS,
  cleanSay,
  CHECKPOINTS,
  GOAL,
  QUEST_HEILER,
  QUEST_SCHWERT,
  PATIENTS,
  WEG_MAPS,
  WEG_RETURN,
  isWegMap,
  CLUB_MASTERY_ATK,
  GATE_TARGETS,
  GATE_USES,
  GLEAM_RADIUS,
  HASTE_WALK,
  LEAD_ATTACK,
  LEAD_WALK,
  BASKET_STEPS,
  basketAtStation,
  canyonHeight,
  canyonOf,
  gustPhase,
  onCanyonBridge,
  STILL_AIR_MS,
  STILL_AIR_RADIUS,
  castMs,
  hasteAgi,
  healAmount,
  prayerGuard,
  TALKERS,
  TRIAL_RETURN,
  breakerPhase,
  JOB_GROWTH,
  jobBonus,
  jobPerks,
  ENDURE_HITS,
  MASTERY_ATK,
  type SkillDef,
  atLevel,
  provokeAtk,
  provokeDef,
  skillForJob,
  type ClientMessage,
  type Derived,
  type EntityKind,
  type EntityState,
  type EquipSlot,
  EQUIP_SLOTS,
  JOB_OUTFIT,
  type Job,
  isJob,
  MAX_JOB_LEVEL,
  type GroundItem,
  TOSS_RANGE,
  groundCell,
  ITEMS,
  CORES,
  CORE_FITS_LABEL,
  type CoreTotals,
  FAMILY_OF,
  FRENZY_MAX_MS,
  raceOf,
  type ItemExtra,
  addCore,
  coreFits,
  emptyCoreTotals,
  extraOf,
  itemDisplayName,
  sanitizeExtra,
  sellPriceOf,
  socketsOf,
  type InvItem,
  isTwoHanded,
  isWalkable,
  MAP_IDS,
  maxWeight,
  canWear,
  slotsFor,
  type Look,
  type MapData,
  type SelfState,
  type ServerMessage,
  SKILLS,
  learnCheck,
  STAT_KEYS,
  STAT_MAX,
  type StatKey,
  type Stats,
  WALK_MS_PER_CELL,
  type WalkState,
  derive,
  directionTo,
  turnToward,
  findPath,
  type MapExit,
  generateMap,
  physicalAttack,
  AGGRO_RANGE,
  MISSILE_MS_PER_CELL,
  LOOT_SIGHT,
  LOOT_SCAN_MS,
  TICK_MS,
  EMERGE_MS,
  DIG_IN_MS,
  DIG_OUT_MS,
  BALL_MS_PER_CELL,
  ROLL_MS_PER_CELL,
  type TransformKind,
  type MonsterForm,
  Ground,
  MONSTER_DEFS,
  MOOR_PIERS,
  SINK_MS,
  sinkingPlank,
  type MonsterDef,
  DROP_TABLES,
  rollDrops,
  baseExpToNext,
  jobExpToNext,
  statPointsForLevel,
  MAX_BASE_LEVEL,
  sanitizeLook,
  sanitizeName,
  statCost,
  type CharacterProgress,
  SHOPS,
  SHOP_RANGE,
  MAX_GAMBILA,
  CURRENCY,
  formatGambila,
} from '../../shared/src/index.js';

export interface Connection {
  send(msg: ServerMessage): void;
}

interface Walk extends WalkState {
  /** Index der nächsten Zelle im Weg */
  next: number;
  /** Zeitpunkt, an dem die nächste Zelle erreicht ist */
  nextAt: number;
}

export interface Blessing {
  lv: number;
  until: number;
}

/** Karten der Prüfungen: kein Springen, kein Tor; gespeichert wird man vor der Prüfung */
const TRIAL_BACK: Record<string, { map: string; x: number; y: number; dir: number }> = {
  brandungslauf: { map: 'brandungswacht', ...TRIAL_RETURN },
  ...Object.fromEntries(WEG_MAPS.map((m) => [m, { map: 'laternenkirche', ...WEG_RETURN }])),
};

interface PlayerData {
  conn: Connection;
  job: Job;
  baseLevel: number;
  jobLevel: number;
  baseExp: number;
  jobExp: number;
  skillPoints: number;
  /** Gelernte Fertigkeiten (Kennung → Stufe) */
  skills: Record<string, number>;
  stats: Stats;
  statPoints: number;
  sp: number;
  /** Nach dem Aufstehen kurz unbemerkt von angriffslustigen Gegnern (endet mit dem ersten eigenen Angriff) */
  protectedUntil?: number;
  /** Seidenspucke: so lange langsamer */
  slowUntil?: number;
  /** Schlammstiefel: nichts verlangsamt */
  slowImmune?: boolean;
  /** Kerne: Blutrausch und Windstoß, so lange schneller schlagen oder laufen */
  frenzyUntil?: number;
  hasteUntil?: number;
  /** Wie viel schneller, und durch welchen Kern (Windstoß oder Aufwind) */
  hastePct?: number;
  hasteBy?: string;
  /** Klapperkern und Aufwind: erst dann wieder möglich (Kern → Zeit); geht beim Kartenwechsel mit */
  coreReady: Record<string, number>;
  /** Klapperschlucht: auf der Brücke schon vor der Böe gewarnt */
  gustWarned?: boolean;
  /** Wartet an dieser Korbstation (0 = Ost, 1 = West) oder fährt gerade hinüber */
  boarding?: number;
  ride?: { basket: number; to: number; until: number };
  /** Windstoß: erst dann wieder möglich */
  gustReadyAt?: number;
  /** Standhaft: bis wann, und wie viele Gegnertreffer noch */
  endure?: { until: number; hits: number };
  /** Fertigkeit → wann wieder benutzbar */
  cooldowns: Record<string, number>;
  slowFactor?: number;
  /** Segen, Beschwingen, Gebet, Laternenschein: Fertigkeit → Stufe und bis wann */
  blessings: Record<string, Blessing>;
  /** Laternenschein: nächster Blick in die Runde */
  gleamAt?: number;
  /** Zaubert gerade */
  cast: { skill: string; lv: number; target: number; until: number } | null;
  /** Diesen Gegner nach einer Heilung oder einem Segen weiter angreifen */
  resume: number | null;
  /** Flügelstaub: so lange schlechter treffen */
  blindUntil?: number;
  hitPenalty?: number;
  /** Klettenballen: so lange bluten, Schaden je Sekunde */
  bleedUntil?: number;
  bleedPerSec?: number;
  bleedNextAt?: number;
  /** Art des Schadens über Zeit: Bluten oder Gift */
  bleedKind?: 'bluten' | 'gift' | 'brand';
  /** Morsche Bohle: seit wann die Figur darauf steht, und ob sie schon gewarnt ist */
  sinkSince?: number;
  sinkWarned?: boolean;
  /** Zungenschlag (Kern): erst dann wieder möglich */
  pullReadyAt?: number;
  /** Wurzeln halten fest: bis dahin kein Laufen */
  rootUntil?: number;
  weaponAtk: number;
  armorDef: number;
  /** Was die Kerne in der angelegten Ausrüstung zusammen bringen */
  coreFx: CoreTotals;
  derived: Derived;
  target: number | null;
  pendingSkill: string | null;
  /**
   * Ab wann ein Angriffsschlag (Wuchtschlag) wieder geht. Wie im Vorbild schon nach einer halben
   * Angriffspause: die Fertigkeit passt zwischen zwei normale Schläge.
   */
  skillReadyAt: number;
  /** Taschen und angelegte Ausrüstung */
  inventory: InvItem[];
  equipment: Partial<Record<EquipSlot, InvItem>>;
  nextUid: number;
  /** Bodengegenstand, zu dem die Figur läuft, um ihn aufzuheben */
  pickup: number | null;
  /** Chat: wann zuletzt etwas gesagt (gegen Fluten) */
  lastSayAt?: number;
  /** Händlerin, zu der die Figur gerade läuft, um den Laden zu öffnen */
  talk: number | null;
  /** Zuletzt geöffneter Laden: Stehen zwei Händler nah beieinander, gilt dieser */
  shopOpen: string | null;
  /** Geld in der Börse */
  gambila: number;
  /** Stand der Aufgaben (Kennung → Schritt) */
  quests: Record<string, number>;
  /** Offenes Gespräch: mit wem und welche Antworten angeboten sind */
  dialog: { npc: number; options: string[] } | null;
  /** Brandungslauf: zuletzt erreichter Wegstein */
  checkpoint: number;
  nextActionAt: number;
  lastRepathAt: number;
}

interface DummyData {
  lastHitAt: number;
  reviveAt: number;
  def: number;
  flee: number;
}

interface Entity {
  id: number;
  kind: EntityKind;
  name: string;
  x: number;
  y: number;
  dir: number;
  headDir: number;
  hp: number;
  maxHp: number;
  sitting: boolean;
  dead: boolean;
  look: Look | null;
  walk: Walk | null;
  player?: PlayerData;
  dummy?: DummyData;
  mon?: MonsterData;
  /** Händlerin: welcher Laden */
  npc?: { shop: string };
  /** Zurückzucken: bis dahin hält ein Treffer nicht erneut an */
  flinchFreeUntil?: number;
  /** Gegner nach dem Zurückzucken: erst dann laufen sie weiter */
  canMoveAt?: number;
}

interface MonsterData {
  def: MonsterDef;
  /** Herausgefordert: von wem, bis wann, und um wie viel stärker im Angriff / schwächer in der Verteidigung */
  provoked?: { by: number; until: number; atk: number; def: number };
  /** Wo der Gegner lebt; dorthin kehrt er zurück */
  home: [number, number];
  target: number | null;
  nextMoveAt: number;
  nextAttackAt: number;
  lastRepathAt: number;
  /** Schaden je Figur – für Erfahrung und Beutevorrecht */
  damage: Map<number, number>;
  removeAt: number;
  /** Zwischengegner: nächster Bauchklatscher, schon gerufene Helfer */
  slamAt: number;
  summoned: number;
  /** Von einem Zwischengegner gerufen: kommt nach dem Umfallen nicht wieder */
  minion: boolean;
  /** Sammler: Verschlucktes, jeweils mit Zeitpunkt, zu dem es verdaut ist */
  stomach: { itemId: string; count: number; digestAt: number; extra: ItemExtra }[];
  /** Gegenstand am Boden, zu dem der Sammler gerade hüpft */
  lootTarget: number | null;
  nextLootScanAt: number;
  /** Erst ab hier handelt der Gegner (vorher fließt er noch zusammen) */
  activeAt: number;
  bornAt: number;
  /** Kokon aus einer Verwandlung: schlüpft zu diesem Zeitpunkt */
  hatchAt: number;
  /** Laufende Verwandlung (Einspinnen oder Schlüpfen) */
  transform: { at: number; into: string } | null;
  /** Nächste Seidenspucke und nächster Flügelstaub */
  spitAt: number;
  dustAt: number;
  /** Käfer: sichtbarer Zustand und seine Zeiten */
  form: MonsterForm;
  formUntil: number;
  /** Graben auf der Flucht: vor dieser Figur weg */
  burrowFlee: number | null;
  fledOnce: boolean;
  /** Kullerkäfer: flieht bis hierhin, dann holt er sein Bällchen */
  fleeUntil: number;
  curlUntil: number;
  curlUsed: boolean;
  /** Nach dem Einrollen so viele Zellen wegrollen, weg von dieser Figur */
  rollAway: number;
  rollFrom: number | null;
  /** Rollangriff: am Ende des Rollens diese Figur stoßen */
  rollStrike: number | null;
  /** Sturzflug auf dieses Ziel läuft gerade; nächster frühestens zu dieser Zeit */
  swoopOn: number | null;
  swoopAt: number;
  /** Bauchklatscher angekündigt: dann klatscht er */
  puffUntil?: number;
  /** Nächster Zungenschlag */
  tongueAt?: number;
  /** Irrlicht: schon einmal erloschen; leuchtet dann wieder auf */
  blinked?: boolean;
  outUntil?: number;
  /** Geröllechse geduckt, Klapperbein zerfallen, Harpyie holt aus: jeweils bis wann */
  duckUntil?: number;
  heapUntil?: number;
  rebuilt?: boolean;
  beatUntil?: number;
  beatAt?: number;
  sweepAt?: number;
  /** Lauftempo, solange gerollt wird */
  speed?: number;
  /** Von einem Kern vergiftet: Schaden je Sekunde, bis wann, von wem */
  dot?: { until: number; perSec: number; nextAt: number; by: number; burn?: boolean };
  /** Von einem Kern verlangsamt: bis wann, um welchen Faktor */
  slowed?: { until: number; factor: number };
  /** Bleierne Beine: schlägt langsamer, weicht schlechter aus */
  leaden?: { until: number; flee: number };
  /** Vor Geheul erstarrt (Kern) */
  fearUntil?: number;
  /** Leibwache einer Figur: kämpft für sie und verschwindet dann wieder */
  ally?: { owner: number; until: number };
  shotAt: number;
  rollAt: number;
  wallAt: number;
  /** Gebiet auf der Karte (falls festgelegt), auch für die Wiederkehr */
  area?: [number, number][];
  /** Pilze: nächstes Heilen, nächste Wurzeln, wann sich der Hutling wieder tarnt */
  healAt: number;
  rootAt: number;
  rehideAt: number;
  /** Holzwesen: zuletzt getroffen, nächstes Selbstheilen, Zurückweichen bis */
  hurtAt: number;
  regenAt: number;
  backOffUntil: number;
}

/** Lauftempo eines Adlers im Sturzflug (ms je Feld) */
const SWOOP_MS_PER_CELL = 110;
const REGEN_MS = 4000;
/** Chat: höchstens eine Nachricht je so viele ms */
const SAY_GAP_MS = 700;

/** Zellen einer geraden Linie vom Gegner in Richtung Ziel, `range` Zellen weit (ohne die Startzelle). */
export function rootLine(x0: number, y0: number, x1: number, y1: number, range: number): [number, number][] {
  const dx = x1 - x0, dy = y1 - y0, n = Math.max(Math.abs(dx), Math.abs(dy)) || 1;
  const out: [number, number][] = [];
  for (let i = 1; i <= range; i++) out.push([Math.round(x0 + (dx / n) * i), Math.round(y0 + (dy / n) * i)]);
  return out;
}
/** Waffen, mit denen Heiler geübt sind (Wehrhaft) */
/** Untergehen im Moor kostet so viel der Max. HP */
const SINK_SHARE = 0.12;
/** Von der Brücke geweht: so viel der Max. HP kostet der Sturz in die Klamm */
const FALL_SHARE = 0.15;
/** Würfe und Geschosse der Gegner: In Stiller Luft verpuffen sie, der Schützenkern dämpft sie */
const FAR: ReadonlySet<string> = new Set(['eichelwurf', 'saeurewurf', 'knochenwurf', 'ballenstoss']);
/** Im Seilkorb geht nichts, was festen Boden braucht */
const GROUNDED: ReadonlySet<string> = new Set(['move', 'attack', 'skill', 'sit', 'pickup', 'drop', 'talk', 'answer', 'sell', 'buy', 'craft']);
/** Anteil der Heilkraft, den Heilen einem Untoten schadet */
const HEAL_HURTS = 0.5;
const CLUBS: ReadonlySet<string> = new Set(['club', 'bigclub', 'mace', 'staff', 'knorrstab', 'zepter', 'schilfstab', 'windstab']);
const DUMMY_HP = 400;
const DUMMY_RESET_MS = 6000;
const DUMMY_REVIVE_MS = 3000;
const DUMMY_EXP = { base: 14, job: 10 };
/** Trefferzeit der Gegner, wenn ihre Art nichts anderes sagt (ms) */
const MONSTER_FLINCH_MS = 480;
/** Trefferzeit einer Figur: 800 ms, mit AGI kürzer, mindestens 400 ms (wie im Vorbild) */
export const flinchMs = (agi: number): number => Math.max(400, Math.min(800, 800 - 4 * agi));

/** So lange bleibt Fallengelassenes liegen (eine Stunde) */
export const GROUND_DESPAWN_MS = 60 * 60_000;
/** Sicherheitsgrenze je Karte: darüber verschwindet das Älteste zuerst */
export const MAX_GROUND_ITEMS = 20_000;
/** Alle so viele ms fällt ein Apfel vom Baum, bis höchstens APPLES_PER_TREE darunter liegen */
const APPLE_DROP_MS = 40_000;
const APPLES_PER_TREE = 5;
/** Verfolgung endet, wenn die Figur so weit weg ist (etwa außerhalb des Bildschirms) */
const CHASE_SIGHT = 12;
/** …oder der Gegner sich so weit von dort entfernt hat, wo die Jagd begann */
const CHASE_MAX = 30;
/** Höchstens so viele Kokons wie das Doppelte der festen Kokons der Karte (sonst häufen sie sich an) */
const MAX_SPUN_FACTOR = 2;
/** Ein eingesponnener Kokon, der so lange nicht schlüpfen konnte, zerfällt */
const COCOON_MAX_MS = 20 * 60_000;
/** Bosse erscheinen mindestens so weit vom Startpunkt der Karte */
const BOSS_SPAWN_DIST = 15;
/** So lange liegt ein umgefallener Gegner, bevor er verschwindet (Zerfließen) */
const MONSTER_CORPSE_MS = 2500;
/** Helfer in der Nähe (Zellen) */
const ASSIST_RANGE = 7;
/** Wiederbelebung am Startpunkt mit diesem Anteil an HP und SP */
const RESPAWN_SHARE = 0.5;
/** Anteil der Erfahrung zum nächsten Level, der beim Umfallen verloren geht. */
export const DEATH_EXP_SHARE = 0.01;
/** So lange übersehen angriffslustige Gegner eine gerade aufgestandene Figur. */
export const RESPAWN_PROTECT_MS = 5000;

const cheb = (ax: number, ay: number, bx: number, by: number): number => Math.max(Math.abs(ax - bx), Math.abs(ay - by));

export class Game {
  readonly map: MapData;
  readonly seed: number;
  /** Entwickler-Optionen erlauben (Klasse und Stufen per Klick setzen) */
  devTools = false;
  private readonly entities = new Map<number, Entity>();
  private nextId = 1;
  private lastRegen = 0;
  /** Gegenstände auf dem Boden */
  private readonly ground = new Map<number, GroundItem & { despawnAt: number; spot: number | null }>();
  private nextGroundId = 1;
  /** Fundstellen: dort liegt zu Beginn etwas, und es kommt nach dem Aufheben wieder */
  /** Apfelbäume: wann der nächste Apfel fällt (Äpfel am Boden merken sich ihren Baum über `spot`) */
  private readonly spots: { x: number; y: number; nextAt: number }[] = [];
  /** Wo welche Gegner auftauchen können, nach Lebensraum */
  private readonly habitats = new Map<string, [number, number][]>();
  /** Alle Felder, auf denen Gegner erscheinen dürfen, mit ihrer Geländeart (für Vorlieben) */
  private wildCells: { x: number; y: number; kind: 'meadow' | 'forest' | 'water'; edge: boolean }[] = [];
  private wildKind = new Map<number, { kind: 'meadow' | 'forest' | 'water'; edge: boolean }>();
  /** Gegner, die nach dem Umfallen wiederkommen */
  private readonly respawns: { defId: string; at: number; cells?: [number, number][] }[] = [];
  /** Verzögerte Wirkungen (z. B. ein rollender Ballen kommt an) */
  /** Prüfung der Heiler, falls dies eine ihrer Karten ist */
  weg: AlmasWeg | null = null;
  /** Orte mit Wirkung: Stille Luft (Geschosse verpuffen) und offene Lichttore */
  private zones: { kind: 'stilleluft' | 'lichttor'; x: number; y: number; until: number; to?: string; left: number }[] = [];
  private readonly later: { at: number; fn: () => void }[] = [];

  constructor(
    seed = 1907,
    private readonly now: () => number = Date.now,
    private readonly rand: () => number = Math.random,
    mapId = 'lichtung',
    /** Andere Gegnerliste als die der Karte (für Tests) */
    spawns?: { id: string; count: number }[],
  ) {
    this.seed = seed;
    this.map = generateMap(mapId, seed);
    this.placeSpots();
    this.groundTick(this.now());
    for (const [k, s] of this.map.dummySpawns.entries()) {
      this.add({
        kind: 'dummy',
        name: `Übungspuppe ${k + 1}`,
        x: s.x,
        y: s.y,
        dir: 0,
        hp: DUMMY_HP,
        maxHp: DUMMY_HP,
        look: null,
        dummy: { lastHitAt: 0, reviveAt: 0, def: 3, flee: 5 },
      });
    }
    // Marla am Obststand
    if (this.map.shop) {
      const n = this.map.shop.npc;
      this.add({
        kind: 'npc',
        name: SHOPS.obststand.npc,
        x: n.x,
        y: n.y,
        dir: 0,
        hp: 1,
        maxHp: 1,
        look: { sex: 'f', build: 'slim', hair: 'bun', hue: 14, weapon: 'none', shield: 'none', top: 'band', mid: 'none', low: 'none', apron: true },
        npc: { shop: 'obststand' },
      });
    }
    // Händler, die fest auf der Karte stehen
    for (const s of this.map.npcs) {
      const shop = SHOPS[s.shop];
      const talker = TALKERS[s.shop];
      if (shop?.look) this.add({ kind: 'npc', name: shop.npc, x: s.x, y: s.y, dir: s.dir, hp: 1, maxHp: 1, look: { ...shop.look }, npc: { shop: shop.id } });
      else if (talker) this.add({ kind: 'npc', name: talker.name, x: s.x, y: s.y, dir: s.dir, hp: 1, maxHp: 1, look: { ...talker.look }, npc: { shop: s.shop } });
    }
    if (isWegMap(this.map.id)) this.startWeg(this.map.id);
    if (this.map.monsters) {
      this.findHabitats();
      for (const s of spawns ?? this.map.spawns ?? []) {
        if (!MONSTER_DEFS[s.id]) continue;
        // eigenes Gebiet auf dieser Karte (z. B. Käfer nur auf der Totholzlichtung); auch für die Wiederkehr
        if ('area' in s && s.area) {
          const [x0, y0, x1, y1] = s.area as [number, number, number, number];
          const cells: [number, number][] = [];
          for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) if (isWalkable(this.map, x, y) && this.map.ground[y * this.map.width + x] !== Ground.Water && !this.map.decks?.some((d) => x + 0.5 > d.x0 && x + 0.5 < d.x1 && y + 0.5 > d.y0 && y + 0.5 < d.y1)) cells.push([x, y]);
          if (cells.length) {
            for (let i = 0; i < s.count; i++) this.spawnMonster(s.id, undefined, false, false, undefined, cells);
            continue;
          }
        }
        for (let i = 0; i < s.count; i++) this.spawnMonster(s.id);
      }
    }
  }

  /**
   * Gruppe: Kennungen der Gruppenmitglieder auf dieser Karte (samt der Figur selbst), oder null.
   * Setzt die Welt, die die Gruppen über alle Karten verwaltet.
   */
  partyMates: ((id: number) => number[] | null) | null = null;

  /** Kurzangaben zu einer Spielfigur (für Gruppen) */
  playerInfo(id: number): { name: string; conn: Connection; hp: number; maxHp: number; level: number; job: string; dead: boolean } | null {
    const e = this.entities.get(id);
    if (!e?.player) return null;
    return { name: e.name, conn: e.player.conn, hp: e.hp, maxHp: e.maxHp, level: e.player.baseLevel, job: e.player.job, dead: e.dead };
  }

  /** Spieler, die gerade einen Kartenausgang betreten haben (holt die Welt nach jedem Takt ab) */
  readonly transfers: { id: number; exit: MapExit }[] = [];

  /** Nimmt eine Figur aus dieser Karte heraus, um sie auf eine andere zu bringen. */
  /** Zusätzliche Gegner (zum Ausprobieren neuer Arten, z. B. im Einzelspieler mit ?gegner=…). */
  addSpawns(spawns: { id: string; count: number }[]): void {
    for (const s of spawns) if (MONSTER_DEFS[s.id]) for (let i = 0; i < s.count; i++) this.spawnMonster(s.id);
  }

  takeOut(id: number): { conn: Connection; name: string; look: Look | null; progress: CharacterProgress; hp: number; sp: number; blessings: Record<string, Blessing>; coreReady: Record<string, number> } | null {
    const e = this.entities.get(id);
    const progress = this.progressOf(id);
    if (!e?.player || !progress) return null;
    const out = { conn: e.player.conn, name: e.name, look: e.look, progress, hp: e.hp, sp: e.player.sp, blessings: e.player.blessings, coreReady: e.player.coreReady };
    this.leave(id);
    return out;
  }

  /** Gespeicherten Fortschritt übernehmen; Unbekanntes (z. B. entfernte Gegenstände) fällt weg. */
  private restore(p: PlayerData, s: CharacterProgress): void {
    const int = (v: unknown, lo: number, hi: number, d: number): number => (Number.isInteger(v) ? Math.max(lo, Math.min(hi, v as number)) : d);
    p.job = isJob(s.job) ? s.job : 'Novice';
    p.baseLevel = int(s.baseLevel, 1, MAX_BASE_LEVEL, 1);
    p.jobLevel = int(s.jobLevel, 1, MAX_JOB_LEVEL[p.job] ?? 50, 1);
    p.baseExp = int(s.baseExp, 0, Number.MAX_SAFE_INTEGER, 0);
    p.jobExp = int(s.jobExp, 0, Number.MAX_SAFE_INTEGER, 0);
    p.skillPoints = int(s.skillPoints, 0, 999, 0);
    for (const [id, lv] of Object.entries(s.skills ?? {})) if (SKILLS[id] && skillForJob(SKILLS[id], p.job)) p.skills[id] = int(lv, 0, SKILLS[id].maxLevel, 0);
    p.statPoints = int(s.statPoints, 0, 9999, 0);
    for (const k of STAT_KEYS) p.stats[k] = int(s.stats?.[k], 1, STAT_MAX, p.stats[k]);
    p.gambila = int(s.gambila, 0, MAX_GAMBILA, 0);
    for (const [id, step] of Object.entries(s.quests ?? {})) if (typeof id === 'string' && id.length <= 40) p.quests[id] = int(step, 0, 999, 0);
    const known = (i: InvItem | undefined): i is InvItem => !!i && !!ITEMS[i.itemId] && Number.isInteger(i.count) && i.count > 0;
    for (const i of s.inventory ?? []) if (known(i)) p.inventory.push({ uid: p.nextUid++, itemId: i.itemId, count: i.count, ...sanitizeExtra(i.itemId, i) });
    for (const slot of EQUIP_SLOTS) {
      const i = s.equipment?.[slot];
      if (!known(i)) continue;
      // Was die Figur (noch) nicht tragen darf, kommt in die Taschen
      const extra = sanitizeExtra(i.itemId, i);
      if (canWear(ITEMS[i.itemId], p.job)) p.equipment[slot] = { uid: p.nextUid++, itemId: i.itemId, count: 1, ...extra };
      else p.inventory.push({ uid: p.nextUid++, itemId: i.itemId, count: 1, ...extra });
    }
  }

  /** Fortschritt einer Figur zum Speichern (null, wenn es sie nicht gibt). */
  progressOf(id: number): CharacterProgress | null {
    const e = this.entities.get(id);
    const p = e?.player;
    if (!e || !p) return null;
    return {
      // Wer gerade umgefallen ist, beginnt wieder am Start und mit vollen HP
      // Mitten in einer Prüfung gespeichert: beim nächsten Mal davor
      ...(e.dead ? {} : { place: TRIAL_BACK[this.map.id] ?? { map: this.map.id, x: e.x, y: e.y, dir: e.dir }, hp: e.hp, sp: p.sp }),
      job: p.job,
      baseLevel: p.baseLevel,
      jobLevel: p.jobLevel,
      baseExp: p.baseExp,
      jobExp: p.jobExp,
      skillPoints: p.skillPoints,
      skills: { ...p.skills },
      stats: { ...p.stats },
      statPoints: p.statPoints,
      inventory: p.inventory.map((i) => ({ ...i })),
      equipment: Object.fromEntries(Object.entries(p.equipment).map(([k, v]) => [k, { ...v }])),
      gambila: p.gambila,
      quests: { ...p.quests },
    };
  }

  private add(e: Omit<Entity, 'id' | 'sitting' | 'dead' | 'walk' | 'headDir'>): Entity {
    const ent: Entity = { ...e, id: this.nextId++, headDir: e.dir, sitting: false, dead: false, walk: null };
    this.entities.set(ent.id, ent);
    return ent;
  }

  get entityCount(): number {
    return this.entities.size;
  }

  getEntity(id: number): Readonly<Entity> | undefined {
    return this.entities.get(id);
  }

  // ------------------------------------------------------------ Verbindungen

  join(conn: Connection, opts: { name?: unknown; look?: unknown; progress?: CharacterProgress; at?: { x: number; y: number; dir: number }; hp?: number; sp?: number; blessings?: Record<string, Blessing>; coreReady?: Record<string, number> } = {}): number {
    const stats: Stats = { str: 5, agi: 5, vit: 5, int: 5, dex: 5, luk: 5 };
    const player: PlayerData = {
      conn,
      job: 'Novice',
      cooldowns: {},
      blessings: { ...opts.blessings },
      coreReady: { ...opts.coreReady },
      cast: null,
      resume: null,
      baseLevel: 1,
      jobLevel: 1,
      baseExp: 0,
      jobExp: 0,
      skillPoints: 0,
      skills: {},
      stats,
      statPoints: 30,
      sp: 0,
      weaponAtk: 12, // Holzknüppel
      armorDef: 1,
      coreFx: emptyCoreTotals(),
      derived: derive({ baseLevel: 1, stats, weaponAtk: 12, armorDef: 1 }),
      target: null,
      pendingSkill: null,
      skillReadyAt: 0,
      inventory: [],
      equipment: {},
      nextUid: 1,
      pickup: null,
      talk: null,
      shopOpen: null,
      gambila: 0,
      quests: {},
      dialog: null,
      checkpoint: 0,
      nextActionAt: 0,
      lastRepathAt: 0,
    };
    if (opts.progress) this.restore(player, opts.progress);
    else {
      // Startausrüstung: Holzknüppel in der rechten Hand und ein paar Äpfel
      player.equipment.right = { uid: player.nextUid++, itemId: 'holzknueppel', count: 1 };
      this.addItem(player, 'apfel', 5);
    }
    player.sp = player.derived.maxSp;
    const spawn = opts.at && isWalkable(this.map, opts.at.x, opts.at.y) ? opts.at : { ...this.map.playerSpawn, dir: 4 };
    const e = this.add({
      kind: 'player',
      name: sanitizeName(opts.name) ?? `Novice ${this.nextId}`,
      x: spawn.x,
      y: spawn.y,
      dir: spawn.dir,
      hp: player.derived.maxHp,
      maxHp: player.derived.maxHp,
      look: sanitizeLook(opts.look),
      player,
    });
    delete player.blessings.laternenschein; // das Licht bleibt auf der alten Karte
    this.applyGear(e, false);
    // Beim Kartenwechsel bleiben HP und SP, wie sie waren
    e.hp = opts.hp !== undefined ? Math.max(1, Math.min(e.maxHp, Math.round(opts.hp))) : e.maxHp;
    player.sp = opts.sp !== undefined ? Math.max(0, Math.min(player.derived.maxSp, Math.round(opts.sp))) : player.derived.maxSp;
    conn.send({
      t: 'welcome',
      you: e.id,
      mapId: this.map.id,
      seed: this.seed,
      serverTime: this.now(),
      entities: [...this.entities.values()].map((x) => this.view(x)),
      self: this.selfView(e),
      ground: [...this.ground.values()].map((g) => this.groundView(g)),
    });
    // was gerade noch in der Luft liegt
    for (const z of this.zones) conn.send({ t: 'effect', kind: z.kind, x: z.x + 0.5, y: z.y + 0.5, ms: z.until - this.now() });
    this.broadcast({ t: 'spawn', e: this.view(e) }, e.id);
    this.weg?.enter(e.id);
    // Lichttore und stille Luft, die schon da sind
    for (const z of this.zones) if (z.until > this.now()) conn.send({ t: 'effect', kind: z.kind, x: z.x + 0.5, y: z.y + 0.5, ms: z.until - this.now() });
    return e.id;
  }

  leave(id: number): void {
    if (!this.entities.delete(id)) return;
    this.weg?.leave(id);
    for (const e of this.entities.values()) if (e.player?.target === id) e.player.target = null;
    this.broadcast({ t: 'despawn', id });
  }

  handle(id: number, msg: ClientMessage): void {
    const e = this.entities.get(id);
    const p = e?.player;
    if (e && p && e.dead && msg.t === 'respawn') {
      this.respawnPlayer(e, p);
      return;
    }
    if (!e || !p || e.dead) return;
    if (p.ride && GROUNDED.has(msg.t)) return;
    if (p.boarding !== undefined && ['move', 'attack', 'skill', 'pickup'].includes(msg.t)) p.boarding = undefined;
    // Beim Zaubern steht man still: Loslaufen bricht ab, alles andere muss warten
    if (p.cast) {
      if (msg.t === 'move') this.stopCast(e, p);
      else if (['attack', 'skill', 'sit', 'pickup', 'talk', 'useItem'].includes(msg.t)) return;
    }
    switch (msg.t) {
      case 'move': {
        if (!Number.isInteger(msg.x) || !Number.isInteger(msg.y)) return;
        p.talk = null;
        p.target = null;
        p.pickup = null;
        p.pendingSkill = null;
        p.resume = null;
        if (e.sitting) this.setSitting(e, false);
        // In der Prüfung sollen Laternen und Tische bequem anklickbar sein: zur nächsten freien Zelle daneben
        if (this.weg && !isWalkable(this.map, msg.x, msg.y)) {
          const side = [[0, 1], [1, 0], [-1, 0], [0, -1], [1, 1], [-1, 1], [1, -1], [-1, -1]].map(([dx, dy]) => [msg.x + dx, msg.y + dy]).filter(([x, y]) => isWalkable(this.map, x, y))
            .sort((a, b) => Math.hypot(a[0] - e.x, a[1] - e.y) - Math.hypot(b[0] - e.x, b[1] - e.y))[0];
          if (side) this.walkTo(e, side[0], side[1]);
          return;
        }
        this.walkTo(e, msg.x, msg.y);
        return;
      }
      case 'attack': {
        const t = this.entities.get(msg.target);
        if (!t || t.id === e.id || (t.kind !== 'dummy' && t.kind !== 'monster') || t.dead || t.mon?.ally) return;
        if (e.sitting) this.setSitting(e, false);
        p.target = t.id;
        p.pickup = null;
        p.talk = null;
        p.pendingSkill = null;
        p.resume = null;
        p.protectedUntil = 0;
        return;
      }
      case 'learnSkill': {
        const ok = learnCheck(msg.skill, p.skills, p.jobLevel, p.skillPoints, p.job);
        if (ok !== true) {
          p.conn.send({ t: 'info', text: ok });
          return;
        }
        p.skills[msg.skill] = (p.skills[msg.skill] ?? 0) + 1;
        p.skillPoints--;
        // Waffenkunde wirkt sofort auf den Angriff
        if (SKILLS[msg.skill].kind === 'passive') this.applyGear(e, false);
        p.conn.send({ t: 'info', text: `${SKILLS[msg.skill].name} gelernt.` });
        this.sendSelf(e);
        return;
      }
      case 'skill': {
        const skill = SKILLS[msg.skill];
        // nur, was die Figur gelernt hat und was zu ihrer Klasse gehört
        if (!skill || !p.skills[skill.id] || !skillForJob(skill, p.job)) {
          if (skill) p.conn.send({ t: 'info', text: `${skill.name} hast du noch nicht gelernt.` });
          return;
        }
        if (skill.kind === 'passive') {
          p.conn.send({ t: 'info', text: `${skill.name} wirkt von selbst.` });
          return;
        }
        if (skill.kind === 'support') {
          this.supportSkill(e, p, skill, msg.target);
          return;
        }
        if (skill.kind === 'menu' || (skill.kind === 'self' && skill.job === 'Heiler')) {
          this.beginCast(e, p, skill, e.id);
          return;
        }
        if (skill.kind === 'self' || skill.kind === 'area') {
          this.selfSkill(e, p, skill.id);
          return;
        }
        const t = this.entities.get(msg.target);
        if (!t || (t.kind !== 'dummy' && t.kind !== 'monster') || t.dead || t.mon?.ally) return;
        if (skill.kind === 'provoke' && t.mon?.def.boss) {
          p.conn.send({ t: 'info', text: 'Bosse lassen sich nicht herausfordern.' });
          return;
        }
        if (p.sp < this.spCost(p, skill)) {
          p.conn.send({ t: 'info', text: 'Nicht genug SP.' });
          return;
        }
        if (e.sitting) this.setSitting(e, false);
        p.target = t.id;
        p.pendingSkill = skill.id;
        p.protectedUntil = 0;
        return;
      }
      case 'say': {
        const text = cleanSay(msg.text);
        const now = this.now();
        if (!text || now - (p.lastSayAt ?? 0) < SAY_GAP_MS) return;
        p.lastSayAt = now;
        this.broadcast({ t: 'say', id: e.id, text });
        return;
      }
      case 'sit': {
        if (e.walk) this.stopWalk(e);
        p.target = null;
        this.setSitting(e, !e.sitting);
        return;
      }
      case 'dev':
        if (this.devTools) this.devSet(e, p, msg);
        return;
      case 'stat': {
        if (!STAT_KEYS.includes(msg.stat)) return;
        this.raiseStat(e, msg.stat);
        return;
      }
      case 'face': {
        // Umschauen im Sitzen oder im Stehen (Shift): erst der Kopf, dann der Körper
        if (!Number.isInteger(msg.dir) || msg.dir < 0 || msg.dir > 7 || e.walk) return;
        const next = turnToward(e.dir, e.headDir, msg.dir);
        if (next.body === e.dir && next.head === e.headDir) return;
        e.dir = next.body;
        e.headDir = next.head;
        this.broadcast({ t: 'face', id: e.id, dir: e.dir, head: e.headDir });
        return;
      }
      case 'equip':
        this.equip(e, p, msg.uid);
        return;
      case 'unequip':
        if (EQUIP_SLOTS.includes(msg.slot)) this.unequip(e, p, msg.slot);
        return;
      case 'drop':
        this.drop(e, p, msg);
        return;
      case 'pickup': {
        const g = this.ground.get(msg.id);
        if (!g) return;
        p.target = null;
        p.pendingSkill = null;
        p.pickup = g.id;
        p.talk = null;
        if (e.sitting) this.setSitting(e, false);
        this.tryPickup(e, p);
        return;
      }
      case 'useItem':
        this.useItem(e, p, msg.uid);
        return;
      case 'talk': {
        const n = this.entities.get(msg.id);
        if (!n?.npc) return;
        p.target = null;
        p.pickup = null;
        p.pendingSkill = null;
        p.talk = n.id;
        if (e.sitting) this.setSitting(e, false);
        this.tryTalk(e, p);
        return;
      }
      case 'answer':
        this.answer(e, p, msg.npc, msg.option);
        return;
      case 'socket':
        this.socketCore(e, p, msg.core, msg.target);
        break;
      case 'sell':
        this.sell(e, p, msg.items);
        return;
      case 'buy':
        this.buy(e, p, msg.items);
        return;
      case 'craft':
        this.craft(e, p, msg.index);
        return;
    }
  }

  // ------------------------------------------------------------ Hauptschleife

  tick(): void {
    const now = this.now();
    for (const e of this.entities.values()) {
      if (e.walk) this.advanceWalk(e, now);
      if (e.player) this.playerTick(e, e.player, now);
      if (e.dummy) this.dummyTick(e, e.dummy, now);
      if (e.mon) this.monsterTick(e, e.mon, now);
    }
    for (let i = this.respawns.length - 1; i >= 0; i--) {
      if (now >= this.respawns[i].at) {
        this.spawnMonster(this.respawns[i].defId, undefined, false, false, undefined, this.respawns[i].cells);
        this.respawns.splice(i, 1);
      }
    }
    for (let i = this.later.length - 1; i >= 0; i--) {
      if (now >= this.later[i].at) {
        const [job] = this.later.splice(i, 1);
        job.fn();
      }
    }
    this.groundTick(now);
    this.zones = this.zones.filter((z) => z.until > now && z.left > 0);
    if (this.map.id === 'brandungslauf') this.surfTick(now);
    this.weg?.tick([...this.entities.values()].filter((e) => e.player && !e.dead));
    if (now - this.lastRegen >= REGEN_MS) {
      this.lastRegen = now;
      for (const e of this.entities.values()) if (e.player && !e.dead) this.regen(e, e.player);
    }
  }

  /** Morsche Bohlen: Wer stehen bleibt, sinkt ein und wird nach ein paar Sekunden ans Ufer gespült. */
  private plankTick(e: Entity, p: PlayerData, now: number): void {
    if (e.dead || e.walk || !sinkingPlank(e.x, e.y)) {
      p.sinkSince = undefined;
      p.sinkWarned = false;
      return;
    }
    p.sinkSince ??= now;
    const t = now - p.sinkSince;
    if (t >= SINK_MS * 0.3 && !p.sinkWarned) {
      p.sinkWarned = true;
      p.conn.send({ t: 'info', text: 'Die Bohlen geben nach! Lauf weiter!' });
    }
    if (t < SINK_MS) return;
    p.sinkSince = undefined;
    p.sinkWarned = false;
    const to = this.nearestShore(e.x, e.y);
    if (!to) return;
    this.broadcast({ t: 'effect', kind: 'splash', x: e.x + 0.5, y: e.y + 0.5, ms: 900 });
    this.washUp(e, p, to, 'Du gehst baden.');
    this.broadcast({ t: 'effect', kind: 'splash', x: e.x + 0.5, y: e.y + 0.5, ms: 700 });
    this.bruise(e, SINK_SHARE, 'untergang');
    p.conn.send({ t: 'info', text: 'Platsch! Das Moor spült dich ans nächste Ufer.' });
    this.sendSelf(e);
  }

  /** Die Figur landet plötzlich woanders: alles, was sie gerade tat, ist vorbei */
  private washUp(e: Entity, p: PlayerData, to: readonly [number, number], castText: string): void {
    if (p.cast) this.stopCast(e, p, castText);
    if (e.sitting) this.setSitting(e, false);
    p.target = p.pickup = p.talk = p.resume = null;
    p.pendingSkill = null;
    e.walk = null;
    [e.x, e.y] = to;
    this.broadcast({ t: 'stop', id: e.id, x: e.x, y: e.y, dir: e.dir });
  }

  /** Ein Missgeschick kostet Kraft, bringt aber niemanden um */
  private bruise(e: Entity, share: number, skill: string): void {
    const dmg = Math.min(e.hp - 1, Math.round(e.maxHp * share));
    if (dmg <= 0) return;
    e.hp -= dmg;
    this.broadcast({ t: 'hit', src: e.id, dst: e.id, damage: dmg, crit: false, miss: false, skill, hp: e.hp, maxHp: e.maxHp });
  }

  // ------------------------------------------------------------ Klapperschlucht: Böen und Seilkorb

  private canyonTick(e: Entity, p: PlayerData, now: number): void {
    if (p.ride) {
      if (now >= p.ride.until) this.leaveBasket(e, p, now);
      return;
    }
    if (p.boarding !== undefined) this.boardTick(e, p, p.boarding, now);
    if (e.dead || !onCanyonBridge(e.x, e.y)) {
      p.gustWarned = false;
      return;
    }
    // Wer steht, hält sich am Seil fest; wer in der Böe läuft, den nimmt sie mit
    const phase = gustPhase(canyonOf(e.x + 0.5), now);
    if (phase === 'calm') p.gustWarned = false;
    else if (!p.gustWarned) {
      p.gustWarned = true;
      p.conn.send({ t: 'info', text: 'Die Knochenspiele klappern! Bleib stehen und halt dich fest!' });
    }
    if (phase === 'blow' && e.walk) this.plunge(e, p, now, 'Die Böe reißt dich von der Brücke! Du landest unten in der Klamm.');
  }

  /** Sturz in die Schlucht: Man landet unten in der Klamm, angeschlagen, aber für ein paar Sekunden unbemerkt. */
  private plunge(e: Entity, p: PlayerData, now: number, text: string): void {
    const cx = Math.max(15, Math.min(55, e.x));
    let to: [number, number] | null = null, bd = Infinity;
    for (let y = 58; y <= 61; y++) for (let x = cx - 5; x <= cx + 5; x++) {
      const d = Math.hypot(x - cx, y - 60);
      if (d < bd && isWalkable(this.map, x, y)) [to, bd] = [[x, y], d];
    }
    if (!to) return;
    this.broadcast({ t: 'effect', kind: 'fall', x: e.x + 0.5, y: e.y + 0.5, ms: 800 });
    this.washUp(e, p, to, 'Du verlierst den Halt.');
    this.broadcast({ t: 'effect', kind: 'fall', x: e.x + 0.5, y: e.y + 0.5, ms: 900 });
    this.bruise(e, FALL_SHARE, 'absturz');
    for (const o of this.entities.values()) if (o.mon?.target === e.id) o.mon.target = null;
    p.protectedUntil = now + RESPAWN_PROTECT_MS;
    p.conn.send({ t: 'info', text });
    this.sendSelf(e);
  }

  /** Wartet an der Station; sobald ein Korb dasteht, steigt die Figur ein. */
  private boardTick(e: Entity, p: PlayerData, station: number, now: number): void {
    const [sx, sy] = BASKET_STEPS[station];
    if (e.dead || e.walk || cheb(e.x, e.y, sx, sy) > SHOP_RANGE + 4) {
      p.boarding = undefined;
      return;
    }
    const b = basketAtStation(station, now);
    if (!b) return;
    p.boarding = undefined;
    if (p.cast) this.stopCast(e, p);
    if (e.sitting) this.setSitting(e, false);
    p.target = p.pickup = p.talk = p.resume = p.dialog = null;
    p.pendingSkill = null;
    p.ride = { basket: b.basket, to: 1 - station, until: b.arrives };
    p.protectedUntil = b.arrives + 3000;
    for (const o of this.entities.values()) if (o.mon?.target === e.id) o.mon.target = null;
    this.broadcast({ t: 'ride', id: e.id, basket: b.basket });
    p.conn.send({ t: 'info', text: 'Gut festhalten! Der Korb schwebt gleich los.' });
  }

  private leaveBasket(e: Entity, p: PlayerData, now: number): void {
    const [x, y] = BASKET_STEPS[p.ride!.to];
    p.ride = undefined;
    [e.x, e.y] = [x, y];
    e.dir = e.headDir = 0;
    p.protectedUntil = now + 3000;
    this.broadcast({ t: 'ride', id: e.id, basket: null });
    this.broadcast({ t: 'stop', id: e.id, x, y, dir: 0 });
  }

  /** Festes Ufer am näheren Ende des Stegs (nicht etwa quer hinüber zu den Unken) */
  private nearestShore(x: number, y: number): [number, number] | null {
    const m = this.map;
    if (!this.shore) {
      this.shore = [];
      const seen = new Set<number>(), todo: [number, number][] = [[m.playerSpawn.x, m.playerSpawn.y]];
      while (todo.length) {
        const [cx, cy] = todo.pop()!, k = cy * m.width + cx;
        if (seen.has(k) || !isWalkable(m, cx, cy)) continue;
        seen.add(k);
        if (m.ground[k] !== Ground.Water && !m.exits.some((o) => cx >= o.x0 && cx <= o.x1 && cy >= o.y0 && cy <= o.y1)) this.shore.push([cx, cy]);
        todo.push([cx + 1, cy], [cx - 1, cy], [cx, cy + 1], [cx, cy - 1]);
      }
    }
    let best: [number, number] | null = null, bd = Infinity;
    const pier = MOOR_PIERS.find(({ r, sink }) => sink && x >= r[0] && x <= r[2] && y >= r[1] && y <= r[3])?.r ?? [x, y, x, y];
    const [ex, ey] = x - pier[0] < pier[2] - x ? [pier[0] - 1, pier[1]] : [pier[2] + 1, pier[1]];
    for (const c of this.shore) {
      const d = Math.hypot(c[0] - ex, c[1] - ey);
      if (d < bd) [best, bd] = [c, d];
    }
    return best;
  }
  private shore: [number, number][] | null = null;

  private playerTick(e: Entity, p: PlayerData, now: number): void {
    // Wirkungen von Kernen laufen ab: Schlagtempo zurück, ein laufender Weg geht normal schnell weiter
    if (p.frenzyUntil && p.frenzyUntil <= now) {
      p.frenzyUntil = 0;
      p.derived = this.deriveFor(e, p);
      this.sendSelf(e);
    }
    if (p.hasteUntil && p.hasteUntil <= now) {
      p.hasteUntil = 0;
      this.rewalk(e);
      this.sendSelf(e);
    }
    this.blessingTick(e, p, now);
    if (this.map.id === 'irrlichtmoor') this.plankTick(e, p, now);
    if (this.map.id === 'klapperschlucht') this.canyonTick(e, p, now);
    if (p.ride) return;
    // Bluten (Klettenballen): jede Sekunde ein wenig Schaden
    if (!e.dead && (p.bleedUntil ?? 0) > now && now >= (p.bleedNextAt ?? 0)) {
      p.bleedNextAt = now + 1000;
      const dmg = p.bleedPerSec ?? 0;
      e.hp = Math.max(0, e.hp - dmg);
      const kind = p.bleedKind ?? 'bluten';
      this.broadcast({ t: 'hit', src: e.id, dst: e.id, damage: dmg, crit: false, miss: false, skill: kind, hp: e.hp, maxHp: e.maxHp });
      this.broadcast({ t: 'effect', kind: kind === 'gift' ? 'poison' : kind === 'brand' ? 'burn' : 'bleed', x: e.x + 0.5, y: e.y + 0.5, ms: 900 });
      this.sendSelf(e);
      if (e.hp <= 0 && !this.reassembled(e, p, now)) {
        this.playerDie(e, p);
        return;
      }
    }
    if (p.cast) {
      if (now >= p.cast.until) this.finishCast(e, p, now);
      return;
    }
    if (p.pickup !== null) {
      this.tryPickup(e, p);
      return;
    }
    if (p.talk !== null) {
      this.tryTalk(e, p);
      return;
    }
    if (p.target === null) return;
    const t = this.entities.get(p.target);
    if (!t || t.dead) {
      p.target = null;
      p.pendingSkill = null;
      return;
    }
    // zerfallenes Klapperbein: abwarten, bis es wieder steht
    if (t.mon?.form.heap) {
      if (e.walk) this.stopWalk(e);
      return;
    }
    const range = p.pendingSkill ? SKILLS[p.pendingSkill].range : 1;
    if (cheb(e.x, e.y, t.x, t.y) <= range) {
      if (e.walk) this.stopWalk(e);
      const ready = p.pendingSkill && SKILLS[p.pendingSkill].kind === 'attack' ? Math.max(p.skillReadyAt, p.nextActionAt - p.derived.attackDelay / 2) : p.nextActionAt;
      if (now < ready) return;
      this.strike(e, p, t, now);
      return;
    }
    if (this.corePull(e, p, t, now)) return;
    // Hinlaufen (gelegentlich neu planen, falls sich das Ziel bewegt)
    const end = e.walk ? e.walk.path[e.walk.path.length - 1] : null;
    const stale = !end || cheb(end[0], end[1], t.x, t.y) > range;
    if (stale && now - p.lastRepathAt > 300) {
      p.lastRepathAt = now;
      const [ox, oy] = this.walkOrigin(e);
      const path = findPath(this.map, ox, oy, t.x, t.y);
      if (!path || (path.length === 0 && !e.walk)) {
        p.target = null;
        return;
      }
      // Nicht auf das Ziel treten, sondern davor stehen bleiben
      while (path.length && cheb(path[path.length - 1][0], path[path.length - 1][1], t.x, t.y) < 1) path.pop();
      this.startWalk(e, path, now);
    }
  }

  private strike(e: Entity, p: PlayerData, t: Entity, now: number): void {
    const spell = p.pendingSkill ? SKILLS[p.pendingSkill] : null;
    if (spell && (spell.kind === 'support' || spell.kind === 'magic')) {
      p.pendingSkill = null;
      p.target = null;
      this.beginCast(e, p, spell, t.id);
      return;
    }
    if (this.weightOf(p) >= this.carryLimit(p) * 0.9) {
      p.target = null;
      p.pendingSkill = null;
      p.conn.send({ t: 'info', text: 'Du bist zu schwer beladen, um zu kämpfen.' });
      return;
    }
    const skill = p.pendingSkill ? SKILLS[p.pendingSkill] : null;
    const lv = skill ? (p.skills[skill.id] ?? 1) : 0;
    if (skill && p.sp < this.spCost(p, skill)) {
      p.pendingSkill = null;
      p.conn.send({ t: 'info', text: 'Nicht genug SP.' });
      return;
    }
    e.dir = directionTo(e.x, e.y, t.x, t.y);
    e.headDir = e.dir;
    if (skill?.kind === 'provoke') {
      this.provoke(e, p, t, skill, lv, now);
      return;
    }
    const res = this.playerAttack(e, p, t, skill, lv, now);
    if (skill) {
      p.sp -= this.spCost(p, skill);
      p.pendingSkill = null;
      // der nächste normale Schlag bleibt im Takt, kommt aber frühestens nach einer halben Pause
      const half = p.derived.attackDelay / 2;
      p.skillReadyAt = now + Math.max(skill.afterDelay, half);
      p.nextActionAt = Math.max(p.nextActionAt, now + half);
      this.sendSelf(e);
    } else {
      p.nextActionAt = now + p.derived.attackDelay;
    }
    this.broadcast({ t: 'attack', id: e.id, target: t.id, dir: e.dir, skill: skill?.id, ms: p.nextActionAt - now });
    this.landHit(e, p, t, res, skill?.id, now);
  }

  /** Würfelt einen Schlag der Figur gegen ein Ziel (mit Fertigkeit: Faktor und Trefferbonus). */
  private playerAttack(e: Entity, p: PlayerData, t: Entity, skill: SkillDef | null, lv: number, now: number): AttackResult {
    const pv = t.mon?.provoked && t.mon.provoked.until > now ? t.mon.provoked : null;
    const defense = t.dummy ? { def: t.dummy.def, flee: t.dummy.flee } : t.mon ? { def: t.mon.def.def * (1 - (pv?.def ?? 0)), flee: t.mon.def.flee - ((t.mon.leaden?.until ?? 0) > now ? t.mon.leaden!.flee : 0) } : { def: 0, flee: 0 };
    // Flügelstaub in den Augen: schlechter treffen
    const blind = (p.blindUntil ?? 0) > now && !p.coreFx.clearSight;
    const hit = p.derived.hit - (blind ? (p.hitPenalty ?? 0) : 0) + atLevel(skill?.hitBonus, lv);
    // Sturzangriff (Kern): der erste Schlag auf einen unverletzten Gegner sitzt immer und trifft härter
    const opener = t.mon && t.hp >= t.maxHp ? p.coreFx.opener : 0;
    const attacker = { ...p.derived, hit }, mult = (skill ? atLevel(skill.multiplier, lv, 1) : 1) * (1 + opener);
    let res = physicalAttack(attacker, defense, this.rand, mult);
    for (let i = 0; opener && res.miss && i < 200; i++) res = physicalAttack(attacker, defense, this.rand, mult);
    this.temper(p, t, res);
    return res;
  }

  /** Was Zustand und Art des Gegners und die eigenen Kerne aus einem Treffer machen (Schlag oder Zauber) */
  private temper(p: PlayerData, t: Entity, res: AttackResult, magic = false): void {
    // Während einer Verwandlung geht jeder Schlag ins Leere; der Riesenkokon nimmt kaum Schaden
    // Unter der Erde trifft nichts; eingerollte Käfer nehmen kaum Schaden
    if (t.mon?.transform || t.mon?.form.burrow || t.mon?.form.out || t.mon?.form.heap) Object.assign(res, { damage: 0, miss: true, crit: false });
    else if (!res.miss && t.mon?.form.curl && t.mon.def.curl) res.damage = Math.max(1, Math.round(res.damage * t.mon.def.curl.damageTaken));
    // geduckte Geröllechse: Schläge prallen am Panzer ab, Zauber gehen glatt durch
    else if (!res.miss && !magic && t.mon?.form.duck && t.mon.def.duck) res.damage = Math.max(1, Math.round(res.damage * t.mon.def.duck.damageTaken));
    else if (!res.miss && t.mon?.def.damageTaken !== undefined) res.damage = Math.max(1, Math.round(res.damage * t.mon.def.damageTaken));
    // Kerne: mehr Schaden gegen eine Familie oder eine ganze Rasse
    const fam = t.mon ? FAMILY_OF[t.mon.def.id] : undefined, race = t.mon ? raceOf(t.mon.def.id) : undefined;
    const vs = (fam ? (p.coreFx.vsFamily[fam] ?? 0) : 0) + (race ? (p.coreFx.vsRace[race] ?? 0) : 0);
    if (vs && !res.miss && res.damage > 0) res.damage = Math.max(1, Math.round(res.damage * (1 + vs)));
  }

  /** Ein Schlag der Figur kommt an: Schaden, Zurückzucken, Gegenwehr, Treffer-Nachricht, Umfallen. */
  private landHit(e: Entity, p: PlayerData, t: Entity, res: AttackResult, skillId: string | undefined, now: number): void {
    if (!res.miss) t.hp = Math.max(0, t.hp - res.damage);
    // Kerne: ein Teil des Schadens kommt als HP zurück (nicht von Übungspuppen)
    if (!res.miss && t.mon && p.coreFx.lifesteal > 0 && e.hp < e.maxHp) {
      const back = Math.min(e.maxHp - e.hp, Math.floor(res.damage * p.coreFx.lifesteal));
      if (back > 0) {
        e.hp += back;
        this.broadcast({ t: 'heal', id: e.id, amount: back, hp: e.hp, maxHp: e.maxHp });
      }
    }
    // Kerne: Treffer vergiften oder verlangsamen mit einer Chance
    if (!res.miss && t.mon && t.hp > 0) {
      const ph = p.coreFx.poisonHit, sh = p.coreFx.slowHit;
      if (ph && this.rand() < ph.chance) t.mon.dot = { until: now + ph.ms, perSec: ph.perSec, nextAt: now + 1000, by: e.id };
      const bh = p.coreFx.burnHit;
      if (bh && this.rand() < bh.chance) t.mon.dot = { until: now + bh.ms, perSec: bh.perSec, nextAt: now + 1000, by: e.id, burn: true };
      if (sh && this.rand() < sh.chance) {
        t.mon.slowed = { until: now + sh.ms, factor: sh.factor };
        this.broadcast({ t: 'effect', kind: 'silk', x: t.x + 0.5, y: t.y + 0.5, ms: 800 });
      }
    }
    const fear = p.coreFx.fear;
    if (!res.miss && t.mon && fear && this.rand() < fear.chance) this.coreFear(e, fear, now);
    // Gestaltwechsel bei einem HP-Anteil (die erste Gestalt eines Bosses fällt nicht um)
    const ph = t.mon?.def.phase;
    if (t.mon && ph?.atShare !== undefined && !t.mon.transform && t.hp <= t.maxHp * ph.atShare) {
      t.hp = Math.max(1, t.hp);
      this.startTransform(t, t.mon, ph.into, ph.kind, ph.ms, now);
    }
    // Klapperbein: fällt auseinander und setzt sich vielleicht noch einmal zusammen
    if (t.mon && t.hp <= 0 && !res.miss) this.fallApart(t, t.mon, now);
    if (t.dummy) t.dummy.lastHitAt = now;
    if (!res.miss && res.damage > 0) this.flinch(t, now);
    if (t.mon && !res.miss) this.monsterHurt(t, t.mon, e, res.damage, now);
    // Sporling: Sporenwolke – wer in der Nähe steht, trifft kurz schlechter
    const sp = t.mon?.def.spores;
    if (sp && !res.miss) {
      this.broadcast({ t: 'effect', kind: 'spores', x: t.x + 0.5, y: t.y + 0.5, ms: 1600 });
      for (const o of this.entities.values()) {
        if (!o.player || o.dead || cheb(o.x, o.y, t.x, t.y) > sp.radius + 1) continue;
        if (o.player.coreFx.clearSight) continue;
        if ((o.player.blindUntil ?? 0) <= now) o.player.conn.send({ t: 'info', text: 'Sporen in den Augen – du triffst kurz schlechter.' });
        o.player.blindUntil = now + sp.ms;
        o.player.hitPenalty = sp.hitPenalty;
      }
    }
    else if (t.mon) this.monsterProvoked(t, t.mon, e);
    this.broadcast({
      t: 'hit',
      src: e.id,
      dst: t.id,
      damage: res.damage,
      crit: res.crit,
      miss: res.miss,
      skill: skillId,
      hp: t.hp,
      maxHp: t.maxHp,
    });
    this.coreCleave(e, p, t, res, skillId, now);
    if (t.hp <= 0) {
      t.dead = true;
      if (t.dummy) t.dummy.reviveAt = now + DUMMY_REVIVE_MS;
      this.broadcast({ t: 'dead', id: t.id });
      p.target = null;
      // Übungspuppen geben fürs Erste etwas Erfahrung, bis es Monster gibt
      if (t.mon) {
        this.monsterDie(t, t.mon, now);
        // Blutrausch: ab dem Sieg schneller zuschlagen, jeder weitere verlängert
        const fr = p.coreFx.frenzy;
        if (fr) {
          p.frenzyUntil = Math.min(now + FRENZY_MAX_MS, Math.max(now, p.frenzyUntil ?? 0) + fr.ms);
          p.derived = this.deriveFor(e, p);
          this.sendSelf(e);
        }
      }
      if (t.dummy) {
        this.gainExp(e, DUMMY_EXP.base, DUMMY_EXP.job);
        // Beute nach der Droptabelle der Puppe, jeder Fund fliegt in eine eigene Richtung
        for (const d of rollDrops(DROP_TABLES.uebungspuppe, this.rand)) this.tossItem(d.itemId, d.count, t.x + 0.5, t.y + 0.5);
      }
    }
  }

  /** SP-Kosten einer Fertigkeit auf der gelernten Stufe */
  private spCost(p: PlayerData, skill: SkillDef): number {
    return atLevel(skill.sp, p.skills[skill.id] ?? 1);
  }

  /** Steht die Figur gerade unter Standhaft? */
  private enduring(p: PlayerData, now: number): boolean {
    return !!p.endure && p.endure.until > now && p.endure.hits > 0;
  }

  /** Almas Weg: Regeln in server/src/almasweg.ts, hier der Anschluss ans Spiel */
  private startWeg(map: (typeof WEG_MAPS)[number]): void {
    const patients: number[] = [];
    if (map === 'krankenlager') for (const s of PATIENTS) {
      const t = TALKERS[s.shop];
      const n = this.add({ kind: 'npc', name: t.name, x: s.x, y: s.y, dir: s.dir, hp: 1, maxHp: 1, look: t.look, npc: { shop: s.shop } });
      n.sitting = true;
      patients.push(n.id);
    }
    const send = (id: number, m: ServerMessage): void => this.entities.get(id)?.player?.conn.send(m);
    this.weg = new AlmasWeg(map, {
      now: this.now,
      rand: this.rand,
      send: (id, state, all) => (all ? this.broadcast({ t: 'trial', id, state }) : send(id, { t: 'trial', id, state })),
      info: (id, text) => send(id, { t: 'info', text }),
      say: (npc, text, to) => send(to, { t: 'say', id: npc, text }),
      glow: (x, y) => this.broadcast({ t: 'effect', kind: 'glow', x: x + 0.5, y: y + 0.5, ms: 1200 }),
      patients: () => patients,
      passed: (id) => {
        const p = this.entities.get(id)?.player, part = WEG_MAPS.indexOf(map) + 1;
        if (p && p.job === 'Novice' && p.quests[QUEST_HEILER] === part) p.quests[QUEST_HEILER] = part + 1;
      },
    });
  }

  /** Verlangsamen prallt ab: unter Standhaft oder mit Schlammstiefeln */
  private unslowable(p: PlayerData, now: number): boolean {
    return p.slowImmune || this.enduring(p, now);
  }

  /** Fähigkeit auf sich selbst oder rund um sich: Erste Hilfe, Standhaft, Flammenstoß. */
  private selfSkill(e: Entity, p: PlayerData, id: string): void {
    const skill = SKILLS[id];
    const lv = p.skills[id] ?? 1;
    const now = this.now();
    if (now < p.nextActionAt) return;
    const cd = p.cooldowns[id] ?? 0;
    if (now < cd) {
      p.conn.send({ t: 'info', text: `${skill.name} ist erst in ${Math.ceil((cd - now) / 1000)} s wieder bereit.` });
      return;
    }
    const cost = this.spCost(p, skill);
    if (p.sp < cost) {
      p.conn.send({ t: 'info', text: 'Nicht genug SP.' });
      return;
    }
    if (skill.heal && e.hp >= e.maxHp) {
      p.conn.send({ t: 'info', text: 'Du bist unverletzt.' });
      return;
    }
    if (this.weightOf(p) >= this.carryLimit(p) * 0.9 && skill.kind === 'area') {
      p.conn.send({ t: 'info', text: 'Du bist zu schwer beladen, um zu kämpfen.' });
      return;
    }
    if (e.sitting) this.setSitting(e, false);
    p.sp -= cost;
    p.nextActionAt = now + skill.afterDelay;
    if (skill.cooldown) p.cooldowns[id] = now + skill.cooldown;
    if (skill.heal) {
      const amount = Math.min(e.maxHp - e.hp, skill.heal.flat + Math.floor(e.maxHp * skill.heal.ofMax));
      e.hp += amount;
      this.broadcast({ t: 'heal', id: e.id, amount, hp: e.hp, maxHp: e.maxHp, skill: skill.id });
    }
    if (id === 'standhaft') {
      p.endure = { until: now + atLevel(skill.duration, lv), hits: ENDURE_HITS };
      // was schon bremst oder festhält, fällt ab
      p.slowUntil = 0;
      p.rootUntil = 0;
      this.broadcast({ t: 'effect', kind: 'endure', x: e.x + 0.5, y: e.y + 0.5, ms: 900 });
      p.conn.send({ t: 'info', text: `${skill.icon} Standhaft!` });
    }
    if (skill.kind === 'area') this.areaSkill(e, p, skill, lv, now);
    this.sendSelf(e);
  }

  /** Flammenstoß: trifft alles rund um die Figur und stößt es zurück. */
  private areaSkill(e: Entity, p: PlayerData, skill: SkillDef, lv: number, now: number): void {
    p.protectedUntil = 0;
    p.target = null;
    p.pendingSkill = null;
    if (e.walk) this.stopWalk(e);
    const targets = [...this.entities.values()].filter((t) => (t.mon || t.dummy) && !t.mon?.ally && !t.dead && t.id !== e.id && cheb(t.x, t.y, e.x, e.y) <= skill.range);
    this.broadcast({ t: 'attack', id: e.id, target: targets[0]?.id ?? e.id, dir: e.dir, skill: skill.id, ms: skill.afterDelay });
    this.broadcast({ t: 'effect', kind: 'flame', x: e.x + 0.5, y: e.y + 0.5, ms: 700 });
    for (const t of targets) {
      const res = this.playerAttack(e, p, t, skill, lv, now);
      this.landHit(e, p, t, res, skill.id, now);
      if (!res.miss && !t.dead && skill.knockback) this.knockback(t, e.x, e.y, skill.knockback);
    }
  }

  // ------------------------------------------------------------ Zauber der Heiler

  /** Heilung oder Segen für sich oder eine andere Figur: hinlaufen, bis sie in Reichweite ist. */
  private supportSkill(e: Entity, p: PlayerData, skill: SkillDef, target: number): void {
    const t = this.entities.get(target);
    const undead = !!t?.mon && !t.mon.ally && raceOf(t.mon.def.id) === 'untote';
    if (t && t.kind !== 'player' && !(undead && skill.id === 'heilen')) {
      p.conn.send({ t: 'info', text: `${skill.name} wirkt nur auf dich oder andere Figuren.` });
      return;
    }
    if (!t || t.dead) return;
    if (p.sp < this.spCost(p, skill)) {
      p.conn.send({ t: 'info', text: 'Nicht genug SP.' });
      return;
    }
    // wer gerade kämpft, macht danach weiter
    const foe = p.target !== null ? this.entities.get(p.target) : undefined;
    if (foe?.mon || foe?.dummy) p.resume = foe.id;
    p.target = t.id;
    p.pendingSkill = skill.id;
    p.pickup = null;
    p.talk = null;
  }

  /** Zauber beginnen (ohne Zauberzeit wirkt er sofort) */
  private beginCast(e: Entity, p: PlayerData, skill: SkillDef, target: number): void {
    const now = this.now();
    if (now < p.nextActionAt || p.cast) return;
    if (p.sp < this.spCost(p, skill)) {
      p.conn.send({ t: 'info', text: 'Nicht genug SP.' });
      return;
    }
    if (skill.kind === 'menu' && TRIAL_BACK[this.map.id]) {
      p.conn.send({ t: 'info', text: 'Während der Prüfung musst du auf deinen Füßen bleiben.' });
      return;
    }
    if (e.sitting) this.setSitting(e, false);
    if (e.walk) this.stopWalk(e);
    if (skill.kind !== 'support') p.target = null;
    p.pickup = null;
    p.talk = null;
    p.dialog = null;
    const t = this.entities.get(target);
    if (t && t.id !== e.id) {
      e.dir = directionTo(e.x, e.y, t.x, t.y);
      e.headDir = e.dir;
      this.broadcast({ t: 'face', id: e.id, dir: e.dir, head: e.headDir });
    }
    const ms = castMs(skill.cast ?? 0, p.stats.dex + (this.gearBonus(p).bonus.dex ?? 0), jobPerks(p.job, p.jobLevel).cast + this.castFaster(p));
    p.cast = { skill: skill.id, lv: p.skills[skill.id] ?? 1, target, until: now + ms };
    if (ms > 0) this.broadcast({ t: 'cast', id: e.id, skill: skill.id, ms });
    else this.finishCast(e, p, now);
  }

  /** Zauber abbrechen (losgelaufen, getroffen, umgefallen) */
  private stopCast(e: Entity, p: PlayerData, why?: string): void {
    if (!p.cast) return;
    p.cast = null;
    p.resume = null;
    this.broadcast({ t: 'castEnd', id: e.id });
    if (why) p.conn.send({ t: 'info', text: why });
  }

  private finishCast(e: Entity, p: PlayerData, now: number): void {
    const { skill: id, lv, target } = p.cast!;
    const skill = SKILLS[id], cost = this.spCost(p, skill), t = this.entities.get(target);
    p.cast = null;
    // Gegner, der sich verabschiedet hat oder weit weg ist: der Zauber verpufft ohne Kosten
    if (!t || t.dead || cheb(e.x, e.y, t.x, t.y) > skill.range + 4) {
      this.broadcast({ t: 'castEnd', id: e.id });
      p.resume = null;
      return;
    }
    const again = p.resume !== null ? this.entities.get(p.resume) : undefined;
    p.resume = null;
    if (again && !again.dead) p.target = again.id;
    if (skill.kind === 'menu') {
      if (skill.cast) this.broadcast({ t: 'castEnd', id: e.id });
      this.skillMenu(e, p, skill, lv);
      return;
    }
    if ((id === 'beschwingen' && e.hp <= 15) || p.sp < cost) {
      p.conn.send({ t: 'info', text: p.sp < cost ? 'Nicht genug SP.' : 'Dafür fehlt dir die Kraft (mehr als 15 HP).' });
      this.broadcast({ t: 'castEnd', id: e.id });
      return;
    }
    p.sp -= cost;
    p.nextActionAt = now + skill.afterDelay;
    this.spell(e, p, t, skill, lv, now);
    this.broadcast({ t: 'castEnd', id: e.id });
    this.sendSelf(e);
  }

  /** Was die Zauber tun, wenn sie gelingen */
  private spell(e: Entity, p: PlayerData, t: Entity, skill: SkillDef, lv: number, now: number): void {
    const fx = (kind: 'segen' | 'beschwingen' | 'bleibeine' | 'gebet' | 'laeutern' | 'strahl' | 'schein' | 'stilleluft', o: Entity, ms: number): void => this.broadcast({ t: 'effect', kind, x: o.x + 0.5, y: o.y + 0.5, ms, id: o.id });
    const bless = (o: Entity): void => this.bless(o, skill, lv, now, e);
    switch (skill.id) {
      case 'heilen': {
        const int = p.stats.int + (this.gearBonus(p).bonus.int ?? 0);
        if (t.mon) {
          // Untote vertragen kein Laternenlicht: die Heilung brennt
          const res: AttackResult = { damage: Math.max(1, Math.round(healAmount(p.baseLevel, int, lv, jobPerks(p.job, p.jobLevel).heal) * HEAL_HURTS)), crit: false, miss: false };
          p.protectedUntil = 0;
          this.temper(p, t, res, true);
          const goal = p.target;
          fx('strahl', t, 700);
          this.landHit(e, p, t, res, skill.id, now);
          if (goal !== t.id) p.target = goal;
          return;
        }
        // Überheilen: wirkt auch bei vollen HP, angezeigt wird immer die ganze Heilkraft
        const amount = healAmount(p.baseLevel, int, lv, jobPerks(p.job, p.jobLevel).heal);
        t.hp = Math.min(t.maxHp, t.hp + amount);
        this.broadcast({ t: 'heal', id: t.id, amount, hp: t.hp, maxHp: t.maxHp, skill: skill.id });
        if (t.id !== e.id) {
          t.player?.conn.send({ t: 'info', text: `${e.name} heilt dich um ${amount} HP.` });
          this.sendSelf(t);
        }
        return;
      }
      case 'segen':
        bless(t);
        fx('segen', t, 1400);
        return;
      case 'beschwingen':
        e.hp -= 15;
        this.broadcast({ t: 'heal', id: e.id, amount: 0, hp: e.hp, maxHp: e.maxHp });
        bless(t);
        fx('beschwingen', t, 1200);
        return;
      case 'gebet': {
        const mates = this.partyMates?.(e.id) ?? [];
        for (const id of new Set([e.id, ...mates])) {
          const o = this.entities.get(id);
          if (!o?.player || o.dead || cheb(o.x, o.y, e.x, e.y) > skill.range) continue;
          bless(o);
          fx('gebet', o, 1600);
        }
        return;
      }
      case 'laternenschein':
        bless(e);
        fx('schein', e, atLevel(skill.duration, lv));
        return;
      case 'laeutern': {
        const o = t.player!;
        o.bleedUntil = o.blindUntil = o.rootUntil = 0;
        if ((o.slowUntil ?? 0) > now) {
          o.slowUntil = 0;
          this.rewalk(t);
        }
        fx('laeutern', t, 1200);
        if (t.id !== e.id) o.conn.send({ t: 'info', text: `${e.name} läutert dich.` });
        return;
      }
      case 'stilleluft':
        this.zones.push({ kind: 'stilleluft', x: t.x, y: t.y, until: now + STILL_AIR_MS, left: 1 });
        this.broadcast({ t: 'effect', kind: 'stilleluft', x: t.x + 0.5, y: t.y + 0.5, ms: STILL_AIR_MS });
        return;
      case 'lichtstrahl': {
        p.protectedUntil = 0;
        this.broadcast({ t: 'attack', id: e.id, target: t.id, dir: e.dir, skill: skill.id, ms: 500 });
        fx('strahl', t, 700);
        this.magicHit(e, p, t, skill, lv, now);
        return;
      }
      case 'bleibeine': {
        p.protectedUntil = 0;
        const m = t.mon;
        if (!m || m.def.boss || m.def.behaviour === 'stationary' || this.rand() * 100 >= atLevel(skill.chance, lv)) {
          p.conn.send({ t: 'info', text: m?.def.boss ? `${t.name} schüttelt es einfach ab.` : m ? 'Der Zauber greift nicht.' : 'Die Puppe hat keine Beine.' });
        } else {
          const until = now + atLevel(skill.duration, lv);
          m.slowed = { until, factor: LEAD_WALK };
          m.leaden = { until, flee: hasteAgi(lv) };
          fx('bleibeine', t, 1200);
          this.rewalk(t);
        }
        // wer verzaubert wird, wehrt sich
        if (m) this.monsterProvoked(t, m, e);
      }
    }
  }

  /** Zauberschaden: trifft immer, die Rüstung zählt nicht */
  private magicHit(e: Entity, p: PlayerData, t: Entity, skill: SkillDef, lv: number, now: number): void {
    const { matkMin, matk } = p.derived;
    const res: AttackResult = { damage: Math.max(1, Math.round((matkMin + this.rand() * (matk - matkMin)) * atLevel(skill.multiplier, lv, 1))), crit: false, miss: false };
    this.temper(p, t, res, true);
    const goal = p.target;
    this.landHit(e, p, t, res, skill.id, now);
    if (goal !== t.id) p.target = goal;
  }

  /** Eine Wirkung auf Zeit auflegen; die stärkere bleibt */
  private bless(o: Entity, skill: SkillDef, lv: number, now: number, from: Entity): void {
    const p = o.player!, old = p.blessings[skill.id];
    if (old && old.until > now && old.lv > lv) return;
    p.blessings[skill.id] = { lv, until: now + atLevel(skill.duration, lv) };
    this.applyGear(o, false);
    if (skill.id === 'beschwingen') this.rewalk(o);
    if (from.id !== o.id) p.conn.send({ t: 'info', text: `${from.name}: ${skill.name} auf dich!` });
    this.sendSelf(o);
  }

  private blessed(p: PlayerData, id: string): number {
    const b = p.blessings[id];
    return b && b.until > this.now() ? b.lv : 0;
  }

  /** Abgelaufene Wirkungen fallen ab; der Laternenschein sucht die Umgebung ab */
  private blessingTick(e: Entity, p: PlayerData, now: number): void {
    const over = Object.keys(p.blessings).filter((id) => p.blessings[id].until <= now);
    if (over.length) {
      for (const id of over) delete p.blessings[id];
      this.applyGear(e, false);
      if (over.includes('beschwingen')) this.rewalk(e);
      const named = over.filter((id) => id !== 'laternenschein').map((id) => SKILLS[id].name);
      if (named.length) p.conn.send({ t: 'info', text: `${named.join(' und ')} lässt nach.` });
      this.sendSelf(e);
    }
    if (e.dead || !p.blessings.laternenschein || now < (p.gleamAt ?? 0)) return;
    p.gleamAt = now + 400;
    for (const t of [...this.entities.values()]) {
      const m = t.mon;
      if (!m || t.dead || m.ally || cheb(t.x, t.y, e.x, e.y) > GLEAM_RADIUS || !(m.form.hidden || m.form.burrow === 'under')) continue;
      if (m.form.hidden) this.reveal(t, m, now);
      else {
        // der Erdhügel bricht auf
        t.walk = null;
        const { burrow: _b, at: _a, ms: _m, ...rest } = m.form;
        m.burrowFlee = null;
        this.setForm(t, m, rest);
        this.broadcast({ t: 'stop', id: t.id, x: t.x, y: t.y, dir: t.dir });
      }
      this.broadcast({ t: 'effect', kind: 'strahl', x: t.x + 0.5, y: t.y + 0.5, ms: 500 });
      this.magicHit(e, p, t, SKILLS.laternenschein, 1, now);
    }
  }

  /** Heimweg und Lichttor fragen, wohin */
  private skillMenu(e: Entity, p: PlayerData, skill: SkillDef, lv: number): void {
    const options = skill.id === 'lichttor'
      ? GATE_TARGETS.slice(0, lv).filter((g) => g.map !== this.map.id).map((g) => ({ id: `tor:${g.map}`, label: g.name }))
      : [{ id: 'sprung', label: 'Irgendwohin auf dieser Karte' }, ...(lv >= 2 ? [{ id: 'heim', label: 'Heim zur Laternenkirche in Perseia' }] : [])];
    options.push({ id: 'bye', label: 'Doch nicht.' });
    p.dialog = { npc: e.id, options: options.map((o) => o.id) };
    p.conn.send({ t: 'dialog', npc: e.id, name: skill.name, role: 'Fertigkeit', text: skill.id === 'lichttor' ? 'Wohin soll das Tor führen?' : 'Schließ die Augen und denk an …', options });
  }

  private skillChoice(e: Entity, p: PlayerData, option: string): void {
    p.dialog = null;
    const skill = option.startsWith('tor:') ? SKILLS.lichttor : SKILLS.heimweg, now = this.now();
    const lv = p.skills[skill.id] ?? 0, cost = this.spCost(p, skill);
    if (option === 'bye' || !lv || p.cast) return;
    if (p.sp < cost) {
      p.conn.send({ t: 'info', text: 'Nicht genug SP.' });
      return;
    }
    if (skill.id === 'lichttor') {
      // zwei Felder vor der Figur, sonst irgendwo daneben
      const [dx, dy] = [[0, 1], [-1, 1], [-1, 0], [-1, -1], [0, -1], [1, -1], [1, 0], [1, 1]][e.dir];
      const spots: [number, number][] = [[e.x + 2 * dx, e.y + 2 * dy]];
      for (let y = -2; y <= 2; y++) for (let x = -2; x <= 2; x++) if (Math.max(Math.abs(x), Math.abs(y)) === 2) spots.push([e.x + x, e.y + y]);
      const at = spots.find(([x, y]) => isWalkable(this.map, x, y) && (findPath(this.map, e.x, e.y, x, y)?.length ?? 99) <= 5);
      if (!at) {
        p.conn.send({ t: 'info', text: 'Hier ist kein Platz für ein Tor.' });
        return;
      }
      const ms = atLevel(skill.duration, lv);
      this.zones.push({ kind: 'lichttor', x: at[0], y: at[1], until: now + ms, to: option.slice(4), left: GATE_USES });
      this.broadcast({ t: 'effect', kind: 'lichttor', x: at[0] + 0.5, y: at[1] + 0.5, ms });
    } else {
      this.broadcast({ t: 'effect', kind: 'sprung', x: e.x + 0.5, y: e.y + 0.5, ms: 800 });
      if (option === 'heim') this.warp(e, 'laternenkirche', -1, -1, 4);
      else {
        const s = this.map.playerSpawn;
        for (let k = 0; k < 40; k++) {
          const x = Math.floor(this.rand() * this.map.width), y = Math.floor(this.rand() * this.map.height);
          if (!isWalkable(this.map, x, y) || this.map.exits.some((q) => x >= q.x0 && x <= q.x1 && y >= q.y0 && y <= q.y1) || !findPath(this.map, s.x, s.y, x, y, 100_000)) continue;
          e.walk = null;
          p.target = null;
          e.x = x;
          e.y = y;
          this.broadcast({ t: 'stop', id: e.id, x, y, dir: e.dir });
          this.broadcast({ t: 'effect', kind: 'sprung', x: x + 0.5, y: y + 0.5, ms: 800 });
          break;
        }
      }
    }
    p.sp -= cost;
    p.nextActionAt = now + skill.afterDelay;
    this.sendSelf(e);
  }

  /** Steht die Figur in stiller Luft? Dann kommt kein Geschoss an. */
  private sheltered(t: Entity): boolean {
    return this.zones.some((z) => z.kind === 'stilleluft' && z.until > this.now() && cheb(z.x, z.y, t.x, t.y) <= STILL_AIR_RADIUS);
  }

  /** Stößt ein Ziel von (fx, fy) weg, Feld für Feld, solange frei. Bosse und Festsitzende bleiben stehen. */
  private knockback(t: Entity, fx: number, fy: number, cells: number): void {
    if (t.mon?.def.boss || t.mon?.def.behaviour === 'stationary' || t.dummy) return;
    if (t.player && (t.player.ride || this.enduring(t.player, this.now()))) return;
    this.drift(t, fx, fy, cells);
  }

  /** Schiebt eine Figur Feld für Feld von (fx, fy) weg, solange frei ist */
  private drift(t: Entity, fx: number, fy: number, cells: number): void {
    let dx = Math.sign(t.x - fx), dy = Math.sign(t.y - fy);
    if (dx === 0 && dy === 0) [dx, dy] = [0, 1];
    let x = t.x, y = t.y;
    for (let i = 0; i < cells && isWalkable(this.map, x + dx, y + dy); i++) {
      x += dx;
      y += dy;
    }
    if (x === t.x && y === t.y) return;
    t.walk = null;
    t.x = x;
    t.y = y;
    this.broadcast({ t: 'stop', id: t.id, x, y, dir: t.dir });
  }

  /** Herausfordern: Der Gegner nimmt die Figur ins Visier, schlägt härter zu und deckt sich schlechter. */
  private provoke(e: Entity, p: PlayerData, t: Entity, skill: SkillDef, lv: number, now: number): void {
    p.sp -= this.spCost(p, skill);
    p.pendingSkill = null;
    p.target = null;
    p.nextActionAt = now + skill.afterDelay;
    this.broadcast({ t: 'attack', id: e.id, target: t.id, dir: e.dir, skill: skill.id, ms: skill.afterDelay });
    const m = t.mon;
    if (!m || this.rand() * 100 >= atLevel(skill.chance, lv)) {
      p.conn.send({ t: 'info', text: t.mon ? `${t.name} lässt sich nicht reizen.` : 'Die Puppe bleibt ungerührt.' });
      this.sendSelf(e);
      return;
    }
    m.provoked = { by: e.id, until: now + atLevel(skill.duration, lv), atk: provokeAtk(lv), def: provokeDef(lv) };
    if (m.def.behaviour !== 'stationary') {
      if (m.form.hidden) this.reveal(t, m, now);
      m.target = e.id;
    }
    this.broadcast({ t: 'effect', kind: 'provoke', x: t.x + 0.5, y: t.y + 0.5, ms: 1200 });
    this.sendSelf(e);
  }

  /**
   * Figur auf eine andere Karte bringen (Aufzug, Seilbahn, Prüfung). Ankunft an (x, y); liegt die
   * Zelle nicht frei (oder ist sie -1), an der Startzelle der Zielkarte.
   */
  warp(e: Entity, to: string, x: number, y: number, dir: number): void {
    if (this.transfers.some((t) => t.id === e.id)) return;
    if (e.walk) this.stopWalk(e);
    this.transfers.push({ id: e.id, exit: { x0: e.x, y0: e.y, x1: e.x, y1: e.y, to, tx: x, ty: y, dir } });
  }

  /** Entwickler-Optionen: Klasse und Stufen direkt setzen; Punkte wachsen oder schrumpfen mit. */
  private devSet(e: Entity, p: PlayerData, msg: Extract<ClientMessage, { t: 'dev' }>): void {
    const int = (v: unknown, lo: number, hi: number): number | null => (Number.isInteger(v) ? Math.max(lo, Math.min(hi, v as number)) : null);
    if (isJob(msg.job) && msg.job !== p.job) {
      // Neue Klasse beginnt bei Job-Level 1; was sie nicht tragen darf, kommt in die Taschen
      p.skillPoints = Math.max(0, p.skillPoints - (p.jobLevel - 1));
      // Fertigkeiten der alten Klasse gehen zurück in Punkte (Novice-Fertigkeiten bleiben)
      for (const [id, lv] of Object.entries(p.skills)) {
        if (SKILLS[id] && !skillForJob(SKILLS[id], msg.job)) {
          p.skillPoints += lv;
          delete p.skills[id];
        }
      }
      p.job = msg.job;
      p.jobLevel = 1;
      p.jobExp = 0;
      for (const slot of EQUIP_SLOTS) {
        const it = p.equipment[slot];
        if (it && !canWear(ITEMS[it.itemId], p.job)) this.toBag(p, slot);
      }
    }
    const jl = int(msg.jobLevel, 1, MAX_JOB_LEVEL[p.job] ?? 50);
    if (jl !== null && jl !== p.jobLevel) {
      p.skillPoints = Math.max(0, p.skillPoints + jl - p.jobLevel);
      p.jobLevel = jl;
      p.jobExp = 0;
    }
    const bl = int(msg.baseLevel, 1, MAX_BASE_LEVEL);
    if (bl !== null && bl !== p.baseLevel) {
      let diff = 0;
      for (let l = Math.min(bl, p.baseLevel) + 1; l <= Math.max(bl, p.baseLevel); l++) diff += statPointsForLevel(l);
      p.statPoints = Math.max(0, p.statPoints + (bl > p.baseLevel ? diff : -diff));
      p.baseLevel = bl;
      p.baseExp = 0;
    }
    if (msg.points) {
      p.statPoints += 100;
      p.skillPoints += 10;
    }
    // Auf eine andere Karte springen (Ankunft an der Startzelle oder an x, y)
    if (typeof msg.map === 'string' && MAP_IDS.includes(msg.map)) {
      const x = Number.isInteger(msg.x) ? (msg.x as number) : -1, y = Number.isInteger(msg.y) ? (msg.y as number) : -1;
      this.warp(e, msg.map, x, y, 0);
    }
    this.applyGear(e, false);
    e.hp = e.maxHp;
    p.sp = p.derived.maxSp;
    this.broadcast({ t: 'look', id: e.id, look: { ...e.look! } });
    this.broadcast({ t: 'heal', id: e.id, amount: 0, hp: e.hp, maxHp: e.maxHp });
    this.sendSelf(e);
  }

  /** Erfahrung gutschreiben, Stufenaufstiege auslösen. */
  gainExp(e: Entity, base: number, job: number): void {
    const p = e.player;
    if (!p) return;
    p.conn.send({ t: 'exp', base, job });
    let baseUp = false;
    p.baseExp += base;
    for (let need = baseExpToNext(p.baseLevel); need > 0 && p.baseExp >= need; need = baseExpToNext(p.baseLevel)) {
      p.baseExp -= need;
      p.baseLevel++;
      p.statPoints += statPointsForLevel(p.baseLevel);
      baseUp = true;
      this.broadcast({ t: 'levelup', id: e.id, kind: 'base', level: p.baseLevel });
    }
    if (p.baseLevel >= MAX_BASE_LEVEL) p.baseExp = 0;
    p.jobExp += job;
    const jobBefore = p.jobLevel;
    for (let need = jobExpToNext(p.job, p.jobLevel); need > 0 && p.jobExp >= need; need = jobExpToNext(p.job, p.jobLevel)) {
      p.jobExp -= need;
      p.jobLevel++;
      p.skillPoints++;
      this.broadcast({ t: 'levelup', id: e.id, kind: 'job', level: p.jobLevel });
    }
    if (jobExpToNext(p.job, p.jobLevel) === 0) p.jobExp = 0;
    if (!baseUp && p.jobLevel !== jobBefore) {
      // Neues Job-Level: Job-Boni können dazukommen
      p.derived = this.deriveFor(e, p);
      e.maxHp = p.derived.maxHp;
      e.hp = Math.min(e.hp, e.maxHp);
      this.broadcast({ t: 'heal', id: e.id, amount: 0, hp: e.hp, maxHp: e.maxHp });
    }
    if (baseUp) {
      // Neues Level: Werte neu berechnen und vollständig erholen
      p.derived = this.deriveFor(e, p);
      e.maxHp = p.derived.maxHp;
      e.hp = e.maxHp;
      p.sp = p.derived.maxSp;
      this.broadcast({ t: 'heal', id: e.id, amount: 0, hp: e.hp, maxHp: e.maxHp });
    }
    this.sendSelf(e);
  }

  private dummyTick(e: Entity, d: DummyData, now: number): void {
    if (e.dead && now >= d.reviveAt) {
      e.dead = false;
      e.hp = e.maxHp;
      this.broadcast({ t: 'revive', id: e.id, hp: e.hp, maxHp: e.maxHp });
    } else if (!e.dead && e.hp < e.maxHp && now - d.lastHitAt > DUMMY_RESET_MS) {
      e.hp = e.maxHp;
      this.broadcast({ t: 'revive', id: e.id, hp: e.hp, maxHp: e.maxHp });
    }
  }

  private regen(e: Entity, p: PlayerData): void {
    if (this.weightOf(p) >= this.carryLimit(p) * 0.5) return; // schwer beladen: keine natürliche Erholung
    const factor = e.sitting ? 2 : 1;
    // Zähe Erholung: im Stehen (nicht im Laufen) zusätzlich, wie im Vorbild je 10 s, hier auf 4 s umgerechnet
    const zl = p.skills.zaeheerholung ?? 0;
    const extra = zl && !e.walk ? Math.round(((5 * zl + (e.maxHp * zl) / 500) * REGEN_MS) / 10_000) : 0;
    const hp = Math.min(e.maxHp, e.hp + p.derived.hpRegen * factor + extra);
    const sp = Math.min(p.derived.maxSp, p.sp + Math.round(p.derived.spRegen * factor * (1 + p.coreFx.spRegen)));
    if (hp !== e.hp || sp !== p.sp) {
      e.hp = hp;
      p.sp = sp;
      this.sendSelf(e);
    }
  }

  // ------------------------------------------------------------ Gegner

  /** Zellen je Lebensraum: Wiese, Wald, Wasserrand, Lichtung (für den Urglibber). */
  private findHabitats(): void {
    const m = this.map, s = m.playerSpawn;
    const meadow: [number, number][] = [], forest: [number, number][] = [], water: [number, number][] = [], clearing: [number, number][] = [];
    const edge: [number, number][] = [], edgeFar: [number, number][] = [];
    // Waldrand: Wiese, an die in höchstens 3 Feldern Wald grenzt
    const nearForest = (x: number, y: number): boolean => {
      for (let dy = -3; dy <= 3; dy++) for (let dx = -3; dx <= 3; dx++) {
        const xx = x + dx, yy = y + dy;
        if (xx >= 0 && yy >= 0 && xx < m.width && yy < m.height && m.ground[yy * m.width + xx] === Ground.Forest) return true;
      }
      return false;
    };
    const nearDummy = (x: number, y: number): boolean => m.dummySpawns.some((d) => cheb(d.x, d.y, x, y) <= 2);
    // Rund um den Obststand ist Ruhe
    // Gegner hüpfen bis zu 4 Felder um ihren Platz; so bleiben sie mindestens 6 Felder weg
    const nearShop = (x: number, y: number): boolean => !!m.shop && cheb(m.shop.x, m.shop.y, x, y) <= 10;
    const nearWater = (x: number, y: number): boolean => {
      for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) {
        const xx = x + dx, yy = y + dy;
        if (xx >= 0 && yy >= 0 && xx < m.width && yy < m.height && m.ground[yy * m.width + xx] === Ground.Water) return true;
      }
      return false;
    };
    for (let y = 1; y < m.height - 1; y++)
      for (let x = 1; x < m.width - 1; x++) {
        if (!isWalkable(m, x, y) || cheb(s.x, s.y, x, y) < 5 || nearDummy(x, y) || nearShop(x, y)) continue;
        const g = m.ground[y * m.width + x];
        {
          const kind = nearWater(x, y) ? 'water' : g === Ground.Forest || g === Ground.Moss || g === Ground.Leaves || g === Ground.Mycel ? 'forest' : 'meadow';
          const info = { kind, edge: kind === 'meadow' && nearForest(x, y) } as const;
          this.wildCells.push({ x, y, ...info });
          this.wildKind.set(y * m.width + x, info);
        }
        if (nearWater(x, y)) water.push([x, y]);
        else if (g === Ground.Forest || g === Ground.Moss || g === Ground.Leaves || g === Ground.Mycel) forest.push([x, y]);
        else if (g === Ground.Grass || g === Ground.Meadow || g === Ground.Heath || g === Ground.Rock || g === Ground.Sand || g === Ground.Dune || g === Ground.Steppe || g === Ground.Cracked || g === Ground.Nest || g === Ground.Bog) {
          meadow.push([x, y]);
          const d = cheb(s.x, s.y, x, y);
          if (d >= 12 && d <= 24) clearing.push([x, y]);
          if (nearForest(x, y)) {
            edge.push([x, y]);
            if (d >= 26) edgeFar.push([x, y]);
          }
        }
      }
    this.habitats.set('meadow', meadow);
    this.habitats.set('forest', forest.length ? forest : meadow);
    this.habitats.set('water', water.length ? water : meadow);
    this.habitats.set('clearing', clearing.length ? clearing : meadow);
    this.habitats.set('edge', edge.length ? edge : meadow);
    this.habitats.set('edgeFar', edgeFar.length ? edgeFar : edge.length ? edge : meadow);
  }

  /**
   * Wie wohl sich eine Art auf einem Feld fühlt: im Lieblingsgelände deutlich lieber, aber nirgends
   * ganz ausgeschlossen – so verteilen sich Gegner über die ganze Karte.
   */
  private comfort(habitat: string, x: number, y: number): number {
    const c = this.wildKind.get(y * this.map.width + x);
    if (!c) return 0;
    switch (habitat) {
      case 'forest': return c.kind === 'forest' ? 4 : c.edge ? 2 : 1;
      case 'water': return c.kind === 'water' ? 6 : c.kind === 'forest' ? 1.5 : 0.6;
      case 'edge': case 'edgeFar': return c.edge ? 4 : c.kind === 'meadow' ? 2 : 1;
      default: return c.kind === 'meadow' ? (c.edge ? 3 : 4) : c.kind === 'water' ? 1.5 : 1;
    }
  }

  private countAlive(defId: string): number {
    let n = 0;
    for (const o of this.entities.values()) if (o.mon?.def.id === defId && !o.dead) n++;
    return n;
  }

  /** Alle ziehen umher, auch Bosse – nur Festsitzende (Kokons) bleiben, wo sie erschienen sind */
  private roams(def: MonsterDef): boolean {
    return def.behaviour !== 'stationary';
  }

  /**
   * Erscheinungsort: über die ganze Karte nach Vorliebe gewichtet; aus ein paar Vorschlägen wird der
   * genommen, der am weitesten von Artgenossen entfernt ist, damit sie nicht in Klumpen auftauchen.
   */
  private spreadSpot(def: MonsterDef): [number, number] | undefined {
    const cells = this.wildCells;
    if (!cells.length) return undefined;
    const kin = [...this.entities.values()].filter((o) => o.mon && !o.dead && o.mon.def.id === def.id);
    // Bosse nicht direkt am Eingang: so wird es eine kleine Jagd statt Warten am immer gleichen Ort
    const s = this.map.playerSpawn;
    const farEnough = (x: number, y: number): boolean => !def.boss || cheb(x, y, s.x, s.y) >= BOSS_SPAWN_DIST;
    let best: [number, number] | undefined, bestD = -1;
    for (let k = 0; k < 8; k++) {
      // gewichtete Auswahl per Annahme/Ablehnung
      let c = cells[Math.floor(this.rand() * cells.length)];
      for (let t = 0; t < 24 && (!farEnough(c.x, c.y) || this.rand() * 6 > this.comfort(def.habitat, c.x, c.y)); t++) c = cells[Math.floor(this.rand() * cells.length)];
      const d = kin.reduce((mn, o) => Math.min(mn, cheb(o.x, o.y, c.x, c.y)), 99);
      if (d > bestD) {
        bestD = d;
        best = [c.x, c.y];
      }
    }
    return best;
  }

  private spawnMonster(defId: string, at?: [number, number], minion = false, quiet = false, init?: (e: Entity) => void, area?: [number, number][]): Entity | null {
    const def = MONSTER_DEFS[defId];
    const cells = area ?? this.habitats.get(def.habitat) ?? [];
    const pos = at ?? (area ? cells[Math.floor(this.rand() * cells.length)] : this.spreadSpot(def) ?? cells[Math.floor(this.rand() * cells.length)]);
    if (!pos) return null;
    const now = this.now();
    const ent = this.add({
      kind: 'monster',
      name: def.name,
      x: pos[0],
      y: pos[1],
      dir: Math.floor(this.rand() * 8),
      hp: def.hp,
      maxHp: def.hp,
      look: null,
      mon: {
        def, home: [pos[0], pos[1]], target: null, nextMoveAt: now + 1000 + this.rand() * 4000, nextAttackAt: 0, lastRepathAt: 0,
        damage: new Map(), removeAt: 0, slamAt: 0, summoned: 0, minion,
        stomach: [], lootTarget: null, nextLootScanAt: 0, activeAt: quiet ? now : now + EMERGE_MS,
        bornAt: now, hatchAt: 0, transform: null, spitAt: 0, dustAt: 0,
        form: {}, formUntil: 0, burrowFlee: null, fledOnce: false, fleeUntil: 0, curlUntil: 0, curlUsed: false,
        rollAway: 0, rollFrom: null, rollStrike: null, swoopOn: null, swoopAt: 0, shotAt: 0, rollAt: 0, wallAt: 0,
        area, healAt: 0, rootAt: 0, rehideAt: 0, hurtAt: 0, regenAt: 0, backOffUntil: 0,
      },
    });
    if (def.disguise) ent.mon!.form = { hidden: true };
    init?.(ent);
    // allen zeigen (beim Serverstart ist noch niemand da); der Client lässt ihn zusammenfließen,
    // außer er entsteht aus einer Verwandlung – dann ist er sofort da
    this.broadcast({ t: 'spawn', e: this.view(ent), ...(quiet ? { quiet: true } : {}) });
    if (def.onEnterSummon) this.summonAround(ent, def.onEnterSummon.ids, def.onEnterSummon.count, ent.mon!.target);
    return ent;
  }

  /** Helfer im Kreis um einen Gegner rufen; sie greifen gleich das Ziel an. */
  private summonAround(e: Entity, ids: string[], count: [number, number], target: number | null): void {
    const n = count[0] + Math.floor(this.rand() * (count[1] - count[0] + 1));
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2, x = e.x + Math.round(Math.cos(a) * 2), y = e.y + Math.round(Math.sin(a) * 2);
      const minion = this.spawnMonster(ids[i % ids.length], isWalkable(this.map, x, y) ? [x, y] : [e.x, e.y], true);
      if (minion?.mon && target !== null) minion.mon.target = target;
    }
  }

  // ------------------------------------------------------------ Verwandlungen

  /** Verwandlung beginnen: Der Client zeigt Einspinnen oder Schlüpfen, der Gegner hält still. */
  private startTransform(e: Entity, m: MonsterData, into: string, kind: TransformKind, ms: number, now: number): void {
    if (m.transform) return;
    if (e.walk) this.stopWalk(e);
    m.transform = { at: now + ms, into };
    this.broadcast({ t: 'transform', id: e.id, kind, ms });
  }

  /** Verwandlung abschließen: neue Gestalt an derselben Stelle, die alte verschwindet. */
  private finishTransform(e: Entity, m: MonsterData, now: number): void {
    const into = m.transform!.into;
    // Bossgestalten teilen HP, Schaden und Ziel; eine Raupe wird einfach zum Kokon
    const chain = !!m.def.phase;
    const next = this.spawnMonster(into, [e.x, e.y], true, true, (ne) => {
      const n = ne.mon!;
      n.home = m.home;
      if (chain) {
        ne.hp = e.hp;
        ne.maxHp = e.maxHp;
        n.damage = m.damage;
        n.target = m.target;
        n.summoned = m.summoned;
      } else if (n.def.hatch) n.hatchAt = now + n.def.hatch.afterMs;
    });
    this.entities.delete(e.id);
    this.broadcast({ t: 'despawn', id: e.id });
    if (!next?.mon) return;
    // eine Raupe, die sich eingesponnen hat, wächst an anderer Stelle nach
    if (!chain && !m.minion) this.respawns.push({ defId: m.def.id, at: now + m.def.respawnMs, cells: m.area });
    // wer die alte Gestalt angegriffen hat, greift die neue an
    for (const o of this.entities.values()) if (o.player?.target === e.id) o.player.target = next.id;
  }

  /** Zeitgesteuertes: Verwandlung abschließen, Schlüpfen, Phasenwechsel nach Zeit, selten einspinnen. */
  private transformTick(e: Entity, m: MonsterData, now: number): boolean {
    if (m.transform) {
      if (now >= m.transform.at) this.finishTransform(e, m, now);
      return true;
    }
    const d = m.def;
    if (d.phase?.afterMs && now - m.bornAt >= d.phase.afterMs) {
      this.startTransform(e, m, d.phase.into, d.phase.kind, d.phase.ms, now);
      return true;
    }
    if (d.hatch && m.hatchAt && now >= m.hatchAt) {
      if (this.countAlive(d.hatch.into) < d.hatch.maxAlive) {
        this.startTransform(e, m, d.hatch.into, 'hatch', d.hatch.ms, now);
        return true;
      }
      // ein eingesponnener Kokon (nicht die festen der Karte), der lange nicht schlüpfen kann, zerfällt
      if (m.minion && now - m.bornAt > COCOON_MAX_MS) {
        this.entities.delete(e.id);
        this.broadcast({ t: 'despawn', id: e.id });
        return true;
      }
      m.hatchAt = now + 60_000; // später noch einmal versuchen
    }
    if (d.metamorph && m.target === null && !e.walk && this.rand() < (d.metamorph.chancePerMin * TICK_MS) / 60_000 && this.countAlive(d.metamorph.into) < MAX_SPUN_FACTOR * (MONSTER_DEFS[d.metamorph.into]?.count ?? 1)) {
      this.startTransform(e, m, d.metamorph.into, 'spin', d.metamorph.ms, now);
      return true;
    }
    return false;
  }

  private monsterTick(e: Entity, m: MonsterData, now: number): void {
    if (e.dead) {
      // Nach dem Zerfließen verschwinden und später an anderer Stelle wiederkommen
      if (now >= m.removeAt) {
        this.entities.delete(e.id);
        this.broadcast({ t: 'despawn', id: e.id });
        // die letzte Gestalt eines Bosses lässt die erste wiederkehren
        const back = m.def.respawnAs ?? (m.minion ? null : m.def.id);
        if (back) this.respawns.push({ defId: back, at: now + m.def.respawnMs, cells: back === m.def.id ? m.area : undefined });
      }
      return;
    }
    // fließt noch zusammen
    if (now < m.activeAt) return;
    // Gift aus einem Kern: jede Sekunde ein wenig Schaden
    if (m.dot && now >= m.dot.nextAt && this.monsterDot(e, m, now)) return;
    if (m.ally) {
      this.allyTick(e, m, m.ally, now);
      return;
    }
    if (this.transformTick(e, m, now)) return;
    if (m.outUntil && this.outTick(e, m, now)) return;
    if (m.heapUntil && this.heapTick(e, m, now)) return;
    // vor Geheul erstarrt
    if ((m.fearUntil ?? 0) > now) return;
    if (m.duckUntil) {
      if (now < m.duckUntil) return;
      m.duckUntil = undefined;
      const { duck: _d, ...rest } = m.form;
      this.setForm(e, m, rest);
    }
    if (this.beetleTick(e, m, now)) return;
    this.pilzTick(e, m, now);
    // Kokons bewegen sich nicht und wehren sich nicht
    if (m.def.behaviour === 'stationary') return;
    // Angriffslustige bemerken Figuren in der Nähe
    if (m.target === null && m.def.behaviour === 'aggressive') {
      // getarnte Hutlinge bemerken erst, wer ihnen ganz nah kommt
      const range = m.form.hidden && m.def.disguise ? m.def.disguise.range : (m.def.aggroRange ?? AGGRO_RANGE);
      let best: Entity | null = null, bd = range + 1;
      for (const o of this.entities.values()) {
        if (!o.player || o.dead || (o.player.protectedUntil ?? 0) > now) continue;
        const d = cheb(e.x, e.y, o.x, o.y);
        if (d < bd) {
          bd = d;
          best = o;
        }
      }
      if (best) m.target = best.id;
    }
    if (m.target !== null && m.form.hidden) this.reveal(e, m, now);
    if (m.target !== null) {
      const t = this.entities.get(m.target);
      // Weglaufen klappt: Ist die Figur aus dem Blickfeld (gut 12 Felder), gibt der Gegner auf.
      // Wer umherzieht, bleibt dann einfach dort; Bosse und Festsitzende kehren heim.
      const lost = !t || t.dead || !!t.player?.ride || cheb(e.x, e.y, t.x, t.y) > CHASE_SIGHT;
      const strayed = this.roams(m.def) && !m.area ? cheb(e.x, e.y, m.home[0], m.home[1]) > CHASE_MAX : cheb(m.home[0], m.home[1], t?.x ?? 0, t?.y ?? 0) > m.def.leash + 4 || cheb(e.x, e.y, m.home[0], m.home[1]) > m.def.leash;
      if (!t || lost || strayed) {
        m.target = null;
        this.unpuff(e, m);
        if (m.swoopOn !== null) {
          m.swoopOn = null;
          m.speed = undefined;
        }
        m.rehideAt = now + 8000;
        if (this.roams(m.def) && !m.area) m.home = [e.x, e.y];
        else this.walkTo(e, m.home[0], m.home[1]);
        m.nextMoveAt = now + 3000;
        return;
      }
      if (m.def.boss) this.bossTick(e, m, t, now);
      if (m.def.wingbeat && this.wingbeatTick(e, m, t, now)) return;
      if (m.puffUntil) return; // holt Luft für den Bauchklatscher
      if (e.dead) return; // an der eigenen Säure (Kern) umgefallen
      if (m.def.swoop && this.swoopTick(e, m, t, now)) return;
      this.abilityTick(e, m, t, now);
      // Eichling: wer zu nahe kommt, vor dem weicht er ein paar Schritte zurück
      if (m.def.missile) {
        if (e.walk && now < m.backOffUntil) return;
        if (cheb(e.x, e.y, t.x, t.y) < m.def.missile.keepAway && now >= m.backOffUntil && this.backOff(e, m, t, now)) return;
      }
      if (cheb(e.x, e.y, t.x, t.y) <= m.def.range) {
        if (e.walk) this.stopWalk(e);
        if (now >= m.nextAttackAt) this.monsterStrike(e, m, t, now);
        return;
      }
      const end = e.walk ? e.walk.path[e.walk.path.length - 1] : null;
      if ((!end || cheb(end[0], end[1], t.x, t.y) > m.def.range) && now - m.lastRepathAt > 400) {
        m.lastRepathAt = now;
        const [ox, oy] = this.walkOrigin(e);
        const path = findPath(this.map, ox, oy, t.x, t.y);
        if (path) {
          while (path.length && cheb(path[path.length - 1][0], path[path.length - 1][1], t.x, t.y) < 1) path.pop();
          this.startWalk(e, path, now);
        }
      }
      return;
    }
    if (m.def.lure && this.lureTick(e, m, m.def.lure.range, now)) return;
    if (m.def.looter && this.lootTick(e, m, m.def.looter, now)) return;
    // Hutling: getarnt steht er still; nach einer Weile in Ruhe tarnt er sich wieder
    if (m.def.disguise) {
      if (m.form.hidden) return;
      if (!e.walk && now >= m.rehideAt && cheb(e.x, e.y, m.home[0], m.home[1]) <= 1) {
        this.setForm(e, m, { ...m.form, hidden: true });
        return;
      }
    }
    // Herumhüpfen rund um das Zuhause, mit Pausen; ab und zu weiterziehen an einen neuen Platz,
    // bevorzugt dorthin, wo die Art sich wohlfühlt
    if (!e.walk && now >= m.nextMoveAt) {
      m.nextMoveAt = now + 2500 + this.rand() * 4500;
      if (!m.area && this.roams(m.def) && this.rand() < 0.3) {
        for (let tries = 0; tries < 10; tries++) {
          const x = m.home[0] + Math.round((this.rand() - 0.5) * 20), y = m.home[1] + Math.round((this.rand() - 0.5) * 20);
          // nur dorthin, wo man auch stehen kann – sonst landet das Zuhause mitten im dichten Wald
          // oder im Wasser, und der Gegner findet rundherum kein Feld mehr und bleibt stehen
          if (isWalkable(this.map, x, y) && this.rand() * 6 <= this.comfort(m.def.habitat, x, y)) {
            m.home = [x, y];
            break;
          }
        }
      }
      let moved = false;
      for (let tries = 0; tries < 6 && !moved; tries++) {
        const x = m.home[0] + Math.round((this.rand() - 0.5) * 8), y = m.home[1] + Math.round((this.rand() - 0.5) * 8);
        if (isWalkable(this.map, x, y) && (x !== e.x || y !== e.y)) moved = this.walkTo(e, x, y);
      }
      // kein Weg rund ums Zuhause (z. B. ein altes Zuhause hinter Wasser): der eigene Platz wird es
      if (!moved && !m.area && this.roams(m.def)) m.home = [e.x, e.y];
    }
  }

  /** Sturzflug: schnell und gerade auf das Ziel herab; am Ziel ein kräftiger Schlag. true = beschäftigt. */
  private swoopTick(e: Entity, m: MonsterData, t: Entity, now: number): boolean {
    const sw = m.def.swoop!;
    if (m.swoopOn !== null) {
      if (e.walk && m.swoopOn === t.id && cheb(e.x, e.y, t.x, t.y) > 1) return true;
      const hit = m.swoopOn === t.id && cheb(e.x, e.y, t.x, t.y) <= 1;
      m.swoopOn = null;
      m.speed = undefined;
      if (e.walk) this.stopWalk(e);
      if (!hit) return false;
      this.monsterStrike(e, m, t, now, sw.factor, 'sturzflug');
      return true;
    }
    if (m.swoopAt === 0) m.swoopAt = now + sw.everyMs * 0.4;
    // Die Schluchtharpyie sucht sich den aus, der am weitesten weg steht
    if (m.def.farthest && now >= m.swoopAt) {
      for (const o of this.entities.values()) {
        if (!o.player || o.dead || o.player.ride || (o.player.protectedUntil ?? 0) > now || cheb(o.x, o.y, m.home[0], m.home[1]) > m.def.leash + 3) continue;
        const d = cheb(e.x, e.y, o.x, o.y);
        if (d <= sw.range && d > cheb(e.x, e.y, t.x, t.y)) t = o;
      }
      m.target = t.id;
    }
    const dist = cheb(e.x, e.y, t.x, t.y);
    if (now < m.swoopAt || dist < 3 || dist > sw.range) return false;
    const [ox, oy] = this.walkOrigin(e);
    const path = findPath(this.map, ox, oy, t.x, t.y);
    if (!path) return false;
    while (path.length && cheb(path[path.length - 1][0], path[path.length - 1][1], t.x, t.y) < 1) path.pop();
    m.swoopAt = now + sw.everyMs;
    m.swoopOn = t.id;
    m.speed = SWOOP_MS_PER_CELL;
    this.startWalk(e, path, now);
    return true;
  }

  /** Ein paar Schritte weg vom Ziel; false, wenn kein Platz dafür ist (dann wehrt er sich eben). */
  private backOff(e: Entity, m: MonsterData, t: Entity, now: number): boolean {
    const dx = e.x - t.x, dy = e.y - t.y, n = Math.hypot(dx, dy) || 1;
    for (let tries = 0; tries < 8; tries++) {
      const a = Math.atan2(dy / n, dx / n) + (tries === 0 ? 0 : (this.rand() - 0.5) * 2.2), d = 3 + Math.floor(this.rand() * 2);
      const x = Math.round(e.x + Math.cos(a) * d), y = Math.round(e.y + Math.sin(a) * d);
      if (!isWalkable(this.map, x, y) || cheb(x, y, t.x, t.y) <= cheb(e.x, e.y, t.x, t.y) || cheb(x, y, m.home[0], m.home[1]) > m.def.leash) continue;
      const [ox, oy] = this.walkOrigin(e);
      const path = findPath(this.map, ox, oy, x, y);
      if (!path || path.length > 7) continue;
      this.startWalk(e, path, now);
      m.backOffUntil = now + 1800;
      return true;
    }
    m.backOffUntil = now + 1200;
    return false;
  }

  /**
   * Sammler: verdaut langsam, sucht ab und zu nach Gegenständen in der Nähe, hüpft hin und
   * verschluckt sie. Gibt true zurück, solange er damit beschäftigt ist (dann kein Herumhüpfen).
   */
  private lootTick(e: Entity, m: MonsterData, L: { digestMs: number; capacity: number }, now: number): boolean {
    if (m.stomach.length && m.stomach[0].digestAt <= now) m.stomach = m.stomach.filter((s) => s.digestAt > now);
    if (m.lootTarget !== null) {
      const g = this.ground.get(m.lootTarget);
      if (!g) {
        m.lootTarget = null;
        return false;
      }
      const [gx, gy] = groundCell(g);
      if (e.x === gx && e.y === gy) {
        if (e.walk) return true;
        // verschlucken: verschwindet vom Boden und bleibt bis zum Verdauen im Bauch
        this.ground.delete(g.id);
        this.broadcast({ t: 'groundRemove', id: g.id });
        const same = ITEMS[g.itemId]?.stack ? m.stomach.find((s) => s.itemId === g.itemId) : undefined;
        if (same) {
          same.count += g.count;
          same.digestAt = now + L.digestMs;
        } else m.stomach.push({ itemId: g.itemId, count: g.count, digestAt: now + L.digestMs, extra: extraOf(g) });
        m.stomach.sort((a, b) => a.digestAt - b.digestAt);
        m.lootTarget = null;
        m.nextMoveAt = now + 1500 + this.rand() * 2000;
        return true;
      }
      const end = e.walk ? e.walk.path[e.walk.path.length - 1] : null;
      if (!end || end[0] !== gx || end[1] !== gy) {
        const [ox, oy] = this.walkOrigin(e);
        const path = findPath(this.map, ox, oy, gx, gy);
        if (!path) {
          m.lootTarget = null;
          return false;
        }
        this.startWalk(e, path, now);
      }
      return true;
    }
    if (now < m.nextLootScanAt || m.stomach.length >= L.capacity) return false;
    m.nextLootScanAt = now + LOOT_SCAN_MS[0] + this.rand() * (LOOT_SCAN_MS[1] - LOOT_SCAN_MS[0]);
    // nächster Gegenstand in Sichtweite, nicht zu weit von zu Hause und nicht schon von einem anderen Sammler gewählt
    const taken = new Set<number>();
    for (const o of this.entities.values()) if (o.mon?.lootTarget != null) taken.add(o.mon.lootTarget);
    let best: number | null = null, bd = Infinity;
    for (const g of this.ground.values()) {
      if (g.spot !== null || taken.has(g.id)) continue;
      const [gx, gy] = groundCell(g);
      const d = cheb(e.x, e.y, gx, gy);
      if (d > LOOT_SIGHT || d >= bd || cheb(m.home[0], m.home[1], gx, gy) > m.def.leash) continue;
      bd = d;
      best = g.id;
    }
    if (best === null) return false;
    m.lootTarget = best;
    return true;
  }

  /** Angriff eines Gegners auf eine Figur. */
  private monsterStrike(e: Entity, m: MonsterData, t: Entity, now: number, factor = 1, skill?: string): void {
    const p = t.player;
    if (!p || e.dead || p.ride) return;
    m.nextAttackAt = now + m.def.attackDelay * ((m.leaden?.until ?? 0) > now ? LEAD_ATTACK : 1);
    e.dir = directionTo(e.x, e.y, t.x, t.y);
    e.headDir = e.dir;
    // Gegner würfeln ihre ATK-Spanne; die Figur verteidigt mit Rüstung (Prozent), VIT und Glück
    // herausgefordert: härter
    const boost = m.provoked && m.provoked.until > now ? 1 + m.provoked.atk : 1;
    const [lo, hi] = m.def.atk.map((v) => Math.round(v * boost));
    const attacker = { statusAtk: 0, weaponAtk: hi, minWeaponAtk: lo, hit: m.def.hit, crit: 1 };
    const res = physicalAttack(attacker, { def: p.derived.def, flee: p.derived.flee, vit: p.stats.vit, lucky: p.derived.lucky }, this.rand, factor);
    // Kerne: weniger Schaden von einer Familie
    const fam = FAMILY_OF[m.def.id];
    const guard = fam ? p.coreFx.guardFamily[fam] : undefined;
    if (guard && !res.miss) res.damage = Math.max(1, Math.round(res.damage * (1 - guard)));
    // Schutzsegen nimmt jedem Treffer etwas weg, das Gemeinsame Gebet einen Anteil
    const prayer = this.blessed(p, 'gebet'), ward = p.skills.schutzsegen ?? 0;
    if (!res.miss && res.damage > 0 && (prayer || ward)) res.damage = Math.max(1, Math.round(res.damage * (1 - prayerGuard(prayer))) - ward);
    // Eichling: die Eichel fliegt erst noch, getroffen wird beim Aufprall
    const dist = cheb(e.x, e.y, t.x, t.y);
    if (m.def.missile && !skill && dist > 1) {
      const wurf = ({ saeure: 'saeurewurf', eichel: 'eichelwurf', knochen: 'knochenwurf' } as const)[m.def.missile.kind];
      this.broadcast({ t: 'attack', id: e.id, target: t.id, dir: e.dir, skill: wurf, ms: m.def.attackDelay });
      const tid = t.id;
      this.later.push({ at: now + dist * MISSILE_MS_PER_CELL, fn: () => {
        const tt = this.entities.get(tid);
        if (tt && !tt.dead && tt.player) this.landStrike(e, m, tt, tt.player, res, this.now(), wurf);
      } });
      return;
    }
    this.broadcast({ t: 'attack', id: e.id, target: t.id, dir: e.dir, skill, ms: m.def.attackDelay });
    this.landStrike(e, m, t, p, res, now, skill);
  }

  /** Gift und Bluten je Sekunde nach dem Widerstand aus Kernen */
  private resisted(p: PlayerData, perSec: number): number {
    return Math.max(1, Math.round(perSec * (1 - p.coreFx.poisonResist)));
  }

  /** Treffer eines Gegners kommt an: Schaden, Zusammenzucken, Gift. */
  private landStrike(e: Entity, m: MonsterData, t: Entity, p: NonNullable<Entity['player']>, res: ReturnType<typeof physicalAttack>, now: number, skill?: string): void {
    // Stille Luft: Geschosse verpuffen
    const far = !!skill && FAR.has(skill);
    if ((far && this.sheltered(t)) || p.ride) res = { damage: 0, crit: false, miss: true };
    // Schützenkern: Würfe und Geschosse treffen schwächer
    if (far && !res.miss && p.coreFx.guardRanged) res = { ...res, damage: Math.max(1, Math.round(res.damage * (1 - p.coreFx.guardRanged))) };
    if (!res.miss) {
      // Blutsauger: heilt sich um einen Teil des Schadens
      if (m.def.drain && !e.dead && e.hp < e.maxHp) {
        const back = Math.min(e.maxHp - e.hp, Math.round(Math.min(t.hp, res.damage) * m.def.drain));
        if (back > 0) {
          e.hp += back;
          this.broadcast({ t: 'heal', id: e.id, amount: back, hp: e.hp, maxHp: e.maxHp });
        }
      }
      t.hp = Math.max(0, t.hp - res.damage);
      if (t.sitting) this.setSitting(t, false);
      if (res.damage > 0) {
        if (p.cast && !this.enduring(p, now)) this.stopCast(t, p, 'Der Treffer reißt dich aus dem Zauber.');
        this.flinch(t, now);
      }
    }
    this.broadcast({ t: 'hit', src: e.id, dst: t.id, damage: res.damage, crit: res.crit, miss: res.miss, skill, hp: t.hp, maxHp: t.maxHp });
    // Giftling: Treffer vergiften
    if (!res.miss && m.def.poison && t.hp > 0) {
      if ((p.bleedUntil ?? 0) <= now) p.conn.send({ t: 'info', text: m.def.poison.burn ? 'Verbrannt! Du verlierst ein paar Sekunden lang HP.' : 'Gift! Du verlierst ein paar Sekunden lang HP.' });
      p.bleedKind = m.def.poison.burn ? 'brand' : 'gift';
      p.bleedUntil = now + m.def.poison.ms;
      p.bleedPerSec = this.resisted(p, m.def.poison.perSec);
      p.bleedNextAt = now + 1000;
    }
    this.sendSelf(t);
    if (t.hp <= 0 && !this.reassembled(t, p, now)) this.playerDie(t, p);
    else if (!res.miss) this.coreStruck(e, m, t, p, res.damage, now, skill);
  }

  // ------------------------------------------------------------ Fähigkeiten der Kerne

  /** Zungenschlag (Schlundherz): Das angegriffene Ziel wird herangezogen, statt dass man hinläuft. */
  private corePull(e: Entity, p: PlayerData, t: Entity, now: number): boolean {
    const c = p.coreFx.pull, d = cheb(e.x, e.y, t.x, t.y);
    if (!c || !t.mon || d < 2 || d > c.range || now < (p.pullReadyAt ?? 0)) return false;
    if (t.mon.def.boss || t.mon.def.behaviour === 'stationary' || t.mon.transform || t.mon.form.burrow || t.mon.form.out) return false;
    if (!this.pullTo(t, e, true)) return false;
    p.pullReadyAt = now + c.cooldownMs;
    if (e.walk) this.stopWalk(e);
    this.monsterProvoked(t, t.mon, e);
    return true;
  }

  /** Zieht eine Figur neben eine andere; false, wenn dort kein erreichbares Feld frei ist. */
  private pullTo(t: Entity, to: Entity, core = false): boolean {
    let best: [number, number] | null = null, bd = Infinity;
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      const x = to.x + dx, y = to.y + dy, d = Math.hypot(x - t.x, y - t.y);
      if ((dx || dy) && d < bd && isWalkable(this.map, x, y) && findPath(this.map, to.x, to.y, x, y)) [best, bd] = [[x, y], d];
    }
    if (!best) return false;
    this.broadcast({ t: 'tongue', from: to.id, to: t.id, ...(core ? { core } : {}) });
    t.walk = null;
    [t.x, t.y] = best;
    t.dir = directionTo(t.x, t.y, to.x, to.y);
    this.broadcast({ t: 'stop', id: t.id, x: t.x, y: t.y, dir: t.dir });
    return true;
  }

  /** Die Figur wurde getroffen: Säurepanzer, Windstoß, Leibwache. */
  private coreStruck(e: Entity, m: MonsterData, t: Entity, p: PlayerData, damage: number, now: number, skill?: string): void {
    const fx = p.coreFx;
    const far = !!skill && FAR.has(skill);
    if (fx.guard && this.rand() < fx.guard.chance) this.callGuard(t, fx.guard, now);
    if (fx.thorns && !far && damage > 0) this.coreHurt(e, m, t.id, Math.max(1, Math.round(damage * fx.thorns)), 'saeurepanzer', now);
    const g = fx.gust;
    if (g && now >= (p.gustReadyAt ?? 0) && this.rand() < g.chance) {
      p.gustReadyAt = now + g.cooldownMs;
      p.hasteUntil = now + g.ms;
      p.hastePct = g.haste;
      p.hasteBy = 'sturmherz';
      this.broadcast({ t: 'effect', kind: 'gust', x: t.x + 0.5, y: t.y + 0.5, ms: 1200 });
      for (const o of this.entities.values()) {
        if (o.mon && !o.mon.ally && !o.dead && !o.mon.transform && !o.mon.form.burrow && cheb(o.x, o.y, t.x, t.y) <= g.radius) this.knockback(o, t.x, t.y, g.cells);
      }
      this.rewalk(t);
      this.sendSelf(t);
    }
    // Aufwind (Harpyienherz): Wird es eng, trägt einen eine Böe davon
    const u = fx.updraft;
    if (u && t.hp > 0 && t.hp < t.maxHp * u.atShare && now >= (p.coreReady.harpyienherz ?? 0)) {
      p.coreReady.harpyienherz = now + u.cooldownMs;
      p.hasteUntil = now + u.ms;
      p.hastePct = u.haste;
      p.hasteBy = 'harpyienherz';
      p.target = null;
      p.pendingSkill = null;
      if (t.walk) this.stopWalk(t);
      this.broadcast({ t: 'effect', kind: 'updraft', x: t.x + 0.5, y: t.y + 0.5, ms: 1000 });
      this.drift(t, e.x, e.y, u.cells);
      p.conn.send({ t: 'info', text: 'Aufwind! Eine Böe trägt dich davon. Lauf!' });
      this.sendSelf(t);
    }
  }

  /** Klapperkern: Der tödliche Treffer lässt einem noch ein paar HP. true: gerettet. */
  private reassembled(e: Entity, p: PlayerData, now: number): boolean {
    const c = p.coreFx.reassemble;
    if (!c || now < (p.coreReady.klapperkern ?? 0)) return false;
    p.coreReady.klapperkern = now + c.cooldownMs;
    e.hp = Math.max(1, Math.round(e.maxHp * c.share));
    p.bleedUntil = 0;
    this.broadcast({ t: 'heal', id: e.id, amount: e.hp, hp: e.hp, maxHp: e.maxHp });
    this.broadcast({ t: 'effect', kind: 'bones', x: e.x + 0.5, y: e.y + 0.5, ms: 900 });
    p.conn.send({ t: 'info', text: 'Der Klapperkern setzt dich wieder zusammen! Noch einmal gut gegangen.' });
    this.sendSelf(e);
    return true;
  }

  /** Rundumschlag (Warankern): Ein Treffer fegt auch über alle, die direkt daneben stehen. */
  private coreCleave(e: Entity, p: PlayerData, t: Entity, res: AttackResult, skillId: string | undefined, now: number): void {
    const c = p.coreFx.cleave;
    if (!c || res.miss || !t.mon || skillId === 'lichtstrahl' || skillId === 'heilen' || skillId === 'flammenstoss' || this.rand() >= c.chance) return;
    const near = [...this.entities.values()].filter((o) => o.mon && o.id !== t.id && !o.dead && !o.mon.ally && cheb(o.x, o.y, e.x, e.y) <= 1);
    if (!near.length) return;
    this.broadcast({ t: 'effect', kind: 'sweep', x: e.x + 0.5, y: e.y + 0.5, ms: 450 });
    for (const o of near) {
      this.monsterProvoked(o, o.mon!, e);
      this.coreHurt(o, o.mon!, e.id, Math.max(1, Math.round(res.damage * c.share)), 'rundumschlag', now);
    }
  }

  /** Zauberzeit: Anteil, den die Ausrüstung spart (Windstab) */
  private castFaster(p: PlayerData): number {
    return Object.values(p.equipment).reduce((n, i) => n + (i ? (ITEMS[i.itemId]?.castFaster ?? 0) : 0), 0);
  }

  // ------------------------------------------------------------ Gegner der Klapperschlucht

  /** Klapperbein fällt auseinander. true: Es liegt nur da und setzt sich gleich wieder zusammen. */
  private fallApart(e: Entity, m: MonsterData, now: number): boolean {
    const r = m.def.rebuild;
    if (!r || m.rebuilt || this.rand() >= r.chance) return false;
    m.rebuilt = true;
    e.hp = 1;
    m.heapUntil = now + r.ms;
    m.dot = undefined;
    if (e.walk) this.stopWalk(e);
    this.setForm(e, m, { heap: true });
    this.broadcast({ t: 'effect', kind: 'bones', x: e.x + 0.5, y: e.y + 0.5, ms: 700 });
    return true;
  }

  private heapTick(e: Entity, m: MonsterData, now: number): boolean {
    if (now < m.heapUntil!) return true;
    m.heapUntil = undefined;
    e.hp = Math.round(e.maxHp * m.def.rebuild!.share);
    this.setForm(e, m, {});
    this.broadcast({ t: 'heal', id: e.id, amount: 0, hp: e.hp, maxHp: e.maxHp });
    m.nextAttackAt = now + 600;
    return false;
  }

  /** Schwanzfeger (Kluftwaran): trifft alle ringsum und wirft sie zurück. */
  private sweepTick(e: Entity, m: MonsterData, t: Entity, now: number): void {
    const c = m.def.sweep!;
    m.sweepAt ??= now + c.everyMs * 0.4;
    if (now < m.sweepAt || cheb(e.x, e.y, t.x, t.y) > c.radius) return;
    m.sweepAt = now + c.everyMs;
    if (e.walk) this.stopWalk(e);
    this.broadcast({ t: 'effect', kind: 'sweep', x: e.x + 0.5, y: e.y + 0.5, ms: 450 });
    for (const o of [...this.entities.values()]) {
      if (!o.player || o.dead || cheb(e.x, e.y, o.x, o.y) > c.radius) continue;
      const hp = o.hp;
      this.monsterStrike(e, m, o, now, c.factor, 'schwanzfeger');
      if (!o.dead && o.hp < hp) this.knockback(o, e.x, e.y, c.cells);
    }
  }

  /**
   * Flügelschlag (Schluchtharpyie): Erst ziehen Windfäden auf, dann fegt sie alle weg, die noch laufen,
   * notfalls über die Kante. Wer stehen bleibt, hält sich fest. true: Sie holt gerade aus.
   */
  private wingbeatTick(e: Entity, m: MonsterData, t: Entity, now: number): boolean {
    const w = m.def.wingbeat!;
    m.beatAt ??= now + w.everyMs * 0.6;
    if (!m.beatUntil) {
      if (now < m.beatAt || m.swoopOn !== null || cheb(e.x, e.y, t.x, t.y) > w.radius) return false;
      m.beatAt = now + w.everyMs;
      m.beatUntil = now + w.windupMs;
      if (e.walk) this.stopWalk(e);
      this.setForm(e, m, { ...m.form, soar: true });
      this.broadcast({ t: 'effect', kind: 'galewarn', x: e.x + 0.5, y: e.y + 0.5, ms: w.windupMs });
      for (const o of this.entities.values()) if (o.player && !o.dead && cheb(e.x, e.y, o.x, o.y) <= w.radius) o.player.conn.send({ t: 'info', text: 'Windfäden ziehen auf! Bleib stehen und halt dich fest!' });
    }
    if (now < m.beatUntil) return true;
    this.unsoar(e, m);
    this.broadcast({ t: 'attack', id: e.id, target: t.id, dir: e.dir, skill: 'fluegelschlag' });
    this.broadcast({ t: 'effect', kind: 'gale', x: e.x + 0.5, y: e.y + 0.5, ms: 1100 });
    for (const o of [...this.entities.values()]) {
      const p = o.player;
      if (!p || o.dead || !o.walk || this.enduring(p, now) || cheb(e.x, e.y, o.x, o.y) > w.radius) continue;
      this.monsterStrike(e, m, o, now, w.factor, 'fluegelschlag');
      if (!o.dead) this.blowAway(o, p, e, w.cells, now);
    }
    m.nextAttackAt = now + m.def.attackDelay;
    return false;
  }

  private unsoar(e: Entity, m: MonsterData): void {
    if (!m.beatUntil) return;
    m.beatUntil = undefined;
    const { soar: _s, ...rest } = m.form;
    this.setForm(e, m, rest);
  }

  /** Vom Wind getrieben: über die Kante geht es hinunter in die Klamm */
  private blowAway(o: Entity, p: PlayerData, from: Entity, cells: number, now: number): void {
    const a = Math.atan2(o.y - from.y, o.x - from.x);
    let [x, y] = [o.x, o.y];
    for (let i = 1; i <= cells; i++) {
      const nx = Math.round(o.x + Math.cos(a) * i), ny = Math.round(o.y + Math.sin(a) * i);
      if (onCanyonBridge(nx, ny) || !isWalkable(this.map, nx, ny)) {
        if (this.map.id === 'klapperschlucht' && canyonHeight(nx + 0.5, ny + 0.5) < -2.5) {
          this.plunge(o, p, now, 'Der Flügelschlag fegt dich über die Kante! Du landest unten in der Klamm.');
          return;
        }
        break;
      }
      [x, y] = [nx, ny];
    }
    this.washUp(o, p, [x, y], 'Der Wind reißt dich aus dem Zauber.');
  }

  /** Geheul: Alle Gegner ringsum erstarren kurz; Bosse, Festsitzende und Eingerollte nicht. */
  private coreFear(e: Entity, f: NonNullable<CoreTotals['fear']>, now: number): void {
    this.broadcast({ t: 'effect', kind: 'howl', x: e.x + 0.5, y: e.y + 0.5, ms: 1000 });
    for (const o of this.entities.values()) {
      const m = o.mon;
      if (!m || o.dead || m.ally || m.def.boss || m.def.behaviour === 'stationary' || m.transform || m.form.burrow || m.form.curl || cheb(o.x, o.y, e.x, e.y) > f.radius) continue;
      m.fearUntil = now + f.ms;
      m.swoopOn = null;
      m.speed = undefined;
      if (o.walk) this.stopWalk(o);
    }
  }

  /** Leibwache: ein Helfer neben der Figur, höchstens einer zugleich. */
  private callGuard(t: Entity, g: NonNullable<CoreTotals['guard']>, now: number): void {
    for (const o of this.entities.values()) if (o.mon?.ally?.owner === t.id) return;
    const spots: [number, number][] = [];
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) if ((dx || dy) && isWalkable(this.map, t.x + dx, t.y + dy)) spots.push([t.x + dx, t.y + dy]);
    const at = spots[Math.floor(this.rand() * spots.length)] ?? [t.x, t.y];
    this.spawnMonster(g.monster, at, true, false, (ne) => {
      ne.name = 'Leibwache';
      ne.mon!.ally = { owner: t.id, until: now + g.ms };
    });
    t.player!.conn.send({ t: 'info', text: 'Eine Soldatenameise gräbt sich aus dem Boden und kämpft für dich.' });
  }

  /** Leibwache: greift an, wen die Figur angreift oder wer sie angreift, und bleibt sonst bei ihr. */
  private allyTick(e: Entity, m: MonsterData, ally: { owner: number; until: number }, now: number): void {
    const owner = this.entities.get(ally.owner);
    if (now >= ally.until || !owner?.player || owner.dead) {
      this.entities.delete(e.id);
      this.broadcast({ t: 'effect', kind: 'dust', x: e.x + 0.5, y: e.y + 0.5, ms: 800 });
      this.broadcast({ t: 'despawn', id: e.id });
      return;
    }
    const foe = (o: Entity | undefined): o is Entity => !!o?.mon && !o.dead && !o.mon.ally && !o.mon.transform && !o.mon.form.burrow && cheb(o.x, o.y, owner.x, owner.y) <= 8;
    let t = owner.player.target !== null ? this.entities.get(owner.player.target) : undefined;
    if (!foe(t)) {
      t = undefined;
      for (const o of this.entities.values()) if (foe(o) && o.mon!.target === owner.id && (!t || cheb(o.x, o.y, e.x, e.y) < cheb(t.x, t.y, e.x, e.y))) t = o;
    }
    const goal = t ?? owner, near = t ? m.def.range : 2, dist = cheb(e.x, e.y, goal.x, goal.y);
    if (dist > near) {
      const end = e.walk ? e.walk.path[e.walk.path.length - 1] : null;
      if ((!end || cheb(end[0], end[1], goal.x, goal.y) > near) && now - m.lastRepathAt > 400) {
        m.lastRepathAt = now;
        const [ox, oy] = this.walkOrigin(e), path = findPath(this.map, ox, oy, goal.x, goal.y);
        if (path) {
          while (path.length && cheb(path[path.length - 1][0], path[path.length - 1][1], goal.x, goal.y) < 1) path.pop();
          this.startWalk(e, path, now);
        }
      }
      return;
    }
    if (!t) return;
    if (e.walk) this.stopWalk(e);
    if (now < m.nextAttackAt) return;
    m.nextAttackAt = now + m.def.attackDelay;
    e.dir = e.headDir = directionTo(e.x, e.y, t.x, t.y);
    const [lo, hi] = m.def.atk, d = t.mon!.def;
    const res = physicalAttack({ statusAtk: 0, weaponAtk: hi, minWeaponAtk: lo, hit: m.def.hit, crit: 1 }, { def: d.def, flee: d.flee }, this.rand);
    this.broadcast({ t: 'attack', id: e.id, target: t.id, dir: e.dir, ms: m.def.attackDelay });
    this.monsterProvoked(t, t.mon!, owner);
    if (res.miss) this.broadcast({ t: 'hit', src: e.id, dst: t.id, damage: 0, crit: false, miss: true, hp: t.hp, maxHp: t.maxHp });
    else this.coreHurt(t, t.mon!, owner.id, Math.max(1, Math.round(res.damage * (t.mon!.form.curl && d.curl ? d.curl.damageTaken : (d.damageTaken ?? 1)))), undefined, now, e.id);
  }

  /**
   * Schaden, der nicht aus einem Schlag der Figur kommt (Gift, Säure, Leibwache), ihr aber zählt.
   * Bosse mit Gestaltwechsel fallen daran nicht unter die Schwelle. true: der Gegner ist umgefallen.
   */
  private coreHurt(e: Entity, m: MonsterData, by: number, amount: number, skill: string | undefined, now: number, src = by): boolean {
    if (e.dead || m.transform || m.form.burrow || m.form.out || m.form.heap) return false;
    const floor = m.def.phase?.atShare !== undefined ? Math.ceil(e.maxHp * m.def.phase.atShare) : 0;
    const dmg = Math.max(0, Math.min(amount, e.hp - floor));
    if (dmg <= 0) return false;
    e.hp -= dmg;
    if (skill !== 'gift' && skill !== 'brand') m.hurtAt = now;
    m.damage.set(by, (m.damage.get(by) ?? 0) + dmg);
    this.broadcast({ t: 'hit', src, dst: e.id, damage: dmg, crit: false, miss: false, skill, hp: e.hp, maxHp: e.maxHp });
    if (skill && skill !== 'rundumschlag') this.broadcast({ t: 'effect', kind: skill === 'brand' ? 'burn' : 'poison', x: e.x + 0.5, y: e.y + 0.5, ms: 900 });
    if (e.hp > 0 || this.fallApart(e, m, now)) return false;
    e.dead = true;
    this.broadcast({ t: 'dead', id: e.id });
    for (const o of this.entities.values()) if (o.player?.target === e.id) o.player.target = null;
    this.monsterDie(e, m, now);
    return true;
  }

  /** Einen laufenden Weg mit dem jetzt gültigen Tempo fortsetzen. */
  private rewalk(e: Entity): void {
    const end = e.walk?.path[e.walk.path.length - 1];
    if (end) this.walkTo(e, end[0], end[1]);
  }

  /** Zwischengegner: Bauchklatscher gegen alle in der Nähe, Helfer rufen bei wenig HP. */
  private bossTick(e: Entity, m: MonsterData, t: Entity, now: number): void {
    const b = m.def.boss!;
    const slam = b.slam;
    if (slam && m.slamAt === 0) m.slamAt = now + slam.everyMs;
    if (slam && now >= m.slamAt && cheb(e.x, e.y, t.x, t.y) <= slam.radius) {
      m.slamAt = now + slam.everyMs;
      if (slam.windupMs) {
        // Ankündigung: steht still und bläht den Kehlsack auf; wer jetzt wegläuft, bleibt heil
        m.puffUntil = now + slam.windupMs;
        if (e.walk) this.stopWalk(e);
        this.setForm(e, m, { ...m.form, puff: true });
        this.broadcast({ t: 'effect', kind: 'puff', x: e.x + 0.5, y: e.y + 0.5, ms: slam.windupMs });
      } else this.slam(e, m, slam, now);
    }
    if (slam && m.puffUntil && now >= m.puffUntil) {
      this.unpuff(e, m);
      this.broadcast({ t: 'attack', id: e.id, target: t.id, dir: e.dir, skill: 'bauchklatscher' });
      this.broadcast({ t: 'effect', kind: 'slam', x: e.x + 0.5, y: e.y + 0.5, ms: 900 });
      this.slam(e, m, slam, now);
      m.nextAttackAt = now + m.def.attackDelay;
    }
    const share = e.hp / e.maxHp;
    const calls = b.summonAt ?? [0.7, 0.35];
    if (m.summoned < calls.length && share < calls[m.summoned]) {
      m.summoned++;
      this.summonAround(e, [b.summon], b.summonCount, t.id);
    }
  }

  /** Bauchklatscher trifft alle Figuren im Umkreis. */
  private slam(e: Entity, m: MonsterData, slam: { radius: number; factor: number }, now: number): void {
    for (const o of [...this.entities.values()]) {
      if (o.player && !o.dead && cheb(e.x, e.y, o.x, o.y) <= slam.radius) this.monsterStrike(e, m, o, now, slam.factor, 'bauchklatscher');
    }
  }

  private unpuff(e: Entity, m: MonsterData): void {
    this.unsoar(e, m);
    if (!m.puffUntil) return;
    m.puffUntil = undefined;
    const { puff: _p, ...rest } = m.form;
    this.setForm(e, m, rest);
  }

  /** Zunge der Kröten: schnappt nach einem Ziel, das sich fernhält, und zieht es heran. */
  private tongueTick(e: Entity, m: MonsterData, t: Entity, now: number): void {
    const c = m.def.tongue!;
    const d = cheb(e.x, e.y, t.x, t.y);
    m.tongueAt ??= now + c.everyMs * 0.25;
    if (now < m.tongueAt || d <= Math.max(1, m.def.range) || d > c.range || !t.player || this.sheltered(t)) return;
    m.tongueAt = now + c.everyMs;
    if (e.walk) this.stopWalk(e);
    // Standhaft: Die Zunge trifft, zieht aber nicht
    if (this.enduring(t.player, now) || !this.pullTo(t, e)) this.broadcast({ t: 'tongue', from: e.id, to: t.id });
    this.monsterStrike(e, m, t, now, c.factor, 'zunge');
  }

  /** Irrlicht ist erloschen: unsichtbar, bis es ein paar Felder weiter wieder aufleuchtet. */
  private outTick(e: Entity, m: MonsterData, now: number): boolean {
    if (now < m.outUntil!) return true;
    m.outUntil = undefined;
    const [lo, hi] = m.def.blink!.cells;
    for (let tries = 0; tries < 30; tries++) {
      const a = this.rand() * Math.PI * 2, d = lo + this.rand() * (hi - lo), x = Math.round(e.x + Math.cos(a) * d), y = Math.round(e.y + Math.sin(a) * d);
      const path = isWalkable(this.map, x, y) && cheb(x, y, m.home[0], m.home[1]) < m.def.leash ? findPath(this.map, e.x, e.y, x, y) : null;
      if (!path || path.length > hi * 2) continue;
      [e.x, e.y] = [x, y];
      break;
    }
    this.broadcast({ t: 'stop', id: e.id, x: e.x, y: e.y, dir: e.dir });
    const { out: _o, ...rest } = m.form;
    this.setForm(e, m, rest);
    this.broadcast({ t: 'effect', kind: 'wispout', x: e.x + 0.5, y: e.y + 0.5, ms: 700 });
    m.nextAttackAt = now + 700;
    return false;
  }

  /** Irrlicht lockt: Es sucht die Nähe einer Figur, hält aber Abstand und weicht zu seinem Versteck hin aus. */
  private lureTick(e: Entity, m: MonsterData, range: number, now: number): boolean {
    let who: Entity | null = null, bd = range + 1;
    for (const o of this.entities.values()) {
      if (!o.player || o.dead || (o.player.protectedUntil ?? 0) > now) continue;
      const d = cheb(e.x, e.y, o.x, o.y);
      if (d < bd) [who, bd] = [o, d];
    }
    if (!who) return false;
    if (e.walk || now < m.nextMoveAt) return true;
    m.nextMoveAt = now + 900 + this.rand() * 900;
    let best: [number, number] | null = null, score = Infinity;
    for (let tries = 0; tries < 12; tries++) {
      const x = e.x + Math.round((this.rand() - 0.5) * 8), y = e.y + Math.round((this.rand() - 0.5) * 8), d = cheb(x, y, who.x, who.y);
      if (d < 3 || d > 6 || !isWalkable(this.map, x, y) || cheb(x, y, m.home[0], m.home[1]) > m.def.leash - 3) continue;
      const v = Math.hypot(x - m.home[0], y - m.home[1]) + this.rand() * 2;
      if (v < score) [best, score] = [[x, y], v];
    }
    if (best) {
      const path = findPath(this.map, e.x, e.y, best[0], best[1]);
      if (path?.length && path.length < 10) this.startWalk(e, path, now);
    }
    return true;
  }

  /** Seidenspucke, Flügelstaub und die Käferangriffe. */
  private abilityTick(e: Entity, m: MonsterData, t: Entity, now: number): void {
    this.beetleAbility(e, m, t, now);
    this.rootTick(e, m, t, now);
    if (m.def.tongue) this.tongueTick(e, m, t, now);
    if (m.def.sweep) this.sweepTick(e, m, t, now);
    const { spit, dust } = m.def;
    if (spit) {
      if (m.spitAt === 0) m.spitAt = now + spit.everyMs * 0.5;
      const p = t.player;
      if (p && now >= m.spitAt && cheb(e.x, e.y, t.x, t.y) <= spit.range && !this.sheltered(t)) {
        m.spitAt = now + spit.everyMs;
        const mud = m.def.spitKind === 'mud';
        if (!this.unslowable(p, now)) {
          p.slowUntil = now + spit.slowMs;
          p.slowFactor = spit.slowFactor;
        }
        e.dir = directionTo(e.x, e.y, t.x, t.y);
        this.broadcast({ t: 'attack', id: e.id, target: t.id, dir: e.dir, skill: mud ? 'schlammwurf' : 'seidenspucke' });
        this.broadcast({ t: 'effect', kind: mud ? 'mud' : 'silk', x: t.x + 0.5, y: t.y + 0.5, ms: spit.slowMs });
        p.conn.send({ t: 'info', text: mud ? 'Ein Batzen Schlamm! Du bist kurz langsamer.' : 'Klebrige Seide! Du bist kurz langsamer.' });
        // ein laufender Weg geht gleich langsamer weiter
        if (t.walk) {
          const end = t.walk.path[t.walk.path.length - 1];
          if (end) this.walkTo(t, end[0], end[1]);
        }
      }
    }
    if (dust) {
      if (m.dustAt === 0) m.dustAt = now + dust.everyMs * 0.5;
      if (now >= m.dustAt) {
        m.dustAt = now + dust.everyMs;
        const leaves = m.def.dustKind === 'leaves', scream = m.def.dustKind === 'scream', gust = m.def.dustKind === 'gust', howl = m.def.dustKind === 'howl', scent = m.def.dustKind === 'scent', glare = m.def.dustKind === 'glare';
        if (leaves) this.broadcast({ t: 'attack', id: e.id, target: t.id, dir: e.dir, skill: 'laubsturm' });
        if (scream) this.broadcast({ t: 'attack', id: e.id, target: t.id, dir: e.dir, skill: 'kreischen' });
        if (howl || scent) this.broadcast({ t: 'attack', id: e.id, target: t.id, dir: e.dir, skill: howl ? 'geheul' : 'lockduft' });
        if (glare) this.broadcast({ t: 'attack', id: e.id, target: t.id, dir: e.dir, skill: 'blendlicht' });
        if (gust) this.broadcast({ t: 'attack', id: e.id, target: t.id, dir: e.dir, skill: 'sturmboe' });
        this.broadcast({ t: 'effect', kind: leaves ? 'leaves' : scream ? 'scream' : gust ? 'gust' : howl ? 'howl' : scent ? 'scent' : glare ? 'glare' : 'dust', x: e.x + 0.5, y: e.y + 0.5, ms: scream || howl || glare ? 1400 : dust.ms });
        for (const o of this.entities.values()) {
          if (!o.player || o.dead || cheb(e.x, e.y, o.x, o.y) > dust.radius || o.player.coreFx.clearSight) continue;
          o.player.blindUntil = now + dust.ms;
          o.player.hitPenalty = dust.hitPenalty;
          o.player.conn.send({ t: 'info', text: leaves ? 'Laubsturm! Blätter wirbeln dir ins Gesicht – du triffst schlechter.' : scream ? 'Ein schrilles Kreischen! Dir dröhnt der Kopf – du triffst schlechter.' : gust ? 'Eine Sturmbö! Der Wind treibt dir Tränen in die Augen – du triffst schlechter.' : howl ? 'Fahlmähnes Geheul fährt dir in die Glieder – du triffst schlechter.' : scent ? 'Der Lockduft der Königin benebelt dich – du triffst schlechter.' : glare ? 'Grelles Licht! Du siehst nur noch Flecken und triffst schlechter.' : 'Flügelstaub in den Augen – du triffst schlechter.' });
        }
      }
    }
  }

  /**
   * Gift aus einem Kern wirkt: Schaden, der dem Vergifter zählt. Gibt true zurück, wenn der Gegner
   * daran umgefallen ist.
   */
  private monsterDot(e: Entity, m: MonsterData, now: number): boolean {
    const d = m.dot!;
    if (now > d.until || m.transform || m.form.burrow || m.form.out || m.form.heap) {
      m.dot = undefined;
      return false;
    }
    d.nextAt = now + 1000;
    return this.coreHurt(e, m, d.by, d.perSec, d.burn ? 'brand' : 'gift', now);
  }

  /** Gegner wurde getroffen: Schaden merken, zurückschlagen, Artgenossen helfen. */
  private monsterHurt(t: Entity, m: MonsterData, by: Entity, damage: number, now: number): void {
    m.damage.set(by.id, (m.damage.get(by.id) ?? 0) + damage);
    m.hurtAt = now;
    this.monsterProvoked(t, m, by);
    if (m.nextAttackAt < now) m.nextAttackAt = now + 500; // kurz zusammenzucken, dann zurückschlagen
    if (t.hp > 0) this.beetleHurt(t, m, by, now);
  }

  // ------------------------------------------------------------ Käfer

  private setForm(e: Entity, m: MonsterData, form: MonsterForm): void {
    m.form = form;
    this.broadcast({ t: 'form', id: e.id, form: { ...form } });
  }

  /** Eingraben: erst Krumen, dann als Erdhügel weiter; auf der Flucht weg von `from`. */
  private startBurrow(e: Entity, m: MonsterData, now: number, from: number | null): void {
    if (e.walk) this.stopWalk(e);
    m.burrowFlee = from;
    if (from !== null) m.target = null;
    m.formUntil = now + DIG_IN_MS;
    this.setForm(e, m, { ...m.form, burrow: 'in', at: now, ms: DIG_IN_MS });
  }

  /** Ziel eines Tunnels: auf der Flucht weg vom Angreifer, sonst irgendwo rund ums Zuhause. */
  private tunnelDest(e: Entity, m: MonsterData, from: Entity | undefined, cells: number): [number, number] | null {
    for (let tries = 0; tries < 10; tries++) {
      let x: number, y: number;
      if (from) {
        const dx = e.x - from.x || (this.rand() - 0.5), dy = e.y - from.y || (this.rand() - 0.5), n = Math.hypot(dx, dy) || 1;
        const a = Math.atan2(dy / n, dx / n) + (this.rand() - 0.5) * (0.6 + tries * 0.25);
        x = e.x + Math.round(Math.cos(a) * cells);
        y = e.y + Math.round(Math.sin(a) * cells);
      } else {
        const a = this.rand() * Math.PI * 2, r = cells * (0.6 + this.rand() * 0.4);
        x = m.home[0] + Math.round(Math.cos(a) * r);
        y = m.home[1] + Math.round(Math.sin(a) * r);
      }
      if (isWalkable(this.map, x, y) && cheb(x, y, m.home[0], m.home[1]) <= m.def.leash && (x !== e.x || y !== e.y)) return [x, y];
    }
    return null;
  }

  /** Graben, Tunnel, Bällchen holen, Einrollen und Rollen. Gibt true zurück, solange der Käfer damit beschäftigt ist. */
  private beetleTick(e: Entity, m: MonsterData, now: number): boolean {
    const f = m.form, d = m.def;
    if (f.burrow === 'in') {
      if (now < m.formUntil) return true;
      const from = m.burrowFlee !== null ? this.entities.get(m.burrowFlee) : undefined;
      const dest = this.tunnelDest(e, m, from, from ? 7 : 6);
      this.setForm(e, m, { ...f, burrow: 'under', at: now, ms: undefined });
      m.formUntil = now + 10_000; // spätestens dann wieder auftauchen
      if (dest) this.walkTo(e, dest[0], dest[1]);
      return true;
    }
    if (f.burrow === 'under') {
      if (e.walk && now < m.formUntil) return true;
      if (e.walk) this.stopWalk(e);
      m.formUntil = now + DIG_OUT_MS;
      this.setForm(e, m, { ...f, burrow: 'out', at: now, ms: DIG_OUT_MS });
      return true;
    }
    if (f.burrow === 'out') {
      if (now < m.formUntil) return true;
      const { burrow: _b, at: _a, ms: _m, ...rest } = f;
      this.setForm(e, m, rest);
      m.burrowFlee = null;
      m.nextMoveAt = now + 2000 + this.rand() * 3000;
      return true;
    }
    if (f.curl) {
      if (f.roll) {
        if (e.walk) return true;
        // Rollangriff angekommen: stoßen, dann kurz eingerollt liegen bleiben
        if (m.rollStrike !== null) {
          const t = this.entities.get(m.rollStrike);
          if (t?.player && !t.dead && cheb(e.x, e.y, t.x, t.y) <= 1) this.monsterStrike(e, m, t, now, d.rollCharge?.factor ?? 1, 'rollangriff');
          if (e.dead) return true;
          m.rollStrike = null;
          m.curlUntil = now + 600;
        }
        m.speed = undefined;
        this.setForm(e, m, { ...f, roll: false });
        return true;
      }
      if (now < m.curlUntil) return true;
      // nach dem Einrollen ein Stück wegrollen
      if (m.rollAway > 0) {
        const from = m.rollFrom !== null ? this.entities.get(m.rollFrom) : undefined;
        const dest = this.tunnelDest(e, m, from, m.rollAway);
        m.rollAway = 0;
        if (dest) {
          m.speed = ROLL_MS_PER_CELL;
          this.setForm(e, m, { ...f, roll: true });
          this.walkTo(e, dest[0], dest[1]);
          return true;
        }
      }
      const { curl: _c, roll: _r, ...rest } = f;
      this.setForm(e, m, rest);
      return false;
    }
    // Kullerkäfer: erst fliehen, dann das Bällchen holen
    if (f.ball) {
      if (now < m.fleeUntil) {
        m.target = null;
        return true;
      }
      // am Bällchen (oder direkt daneben) angekommen: aufnehmen und weiterschieben
      if (cheb(e.x, e.y, f.ball[0], f.ball[1]) <= 1 && !e.walk) {
        const { ball: _b, ...rest } = f;
        this.setForm(e, m, rest);
        return false;
      }
      if (!e.walk) {
        const path = findPath(this.map, e.x, e.y, f.ball[0], f.ball[1]);
        if (path && path.length) this.startWalk(e, path, now);
        else {
          const { ball: _b, ...rest } = f;
          this.setForm(e, m, rest);
          return false;
        }
      }
      return true;
    }
    // in Ruhe ab und zu unter der Erde weiterwandern
    if (d.burrow && m.target === null && !e.walk && this.rand() < (d.burrow.tunnelPerMin * TICK_MS) / 60_000) {
      this.startBurrow(e, m, now, null);
      return true;
    }
    return false;
  }

  /** Getroffen: Bällchen fallen lassen, einrollen oder sich auf der Flucht eingraben. */
  private beetleHurt(t: Entity, m: MonsterData, by: Entity, now: number): void {
    const d = m.def, f = m.form;
    if (f.burrow || f.out || f.heap || m.transform) return;
    if (d.duck && !f.duck && this.rand() < d.duck.onHit) {
      m.duckUntil = now + d.duck.ms;
      if (t.walk) this.stopWalk(t);
      this.setForm(t, m, { ...f, duck: true });
      return;
    }
    if (d.blink && !m.blinked && t.hp <= t.maxHp * d.blink.atShare) {
      m.blinked = true;
      m.outUntil = now + d.blink.ms;
      if (t.walk) this.stopWalk(t);
      this.setForm(t, m, { ...f, out: true });
      this.broadcast({ t: 'effect', kind: 'wispout', x: t.x + 0.5, y: t.y + 0.5, ms: 900 });
      return;
    }
    if (d.ballDrop && !f.ball && !f.ballAway) {
      this.setForm(t, m, { ...f, ball: [t.x, t.y] });
      m.fleeUntil = now + d.ballDrop.fleeMs;
      m.target = null;
      const dest = this.tunnelDest(t, m, by, 4);
      if (dest) this.walkTo(t, dest[0], dest[1]);
      return;
    }
    const share = t.hp / t.maxHp;
    const c = d.curl;
    if (c && !f.curl && ((c.atShare !== undefined && !m.curlUsed && share <= c.atShare) || (c.onHit !== undefined && this.rand() < c.onHit))) {
      if (c.atShare !== undefined && share <= c.atShare) m.curlUsed = true;
      if (t.walk) this.stopWalk(t);
      m.curlUntil = now + c.ms;
      m.rollAway = c.rollCells;
      m.rollFrom = by.id;
      this.setForm(t, m, { ...f, curl: true, roll: false });
      return;
    }
    if (d.burrow?.fleeShare && !m.fledOnce && !f.curl && share < d.burrow.fleeShare) {
      m.fledOnce = true;
      this.startBurrow(t, m, now, by.id);
    }
  }

  /** Getarnter Hutling springt auf. */
  private reveal(e: Entity, m: MonsterData, now: number): void {
    const { hidden: _h, ...rest } = m.form;
    this.setForm(e, m, rest);
    m.rehideAt = now + 8000;
  }

  /** Pilze, auch ohne Ziel: Leuchtling heilt Pilze in der Nähe. */
  private pilzTick(e: Entity, m: MonsterData, now: number): void {
    // Moosknorz: wächst wieder zusammen, wenn ihn eine Weile niemand trifft
    const rg = m.def.regen;
    if (rg && e.hp < e.maxHp && now - m.hurtAt >= rg.afterMs && now >= m.regenAt) {
      m.regenAt = now + 1000;
      const amount = Math.min(e.maxHp - e.hp, Math.max(1, Math.round(e.maxHp * rg.sharePerSec)));
      e.hp += amount;
      this.broadcast({ t: 'heal', id: e.id, amount, hp: e.hp, maxHp: e.maxHp });
    }
    const h = m.def.healAura;
    if (!h) return;
    if (m.healAt === 0) m.healAt = now + h.everyMs;
    if (now < m.healAt) return;
    m.healAt = now + h.everyMs;
    let any = false;
    for (const o of this.entities.values()) {
      if (!o.mon || o.mon.ally || o.dead || o.hp >= o.maxHp || o.mon.def.assistGroup?.group !== m.def.assistGroup?.group || cheb(o.x, o.y, e.x, e.y) > h.radius) continue;
      const amount = Math.max(1, Math.round(o.maxHp * h.share));
      o.hp = Math.min(o.maxHp, o.hp + amount);
      this.broadcast({ t: 'heal', id: o.id, amount, hp: o.hp, maxHp: o.maxHp });
      any = true;
    }
    if (any) this.broadcast({ t: 'effect', kind: 'glow', x: e.x + 0.5, y: e.y + 0.5, ms: 1200 });
  }

  /** Wurzeln: halten das Ziel (oder alle Figuren in Reichweite) kurz fest. */
  private rootTick(e: Entity, m: MonsterData, t: Entity, now: number): void {
    const r = m.def.roots;
    if (!r || !t.player) return;
    if (m.rootAt === 0) m.rootAt = now + r.everyMs * 0.5;
    if (now < m.rootAt || cheb(e.x, e.y, t.x, t.y) > r.range) return;
    m.rootAt = now + r.everyMs;
    let targets = r.aoe ? [...this.entities.values()].filter((o) => o.player && !o.dead && cheb(o.x, o.y, e.x, e.y) <= r.range) : [t];
    e.dir = directionTo(e.x, e.y, t.x, t.y);
    this.broadcast({ t: 'attack', id: e.id, target: t.id, dir: e.dir, skill: 'wurzeln' });
    // Wurzelschlag: Wurzeln brechen in gerader Linie zum Ziel (und darüber hinaus) aus dem Boden;
    // wer auf der Linie steht, wird festgehalten
    if (r.line) {
      const line = rootLine(e.x, e.y, t.x, t.y, r.range);
      line.forEach(([x, y], i) => this.later.push({ at: now + i * 70, fn: () => this.broadcast({ t: 'effect', kind: 'rootline', x: x + 0.5, y: y + 0.5, ms: 1100 }) }));
      const on = new Set(line.map(([x, y]) => x * 10_000 + y));
      targets = [...this.entities.values()].filter((o) => o.player && !o.dead && on.has(o.x * 10_000 + o.y));
    }
    for (const o of targets) {
      if (this.enduring(o.player!, now)) continue;
      o.player!.rootUntil = now + r.ms;
      if (o.walk) this.stopWalk(o);
      this.broadcast({ t: 'effect', kind: 'roots', x: o.x + 0.5, y: o.y + 0.5, ms: r.ms });
      o.player!.conn.send({ t: 'info', text: 'Wurzeln halten dich fest!' });
    }
  }

  /** Ballenstoß, Rollangriff und Kugelmauer gegen das Ziel. */
  private beetleAbility(e: Entity, m: MonsterData, t: Entity, now: number): void {
    const d = m.def, f = m.form, dist = cheb(e.x, e.y, t.x, t.y);
    const bs = d.ballShot;
    if (bs && t.player) {
      if (m.shotAt === 0) m.shotAt = now + bs.everyMs * 0.5;
      if (!f.ballAway && !f.ball && now >= m.shotAt && dist >= 2 && dist <= bs.range) {
        m.shotAt = now + bs.everyMs;
        const to: [number, number] = [t.x, t.y], ms = dist * BALL_MS_PER_CELL, tid = t.id;
        if (e.walk) this.stopWalk(e);
        e.dir = directionTo(e.x, e.y, t.x, t.y);
        this.broadcast({ t: 'attack', id: e.id, target: t.id, dir: e.dir, skill: 'ballenstoss' });
        this.broadcast({ t: 'ballshot', id: e.id, to, ms });
        this.setForm(e, m, { ...f, ballAway: true });
        this.later.push({ at: now + ms, fn: () => {
          const tt = this.entities.get(tid);
          if (e.dead || !this.entities.has(e.id) || !tt?.player || tt.dead || cheb(tt.x, tt.y, to[0], to[1]) > 1) return;
          const before = tt.hp;
          this.monsterStrike(e, m, tt, this.now(), bs.factor, 'ballenstoss');
          if (tt.hp >= before || tt.dead) return;
          const p = tt.player;
          if (bs.slowMs && !this.unslowable(p, this.now())) {
            p.slowUntil = this.now() + bs.slowMs;
            p.slowFactor = 1.8;
            p.conn.send({ t: 'info', text: 'Vom Ballen getroffen – du bist kurz langsamer.' });
          }
          if (bs.bleed) {
            p.bleedKind = 'bluten';
            p.bleedUntil = this.now() + bs.bleed.ms;
            p.bleedPerSec = this.resisted(p, bs.bleed.perSec);
            p.bleedNextAt = this.now() + 1000;
            p.conn.send({ t: 'info', text: 'Dornen! Du blutest.' });
          }
        } });
        this.later.push({ at: now + ms * 2, fn: () => {
          if (!this.entities.has(e.id) || e.dead) return;
          const { ballAway: _a, ...rest } = m.form;
          this.setForm(e, m, rest);
        } });
        return;
      }
    }
    const rc = d.rollCharge;
    if (rc && t.player && !f.curl) {
      if (m.rollAt === 0) m.rollAt = now + rc.everyMs * 0.5;
      if (now >= m.rollAt && dist >= 2 && dist <= rc.range) {
        const [ox, oy] = this.walkOrigin(e);
        const path = findPath(this.map, ox, oy, t.x, t.y);
        if (path) {
          while (path.length && cheb(path[path.length - 1][0], path[path.length - 1][1], t.x, t.y) < 1) path.pop();
          m.rollAt = now + rc.everyMs;
          m.rollStrike = t.id;
          m.rollAway = 0;
          m.speed = ROLL_MS_PER_CELL;
          this.setForm(e, m, { ...f, curl: true, roll: true });
          this.startWalk(e, path, now);
          return;
        }
      }
    }
    const wl = d.wall;
    if (wl && t.player) {
      if (m.wallAt === 0) m.wallAt = now + wl.everyMs * 0.5;
      if (now >= m.wallAt && dist >= 3) {
        m.wallAt = now + wl.everyMs;
        // quer zur Linie zwischen ihm und dem Ziel, auf halbem Weg
        const mx = Math.round((e.x + t.x) / 2), my = Math.round((e.y + t.y) / 2);
        const dx = Math.sign(t.x - e.x), dy = Math.sign(t.y - e.y);
        const [px, py] = dx !== 0 && dy !== 0 ? [dx, -dy] : [dy, dx];
        for (let i = 0; i < wl.count; i++) {
          const k = i - (wl.count - 1) / 2;
          const x = mx + Math.round(px * k), y = my + Math.round(py * k);
          if (!isWalkable(this.map, x, y)) continue;
          this.spawnMonster(wl.id, [x, y], true, true, (ne) => {
            const n = ne.mon!;
            n.target = t.id;
            n.curlUntil = now + 6000;
            n.form = { curl: true };
          });
        }
      }
    }
  }

  /** Angegriffen (getroffen oder nicht): Angreifer ins Visier nehmen, Artgenossen rufen. */
  private monsterProvoked(t: Entity, m: MonsterData, by: Entity): void {
    if (m.target === null) m.target = by.id;
    if (m.form.hidden) this.reveal(t, m, this.now());
    // Gruppenhilfe: alle aus derselben Gruppe in Reichweite (z. B. alle Käfer)
    const grp = m.def.assistGroup;
    if (grp) {
      for (const o of this.entities.values()) {
        if (o === t || o.dead || !o.mon || o.mon.target !== null || o.mon.def.assistGroup?.group !== grp.group) continue;
        if (cheb(o.x, o.y, t.x, t.y) <= grp.range) o.mon.target = by.id;
      }
    }
    if (!m.def.assist) return;
    for (const o of this.entities.values()) {
      if (o === t || o.dead || !o.mon || o.mon.def.id !== m.def.id || o.mon.target !== null) continue;
      if (cheb(o.x, o.y, t.x, t.y) <= ASSIST_RANGE) o.mon.target = by.id;
    }
  }

  /** Gegner fällt um: Erfahrung nach Schadensanteil, Beute fliegt in alle Richtungen – wer zuerst kommt. */
  private monsterDie(t: Entity, m: MonsterData, now: number): void {
    if (t.walk) t.walk = null;
    m.target = null;
    if (Object.keys(m.form).length) this.setForm(t, m, {});
    m.speed = undefined;
    m.removeAt = now + MONSTER_CORPSE_MS;
    const total = [...m.damage.values()].reduce((a, b) => a + b, 0) || 1;
    // Gruppen: Der Schadensanteil aller Mitglieder kommt in einen Topf und wird gleichmäßig auf alle
    // lebenden Mitglieder auf dieser Karte verteilt – auch auf die, die gerade nicht mitgekämpft haben
    const pots = new Map<string, { share: number; ids: number[] }>();
    for (const [pid, dmg] of m.damage) {
      const mates = this.partyMates?.(pid) ?? null;
      const ids = mates && mates.length > 1 ? mates : [pid];
      const key = [...ids].sort((a, b) => a - b).join(',');
      const pot = pots.get(key) ?? { share: 0, ids };
      pot.share += dmg / total;
      pots.set(key, pot);
    }
    for (const pot of pots.values()) {
      const alive = pot.ids.map((id) => this.entities.get(id)).filter((pe): pe is Entity => !!pe?.player && !pe.dead);
      for (const pe of alive) {
        const share = pot.share / alive.length;
        this.gainExp(pe, Math.max(1, Math.round(m.def.exp.base * share)), Math.max(1, Math.round(m.def.exp.job * share)));
      }
    }
    for (const d of rollDrops(m.def.drops, this.rand)) this.tossItem(d.itemId, d.count, t.x + 0.5, t.y + 0.5, d);
    // Sammler: alles noch nicht Verdaute fällt wieder heraus
    for (const s of m.stomach) if (s.digestAt > now) this.tossItem(s.itemId, s.count, t.x + 0.5, t.y + 0.5, s.extra);
    m.stomach = [];
    m.lootTarget = null;
  }

  /** Figur fällt um: Gegner lassen ab, Wiederbelebung am Startpunkt auf Wunsch. */
  private playerDie(e: Entity, p: PlayerData): void {
    e.dead = true;
    e.hp = 0;
    if (e.walk) this.stopWalk(e);
    p.target = null;
    p.pickup = null;
    p.pendingSkill = null;
    this.stopCast(e, p);
    p.boarding = undefined;
    if (p.ride) {
      p.ride = undefined;
      this.broadcast({ t: 'ride', id: e.id, basket: null });
    }
    p.blessings = {};
    for (const o of this.entities.values()) if (o.mon?.target === e.id) o.mon.target = null;
    // Umfallen kostet 1 % der Erfahrung, die zum nächsten Level fehlt; ein Level geht dabei nie verloren
    const lose = (need: number, have: number): number => (need > 0 ? Math.min(have, Math.ceil(need * DEATH_EXP_SHARE)) : 0);
    const lostBase = lose(baseExpToNext(p.baseLevel), p.baseExp);
    const lostJob = lose(jobExpToNext(p.job, p.jobLevel), p.jobExp);
    p.baseExp -= lostBase;
    p.jobExp -= lostJob;
    this.broadcast({ t: 'dead', id: e.id });
    const lost = lostBase || lostJob ? ` Verloren: ${lostBase} Base-EXP · ${lostJob} Job-EXP.` : '';
    p.conn.send({ t: 'info', text: `Du bist umgefallen.${lost}` });
    this.sendSelf(e);
  }

  private respawnPlayer(e: Entity, p: PlayerData): void {
    const s = this.map.playerSpawn;
    e.dead = false;
    e.x = s.x;
    e.y = s.y;
    e.dir = 4;
    e.headDir = 4;
    e.hp = Math.max(1, Math.round(e.maxHp * RESPAWN_SHARE));
    p.sp = Math.round(p.derived.maxSp * RESPAWN_SHARE);
    p.protectedUntil = this.now() + RESPAWN_PROTECT_MS;
    this.broadcast({ t: 'revive', id: e.id, hp: e.hp, maxHp: e.maxHp });
    this.broadcast({ t: 'stop', id: e.id, x: e.x, y: e.y, dir: e.dir });
    this.sendSelf(e);
  }

  // ------------------------------------------------------------ Gegenstände

  /** Legt einen Gegenstand in die Taschen; Stapelbares kommt auf einen vorhandenen Stapel. */
  private addItem(p: PlayerData, itemId: string, count: number, extra: ItemExtra = {}): InvItem {
    const def = ITEMS[itemId];
    const existing = def?.stack ? p.inventory.find((i) => i.itemId === itemId) : undefined;
    if (existing) {
      existing.count += count;
      return existing;
    }
    const item: InvItem = { uid: p.nextUid++, itemId, count, ...extraOf(extra) };
    p.inventory.push(item);
    return item;
  }

  private weightOf(p: PlayerData): number {
    let sum = 0;
    for (const i of [...p.inventory, ...Object.values(p.equipment)]) if (i) sum += (ITEMS[i.itemId]?.weight ?? 0) * i.count;
    return sum;
  }

  private carryLimit(p: PlayerData): number {
    return maxWeight(p.stats.str);
  }

  /** Ausrüstung auf Werte und Aussehen übertragen. */
  /** Werte-Boni und feste Max-HP aus allem, was angelegt ist */
  private gearBonus(p: PlayerData): { bonus: Partial<Stats>; maxHp: number; maxSp: number } {
    const bonus: Partial<Stats> = { ...p.coreFx.bonus };
    let maxHp = p.coreFx.maxHp, maxSp = p.coreFx.maxSp;
    // Job-Boni kommen erst mit der echten Klasse
    for (const [k, v] of Object.entries(jobBonus(p.job, p.jobLevel)) as [StatKey, number][]) bonus[k] = (bonus[k] ?? 0) + v;
    // Segen und Beschwingen
    const segen = this.blessed(p, 'segen'), quick = this.blessed(p, 'beschwingen');
    if (segen) for (const k of ['str', 'int', 'dex'] as const) bonus[k] = (bonus[k] ?? 0) + segen;
    if (quick) bonus.agi = (bonus.agi ?? 0) + hasteAgi(quick);
    for (const i of Object.values(p.equipment)) {
      const d = i ? ITEMS[i.itemId] : undefined;
      if (!d) continue;
      maxHp += d.maxHp ?? 0;
      maxSp += d.maxSp ?? 0;
      for (const [k, v] of Object.entries(d.bonus ?? {}) as [StatKey, number][]) bonus[k] = (bonus[k] ?? 0) + v;
    }
    return { bonus, maxHp, maxSp };
  }

  private deriveFor(e: Entity, p: PlayerData): Derived {
    const g = this.gearBonus(p);
    // Schwert- und Zweihandkunde: fester Angriff mit der passenden Waffe
    const w = e.look?.weapon;
    const mastery = MASTERY_ATK * (w === 'dagger' || w === 'zahndolch' || w === 'sword' || w === 'fahlzahn' || w === 'zackenklinge' ? (p.skills.schwertkunde ?? 0) : w === 'greatsword' || w === 'sturmklinge' ? (p.skills.zweihandkunde ?? 0) : 0)
      + (w && CLUBS.has(w) ? CLUB_MASTERY_ATK * (p.skills.keulenkunde ?? 0) : 0);
    const fx = p.coreFx, grow = JOB_GROWTH[p.job], perks = jobPerks(p.job, p.jobLevel);
    return derive({
      hpFactor: grow.hp * (1 + perks.hp), spFactor: grow.sp * (1 + perks.sp), atkPct: perks.atk, regenPct: perks.regen, spRegenPct: perks.spRegen,
      baseLevel: p.baseLevel, stats: p.stats, weaponAtk: p.weaponAtk, armorDef: p.armorDef, weapon: w, bonus: g.bonus, maxHpBonus: g.maxHp, maxSpBonus: g.maxSp, masteryAtk: mastery,
      atkBonus: fx.atk, hitBonus: fx.hit, fleeBonus: fx.flee, critBonus: fx.crit, speedBonus: fx.aspd + perks.aspd + ((p.frenzyUntil ?? 0) > this.now() ? (fx.frenzy?.pct ?? 0) : 0),
    });
  }

  private applyGear(e: Entity, announce = true): void {
    const p = e.player!;
    const eq = p.equipment;
    p.weaponAtk = eq.right ? (ITEMS[eq.right.itemId]?.atk ?? 0) : 0;
    // Kerne in allem, was angelegt ist (nur dort, wo sie hineinpassen)
    p.coreFx = emptyCoreTotals();
    for (const i of Object.values(eq)) for (const c of i?.cores ?? []) if (CORES[c]) addCore(p.coreFx, CORES[c]);
    // Ausrüstung mit Giftschutz (Pestmaske) zählt wie ein Kern mit Widerstand
    // und Ausrüstung mit festem Angriff oder Ausweichen (Rattenzahnkette, Läuferschuhe, …) ebenso
    p.slowImmune = false;
    for (const i of Object.values(eq)) {
      const d = i ? ITEMS[i.itemId] : undefined;
      if (!d) continue;
      if (d.poisonResist) p.coreFx.poisonResist = 1 - (1 - p.coreFx.poisonResist) * (1 - d.poisonResist);
      p.coreFx.atk += d.atkBonus ?? 0;
      p.coreFx.flee += d.flee ?? 0;
      p.coreFx.hit += d.hit ?? 0;
      if (d.slowImmune) p.slowImmune = true;
    }
    p.armorDef = Object.values(eq).reduce((sum, i) => sum + (i ? (ITEMS[i.itemId]?.def ?? 0) : 0), 0) + p.coreFx.def;
    const icon = <K extends string>(slot: EquipSlot, key: K): string | undefined => {
      const ic = eq[slot] ? (ITEMS[eq[slot]!.itemId]?.icon as Record<string, string> | undefined) : undefined;
      return ic?.[key];
    };
    e.look = sanitizeLook({
      ...e.look,
      weapon: icon('right', 'weapon') ?? 'none',
      shield: icon('left', 'shield') ?? 'none',
      top: icon('top', 'top') ?? 'none',
      mid: icon('mid', 'mid') ?? 'none',
      low: icon('low', 'low') ?? 'none',
      outfit: JOB_OUTFIT[p.job],
    });
    const hpRatio = e.maxHp > 0 ? e.hp / e.maxHp : 1;
    const spRatio = p.derived.maxSp > 0 ? p.sp / p.derived.maxSp : 1;
    p.derived = this.deriveFor(e, p);
    e.maxHp = p.derived.maxHp;
    e.hp = Math.max(1, Math.round(e.maxHp * hpRatio));
    p.sp = Math.round(p.derived.maxSp * spRatio);
    if (announce) {
      this.broadcast({ t: 'look', id: e.id, look: { ...e.look } });
      this.sendSelf(e);
    }
  }

  private equip(e: Entity, p: PlayerData, uid: number): void {
    const idx = p.inventory.findIndex((i) => i.uid === uid);
    if (idx < 0) return;
    const item = p.inventory[idx];
    const def = ITEMS[item.itemId];
    const slots = def ? slotsFor(def) : [];
    if (slots.length === 0) {
      p.conn.send({ t: 'info', text: `${def?.name ?? 'Das'} kann man nicht anlegen.` });
      return;
    }
    if (!canWear(def, p.job)) {
      p.conn.send({ t: 'info', text: `${def.name} kann ein Novice noch nicht führen – erst nach dem Jobwechsel.` });
      return;
    }
    const slot = slots.find((s) => !p.equipment[s]) ?? slots[0];
    // Zweihandwaffen belegen beide Hände: was links liegt, kommt in die Taschen und umgekehrt
    if (slot === 'right' && isTwoHanded(def.id) && p.equipment.left) this.toBag(p, 'left');
    if (slot === 'left' && p.equipment.right && isTwoHanded(p.equipment.right.itemId)) this.toBag(p, 'right');
    if (p.equipment[slot]) this.toBag(p, slot);
    p.inventory.splice(idx, 1);
    p.equipment[slot] = item;
    this.applyGear(e);
  }

  private toBag(p: PlayerData, slot: EquipSlot): void {
    const item = p.equipment[slot];
    if (!item) return;
    delete p.equipment[slot];
    p.inventory.push(item);
  }

  private unequip(e: Entity, p: PlayerData, slot: EquipSlot): void {
    if (!p.equipment[slot]) return;
    this.toBag(p, slot);
    this.applyGear(e);
  }

  /** Wirft einen Gegenstand (aus den Taschen oder angelegt) vor sich auf den Boden. */
  private drop(e: Entity, p: PlayerData, msg: { uid?: number; slot?: EquipSlot; count?: number }): void {
    let item: InvItem | undefined;
    let fromSlot: EquipSlot | null = null;
    if (msg.slot && EQUIP_SLOTS.includes(msg.slot)) {
      item = p.equipment[msg.slot];
      fromSlot = msg.slot;
    } else item = p.inventory.find((i) => i.uid === msg.uid);
    if (!item) return;
    const count = Math.max(1, Math.min(item.count, Number.isInteger(msg.count) ? msg.count! : item.count));
    if (fromSlot) {
      delete p.equipment[fromSlot];
    } else if (count >= item.count) {
      p.inventory.splice(p.inventory.indexOf(item), 1);
    } else item.count -= count;
    this.tossItem(item.itemId, count, e.x + 0.5, e.y + 0.5, extraOf(item));
    if (fromSlot) this.applyGear(e);
    else this.sendSelf(e);
  }

  /**
   * Wirft einen Gegenstand von einem Punkt aus (Figur oder Gegner) in eine zufällige Richtung,
   * 0 bis 1,5 Meter weit, auf eine begehbare Stelle. Der Client zeigt den Bogen.
   */
  tossItem(itemId: string, count: number, ox: number, oy: number, extra: ItemExtra = {}): GroundItem {
    let x = ox, y = oy;
    for (let tries = 0; tries < 8; tries++) {
      const a = this.rand() * Math.PI * 2, d = this.rand() * TOSS_RANGE;
      const tx = ox + Math.cos(a) * d, ty = oy + Math.sin(a) * d;
      if (isWalkable(this.map, Math.floor(tx), Math.floor(ty))) {
        x = tx;
        y = ty;
        break;
      }
    }
    return this.spawnGround(itemId, count, x, y, this.now() + GROUND_DESPAWN_MS, null, [ox, oy], extra);
  }

  private spawnGround(itemId: string, count: number, x: number, y: number, despawnAt: number, spot: number | null, toss?: [number, number], extra: ItemExtra = {}): GroundItem {
    // auf Zentimeter gerundet: reicht für die Lage und hält die Nachrichten klein
    const g = { id: this.nextGroundId++, itemId, count, x: Math.round(x * 100) / 100, y: Math.round(y * 100) / 100, despawnAt, spot, ...extraOf(extra) };
    this.ground.set(g.id, g);
    if (this.ground.size > MAX_GROUND_ITEMS) this.trimGround();
    this.broadcast({ t: 'groundAdd', item: { ...this.groundView(g), ...(toss ? { toss } : {}) } });
    return g;
  }

  /** Zu viel auf der Karte: das Älteste (nicht die festen Fundstellen) verschwindet zuerst. */
  private trimGround(): void {
    for (const old of this.ground.values()) {
      if (this.ground.size <= MAX_GROUND_ITEMS) break;
      if (old.spot !== null) continue;
      this.ground.delete(old.id);
      this.broadcast({ t: 'groundRemove', id: old.id });
    }
  }

  private groundView(g: GroundItem): GroundItem {
    return { id: g.id, itemId: g.itemId, count: g.count, x: g.x, y: g.y, ...extraOf(g) };
  }

  /** Hinlaufen und aufheben, sobald die Figur daneben steht. */
  private tryPickup(e: Entity, p: PlayerData): void {
    const g = p.pickup !== null ? this.ground.get(p.pickup) : undefined;
    if (!g) {
      p.pickup = null;
      return;
    }
    const [gx, gy] = groundCell(g);
    if (cheb(e.x, e.y, gx, gy) <= 1) {
      p.pickup = null;
      if (e.walk) this.stopWalk(e);
      const extra = (ITEMS[g.itemId]?.weight ?? 0) * g.count;
      if (this.weightOf(p) + extra > this.carryLimit(p)) {
        p.conn.send({ t: 'info', text: 'Das ist zu schwer. Du trägst schon zu viel.' });
        return;
      }
      this.addItem(p, g.itemId, g.count, g);
      this.ground.delete(g.id);
      this.broadcast({ t: 'groundRemove', id: g.id });
      // vom Baum: der nächste fällt frühestens nach der üblichen Zeit
      if (g.spot !== null) this.spots[g.spot].nextAt = Math.max(this.spots[g.spot].nextAt, this.now() + APPLE_DROP_MS);
      p.conn.send({ t: 'info', text: `Aufgehoben: ${itemDisplayName(g)}${g.count > 1 ? ` × ${g.count}` : ''}` });
      this.broadcast({ t: 'stoop', id: e.id });
      this.sendSelf(e);
      return;
    }
    const end = e.walk ? e.walk.path[e.walk.path.length - 1] : null;
    if (!end || cheb(end[0], end[1], gx, gy) > 1) this.walkTo(e, gx, gy);
  }

  // ------------------------------------------------------------ Laden

  /** Hinlaufen und den Laden öffnen, sobald die Figur nah genug bei der Händlerin steht. */
  // ------------------------------------------------------------ Gespräche und Aufgaben

  /** Gespräch mit einer Figur führen: ansprechen (option null) oder eine Antwort geben. */
  private converse(e: Entity, p: PlayerData, n: Entity, option: string | null): void {
    const who = n.npc!.shop;
    const talker = TALKERS[who];
    p.dialog = null;
    const step = dialogFor(who, option, {
      job: p.job,
      jobLevel: p.jobLevel,
      mapId: this.map.id,
      quest: (id) => p.quests[id] ?? 0,
      setQuest: (id, v) => {
        p.quests[id] = v;
      },
      rest: () => {
        e.hp = e.maxHp;
        p.sp = p.derived.maxSp;
        this.broadcast({ t: 'heal', id: e.id, amount: 0, hp: e.hp, maxHp: e.maxHp });
        this.broadcast({ t: 'effect', kind: 'glow', x: e.x + 0.5, y: e.y + 0.5, ms: 900 });
        this.sendSelf(e);
      },
      changeJob: (job) => this.changeJob(e, p, job),
      warp: (map, x, y, dir) => this.warp(e, map, x, y, dir),
      board: (station) => {
        if (this.map.id === 'klapperschlucht') p.boarding = station;
      },
    });
    if (!step || !talker) return;
    p.dialog = { npc: n.id, options: step.options.map((o) => o.id) };
    p.conn.send({ t: 'dialog', npc: n.id, name: talker.name, role: talker.role, text: step.text, options: step.options });
  }

  private answer(e: Entity, p: PlayerData, npc: unknown, option: unknown): void {
    const d = p.dialog;
    if (!d || d.npc !== npc || typeof option !== 'string' || !d.options.includes(option)) return;
    if (npc === e.id) {
      if (!e.dead) this.skillChoice(e, p, option);
      return;
    }
    const n = this.entities.get(d.npc);
    // Wer weggelaufen ist, führt das Gespräch nicht weiter
    if (!n?.npc || e.dead || cheb(e.x, e.y, n.x, n.y) > SHOP_RANGE + 1) {
      p.dialog = null;
      return;
    }
    this.converse(e, p, n, option);
  }

  /** Echter Jobwechsel (nach einer Prüfung): neue Klasse ab Job-Level 1, Novizen-Fertigkeiten bleiben. */
  private changeJob(e: Entity, p: PlayerData, job: string): boolean {
    if (!isJob(job) || job === p.job || p.job !== 'Novice') return false;
    p.job = job;
    p.jobLevel = 1;
    p.jobExp = 0;
    // Isoldes Geschenk zum Einstand: der Lichtstrahl
    if (job === 'Heiler') p.skills.lichtstrahl = 1;
    for (const slot of EQUIP_SLOTS) {
      const it = p.equipment[slot];
      if (it && !canWear(ITEMS[it.itemId], p.job)) this.toBag(p, slot);
    }
    this.applyGear(e, false);
    e.hp = e.maxHp;
    p.sp = p.derived.maxSp;
    this.broadcast({ t: 'look', id: e.id, look: { ...e.look! } });
    this.broadcast({ t: 'heal', id: e.id, amount: 0, hp: e.hp, maxHp: e.maxHp });
    this.broadcast({ t: 'levelup', id: e.id, kind: 'job', level: 1 });
    this.broadcast({ t: 'effect', kind: 'glow', x: e.x + 0.5, y: e.y + 0.5, ms: 1400 });
    p.conn.send({ t: 'info', text: `Du bist jetzt ${job}!` });
    this.sendSelf(e);
    return true;
  }

  /** Darf die Figur durch diesen Ausgang? Der Brandungslauf ist nur für Prüflinge und Schwertkämpfer. */
  private mayPass(e: Entity, to: string): boolean {
    const p = e.player;
    if (!p) return true;
    // Almas Weg: weiter geht es erst, wenn der Teil davor geschafft ist; zurück immer
    if (isWegMap(this.map.id)) {
      const part = WEG_MAPS.indexOf(this.map.id) + 1;
      const onward = isWegMap(to) || (part === 3 && e.y < this.map.height / 2);
      if (!onward || p.job !== 'Novice' || (p.quests[QUEST_HEILER] ?? 0) > part) return true;
      p.conn.send({ t: 'info', text: ['Die Tür ist noch verschlossen. Bring deine Flamme zur letzten Laterne.', 'Erst müssen alle Kranken versorgt sein.', 'Dahinter ist nur Nebel. Der Morgen kommt erst noch.'][part - 1] });
      return false;
    }
    if (to !== 'brandungslauf') return true;
    const q = p.quests[QUEST_SCHWERT] ?? 0;
    if (p.job === 'Schwertkämpfer' || (p.job === 'Novice' && (q === 1 || q === 2))) return true;
    p.conn.send({ t: 'info', text: 'Hauke: „Halt! Hinaus in den Brandungslauf geht es nur mit Erlaubnis der Gilde.“' });
    return false;
  }

  /**
   * Brandungslauf: Brecher brechen im festen Takt. Wer dann in ihrer Bahn steht, wird zum zuletzt
   * erreichten Wegstein gespült. Am Ziel ist die Prüfung bestanden.
   */
  private surfTick(now: number): void {
    const last = this.lastSurf || now;
    this.lastSurf = now;
    const broke = BREAKERS.filter((b) => breakerPhase(b, now) < breakerPhase(b, last) || now - last >= b.period);
    const blew = BLOWHOLES.filter((g) => breakerPhase(g, now) < breakerPhase(g, last) || now - last >= g.period);
    for (const e of this.entities.values()) {
      const p = e.player;
      if (!p || e.dead) continue;
      for (let k = CHECKPOINTS.length - 1; k > p.checkpoint; k--) if (e.x >= CHECKPOINTS[k].x) {
        p.checkpoint = k;
        p.conn.send({ t: 'info', text: 'Wegstein erreicht.' });
        break;
      }
      const inGoal = e.x >= GOAL.x0 && e.x <= GOAL.x1 && e.y >= GOAL.y0 && e.y <= GOAL.y1;
      if (inGoal && p.job === 'Novice' && p.quests[QUEST_SCHWERT] === 1) {
        p.quests[QUEST_SCHWERT] = 2;
        p.conn.send({ t: 'info', text: 'Geschafft! Du hast das Ende des Brandungslaufs erreicht. Sprich mit Hauke.' });
        this.broadcast({ t: 'effect', kind: 'glow', x: e.x + 0.5, y: e.y + 0.5, ms: 1200 });
      }
      if (inGoal) continue;
      const hit = broke.find((b) => e.x >= b.x0 && e.x <= b.x1);
      const spout = blew.find((g) => cheb(e.x, e.y, g.x, g.y) <= BLOWHOLE_REACH);
      if (!hit && !spout) continue;
      const c = CHECKPOINTS[p.checkpoint];
      this.broadcast({ t: 'effect', kind: 'splash', x: e.x + 0.5, y: e.y + 0.5, ms: 900 });
      e.walk = null;
      p.target = null;
      p.talk = null;
      p.pickup = null;
      e.x = c.x;
      e.y = c.y;
      e.dir = 6;
      e.headDir = 6;
      this.broadcast({ t: 'stop', id: e.id, x: e.x, y: e.y, dir: e.dir });
      p.conn.send({ t: 'info', text: hit ? 'Ein Brecher spült dich zurück zum Wegstein!' : 'Eine Fontäne aus dem Gischtloch wirft dich zurück zum Wegstein!' });
    }
  }

  private lastSurf = 0;

  private tryTalk(e: Entity, p: PlayerData): void {
    const n = p.talk !== null ? this.entities.get(p.talk) : undefined;
    if (!n?.npc) {
      p.talk = null;
      return;
    }
    if (cheb(e.x, e.y, n.x, n.y) <= SHOP_RANGE) {
      p.talk = null;
      if (e.walk) this.stopWalk(e);
      e.dir = directionTo(e.x, e.y, n.x, n.y);
      e.headDir = e.dir;
      this.broadcast({ t: 'face', id: e.id, dir: e.dir, head: e.headDir });
      if (this.weg?.give(e.id, n.id)) return;
      if (TALKERS[n.npc.shop]) {
        this.converse(e, p, n, null);
        return;
      }
      p.shopOpen = n.npc.shop;
      p.conn.send({ t: 'shop', shop: n.npc.shop, npc: n.id });
      return;
    }
    // Zur nächsten erreichbaren Zelle in Handelsreichweite laufen (z. B. vor die Theke; auf der
    // Händlerin selbst kann niemand stehen)
    const end = e.walk ? e.walk.path[e.walk.path.length - 1] : null;
    if (end && cheb(end[0], end[1], n.x, n.y) <= SHOP_RANGE) return;
    const spots: [number, number, number][] = [];
    for (let dy = -SHOP_RANGE; dy <= SHOP_RANGE; dy++)
      for (let dx = -SHOP_RANGE; dx <= SHOP_RANGE; dx++) {
        const x = n.x + dx, y = n.y + dy;
        if ((dx || dy) && isWalkable(this.map, x, y)) spots.push([x, y, Math.hypot(dx, dy) * 2 + Math.hypot(x - e.x, y - e.y)]);
      }
    spots.sort((a, b) => a[2] - b[2]);
    const [ox, oy] = this.walkOrigin(e);
    const reach = spots.find(([x, y]) => findPath(this.map, ox, oy, x, y));
    if (reach) this.walkTo(e, reach[0], reach[1]);
    else p.talk = null;
  }

  /** Der Laden, bei dem die Figur gerade steht (oder keiner); der zuletzt geöffnete hat Vorrang. */
  private shopNear(e: Entity): string | null {
    let found: string | null = null;
    for (const n of this.entities.values()) {
      if (!n.npc || cheb(e.x, e.y, n.x, n.y) > SHOP_RANGE + 1) continue;
      if (n.npc.shop === e.player?.shopOpen) return n.npc.shop;
      found ??= n.npc.shop;
    }
    return found;
  }

  /**
   * Kern einsetzen: ein Kern aus den Taschen in einen freien Sockel eines Gegenstands in den
   * Taschen (nicht angelegt). Der Kern sitzt danach für immer fest.
   */
  private socketCore(e: Entity, p: PlayerData, coreUid: unknown, targetUid: unknown): void {
    const core = p.inventory.find((i) => i.uid === coreUid);
    const target = p.inventory.find((i) => i.uid === targetUid);
    const c = core ? CORES[core.itemId] : undefined;
    const def = target ? ITEMS[target.itemId] : undefined;
    if (!core || !c || !target || !def || target === core) return;
    if (!coreFits(c.fits, def)) {
      p.conn.send({ t: 'info', text: `${c.name} passt nur in: ${CORE_FITS_LABEL[c.fits]}.` });
      return;
    }
    const used = target.cores?.length ?? 0;
    if (used >= socketsOf(target)) {
      p.conn.send({ t: 'info', text: socketsOf(target) ? `${itemDisplayName(target)} hat keinen freien Sockel mehr.` : `${def.name} hat keine Sockel.` });
      return;
    }
    core.count -= 1;
    if (core.count <= 0) p.inventory.splice(p.inventory.indexOf(core), 1);
    target.cores = [...(target.cores ?? []), c.id];
    this.broadcast({ t: 'effect', kind: 'glow', x: e.x + 0.5, y: e.y + 0.5, ms: 700 });
    p.conn.send({ t: 'info', text: `${c.name} sitzt fest: ${itemDisplayName(target)}` });
    this.sendSelf(e);
  }

  /** Verkaufen: nur aus den Taschen (nie angelegte Ausrüstung) und nur, was der Händler nimmt. */
  private sell(e: Entity, p: PlayerData, items: unknown): void {
    if (!this.shopNear(e) || !Array.isArray(items)) return;
    let total = 0, pieces = 0;
    for (const raw of items.slice(0, 100) as { uid?: unknown; count?: unknown }[]) {
      const item = p.inventory.find((i) => i.uid === raw?.uid);
      const price = item ? sellPriceOf(item) : undefined;
      const count = Number(raw?.count);
      if (!item || !price || !Number.isInteger(count) || count < 1) continue;
      const n = Math.min(count, item.count);
      item.count -= n;
      if (item.count <= 0) p.inventory.splice(p.inventory.indexOf(item), 1);
      total += n * price;
      pieces += n;
    }
    if (!pieces) return;
    p.gambila = Math.min(MAX_GAMBILA, p.gambila + total);
    p.conn.send({ t: 'info', text: `Verkauft: ${pieces} ${pieces === 1 ? 'Stück' : 'Stücke'} für ${formatGambila(total)} ${CURRENCY}.` });
    this.sendSelf(e);
  }

  /** Anfertigen lassen: Zutaten aus den Taschen gegen den fertigen Gegenstand. */
  private craft(e: Entity, p: PlayerData, index: unknown): void {
    const shop = this.shopNear(e);
    const recipe = shop && Number.isInteger(index) ? SHOPS[shop].crafts?.[index as number] : undefined;
    if (!shop || !recipe || !ITEMS[recipe.itemId]) return;
    const have = (id: string): number => p.inventory.filter((i) => i.itemId === id).reduce((a, i) => a + i.count, 0);
    const missing = recipe.needs.find((n) => have(n.itemId) < n.count);
    if (missing) {
      p.conn.send({ t: 'info', text: `Dafür fehlen noch ${missing.count - have(missing.itemId)} × ${ITEMS[missing.itemId]?.name ?? missing.itemId}.` });
      return;
    }
    const delta = (ITEMS[recipe.itemId].weight ?? 0) - recipe.needs.reduce((a, n) => a + n.count * (ITEMS[n.itemId]?.weight ?? 0), 0);
    if (delta > 0 && this.weightOf(p) + delta > this.carryLimit(p)) {
      p.conn.send({ t: 'info', text: 'Das kannst du nicht mehr tragen.' });
      return;
    }
    for (const n of recipe.needs) {
      let left = n.count;
      for (const i of [...p.inventory]) {
        if (left <= 0) break;
        if (i.itemId !== n.itemId) continue;
        const take = Math.min(left, i.count);
        i.count -= take;
        left -= take;
        if (i.count <= 0) p.inventory.splice(p.inventory.indexOf(i), 1);
      }
    }
    this.addItem(p, recipe.itemId, 1);
    p.conn.send({ t: 'info', text: `${SHOPS[shop].npc}: „Bitte schön – dein ${ITEMS[recipe.itemId].name}!“` });
    this.sendSelf(e);
  }

  /** Kaufen: nur, was der Laden anbietet, wenn Geld und Tragkraft reichen. */
  private buy(e: Entity, p: PlayerData, items: unknown): void {
    const shop = this.shopNear(e);
    if (!shop || !Array.isArray(items)) return;
    const offer = SHOPS[shop].sells;
    const wanted: { itemId: string; count: number; price: number }[] = [];
    for (const raw of items.slice(0, 20) as { itemId?: unknown; count?: unknown }[]) {
      const o = offer.find((x) => x.itemId === raw?.itemId);
      const count = Number(raw?.count);
      if (o && Number.isInteger(count) && count >= 1 && count <= 999) wanted.push({ itemId: o.itemId, count, price: o.price });
    }
    if (!wanted.length) return;
    const cost = wanted.reduce((a, w) => a + w.count * w.price, 0);
    const weight = wanted.reduce((a, w) => a + w.count * (ITEMS[w.itemId]?.weight ?? 0), 0);
    if (cost > p.gambila) {
      p.conn.send({ t: 'info', text: `Dafür reichen deine ${CURRENCY} nicht.` });
      return;
    }
    if (this.weightOf(p) + weight > this.carryLimit(p)) {
      p.conn.send({ t: 'info', text: 'Das kannst du nicht mehr tragen.' });
      return;
    }
    p.gambila -= cost;
    for (const w of wanted) this.addItem(p, w.itemId, w.count);
    p.conn.send({ t: 'info', text: `Gekauft für ${formatGambila(cost)} ${CURRENCY}.` });
    this.sendSelf(e);
  }

  private useItem(e: Entity, p: PlayerData, uid: number): void {
    const item = p.inventory.find((i) => i.uid === uid);
    const def = item ? ITEMS[item.itemId] : undefined;
    if (!item || !def) return;
    if (def.kind !== 'usable') {
      // Ausrüstung per Doppelklick anlegen
      this.equip(e, p, uid);
      return;
    }
    if (def.heal) {
      // Zähe Erholung: Heilgegenstände wirken stärker
      const amount = Math.min(e.maxHp - e.hp, Math.round(def.heal * (1 + 0.1 * (p.skills.zaeheerholung ?? 0))));
      e.hp += amount;
      this.broadcast({ t: 'heal', id: e.id, amount, hp: e.hp, maxHp: e.maxHp });
    }
    if (def.healSp) p.sp = Math.min(p.derived.maxSp, p.sp + def.healSp);
    item.count--;
    if (item.count <= 0) p.inventory.splice(p.inventory.indexOf(item), 1);
    this.sendSelf(e);
  }

  /** Fundstellen rund um den Startpunkt: dort liegt etwas zum Ausprobieren. */
  private placeSpots(): void {
    // Apfelbäume der Karte; zu Beginn liegen unter jedem schon zwei Äpfel
    for (const t of this.map.appleTrees ?? []) {
      const i = this.spots.push({ x: t.x, y: t.y, nextAt: this.now() + APPLE_DROP_MS }) - 1;
      this.dropApple(i);
      this.dropApple(i);
    }
  }

  /** Ein Apfel fällt aus der Krone auf ein freies Feld neben dem Baum. */
  private dropApple(i: number): void {
    const t = this.spots[i];
    const cells: [number, number][] = [];
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) if ((dx || dy) && isWalkable(this.map, t.x + dx, t.y + dy)) cells.push([t.x + dx, t.y + dy]);
    if (!cells.length) return;
    const [cx, cy] = cells[Math.floor(this.rand() * cells.length)];
    const x = cx + 0.2 + this.rand() * 0.6, y = cy + 0.2 + this.rand() * 0.6;
    this.spawnGround('apfel', 1, x, y, Infinity, i, [t.x + 0.5, t.y + 0.5]);
  }

  private groundTick(now: number): void {
    for (const g of this.ground.values()) {
      if (g.spot === null && now >= g.despawnAt) {
        this.ground.delete(g.id);
        this.broadcast({ t: 'groundRemove', id: g.id });
      }
    }
    this.spots.forEach((s, i) => {
      if (now < s.nextAt) return;
      s.nextAt = now + APPLE_DROP_MS;
      let lying = 0;
      for (const g of this.ground.values()) if (g.spot === i) lying++;
      if (lying < APPLES_PER_TREE) this.dropApple(i);
    });
  }

  // ------------------------------------------------------------ Laufen

  /** Losgehen; false, wenn es keinen Weg gibt (oder man schon da ist) */
  private walkTo(e: Entity, x: number, y: number): boolean {
    const [ox, oy] = this.walkOrigin(e);
    const path = findPath(this.map, ox, oy, x, y);
    if (!path?.length) return false;
    this.startWalk(e, path, this.now());
    return true;
  }

  /**
   * Von wo aus ein neuer Weg geplant wird: Ist die Figur gerade zwischen zwei Zellen,
   * läuft sie den angefangenen Schritt zu Ende. So gibt es beim Richtungswechsel keinen Ruck zurück.
   */
  private walkOrigin(e: Entity): [number, number] {
    const w = e.walk;
    return w && w.next < w.path.length ? w.path[w.next] : [e.x, e.y];
  }

  /** Lauftempo: Figuren einheitlich, Gegner je nach Art. */
  private walkSpeed(e: Entity): number {
    const p = e.player;
    if (p) {
      const slow = (p.slowUntil ?? 0) > this.now() ? (p.slowFactor ?? 1) : 1;
      const haste = (p.hasteUntil ?? 0) > this.now() ? 1 + (p.hastePct ?? 0) : 1;
      return Math.round((WALK_MS_PER_CELL * slow) / haste / (this.blessed(p, 'beschwingen') ? HASTE_WALK : 1));
    }
    if (e.mon) {
      const base = e.mon.speed ?? e.mon.def.msPerCell;
      const sl = e.mon.slowed;
      return sl && sl.until > this.now() ? Math.round(base * sl.factor) : base;
    }
    return WALK_MS_PER_CELL;
  }

  /** Startet einen Weg, der an walkOrigin(e) beginnt. */
  private startWalk(e: Entity, path: [number, number][], now: number): void {
    // Wurzeln halten fest; zurückgezuckte Gegner warten kurz
    if (e.player && (e.player.rootUntil ?? 0) > now) return;
    if ((e.canMoveAt ?? 0) > now) return;
    const w = e.walk;
    let walk: Walk;
    if (w && w.next < w.path.length) {
      // angefangenen Schritt beibehalten: gleicher Startzeitpunkt, gleiche Ankunft
      const step = w.path[w.next];
      const full: [number, number][] = [step, ...path];
      const startedAt = w.nextAt - stepCost([e.x, e.y], step, w.msPerCell);
      walk = { from: [e.x, e.y], path: full, msPerCell: this.walkSpeed(e), startedAt, next: 0, nextAt: w.nextAt };
    } else {
      if (path.length === 0) {
        if (w) this.stopWalk(e);
        return;
      }
      walk = { from: [e.x, e.y], path, msPerCell: this.walkSpeed(e), startedAt: now, next: 0, nextAt: 0 };
      walk.nextAt = now + stepCost(walk.from, path[0], walk.msPerCell);
    }
    e.walk = walk;
    this.broadcast({ t: 'walk', id: e.id, walk: { from: walk.from, path: walk.path, msPerCell: walk.msPerCell, startedAt: walk.startedAt } });
  }

  private advanceWalk(e: Entity, now: number): void {
    const w = e.walk!;
    while (w.next < w.path.length && now >= w.nextAt) {
      const [nx, ny] = w.path[w.next];
      const [px, py] = [e.x, e.y];
      e.dir = directionTo(e.x, e.y, nx, ny);
      e.headDir = e.dir;
      e.x = nx;
      e.y = ny;
      w.next++;
      if (w.next < w.path.length) w.nextAt += stepCost([nx, ny], w.path[w.next], w.msPerCell);
      // Kartenausgang betreten: stehen bleiben, die Welt bringt die Figur hinüber
      // (nur beim Hineingehen: wer im Ausgang ankommt oder darin herumläuft, bleibt hier)
      const inExit = (x: MapExit, cx: number, cy: number): boolean => cx >= x.x0 && cx <= x.x1 && cy >= x.y0 && cy <= x.y1;
      const exit = e.player && !e.dead ? this.map.exits.find((x) => inExit(x, nx, ny) && !inExit(x, px, py)) : undefined;
      if (exit && !this.mayPass(e, exit.to)) {
        // Gesperrt (z. B. Brandungslauf ohne Anmeldung): einen Schritt zurück, stehen bleiben
        e.x = px;
        e.y = py;
        w.next = w.path.length;
        e.walk = null;
        this.broadcast({ t: 'stop', id: e.id, x: e.x, y: e.y, dir: e.dir });
        break;
      }
      // offenes Lichttor
      const gate = e.player && !e.dead && !exit ? this.zones.find((z) => z.kind === 'lichttor' && z.left > 0 && z.until > now && Math.abs(z.x - nx) + Math.abs(z.y - ny) <= 1) : undefined;
      if (gate) {
        gate.left--;
        this.broadcast({ t: 'effect', kind: 'sprung', x: nx + 0.5, y: ny + 0.5, ms: 800 });
        this.warp(e, gate.to!, -1, -1, 0);
        return;
      }
      if (exit) {
        if (!this.transfers.some((t) => t.id === e.id)) this.transfers.push({ id: e.id, exit });
        w.next = w.path.length;
      }
    }
    if (w.next >= w.path.length) e.walk = null;
  }

  /**
   * Zurückzucken wie im Vorbild: Ein Treffer mit Schaden hält eine laufende Figur am nächsten
   * Feld an. Figuren können sofort wieder loslaufen, Gegner erst nach ihrer Trefferzeit. Danach
   * schützt die doppelte Trefferzeit vor dem nächsten Anhalten, damit niemand festklebt.
   * Bosse und Festsitzende zucken nicht.
   */
  private flinch(t: Entity, now: number): void {
    if (t.dead || t.mon?.def.boss || t.mon?.def.behaviour === 'stationary') return;
    // Standhaft: kein Anhalten; jeder Gegnertreffer zählt herunter
    const en = t.player?.endure;
    if (en && en.until > now && en.hits > 0) {
      en.hits--;
      if (en.hits === 0) t.player!.conn.send({ t: 'info', text: 'Standhaft ist aufgebraucht.' });
      this.sendSelf(t);
      return;
    }
    if ((t.flinchFreeUntil ?? 0) > now) return;
    const ms = t.player ? flinchMs(t.player.stats.agi + (this.gearBonus(t.player).bonus.agi ?? 0)) : (t.mon?.def.dMotion ?? MONSTER_FLINCH_MS);
    t.flinchFreeUntil = now + 2 * ms;
    if (t.mon) t.canMoveAt = now + ms;
    const w = t.walk;
    if (!w || w.next >= w.path.length - 1) return;
    // den angefangenen Schritt zu Ende gehen, dann stehen bleiben
    w.path = w.path.slice(0, w.next + 1);
    this.broadcast({ t: 'walk', id: t.id, walk: { from: w.from, path: w.path, msPerCell: w.msPerCell, startedAt: w.startedAt } });
  }

  private stopWalk(e: Entity): void {
    e.walk = null;
    this.broadcast({ t: 'stop', id: e.id, x: e.x, y: e.y, dir: e.dir });
  }

  private setSitting(e: Entity, sitting: boolean): void {
    e.sitting = sitting;
    this.broadcast({ t: 'sit', id: e.id, sitting });
    this.sendSelf(e);
  }

  // ------------------------------------------------------------ Werte

  private raiseStat(e: Entity, stat: StatKey): void {
    const p = e.player!;
    const value = p.stats[stat];
    const cost = statCost(value);
    if (value >= STAT_MAX || p.statPoints < cost) return;
    p.stats[stat] = value + 1;
    p.statPoints -= cost;
    const hpRatio = e.hp / e.maxHp;
    const spRatio = p.sp / p.derived.maxSp;
    p.derived = this.deriveFor(e, p);
    e.maxHp = p.derived.maxHp;
    e.hp = Math.round(e.maxHp * hpRatio);
    p.sp = Math.round(p.derived.maxSp * spRatio);
    this.sendSelf(e);
  }

  // ------------------------------------------------------------ Ansichten

  private view(e: Entity): EntityState {
    return {
      id: e.id,
      kind: e.kind,
      name: e.name,
      x: e.x,
      y: e.y,
      dir: e.dir,
      headDir: e.headDir,
      hp: e.hp,
      maxHp: e.maxHp,
      sitting: e.sitting,
      dead: e.dead,
      look: e.look ? { ...e.look } : null,
      ...(e.mon ? { monster: e.mon.def.id } : {}),
      ...(e.mon?.ally ? { ally: true } : {}),
      ...(e.npc ? { shop: e.npc.shop } : {}),
      ...(e.player?.ride ? { ride: e.player.ride.basket } : {}),
      ...(e.mon && Object.keys(e.mon.form).length ? { form: { ...e.mon.form } } : {}),
      walk: e.walk
        ? { from: e.walk.from, path: e.walk.path, msPerCell: e.walk.msPerCell, startedAt: e.walk.startedAt }
        : null,
    };
  }

  private selfView(e: Entity): SelfState {
    const p = e.player!;
    return {
      id: e.id,
      name: e.name,
      job: p.job,
      baseLevel: p.baseLevel,
      jobLevel: p.jobLevel,
      hp: e.hp,
      maxHp: e.maxHp,
      sp: p.sp,
      maxSp: p.derived.maxSp,
      stats: { ...p.stats },
      bonus: this.gearBonus(p).bonus,
      statPoints: p.statPoints,
      derived: { ...p.derived },
      sitting: e.sitting,
      baseExp: p.baseExp,
      baseExpNext: baseExpToNext(p.baseLevel),
      jobExp: p.jobExp,
      jobExpNext: jobExpToNext(p.job, p.jobLevel),
      skillPoints: p.skillPoints,
      ...(this.devTools ? { dev: true } : {}),
      buffs: [
        ...(this.enduring(p, this.now()) ? [{ id: 'standhaft', until: p.endure!.until, hits: p.endure!.hits }] : []),
        ...((p.frenzyUntil ?? 0) > this.now() && p.coreFx.frenzy ? [{ id: 'wolfskern', until: p.frenzyUntil! }] : []),
        ...Object.entries(p.blessings).filter(([, b]) => b.until > this.now()).map(([id, b]) => ({ id, until: b.until })),
        ...((p.hasteUntil ?? 0) > this.now() && p.hasteBy ? [{ id: p.hasteBy, until: p.hasteUntil! }] : []),
      ],
      skills: { ...p.skills },
      inventory: p.inventory.map((i) => ({ ...i })),
      equipment: Object.fromEntries(Object.entries(p.equipment).map(([k, v]) => [k, { ...v }])),
      weight: this.weightOf(p),
      maxWeight: this.carryLimit(p),
      gambila: p.gambila,
    };
  }

  private sendSelf(e: Entity): void {
    e.player?.conn.send({ t: 'self', self: this.selfView(e) });
  }

  private broadcast(msg: ServerMessage, except?: number): void {
    for (const e of this.entities.values()) if (e.player && e.id !== except) e.player.conn.send(msg);
  }
}

/** Zeit für einen Schritt: diagonal dauert länger. */
export function stepCost(from: [number, number], to: [number, number], msPerCell: number): number {
  return from[0] !== to[0] && from[1] !== to[1] ? Math.round(msPerCell * Math.SQRT2) : msPerCell;
}
