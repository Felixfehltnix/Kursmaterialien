// Kerne: die seltenste Beute jeder Gegnerart (wie die Karten im klassischen Vorbild). Man setzt
// sie dauerhaft in einen freien Sockel einer Ausrüstung; jeder Kern passt nur in eine Art.
// Der Name des Gegenstands ändert sich mit seinen Kernen (siehe itemDisplayName in items.ts).

import { FAMILY_DATIVE, FAMILY_LABEL, type Family, RACE_LABEL, type Race } from './families.js';
import type { Stats } from './stats.js';

/** Wohin ein Kern passt */
export type CoreFits = 'weapon' | 'shield' | 'head' | 'armor' | 'garment' | 'shoes' | 'accessory';

export const CORE_FITS_LABEL: Record<CoreFits, string> = {
  weapon: 'Waffe', shield: 'Schild', head: 'Kopfschmuck', armor: 'Rüstung', garment: 'Umhang', shoes: 'Schuhe', accessory: 'Accessoire',
};

/** Steinfarben der Kern-Symbole (das Zeichnen steckt im Client) */
export const CORE_GEMS = [
  'Glibber', 'Moss', 'Brook', 'Ur',
  'Caterpillar', 'Thistle', 'Rust', 'Cocoon', 'Moth', 'Mother',
  'Kuller', 'Waelzer', 'Thorn', 'Ancient', 'Ball', 'Armor', 'Stone', 'BallKing',
  'Spore', 'Cap', 'Poison', 'Glow', 'Morel', 'Mycel',
  'Twig', 'Acorn', 'Bark', 'Knorz',
  // Abwasserkanäle
  'Rat', 'Runner', 'Pest', 'King', 'Bat', 'Scream', 'Blood', 'Night', 'Mud', 'Pipe',
  // Adler, Wüstenwölfe, Ameisen
  'Eagle', 'Wolf', 'Ant', 'Storm', 'Mane', 'Queen', 'Ember',
  // Irrlichtmoor
  'Toad', 'Wisp', 'Unke', 'Lantern', 'Gulp',
  // Klapperschlucht
  'Scree', 'Rattle', 'Marrow', 'Monitor', 'Harpy',
] as const;
export type CoreGem = (typeof CORE_GEMS)[number];

export interface CoreDef {
  id: string;
  name: string;
  /** Symbol: farbiger Stein; null = eigenes Symbol (Herzholz) */
  gem: CoreGem | null;
  fits: CoreFits;
  /** Beiname nach dem Gegenstand („des Nagers“) und Eigenschaftswort davor (ohne Endung) */
  suffix: string;
  adj: string;
  /** Woher er kommt (Anzeige) */
  from: string;
  sell: number;
  bonus?: Partial<Stats>;
  atk?: number;
  def?: number;
  maxHp?: number;
  maxSp?: number;
  hit?: number;
  flee?: number;
  crit?: number;
  /** Angriffstempo als Anteil (0,05 = 5 % kürzere Pause) */
  aspd?: number;
  /** Anteil des Schadens, der als HP zurückkommt */
  lifesteal?: number;
  /** Mehr Schaden gegen eine Familie (Anteil) */
  vsFamily?: { family: Family; pct: number };
  /** Mehr Schaden gegen eine ganze Rasse (Anteil) */
  vsRace?: { race: Race; pct: number };
  /** Weniger Schaden von einer Familie (Anteil) */
  guardFamily?: { family: Family; pct: number };
  /** Gift und Bluten schaden um diesen Anteil weniger */
  poisonResist?: number;
  /** Treffer vergiften den Gegner mit dieser Chance (Schaden je Sekunde) */
  poisonHit?: { chance: number; ms: number; perSec: number };
  /** Treffer setzen den Gegner mit dieser Chance in Brand (Schaden je Sekunde) */
  burnHit?: { chance: number; ms: number; perSec: number };
  /** SP erholen sich um diesen Anteil schneller */
  spRegen?: number;
  /** Klarer Blick: Staub, Sporen und grelles Licht blenden nicht */
  clearSight?: boolean;
  /** Zungenschlag: Wer angegriffen wird und noch entfernt steht, wird herangezogen (Bosse nicht) */
  pull?: { range: number; cooldownMs: number };
  /** Treffer verlangsamen den Gegner mit dieser Chance (Lauftempo × factor langsamer) */
  slowHit?: { chance: number; ms: number; factor: number };
  /** Sturzangriff: Der erste Schlag auf einen unverletzten Gegner trifft immer und macht so viel mehr Schaden */
  opener?: number;
  /** Blutrausch: nach einem Sieg so viel schneller zuschlagen; jeder weitere Sieg verlängert um `ms` */
  frenzy?: { pct: number; ms: number };
  /** Säurepanzer: Anteil des Schadens, der im Nahkampf an den Angreifer zurückgeht */
  thorns?: number;
  /** Windstoß bei einem Treffer: Gegner ringsum wegstoßen und eine Weile schneller laufen */
  gust?: { chance: number; radius: number; cells: number; haste: number; ms: number; cooldownMs: number };
  /** Geheul beim Zuschlagen: Gegner ringsum erstarren (Bosse nicht) */
  fear?: { chance: number; radius: number; ms: number };
  /** Leibwache bei einem Treffer: Ein Helfer kämpft eine Weile mit (höchstens einer zugleich) */
  guard?: { chance: number; ms: number; monster: string };
  /** Klapperkern: ein tödlicher Treffer lässt einem noch diesen Anteil der HP */
  reassemble?: { share: number; cooldownMs: number };
  /** Weniger Schaden durch Würfe und Geschosse (Anteil) */
  guardRanged?: number;
  /** Rundumschlag: Treffer treffen mit dieser Chance auch alle Gegner direkt neben einem (Anteil des Schadens) */
  cleave?: { chance: number; share: number };
  /** Aufwind: Unter diesem HP-Anteil trägt einen eine Böe vom Gegner weg, danach läuft man schneller */
  updraft?: { atShare: number; cells: number; haste: number; ms: number; cooldownMs: number };
}

/** Blutrausch: länger als das lässt er sich nicht aufbauen */
export const FRENZY_MAX_MS = 18_000;

const C = (c: CoreDef): CoreDef => c;

export const CORES: Record<string, CoreDef> = Object.fromEntries(
  [
    // Glibber
    C({ id: 'glibberkern', name: 'Glibberkern', gem: 'Glibber', fits: 'armor', suffix: 'des Glibbers', adj: 'glibbrig', from: 'Glibber', sell: 400, bonus: { vit: 1 }, maxHp: 40 }),
    C({ id: 'mooskern', name: 'Mooskern', gem: 'Moss', fits: 'shield', suffix: 'des Mooses', adj: 'bemoost', from: 'Moosglibber', sell: 500, def: 1, maxHp: 60 }),
    C({ id: 'bachkern', name: 'Bachkern', gem: 'Brook', fits: 'shoes', suffix: 'des Baches', adj: 'fließend', from: 'Bachglibber', sell: 600, flee: 5, bonus: { agi: 1 } }),
    C({ id: 'urkern', name: 'Urkern', gem: 'Ur', fits: 'armor', suffix: 'des Urglibbers', adj: 'urig', from: 'Urglibber', sell: 3000, bonus: { vit: 3 }, maxHp: 300 }),
    // Raupen und Falter
    C({ id: 'raupenkern', name: 'Raupenkern', gem: 'Caterpillar', fits: 'weapon', suffix: 'der Raupe', adj: 'stachlig', from: 'Stachelraupe', sell: 400, bonus: { str: 1 }, atk: 3 }),
    C({ id: 'distelkern', name: 'Distelkern', gem: 'Thistle', fits: 'weapon', suffix: 'der Distel', adj: 'stechend', from: 'Distelraupe', sell: 500, vsFamily: { family: 'glibber', pct: 0.15 } }),
    C({ id: 'rostkern', name: 'Rostkern', gem: 'Rust', fits: 'armor', suffix: 'des Rosts', adj: 'rostig', from: 'Rostraupe', sell: 600, def: 2 }),
    C({ id: 'kokonkern', name: 'Kokonkern', gem: 'Cocoon', fits: 'garment', suffix: 'des Kokons', adj: 'umsponnen', from: 'Seidenkokon', sell: 500, def: 1, guardFamily: { family: 'raupen', pct: 0.1 } }),
    C({ id: 'falterkern', name: 'Falterkern', gem: 'Moth', fits: 'head', suffix: 'des Falters', adj: 'schwirrend', from: 'Dämmerfalter', sell: 700, bonus: { agi: 1 }, flee: 3 }),
    C({ id: 'mutterkern', name: 'Mutterkern', gem: 'Mother', fits: 'weapon', suffix: 'der Borstenmutter', adj: 'borstig', from: 'Borstenmutter', sell: 3000, bonus: { str: 2 }, atk: 10, vsFamily: { family: 'raupen', pct: 0.1 } }),
    // Käfer
    C({ id: 'kullerkern', name: 'Kullerkern', gem: 'Kuller', fits: 'shoes', suffix: 'des Kullerers', adj: 'kullernd', from: 'Kullerkäfer', sell: 400, bonus: { agi: 1 }, maxHp: 40 }),
    C({ id: 'waelzerkern', name: 'Wälzerkern', gem: 'Waelzer', fits: 'shield', suffix: 'des Wälzers', adj: 'rollend', from: 'Mooswälzer', sell: 600, def: 1, bonus: { vit: 1 } }),
    C({ id: 'dornkern', name: 'Dornkern', gem: 'Thorn', fits: 'weapon', suffix: 'des Dorns', adj: 'dornig', from: 'Dornwälzer', sell: 700, vsFamily: { family: 'kaefer', pct: 0.15 } }),
    C({ id: 'uralter_kern', name: 'Uralter Kern', gem: 'Ancient', fits: 'armor', suffix: 'des Alten Wälzers', adj: 'uralt', from: 'Der Alte Wälzer', sell: 3500, def: 3, bonus: { vit: 2 }, maxHp: 200 }),
    C({ id: 'kugelkern', name: 'Kugelkern', gem: 'Ball', fits: 'shield', suffix: 'der Kugel', adj: 'gewölbt', from: 'Kugelkäfer', sell: 500, guardFamily: { family: 'kaefer', pct: 0.1 } }),
    C({ id: 'panzerkern', name: 'Panzerkern', gem: 'Armor', fits: 'armor', suffix: 'des Panzers', adj: 'gepanzert', from: 'Panzerkugler', sell: 700, def: 1, bonus: { vit: 2 } }),
    C({ id: 'steinkern', name: 'Steinkern', gem: 'Stone', fits: 'shield', suffix: 'des Steins', adj: 'steinern', from: 'Steinkugler', sell: 800, def: 3, bonus: { agi: -1 } }),
    C({ id: 'koenigskern', name: 'Königskern', gem: 'BallKing', fits: 'shield', suffix: 'des Kugelkönigs', adj: 'erhaben', from: 'Der Kugelkönig', sell: 3500, def: 3, maxHp: 250, guardFamily: { family: 'kaefer', pct: 0.15 } }),
    // Pilzwesen
    C({ id: 'sporlingskern', name: 'Sporlingskern', gem: 'Spore', fits: 'head', suffix: 'des Sporlings', adj: 'sporig', from: 'Sporling', sell: 400, bonus: { int: 1 }, maxSp: 20 }),
    C({ id: 'hutlingskern', name: 'Hutlingskern', gem: 'Cap', fits: 'head', suffix: 'des Hutlings', adj: 'behütet', from: 'Hutling', sell: 500, def: 1, bonus: { vit: 1 } }),
    C({ id: 'giftkern', name: 'Giftkern', gem: 'Poison', fits: 'garment', suffix: 'des Giftlings', adj: 'giftfest', from: 'Giftling', sell: 700, poisonResist: 0.5 }),
    C({ id: 'leuchtkern', name: 'Leuchtkern', gem: 'Glow', fits: 'accessory', suffix: 'des Leuchtlings', adj: 'leuchtend', from: 'Leuchtling', sell: 800, bonus: { int: 1, dex: 1 }, maxSp: 30 }),
    C({ id: 'morchelkern', name: 'Morchelkern', gem: 'Morel', fits: 'weapon', suffix: 'der Morchel', adj: 'zehrend', from: 'Morchling', sell: 900, lifesteal: 0.03 }),
    C({ id: 'pilzkoenigskern', name: 'Myzelkern', gem: 'Mycel', fits: 'accessory', suffix: 'des Myzelkönigs', adj: 'verwurzelt', from: 'Der Myzelkönig', sell: 3500, bonus: { int: 2 }, maxSp: 60, poisonResist: 0.3 }),
    // Holzwesen
    C({ id: 'zweigkern', name: 'Zweigkern', gem: 'Twig', fits: 'shoes', suffix: 'des Zweiglings', adj: 'flink', from: 'Zweigling', sell: 500, bonus: { agi: 2 } }),
    C({ id: 'eichelkern', name: 'Eichelkern', gem: 'Acorn', fits: 'accessory', suffix: 'der Eichel', adj: 'glücklich', from: 'Eichling', sell: 600, bonus: { luk: 2 }, crit: 2 }),
    C({ id: 'rindenkern', name: 'Rindenkern', gem: 'Bark', fits: 'shield', suffix: 'der Rinde', adj: 'berindet', from: 'Rindenwicht', sell: 700, def: 2, guardFamily: { family: 'holz', pct: 0.1 } }),
    C({ id: 'knorzkern', name: 'Knorzkern', gem: 'Knorz', fits: 'garment', suffix: 'des Knorzes', adj: 'knorrig', from: 'Moosknorz', sell: 700, bonus: { vit: 1 }, flee: 3 }),
    // Abwasserkanäle: Ratten, Fledermäuse, Kanalkäfer
    C({ id: 'rattenkern', name: 'Rattenkern', gem: 'Rat', fits: 'weapon', suffix: 'des Nagers', adj: 'nagend', from: 'Kanalratte', sell: 600, atk: 5, bonus: { agi: 1 } }),
    C({ id: 'laeuferkern', name: 'Läuferkern', gem: 'Runner', fits: 'shield', suffix: 'des Läufers', adj: 'wendig', from: 'Rattenläufer', sell: 700, flee: 4, bonus: { agi: 1 } }),
    C({ id: 'pestkern', name: 'Pestkern', gem: 'Pest', fits: 'weapon', suffix: 'der Pest', adj: 'verpestet', from: 'Pestratte', sell: 900, poisonHit: { chance: 0.08, ms: 5000, perSec: 14 } }),
    C({ id: 'koenigsherz', name: 'Königsherz', gem: 'King', fits: 'weapon', suffix: 'des Rattenkönigs', adj: 'königlich', from: 'Der Rattenkönig', sell: 4000, bonus: { str: 2 }, atk: 12, vsFamily: { family: 'ratten', pct: 0.15 } }),
    C({ id: 'flederkern', name: 'Flederkern', gem: 'Bat', fits: 'head', suffix: 'des Flatterers', adj: 'flatternd', from: 'Flederling', sell: 600, flee: 5 }),
    C({ id: 'kreischkern', name: 'Kreischkern', gem: 'Scream', fits: 'head', suffix: 'des Lauschers', adj: 'hellhörig', from: 'Kreischer', sell: 800, bonus: { dex: 2 }, hit: 3 }),
    C({ id: 'saugkern', name: 'Saugkern', gem: 'Blood', fits: 'weapon', suffix: 'des Blutsaugers', adj: 'durstig', from: 'Saugflatterer', sell: 1000, lifesteal: 0.04 }),
    C({ id: 'nachtherz', name: 'Nachtherz', gem: 'Night', fits: 'head', suffix: 'der Nacht', adj: 'nächtlich', from: 'Die Alte Nachtschwinge', sell: 4000, bonus: { agi: 2 }, flee: 8, maxSp: 30 }),
    C({ id: 'schlammkern', name: 'Schlammkern', gem: 'Mud', fits: 'weapon', suffix: 'des Schlamms', adj: 'zäh', from: 'Schlammwälzer', sell: 800, slowHit: { chance: 0.08, ms: 3000, factor: 1.8 } }),
    C({ id: 'rohrkern', name: 'Rohrkern', gem: 'Pipe', fits: 'shield', suffix: 'des Rohrs', adj: 'beschlagen', from: 'Rohrkugler', sell: 800, def: 2, maxHp: 80 }),
    C({ id: 'herzholz', name: 'Herzholz', gem: null, fits: 'weapon', suffix: 'des Altknorrs', adj: 'glühend', from: 'Der Altknorr', sell: 3500, bonus: { str: 2 }, atk: 10, vsFamily: { family: 'holz', pct: 0.15 } }),
    // Adler, Wüstenwölfe, Ameisen: meist Fähigkeiten statt Werten
    C({ id: 'adlerkern', name: 'Adlerkern', gem: 'Eagle', fits: 'head', suffix: 'des Adlers', adj: 'scharfäugig', from: 'Felsadler', sell: 900, opener: 0.5 }),
    C({ id: 'sturmherz', name: 'Sturmherz', gem: 'Storm', fits: 'shoes', suffix: 'des Sturms', adj: 'stürmisch', from: 'Der Sturmkönig', sell: 4500, gust: { chance: 0.1, radius: 2, cells: 2, haste: 0.3, ms: 4000, cooldownMs: 8000 } }),
    C({ id: 'wolfskern', name: 'Wolfskern', gem: 'Wolf', fits: 'weapon', suffix: 'des Wolfs', adj: 'blutrünstig', from: 'Wüstenwolf', sell: 1200, frenzy: { pct: 0.2, ms: 6000 } }),
    C({ id: 'maehnenherz', name: 'Mähnenherz', gem: 'Mane', fits: 'weapon', suffix: 'der Fahlmähne', adj: 'heulend', from: 'Fahlmähne', sell: 5000, fear: { chance: 0.06, radius: 3, ms: 2000 } }),
    C({ id: 'glutkern', name: 'Glutkern', gem: 'Ember', fits: 'weapon', suffix: 'der Glut', adj: 'glutheiß', from: 'Feuerameise', sell: 1000, vsRace: { race: 'insekten', pct: 0.1 } }),
    C({ id: 'ameisenkern', name: 'Ameisenkern', gem: 'Ant', fits: 'armor', suffix: 'der Ameise', adj: 'ätzend', from: 'Soldatenameise', sell: 1200, thorns: 0.15 }),
    C({ id: 'koeniginnenherz', name: 'Königinnenherz', gem: 'Queen', fits: 'accessory', suffix: 'der Ameisenkönigin', adj: 'bewacht', from: 'Die Ameisenkönigin', sell: 6000, guard: { chance: 0.05, ms: 15_000, monster: 'soldatenameise' } }),
    // Irrlichtmoor: Kröten und Irrlichter
    C({ id: 'kroetenkern', name: 'Krötenkern', gem: 'Toad', fits: 'armor', suffix: 'der Kröte', adj: 'warzig', from: 'Moorkröte', sell: 800, bonus: { vit: 2 }, maxHp: 60 }),
    C({ id: 'irrlichtkern', name: 'Irrlichtkern', gem: 'Wisp', fits: 'accessory', suffix: 'des Irrlichts', adj: 'flackernd', from: 'Irrlicht', sell: 1000, spRegen: 0.4 }),
    C({ id: 'unkenkern', name: 'Unkenkern', gem: 'Unke', fits: 'weapon', suffix: 'der Unke', adj: 'sengend', from: 'Feuerunke', sell: 1000, burnHit: { chance: 0.08, ms: 4000, perSec: 24 } }),
    C({ id: 'laternenkern', name: 'Laternenkern', gem: 'Lantern', fits: 'head', suffix: 'der Laterne', adj: 'erhellt', from: 'Moorlaterne', sell: 1100, bonus: { int: 1 }, clearSight: true }),
    C({ id: 'schlundherz', name: 'Schlundherz', gem: 'Gulp', fits: 'garment', suffix: 'des Schlunds', adj: 'verschlingend', from: 'Der Alte Schlammschlucker', sell: 5000, pull: { range: 4, cooldownMs: 8000 } }),
    // Klapperschlucht: Echsen, Gerippe, Harpyie
    C({ id: 'geroellkern', name: 'Geröllkern', gem: 'Scree', fits: 'armor', suffix: 'der Geröllechse', adj: 'schuppig', from: 'Geröllechse', sell: 1000, def: 2, bonus: { vit: 1 } }),
    C({ id: 'klapperkern', name: 'Klapperkern', gem: 'Rattle', fits: 'shield', suffix: 'des Klapperbeins', adj: 'klappernd', from: 'Klapperbein', sell: 1300, reassemble: { share: 0.2, cooldownMs: 300_000 } }),
    C({ id: 'schuetzenkern', name: 'Schützenkern', gem: 'Marrow', fits: 'garment', suffix: 'des Knochenschützen', adj: 'abweisend', from: 'Knochenschütze', sell: 1200, guardRanged: 0.2 }),
    C({ id: 'warankern', name: 'Warankern', gem: 'Monitor', fits: 'weapon', suffix: 'des Warans', adj: 'fegend', from: 'Kluftwaran', sell: 1300, cleave: { chance: 0.1, share: 0.6 } }),
    C({ id: 'harpyienherz', name: 'Harpyienherz', gem: 'Harpy', fits: 'shoes', suffix: 'der Harpyie', adj: 'beflügelt', from: 'Die Schluchtharpyie', sell: 5500, updraft: { atShare: 0.3, cells: 4, haste: 0.4, ms: 5000, cooldownMs: 45_000 } }),
  ].map((c) => [c.id, c]),
);

const pct = (x: number): string => `${Math.round(x * 100)}\u00a0%`;
const signed = (v: number): string => (v >= 0 ? `+${v}` : `−${-v}`);
const STAT_SHORT: Record<string, string> = { str: 'STR', agi: 'AGI', vit: 'VIT', int: 'INT', dex: 'DEX', luk: 'LUK' };

/** Wirkung als kurze Liste, z. B. ["STR +2", "ATK +10", "+15 % Schaden gegen Holzwesen"] */
export function coreEffects(c: CoreDef): string[] {
  const out: string[] = [];
  for (const [k, v] of Object.entries(c.bonus ?? {})) out.push(`${STAT_SHORT[k]} ${signed(v)}`);
  if (c.atk) out.push(`ATK ${signed(c.atk)}`);
  if (c.def) out.push(`DEF ${signed(c.def)}`);
  if (c.maxHp) out.push(`Max. HP ${signed(c.maxHp)}`);
  if (c.maxSp) out.push(`Max. SP ${signed(c.maxSp)}`);
  if (c.hit) out.push(`HIT ${signed(c.hit)}`);
  if (c.flee) out.push(`FLEE ${signed(c.flee)}`);
  if (c.crit) out.push(`Krit. ${signed(c.crit)}\u00a0%`);
  if (c.aspd) out.push(`Angriffstempo +${pct(c.aspd)}`);
  if (c.lifesteal) out.push(`${pct(c.lifesteal)} des Schadens als HP zurück`);
  if (c.vsFamily) out.push(`+${pct(c.vsFamily.pct)} Schaden gegen ${FAMILY_LABEL[c.vsFamily.family]}`);
  if (c.vsRace) out.push(`+${pct(c.vsRace.pct)} Schaden gegen ${RACE_LABEL[c.vsRace.race]}`);
  if (c.guardFamily) out.push(`−${pct(c.guardFamily.pct)} Schaden von ${FAMILY_DATIVE[c.guardFamily.family]}`);
  if (c.poisonResist) out.push(`Gift und Bluten −${pct(c.poisonResist)}`);
  if (c.poisonHit) out.push(`vergiftet mit ${pct(c.poisonHit.chance)} Chance (${c.poisonHit.ms / 1000}\u00a0s)`);
  if (c.slowHit) out.push(`verlangsamt mit ${pct(c.slowHit.chance)} Chance (${c.slowHit.ms / 1000}\u00a0s)`);
  if (c.burnHit) out.push(`setzt mit ${pct(c.burnHit.chance)} Chance in Brand (${c.burnHit.ms / 1000}\u00a0s, ${c.burnHit.perSec} HP je Sekunde)`);
  if (c.spRegen) out.push(`SP-Erholung +${pct(c.spRegen)}`);
  if (c.clearSight) out.push('Klarer Blick: Staub, Sporen und grelles Licht blenden dich nicht');
  const s = (ms: number): string => `${ms / 1000}\u00a0s`;
  if (c.opener) out.push(`Sturzangriff: der erste Schlag auf einen unverletzten Gegner trifft immer und macht ${pct(c.opener)} mehr Schaden`);
  if (c.frenzy) out.push(`Blutrausch: nach jedem Sieg ${s(c.frenzy.ms)} lang ${pct(c.frenzy.pct)} schneller zuschlagen, weitere Siege verlängern ihn`);
  if (c.thorns) out.push(`Säurepanzer: ${pct(c.thorns)} des Schadens gehen im Nahkampf an den Angreifer zurück`);
  if (c.gust) out.push(`Windstoß: wirst du getroffen, fegt mit ${pct(c.gust.chance)} Chance eine Böe alle Gegner ringsum weg, und du läufst ${s(c.gust.ms)} lang ${pct(c.gust.haste)} schneller`);
  if (c.fear) out.push(`Geheul: beim Zuschlagen erstarren mit ${pct(c.fear.chance)} Chance alle Gegner ringsum für ${s(c.fear.ms)}, nur Bosse nicht`);
  if (c.guard) out.push(`Leibwache: wirst du getroffen, kommt dir mit ${pct(c.guard.chance)} Chance eine Soldatenameise für ${s(c.guard.ms)} zu Hilfe`);
  if (c.pull) out.push(`Zungenschlag: greifst du einen Gegner aus bis zu ${c.pull.range} Feldern an, zieht ihn eine Zunge zu dir heran (alle ${s(c.pull.cooldownMs)}), nur Bosse nicht`);
  if (c.reassemble) out.push(`Zusammengesetzt: ein tödlicher Treffer lässt dir ${pct(c.reassemble.share)} deiner HP (alle ${c.reassemble.cooldownMs / 60_000}\u00a0Minuten)`);
  if (c.guardRanged) out.push(`−${pct(c.guardRanged)} Schaden durch Würfe und Geschosse`);
  if (c.cleave) out.push(`Rundumschlag: Treffer fegen mit ${pct(c.cleave.chance)} Chance auch über alle Gegner direkt neben dir (${pct(c.cleave.share)} des Schadens)`);
  if (c.updraft) out.push(`Aufwind: fallen deine HP unter ${pct(c.updraft.atShare)}, trägt dich eine Böe ${c.updraft.cells} Felder vom Gegner weg, und du läufst ${s(c.updraft.ms)} lang ${pct(c.updraft.haste)} schneller (alle ${s(c.updraft.cooldownMs)})`);
  return out;
}

/** Alles, was die Kerne einer Ausrüstung zusammen bringen */
export interface CoreTotals {
  bonus: Partial<Stats>;
  atk: number;
  def: number;
  maxHp: number;
  maxSp: number;
  hit: number;
  flee: number;
  crit: number;
  aspd: number;
  lifesteal: number;
  vsFamily: Partial<Record<Family, number>>;
  vsRace: Partial<Record<Race, number>>;
  guardFamily: Partial<Record<Family, number>>;
  poisonResist: number;
  poisonHit: { chance: number; ms: number; perSec: number } | null;
  slowHit: { chance: number; ms: number; factor: number } | null;
  burnHit: CoreDef['burnHit'] | null;
  spRegen: number;
  clearSight: boolean;
  pull: CoreDef['pull'] | null;
  opener: number;
  thorns: number;
  frenzy: CoreDef['frenzy'] | null;
  gust: CoreDef['gust'] | null;
  fear: CoreDef['fear'] | null;
  guard: CoreDef['guard'] | null;
  reassemble: CoreDef['reassemble'] | null;
  guardRanged: number;
  cleave: CoreDef['cleave'] | null;
  updraft: CoreDef['updraft'] | null;
}

export function emptyCoreTotals(): CoreTotals {
  return { bonus: {}, atk: 0, def: 0, maxHp: 0, maxSp: 0, hit: 0, flee: 0, crit: 0, aspd: 0, lifesteal: 0, vsFamily: {}, vsRace: {}, guardFamily: {}, poisonResist: 0, poisonHit: null, slowHit: null, burnHit: null, spRegen: 0, clearSight: false, pull: null, opener: 0, thorns: 0, frenzy: null, gust: null, fear: null, guard: null, reassemble: null, guardRanged: 0, cleave: null, updraft: null };
}

export function addCore(t: CoreTotals, c: CoreDef): void {
  for (const [k, v] of Object.entries(c.bonus ?? {}) as [keyof Stats, number][]) t.bonus[k] = (t.bonus[k] ?? 0) + v;
  t.atk += c.atk ?? 0;
  t.def += c.def ?? 0;
  t.maxHp += c.maxHp ?? 0;
  t.maxSp += c.maxSp ?? 0;
  t.hit += c.hit ?? 0;
  t.flee += c.flee ?? 0;
  t.crit += c.crit ?? 0;
  t.aspd += c.aspd ?? 0;
  t.lifesteal += c.lifesteal ?? 0;
  if (c.vsFamily) t.vsFamily[c.vsFamily.family] = (t.vsFamily[c.vsFamily.family] ?? 0) + c.vsFamily.pct;
  if (c.vsRace) t.vsRace[c.vsRace.race] = (t.vsRace[c.vsRace.race] ?? 0) + c.vsRace.pct;
  if (c.guardFamily) t.guardFamily[c.guardFamily.family] = Math.min(0.5, (t.guardFamily[c.guardFamily.family] ?? 0) + c.guardFamily.pct);
  // Widerstand: zwei Kerne zu je 50 % ergeben 75 %, nie ganz immun
  if (c.poisonResist) t.poisonResist = 1 - (1 - t.poisonResist) * (1 - c.poisonResist);
  // mehrere gleiche Kerne: die Chance zählt zusammen, Dauer und Stärke bleiben
  if (c.poisonHit) t.poisonHit = { ...c.poisonHit, chance: (t.poisonHit?.chance ?? 0) + c.poisonHit.chance };
  if (c.slowHit) t.slowHit = { ...c.slowHit, chance: (t.slowHit?.chance ?? 0) + c.slowHit.chance };
  if (c.burnHit) t.burnHit = { ...c.burnHit, chance: (t.burnHit?.chance ?? 0) + c.burnHit.chance };
  t.spRegen += c.spRegen ?? 0;
  if (c.clearSight) t.clearSight = true;
  if (c.pull) t.pull = c.pull;
  t.opener += c.opener ?? 0;
  t.thorns += c.thorns ?? 0;
  // Blutrausch: mehrere Kerne machen schneller, aber höchstens 40 %
  if (c.frenzy) t.frenzy = { ...c.frenzy, pct: Math.min(0.4, (t.frenzy?.pct ?? 0) + c.frenzy.pct) };
  if (c.gust) t.gust = { ...c.gust, chance: (t.gust?.chance ?? 0) + c.gust.chance };
  if (c.fear) t.fear = { ...c.fear, chance: (t.fear?.chance ?? 0) + c.fear.chance };
  if (c.guard) t.guard = { ...c.guard, chance: (t.guard?.chance ?? 0) + c.guard.chance };
  if (c.reassemble) t.reassemble = c.reassemble;
  if (c.guardRanged) t.guardRanged = 1 - (1 - t.guardRanged) * (1 - c.guardRanged);
  if (c.cleave) t.cleave = { ...c.cleave, chance: (t.cleave?.chance ?? 0) + c.cleave.chance };
  if (c.updraft) t.updraft = c.updraft;
}
