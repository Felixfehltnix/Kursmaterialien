// Gegenstände: Katalog, Ausrüstungsplätze, Gewicht.
// Client und Server teilen den Katalog; über das Netz gehen nur Kennungen und Mengen.

import { CORES, CORE_FITS_LABEL, type CoreDef, type CoreFits, type CoreGem, coreEffects } from './cores.js';
import type { Stats } from './stats.js';
import { type HeadLow, type HeadMid, type HeadTop, type ShieldKind, TWO_HANDED, type WeaponKind } from './look.js';

// Zwei Hände statt fester Waffen- und Schildplätze: rechts die Hauptwaffe, links Schild oder
// (bei Klassen, die das können) eine zweite Einhandwaffe. Zweihandwaffen belegen beide Hände.
export const EQUIP_SLOTS = ['top', 'mid', 'low', 'right', 'left', 'armor', 'garment', 'shoes', 'acc1', 'acc2'] as const;
export type EquipSlot = (typeof EQUIP_SLOTS)[number];

export const SLOT_LABELS: Record<EquipSlot, string> = {
  top: 'Kopf oben', mid: 'Kopf Mitte', low: 'Kopf unten', right: 'Rechte Hand', left: 'Linke Hand',
  armor: 'Rüstung', garment: 'Umhang', shoes: 'Schuhe', acc1: 'Accessoire', acc2: 'Accessoire',
};

export type ItemKind = 'weapon' | 'shield' | 'top' | 'mid' | 'low' | 'armor' | 'garment' | 'shoes' | 'accessory' | 'usable' | 'etc';

/** Wie das Symbol entsteht: aus dem Figuren-Gerüst oder als eigene kleine Form. */
export type ItemIcon =
  | { weapon: WeaponKind }
  | { shield: ShieldKind }
  | { top: HeadTop }
  | { mid: HeadMid }
  | { low: HeadLow }
  | { shape: ItemShape };

/** Eigene kleine Formen für Gegenstände, die man nicht trägt (Material, Verbrauchsgut, Münze). */
export type ItemShape =
  | 'apple' | 'slime' | 'coin'
  | 'bristleGreen' | 'bristleViolet' | 'bristleRust'
  | 'silkSkein' | 'cocoonShell' | 'thistle' | 'resin' | 'dustVial' | 'wingScale'
  | 'potionRed' | 'potionOrange' | 'potionYellow' | 'potionBlue'
  | 'mossBall' | 'waelzerBall' | 'chitinShard' | 'shellPiece' | 'plateBlue' | 'plateStone' | 'burr'
  | 'armorMoss' | 'armorStone' | 'armorRoyal'
  | 'sporePouch' | 'stemPiece' | 'capPiece' | 'poisonVial' | 'glowDust' | 'rootFiber' | 'porcini' | 'morel' | 'glowPendant' | 'rootBoots'
  | 'mossCloak' | 'twigBundle' | 'acorn' | 'acornBread' | 'barkPiece' | 'mossPad' | 'honeyJar' | 'knorrWood' | 'heartwood'
  | 'ratTail' | 'cheeseRind' | 'pestFur' | 'batWing' | 'batFang' | 'bloodFang' | 'mudLump' | 'verdigrisPlate' | 'copperWire' | 'ratKnot' | 'nightWing'
  | 'ratToothChain' | 'runnerShoes' | 'nightCloak' | 'mudBoots'
  // Adler, Wüstenwölfe und Ameisen
  | 'eagleEgg' | 'cactusFig' | 'honeydew' | 'queenJelly' | 'stormFeather'
  // Irrlichtmoor
  | 'toadSlime' | 'wispSpark' | 'unkeVial' | 'lanternGlass' | 'lilyPotion'
  // Klapperschlucht
  | 'hardtack' | 'scaleStone' | 'rattleBone' | 'emberSpike'
  | `core${CoreGem}`;

export interface ItemDef {
  id: string;
  name: string;
  kind: ItemKind;
  description: string;
  /** Gewicht in Einheiten; die Tragkraft hängt von STR ab */
  weight: number;
  icon: ItemIcon;
  atk?: number;
  def?: number;
  /** Werte-Boni, solange angelegt (z. B. VIT +3) */
  bonus?: Partial<Stats>;
  /** Max-HP, solange angelegt */
  maxHp?: number;
  /** Max-SP, solange angelegt */
  maxSp?: number;
  /** Zauber brauchen um diesen Anteil weniger Zeit, solange angelegt */
  castFaster?: number;
  /** Ab welcher Klassenstufe man es anlegen kann: 0 = alle (auch Novice), 1 = ab der ersten Klasse */
  minTier?: number;
  /** Verbrauchsgüter: Heilung */
  heal?: number;
  /** Verbrauchsgüter: SP zurück */
  healSp?: number;
  /** Gleiche Gegenstände stapeln sich in einem Feld */
  stack?: boolean;
  /** Was ein Händler dafür zahlt (Gambila je Stück); fehlt der Wert, kauft ihn niemand */
  sell?: number;
  /** Sockel, mit denen der Gegenstand im Laden oder als gewöhnliche Beute kommt */
  sockets?: number;
  /** Gift und Bluten schaden um diesen Anteil weniger, solange angelegt */
  poisonResist?: number;
  /** Angriff, solange angelegt (bei Rüstung und Accessoires; bei Waffen zählt atk) */
  atkBonus?: number;
  /** Ausweichen, solange angelegt */
  flee?: number;
  /** Treffen, solange angelegt */
  hit?: number;
  /** Nur für diese Klassen (fehlt der Wert: für alle ab `minTier`) */
  jobs?: readonly string[];
  /** Nichts kann einen verlangsamen, solange angelegt */
  slowImmune?: boolean;
  /** Geschlecht des Namens (für „Zäher Dolch“, „Zähes Beil“); Standard männlich */
  genus?: 'm' | 'f' | 'n' | 'pl';
}

const w = (id: string, name: string, weapon: WeaponKind, atk: number, weight: number, description: string): ItemDef => ({ id, name, kind: 'weapon', icon: { weapon }, atk, weight, description });

/**
 * Katalog. Ein Gegenstand kommt erst hierher, wenn er an der Figur, als Symbol, am Boden und
 * (bei Waffen) im Schlag sauber ausgearbeitet und abgenommen ist.
 */
export const ITEMS: Record<string, ItemDef> = Object.fromEntries(
  [
    { ...w('holzknueppel', 'Holzknüppel', 'club', 12, 40, 'Ein knorriger Ast mit gutem Griff. Die erste Waffe jedes Novice.'), sell: 25 },
    { id: 'holzschild', name: 'Holzschild', kind: 'shield', icon: { shield: 'round' }, def: 3, weight: 50, sell: 60, description: 'Runder Schild aus Brettern mit Eisenrand und Buckel. Wird an der linken Hand getragen.' },
    { id: 'apfel', name: 'Apfel', kind: 'usable', icon: { shape: 'apple' }, heal: 16, weight: 2, stack: true, sell: 6, description: 'Knackig und süß. Heilt 16 HP.' },
    // Waffenladen in Perseia (Einkaufspreis im Laden, Verkauf an Händler zum halben Preis)
    { ...w('dolch', 'Dolch', 'dagger', 17, 40, 'Kurze, leichte Klinge. Schnell gezogen und schnell geführt.'), sell: 25 },
    { ...w('kurzschwert', 'Kurzschwert', 'sword', 25, 50, 'Gerades Einhandschwert mit Messingparierstange. Die Waffe der Stadtwache.'), sell: 50 },
    // Novices führen wie im klassischen Vorbild nur Dolche, Einhandschwerter (und ihren Knüppel)
    { ...w('streitkolben', 'Streitkolben', 'mace', 37, 70, 'Eisenkopf mit Stacheln auf dunklem Holzschaft. Schwer, aber er trifft hart.'), sell: 310, minTier: 1 },
    { ...w('beil', 'Beil', 'axe', 38, 80, 'Breites Blatt an einem kurzen Stiel. Spaltet Holz und Panzer.'), sell: 250, minTier: 1 },
    // Kräuterstube in Perseia
    { id: 'roter_trank', name: 'Roter Kräutertrank', kind: 'usable', icon: { shape: 'potionRed' }, heal: 45, weight: 7, stack: true, sell: 25, description: 'Aus Hagebutte und Spitzwegerich. Heilt 45 HP.' },
    { id: 'oranger_trank', name: 'Oranger Kräutertrank', kind: 'usable', icon: { shape: 'potionOrange' }, heal: 105, weight: 10, stack: true, sell: 100, description: 'Mit Ringelblume angesetzt. Heilt 105 HP.' },
    { id: 'gelber_trank', name: 'Gelber Kräutertrank', kind: 'usable', icon: { shape: 'potionYellow' }, heal: 175, weight: 13, stack: true, sell: 275, description: 'Johanniskraut und Honig, lange gezogen. Heilt 175 HP.' },
    { id: 'blauer_trank', name: 'Blauer Manatrank', kind: 'usable', icon: { shape: 'potionBlue' }, healSp: 30, weight: 15, stack: true, sell: 200, description: 'Kühl und nach Minze. Gibt 30 SP zurück.' },
    // Beute der Raupen-Familie
    { id: 'raupenborste', name: 'Raupenborste', kind: 'etc', icon: { shape: 'bristleGreen' }, weight: 1, stack: true, sell: 3, description: 'Ein grünes Büschel steifer Borsten von einer Stachelraupe. Pikst ein bisschen.' },
    { id: 'distelborste', name: 'Distelborste', kind: 'etc', icon: { shape: 'bristleViolet' }, weight: 1, stack: true, sell: 6, description: 'Violette Borsten einer Distelraupe, an den Spitzen hell.' },
    { id: 'rostborste', name: 'Rostborste', kind: 'etc', icon: { shape: 'bristleRust' }, weight: 1, stack: true, sell: 11, description: 'Harte, rostrote Borsten. Schmiede mischen sie in Bürsten für Eisen.' },
    { id: 'distelbluete', name: 'Distelblüte', kind: 'etc', icon: { shape: 'thistle' }, weight: 1, stack: true, sell: 8, description: 'Eine purpurne Distelblüte mit stacheligem Kelch. Distelraupen tragen sie mit sich herum.' },
    { id: 'harzklumpen', name: 'Harzklumpen', kind: 'etc', icon: { shape: 'resin' }, weight: 2, stack: true, sell: 12, description: 'Bernsteinfarbenes Harz, klebrig und duftend. Rostraupen kauen darauf.' },
    { id: 'seidenfaden', name: 'Seidenfaden', kind: 'etc', icon: { shape: 'silkSkein' }, weight: 1, stack: true, sell: 9, description: 'Ein Strang heller Raupenseide, fest und glänzend.' },
    { id: 'falterstaub', name: 'Falterstaub', kind: 'etc', icon: { shape: 'dustVial' }, weight: 1, stack: true, sell: 35, description: 'Schimmernder Staub von Dämmerfaltern, in einem Fläschchen gesammelt.' },
    { id: 'fluegelschuppe', name: 'Flügelschuppe', kind: 'etc', icon: { shape: 'wingScale' }, weight: 1, stack: true, sell: 22, description: 'Ein Stück Falterflügel mit Augenfleck. Leicht wie Papier.' },
    { id: 'kokonhuelle', name: 'Kokonhülle', kind: 'top', icon: { top: 'kokonkappe' }, def: 1, maxHp: 100, weight: 20, sell: 120, description: 'Die leere Hülle eines Seidenkokons als Kappe. Hält erstaunlich viel aus. Max. HP +100.' },
    { id: 'borstenkrone', name: 'Borstenkrone', kind: 'top', icon: { top: 'borstenkrone' }, def: 3, bonus: { vit: 3 }, weight: 30, sell: 900, description: 'Olivfarbenes Band mit Goldrand, drei Steinen und sieben Stacheln. Von der Dämmerkönigin. VIT +3.' },
    // Beute der Käfer: Materialien
    { id: 'moosbaellchen', name: 'Moosbällchen', kind: 'etc', icon: { shape: 'mossBall' }, weight: 1, stack: true, sell: 6, description: 'Ein festes Bällchen aus Moos, das ein Kullerkäfer vor sich hergerollt hat.' },
    { id: 'chitinsplitter', name: 'Chitinsplitter', kind: 'etc', icon: { shape: 'chitinShard' }, weight: 1, stack: true, sell: 10, description: 'Glänzende, kupferbraune Splitter von einem Käferpanzer. Hart und erstaunlich leicht.' },
    { id: 'panzerschale', name: 'Panzerschale', kind: 'etc', icon: { shape: 'shellPiece' }, weight: 2, stack: true, sell: 9, description: 'Ein gewölbtes, olivgrünes Schalenstück eines Kugelkäfers mit quer laufenden Platten.' },
    { id: 'waelzerballen', name: 'Wälzerballen', kind: 'etc', icon: { shape: 'waelzerBall' }, weight: 4, stack: true, sell: 40, description: 'Ein großer, dicht gewickelter Moosballen eines Mooswälzers. Zwischen dem Moos stecken Zweige.' },
    { id: 'panzerplatte', name: 'Panzerplatte', kind: 'etc', icon: { shape: 'plateBlue' }, weight: 3, stack: true, sell: 45, description: 'Eine stahlblaue Platte vom Rücken eines Panzerkuglers. Klingt wie Metall, wenn man daraufklopft.' },
    { id: 'klette', name: 'Klette', kind: 'etc', icon: { shape: 'burr' }, weight: 1, stack: true, sell: 110, description: 'Eine Klette aus dem Ballen eines Dornwälzers, voller kleiner Haken. Bleibt überall hängen.' },
    { id: 'steinplatte', name: 'Steinplatte', kind: 'etc', icon: { shape: 'plateStone' }, weight: 5, stack: true, sell: 120, description: 'Eine grau gesprenkelte Panzerplatte eines Steinkuglers, schwer wie ein Stein, Moos in den Fugen.' },
    // Beute der Käfer: Ausrüstung aus den Schalen
    { id: 'fuehlerreif', name: 'Fühlerreif', kind: 'top', icon: { top: 'fuehlerreif' }, def: 1, bonus: { dex: 1 }, weight: 10, sell: 80, description: 'Schmaler Reif aus Kullerkäfer-Chitin, vorn zwei Fühler mit Fächerkeule. DEX +1.' },
    { id: 'chitinschild', name: 'Chitinschild', kind: 'shield', icon: { shield: 'chitin' }, def: 4, weight: 60, sell: 150, description: 'Ovale, gewölbte Schale eines Kugelkäfers mit quer laufenden Platten. Wird an der linken Hand getragen.' },
    { id: 'moospanzer', name: 'Moospanzer', kind: 'armor', icon: { shape: 'armorMoss' }, def: 4, bonus: { vit: 1 }, weight: 90, sell: 400, description: 'Brustpanzer aus den schwarzgrünen Schalen eines Mooswälzers; auf den Platten wächst noch Moos. VIT +1.' },
    { id: 'asselhelm', name: 'Asselhelm', kind: 'top', icon: { top: 'asselhelm' }, def: 4, maxHp: 60, weight: 35, sell: 450, description: 'Haube aus stahlblauen Panzerplatten, die wie bei einer Assel übereinanderliegen. Max. HP +60.' },
    { id: 'dornenschild', name: 'Dornenschild', kind: 'shield', icon: { shield: 'dorn' }, def: 5, bonus: { str: 1 }, weight: 80, sell: 900, description: 'Zwei rostrote Deckflügel eines Dornwälzers, rundum ein Kranz kurzer Dornen. STR +1.' },
    { id: 'steinpanzer', name: 'Steinpanzer', kind: 'armor', icon: { shape: 'armorStone' }, def: 8, weight: 200, sell: 1100, description: 'Schwerer Brustpanzer aus den Platten eines Steinkuglers, grau gesprenkelt, Moos in den Fugen.' },
    { id: 'waelzerhelm', name: 'Wälzerhelm', kind: 'top', icon: { top: 'waelzerhelm' }, def: 5, bonus: { str: 2, vit: 1 }, weight: 40, sell: 2500, description: 'Uralte Käferhaube des Alten Wälzers voller Flechten, mit Stirnkamm, Fächerfühlern und einem kleinen Pilz. STR +2, VIT +1.' },
    { id: 'koenigspanzer', name: 'Königspanzer', kind: 'armor', icon: { shape: 'armorRoyal' }, def: 10, bonus: { vit: 2 }, maxHp: 150, weight: 180, sell: 3000, description: 'Brustpanzer aus den bronzegrünen Platten des Kugelkönigs, die Kanten golden. VIT +2, Max. HP +150.' },
    // Vom Hutmacher Kuno: aus 30 Panzerschalen
    // ---- Pilzfamilie
    { id: 'sporenbeutel', name: 'Sporenbeutel', kind: 'etc', icon: { shape: 'sporePouch' }, weight: 1, stack: true, sell: 7, description: 'Ein kleiner Stoffbeutel voller blassgelber Sporen. Beim Öffnen niest man.' },
    { id: 'pilzstiel', name: 'Pilzstiel', kind: 'etc', icon: { shape: 'stemPiece' }, weight: 2, stack: true, sell: 10, description: 'Ein dickes, weißes Stück Pilzstiel. Fest, faserig und erstaunlich zäh.' },
    { id: 'hutlingskappe', name: 'Hutlingskappe', kind: 'etc', icon: { shape: 'capPiece' }, weight: 2, stack: true, sell: 14, description: 'Der braune Hut eines Hutlings, unten die hellen Lamellen. Zäh wie Leder.' },
    { id: 'giftsporen', name: 'Giftsporen', kind: 'etc', icon: { shape: 'poisonVial' }, weight: 1, stack: true, sell: 30, description: 'Giftgrüner Sporenstaub eines Giftlings, sicher in einem Fläschchen verkorkt.' },
    { id: 'leuchtstaub', name: 'Leuchtstaub', kind: 'etc', icon: { shape: 'glowDust' }, weight: 1, stack: true, sell: 45, description: 'Hellblau schimmernder Staub eines Leuchtlings. Leuchtet im Dunkeln.' },
    { id: 'wurzelfaser', name: 'Wurzelfaser', kind: 'etc', icon: { shape: 'rootFiber' }, weight: 2, stack: true, sell: 55, description: 'Ein Bündel zäher, verdrehter Wurzeln eines Morchlings, in der Mitte zusammengebunden.' },
    { id: 'steinpilz', name: 'Steinpilz', kind: 'usable', icon: { shape: 'porcini' }, heal: 40, weight: 3, stack: true, sell: 18, description: 'Ein dicker Steinpilz mit braunem Hut. Schmeckt nussig. Heilt 40 HP.' },
    { id: 'morchel', name: 'Morchel', kind: 'usable', icon: { shape: 'morel' }, heal: 90, weight: 4, stack: true, sell: 45, description: 'Eine hohe, wabige Morchel. Eine Delikatesse. Heilt 90 HP.' },
    { id: 'pilzhut', name: 'Pilzhut', kind: 'top', icon: { top: 'pilzhut' }, def: 2, bonus: { int: 1 }, weight: 20, sell: 100, description: 'Der cremig-orange Hut eines Sporlings mit hellen Tupfen, breit über den Kopf gestülpt. INT +1.' },
    { id: 'hutschild', name: 'Hutschild', kind: 'shield', icon: { shield: 'hut' }, def: 3, bonus: { vit: 1 }, weight: 45, sell: 250, description: 'Der breite braune Hut eines Hutlings, zäh wie Leder, hinten die Lamellen und ein Riemen. VIT +1.' },
    { id: 'giftlingskappe', name: 'Giftlingskappe', kind: 'top', icon: { top: 'giftlingskappe' }, def: 3, bonus: { dex: 1 }, weight: 20, sell: 600, description: 'Violetter, spitz zulaufender Giftlingshut mit giftgrünen Tupfen. Riecht ein wenig. DEX +1.' },
    { id: 'leuchtanhaenger', name: 'Leuchtpilz-Anhänger', kind: 'accessory', icon: { shape: 'glowPendant' }, bonus: { int: 1 }, maxSp: 20, weight: 5, sell: 800, description: 'Ein kleiner Leuchtling-Glockenpilz an einem Lederband. Hört nie ganz auf zu leuchten. INT +1, Max. SP +20.' },
    { id: 'wurzelstiefel', name: 'Wurzelstiefel', kind: 'shoes', icon: { shape: 'rootBoots' }, def: 2, maxHp: 80, weight: 40, sell: 900, description: 'Feste Lederstiefel, von den zähen Wurzeln eines Morchlings umrankt. Max. HP +80.' },
    { id: 'myzelkrone', name: 'Myzelkrone', kind: 'top', icon: { top: 'myzelkrone' }, def: 4, bonus: { int: 2, vit: 1 }, weight: 30, sell: 2500, description: 'Krone des Myzelkönigs aus dunklen Wurzeln mit leuchtendem Myzel, vorn ein Fliegenpilz. INT +2, VIT +1.' },
    // ---- Holzwesen
    { id: 'trockenzweig', name: 'Trockenzweig', kind: 'etc', icon: { shape: 'twigBundle' }, weight: 1, stack: true, sell: 8, description: 'Ein Bündel trockener Zweige, mit Gras zusammengebunden. Knackt beim Biegen.' },
    { id: 'eichel', name: 'Eichel', kind: 'etc', icon: { shape: 'acorn' }, weight: 1, stack: true, sell: 11, description: 'Eine glatte, glänzende Eichel mit Hütchen. Eichlinge werfen sie erstaunlich zielsicher.' },
    { id: 'rindenstueck', name: 'Rindenstück', kind: 'etc', icon: { shape: 'barkPiece' }, weight: 3, stack: true, sell: 24, description: 'Ein dickes, tief gefurchtes Stück Rinde von einem Rindenwicht. Hart wie ein Brett.' },
    { id: 'moospolster', name: 'Moospolster', kind: 'etc', icon: { shape: 'mossPad' }, weight: 2, stack: true, sell: 30, description: 'Ein weiches, dichtes Moospolster vom Rücken eines Moosknorzes, mit ein paar Farnblättchen.' },
    { id: 'knorrholz', name: 'Knorrholz', kind: 'etc', icon: { shape: 'knorrWood' }, weight: 4, stack: true, sell: 120, description: 'Ein knorriges Stück Holz vom Altknorr, schwer und so dicht, dass es im Wasser sinkt.' },
    { id: 'zweigkranz', name: 'Zweigkranz', kind: 'top', icon: { top: 'zweigkranz' }, def: 1, bonus: { agi: 1 }, weight: 10, sell: 120, description: 'Ein Kranz aus biegsamen Zweigen eines Zweiglings, hier und da treibt noch ein Blatt aus. AGI +1.' },
    { id: 'eichelhut', name: 'Eichelhut', kind: 'top', icon: { top: 'eichelhut' }, def: 2, bonus: { dex: 1 }, weight: 20, sell: 300, description: 'Die geschuppte Kappe einer Rieseneichel mit Stielchen obendrauf. Sitzt erstaunlich fest. DEX +1.' },
    { id: 'knorrkrone', name: 'Knorrkrone', kind: 'top', icon: { top: 'knorrkrone' }, def: 4, bonus: { vit: 2, str: 1 }, maxHp: 100, weight: 35, sell: 2800, description: 'Krone aus verdrehten Ästen des Altknorrs mit kleinen Laubbüscheln; vorn glimmt ein Stück Herzholz. VIT +2, STR +1, Max. HP +100.' },
    { id: 'rindenschild', name: 'Rindenschild', kind: 'shield', icon: { shield: 'rinde' }, def: 6, weight: 110, sell: 900, description: 'Eine dicke, tief gefurchte Rindenplatte von einem Rindenwicht, oben ein Moospolster. Schwer, aber kaum zu durchschlagen.' },
    { id: 'moosmantel', name: 'Moosmantel', kind: 'garment', icon: { shape: 'mossCloak' }, def: 2, bonus: { vit: 1 }, maxHp: 80, weight: 40, sell: 1000, description: 'Ein weicher Umhang aus dichtem Moos vom Rücken eines Moosknorzes. Warm, leise und riecht nach Wald. VIT +1, Max. HP +80.' },
    { id: 'altknorrstab', name: 'Altknorrstab', kind: 'weapon', icon: { weapon: 'knorrstab' }, atk: 48, bonus: { int: 3 }, minTier: 1, weight: 90, sell: 2400, description: 'Knorriger Stab aus einem Ast des Altknorrs; in der Gabel oben glimmt Herzholz. Ab der ersten Klasse. INT +3.' },
    { id: 'eichelbrot', name: 'Eichelbrot', kind: 'usable', icon: { shape: 'acornBread' }, heal: 60, weight: 3, stack: true, sell: 26, description: 'Ein kleiner dunkler Laib aus Eichelmehl, mit Eicheln obendrauf. Nahrhaft. Heilt 60 HP.' },
    { id: 'waldhonig', name: 'Waldhonig', kind: 'usable', icon: { shape: 'honeyJar' }, heal: 120, weight: 4, stack: true, sell: 55, description: 'Dunkler, würziger Honig in einem kleinen Tontopf. Moosknorze bewachen die Waben unter ihrem Moos. Heilt 120 HP.' },
    { id: 'schalenhelm', name: 'Schalenhelm', kind: 'top', icon: { top: 'schalenhelm' }, def: 2, weight: 25, sell: 200, description: 'Runde Haube aus Kugelkäfer-Schalen mit Schirm, Knauf und Lederriemen. Von Hutmacher Kuno.' },
    { id: 'glibberschleim', name: 'Glibberschleim', kind: 'etc', icon: { shape: 'slime' }, weight: 1, stack: true, sell: 3, description: 'Weiches, minzgrünes Gelee von einem Glibber. Händler nehmen es gern.' },
    // ---- Abwasserkanäle: Ratten, Fledermäuse, Kanalkäfer
    { id: 'rattenschwanz', name: 'Rattenschwanz', kind: 'etc', icon: { shape: 'ratTail' }, weight: 1, stack: true, sell: 8, description: 'Ein langer, nackter Rattenschwanz. Gerber zahlen ein paar Münzen dafür, warum, sagen sie nicht.' },
    { id: 'kaeserinde', name: 'Käserinde', kind: 'usable', icon: { shape: 'cheeseRind' }, heal: 40, weight: 2, stack: true, sell: 12, description: 'Ein angenagtes Stück Käse mit dicker Rinde aus einem Rattenlager. Noch gut. Heilt 40 HP.' },
    { id: 'pestfell', name: 'Pestfell', kind: 'etc', icon: { shape: 'pestFur' }, weight: 2, stack: true, sell: 30, description: 'Räudiges, grünlich verfärbtes Fell einer Pestratte. Nur mit Handschuhen anfassen.' },
    { id: 'fledermausfluegel', name: 'Fledermausflügel', kind: 'etc', icon: { shape: 'batWing' }, weight: 1, stack: true, sell: 10, description: 'Eine dünne, ledrige Flughaut mit feinen Knochen. Kräuterkundige trocknen sie für Tränke.' },
    { id: 'fledermauszahn', name: 'Fledermauszahn', kind: 'etc', icon: { shape: 'batFang' }, weight: 1, stack: true, sell: 18, description: 'Ein kleiner, nadelspitzer Eckzahn. Schmuckmacher fädeln sie zu Ketten auf.' },
    { id: 'blutzahn', name: 'Blutzahn', kind: 'etc', icon: { shape: 'bloodFang' }, weight: 1, stack: true, sell: 45, description: 'Der lange Fangzahn eines Saugflatterers, an der Spitze rötlich verfärbt.' },
    { id: 'schlammklumpen', name: 'Schlammklumpen', kind: 'etc', icon: { shape: 'mudLump' }, weight: 3, stack: true, sell: 14, description: 'Zäher, dunkler Kanalschlamm, zu einem Klumpen gerollt. Riecht genau so, wie man denkt.' },
    { id: 'gruenspanplatte', name: 'Grünspanplatte', kind: 'etc', icon: { shape: 'verdigrisPlate' }, weight: 3, stack: true, sell: 35, description: 'Eine gewölbte Panzerplatte eines Rohrkuglers, grün angelaufen wie altes Kupfer.' },
    { id: 'kupferdraht', name: 'Kupferdraht', kind: 'etc', icon: { shape: 'copperWire' }, weight: 1, stack: true, sell: 28, description: 'Eine Rolle alter Kupferdraht aus den Rohren. Rohrkugler sammeln ihn, niemand weiß wozu.' },
    { id: 'koenigsknoten', name: 'Königsknoten', kind: 'etc', icon: { shape: 'ratKnot' }, weight: 2, stack: true, sell: 150, description: 'Ein Stück aus dem Knoten verknoteter Schwänze, der der Rattenkönig ist. Zuckt manchmal noch.' },
    { id: 'schwingenhaut', name: 'Schwingenhaut', kind: 'etc', icon: { shape: 'nightWing' }, weight: 2, stack: true, sell: 160, description: 'Ein großes Stück Flughaut der Alten Nachtschwinge, dunkel wie die Nacht und zäh wie Leder.' },
    { ...w('rattenzahndolch', 'Rattenzahndolch', 'zahndolch', 32, 40, 'Ein ausgeschlagener Nagezahn des Rattenkönigs als Klinge, mit orangem Schmelz an der Schneide. AGI +2.'), bonus: { agi: 2 }, sell: 1800, sockets: 2 },
    { id: 'rohrschild', name: 'Rohrschild', kind: 'shield', icon: { shield: 'rohr' }, def: 5, bonus: { vit: 1 }, weight: 90, sell: 850, description: 'Runde Platte aus altem Kupfer mit Grünspan, rostigem Nietenrand und einem Rohrstutzen in der Mitte. VIT +1.' },
    { id: 'lauscherohren', name: 'Lauscherohren', kind: 'top', icon: { top: 'lauscher' }, def: 1, bonus: { dex: 2 }, weight: 10, sell: 700, genus: 'pl', description: 'Lederreif mit zwei großen Fledermausohren. Man hört jedes Tropfen im Kanal. DEX +2.' },
    { id: 'pestmaske', name: 'Pestmaske', kind: 'low', icon: { low: 'pestmaske' }, def: 1, bonus: { vit: 1 }, poisonResist: 0.5, weight: 15, sell: 600, genus: 'f', sockets: 0, description: 'Lederner Schnabel über Nase und Mund, gefüllt mit Kräutern gegen den Gestank. VIT +1, Gift und Bluten nur halb so schlimm.' },
    { id: 'flederhaube', name: 'Flederhaube', kind: 'top', icon: { top: 'flederhaube' }, def: 2, bonus: { agi: 1 }, flee: 3, weight: 20, sell: 700, genus: 'f', sockets: 1, description: 'Eng anliegende Haube aus dunkler Schwingenhaut mit zwei gefalteten Flügeln an den Seiten. AGI +1, FLEE +3.' },
    { id: 'rattenzahnkette', name: 'Rattenzahnkette', kind: 'accessory', icon: { shape: 'ratToothChain' }, bonus: { str: 1 }, atkBonus: 4, weight: 5, sell: 650, genus: 'f', description: 'Ein Lederband mit fünf orange angelaufenen Nagezähnen. Klappert leise beim Laufen. ATK +4, STR +1.' },
    { id: 'laeuferschuhe', name: 'Läuferschuhe', kind: 'shoes', icon: { shape: 'runnerShoes' }, def: 1, bonus: { agi: 2 }, flee: 2, weight: 15, sell: 800, genus: 'pl', description: 'Leichte Schuhe aus grauem Rattenfell, geschnürt mit einem Schwanzriemen. Man hört sich selbst kaum. AGI +2, FLEE +2.' },
    { id: 'schlammstiefel', name: 'Schlammstiefel', kind: 'shoes', icon: { shape: 'mudBoots' }, def: 3, bonus: { vit: 1 }, maxHp: 120, slowImmune: true, weight: 60, sell: 1100, genus: 'pl', description: 'Schwere Lederstiefel, bis über den Knöchel mit trockenem Schlamm verkrustet. VIT +1, Max. HP +120, nichts kann dich verlangsamen.' },
    { id: 'nachtumhang', name: 'Nachtumhang', kind: 'garment', icon: { shape: 'nightCloak' }, def: 2, bonus: { agi: 2 }, flee: 6, maxSp: 30, weight: 30, sell: 2400, sockets: 1, description: 'Umhang aus der Flughaut der Alten Nachtschwinge, mit Fingerknochen als Rippen und einer blutroten Fibel. AGI +2, FLEE +6, Max. SP +30.' },
    // Adler, Wüstenwölfe und Ameisen: wenig, dafür brauchbar
    { id: 'adlerei', name: 'Adlerei', kind: 'usable', icon: { shape: 'eagleEgg' }, heal: 140, weight: 5, stack: true, sell: 70, description: 'Ein großes, gesprenkeltes Ei samt ein paar Zweigen vom Horst. Macht richtig satt. Heilt 140 HP.' },
    { id: 'kaktusfeige', name: 'Kaktusfeige', kind: 'usable', icon: { shape: 'cactusFig' }, heal: 90, healSp: 8, weight: 3, stack: true, sell: 60, description: 'Süß und saftig, wenn man die Stacheln überlebt. Heilt 90 HP und gibt 8 SP zurück.' },
    { id: 'honigtau', name: 'Honigtau', kind: 'usable', icon: { shape: 'honeydew' }, healSp: 25, weight: 4, stack: true, sell: 80, description: 'Klarer, kühler Tau aus dem Vorrat der Ameisen, leicht zu tragen. Gibt 25 SP zurück.' },
    { id: 'koeniginnengelee', name: 'Königinnengelee', kind: 'usable', icon: { shape: 'queenJelly' }, heal: 300, healSp: 60, weight: 5, stack: true, sell: 450, description: 'Damit ziehen Ameisen ihre Königinnen groß. Heilt 300 HP und gibt 60 SP zurück.' },
    { ...w('fahlzahn', 'Fahlzahn', 'fahlzahn', 62, 60, 'Geschwungene, mondhelle Klinge; zwei Wolfsfänge bilden die Parierstange, darunter ein Kragen aus Fahlmähnes Fell. Ab der ersten Klasse. AGI +2.'), bonus: { agi: 2 }, minTier: 1, sell: 3200, sockets: 2 },
    { ...w('bernsteinzepter', 'Bernsteinzepter', 'zepter', 45, 70, 'Schaft aus dunklem Chitin mit Goldringen; oben halten zwei Ameisenzangen einen leuchtenden Bernstein. Ab der ersten Klasse. INT +5, Max. SP +80.'), bonus: { int: 5 }, maxSp: 80, minTier: 1, sell: 4000, sockets: 2, genus: 'n' },
    { id: 'sturmfeder', name: 'Sturmfeder', kind: 'accessory', icon: { shape: 'stormFeather' }, bonus: { agi: 2, dex: 2 }, flee: 4, weight: 3, sell: 2600, sockets: 1, genus: 'f', description: 'Eine blaue Schwungfeder des Sturmkönigs in goldener Fassung. Sie zeigt immer in den Wind. AGI +2, DEX +2, FLEE +4.' },
    // Irrlichtmoor
    { id: 'seerosentrank', name: 'Seerosentrank', kind: 'usable', icon: { shape: 'lilyPotion' }, heal: 110, healSp: 15, weight: 5, stack: true, sell: 90, description: 'Aus Blüten vom Moorrand angesetzt, süß und kühl. Heilt 110 HP und gibt 15 SP zurück.' },
    { id: 'irrlichtfunke', name: 'Irrlichtfunke', kind: 'usable', icon: { shape: 'wispSpark' }, healSp: 22, weight: 1, stack: true, sell: 45, description: 'Kribbelt auf der Zunge und leuchtet kurz durch die Backen. Gibt 22 SP zurück.' },
    { id: 'kroetenschleim', name: 'Krötenschleim', kind: 'etc', icon: { shape: 'toadSlime' }, weight: 2, stack: true, sell: 22, description: 'Zäh, olivgrün und gut gegen Warzen. Wiebke im Irrlichtmoor kocht daraus Tränke.' },
    { id: 'unkengift', name: 'Unkengift', kind: 'etc', icon: { shape: 'unkeVial' }, weight: 1, stack: true, sell: 42, description: 'Brennt schon beim Hinsehen. In kleinen Mengen macht es Tränke stark, sagt Wiebke.' },
    { id: 'laternenglas', name: 'Altes Laternenglas', kind: 'etc', icon: { shape: 'lanternGlass' }, weight: 2, stack: true, sell: 55, genus: 'n', description: 'Eine grünliche Scherbe, in der noch ein Rest Licht hängt. Aus vielen davon baut Wiebke eine Kopflaterne.' },
    { ...w('schilfstab', 'Schilfstab', 'schilfstab', 40, 50, 'Drei Schilfrohre, mit Bast umwickelt; oben halten sie ein Irrlicht fest. Für Magier und Heiler. INT +4, Max. SP +60.'), bonus: { int: 4 }, maxSp: 60, minTier: 1, jobs: ['Magier', 'Heiler'], sell: 3400, sockets: 2 },
    { id: 'kopflaterne', name: 'Kopflaterne', kind: 'top', icon: { top: 'kopflaterne' }, def: 2, bonus: { dex: 2 }, hit: 5, weight: 25, sell: 900, genus: 'f', description: 'Lederkappe mit einer kleinen Laterne über der Stirn. Man sieht, wohin man schlägt. DEX +2, HIT +5.' },
    { id: 'mooskrone', name: 'Mooskrone', kind: 'top', icon: { top: 'mooskrone' }, def: 4, bonus: { int: 2, vit: 1 }, maxSp: 50, weight: 30, sell: 2800, genus: 'f', description: 'Ein dichter Moosreif mit Rohrkolben und einer Seerose, die nie welkt. INT +2, VIT +1, Max. SP +50.' },
    // Klapperschlucht
    { id: 'raeuberzwieback', name: 'Räuberzwieback', kind: 'usable', icon: { shape: 'hardtack' }, heal: 150, weight: 6, stack: true, sell: 110, description: 'Hart wie die Schlucht und mindestens so alt. Macht trotzdem satt. Heilt 150 HP.' },
    { id: 'panzerstein', name: 'Panzerstein', kind: 'etc', icon: { shape: 'scaleStone' }, weight: 3, stack: true, sell: 58, description: 'Eine Steinplatte vom Rücken einer Geröllechse, innen glatt wie Leder. Tilda beschwert damit ihre Seile.' },
    { id: 'klapperknochen', name: 'Klapperknochen', kind: 'etc', icon: { shape: 'rattleBone' }, weight: 2, stack: true, sell: 62, description: 'Er klappert auch dann noch, wenn man ihn ganz ruhig hält. Tilda macht Windspiele daraus.' },
    { id: 'glutzacke', name: 'Glutzacke', kind: 'etc', icon: { shape: 'emberSpike' }, weight: 2, stack: true, sell: 80, genus: 'f', description: 'Eine Rückenzacke des Kluftwarans. In der Spitze sitzt noch Glut. Tilda brennt damit Seilenden ab.' },
    { ...w('zackenklinge', 'Zackenklinge', 'zackenklinge', 52, 60, 'Schwarzer Basalt, in dem noch Glut steckt. Die Zacken an der Schneide saßen einmal auf dem Rücken eines Warans. STR +2.'), bonus: { str: 2 }, minTier: 1, sell: 2600, sockets: 2, genus: 'f' },
    { ...w('sturmklinge', 'Sturmklinge', 'sturmklinge', 96, 110, 'Eine Schwungfeder aus blauem Stahl. Länger als dein Arm, und sie pfeift bei jedem Schwung. STR +2, AGI +2.'), bonus: { str: 2, agi: 2 }, minTier: 1, jobs: ['Schwertkämpfer'], sell: 4200, sockets: 2, genus: 'f' },
    { ...w('windstab', 'Windstab', 'windstab', 46, 50, 'Ein vom Wind gedrehter Ast. Die Harpyienkralle oben lässt den Stein nicht los, auch nicht für dich. INT +4, DEX +2, Zauberzeit −8 %.'), bonus: { int: 4, dex: 2 }, castFaster: 0.08, minTier: 1, jobs: ['Magier', 'Heiler'], sell: 4200, sockets: 2 },
    { id: 'raeuberband', name: 'Räuberband', kind: 'top', icon: { top: 'raeuberband' }, def: 1, bonus: { str: 1, agi: 1 }, flee: 4, weight: 10, sell: 950, genus: 'n', description: 'Rotes Tuch mit Punkten, seitlich geknotet. Die Vorbesitzer brauchen es nicht mehr. STR +1, AGI +1, FLEE +4.' },
    { id: 'schlapphut', name: 'Schlapphut', kind: 'top', icon: { top: 'schlapphut' }, def: 2, bonus: { dex: 2, luk: 2 }, weight: 20, sell: 1100, description: 'Breite Krempe gegen die Sonne, Harpyienfeder für den Stil. DEX +2, LUK +2.' },
    { id: 'federkrone', name: 'Federkrone', kind: 'top', icon: { top: 'federkrone' }, def: 4, bonus: { agi: 2, dex: 2 }, maxHp: 80, weight: 25, sell: 3400, genus: 'f', description: 'Goldreif mit zwei kleinen Harpyienschwingen. Sie zittern, bevor eine Böe kommt. AGI +2, DEX +2, Max. HP +80.' },
    // Kerne (siehe cores.ts)
    ...Object.values(CORES).map(coreItem),
  ].map((d) => [d.id, d as ItemDef]),
);

function coreItem(c: CoreDef): ItemDef {
  const lore = c.id === 'herzholz'
    ? 'Das innerste Holz des Altknorrs. Es ist warm und glimmt tief drinnen wie eine Glut, die nie ausgeht.'
    : `Der Kern eines ${c.from.replace(/^(Der|Die) /, '')}: ein kleiner, harter Stein, der sich warm anfühlt.`;
  return {
    id: c.id, name: c.name, kind: 'etc', weight: 1, stack: true, sell: c.sell,
    icon: { shape: c.gem ? `core${c.gem}` : 'heartwood' },
    description: `${lore} Passt in: ${CORE_FITS_LABEL[c.fits]}. ${coreEffects(c).join(', ')}.`,
  };
}

// Sockel: Laden- und Beuteausrüstung hat einen, die Anfangsausrüstung keinen, Bosswaffen zwei
for (const d of Object.values(ITEMS)) if (slotsFor(d).length && d.sockets === undefined) d.sockets = 1;
ITEMS.holzknueppel.sockets = 0;
ITEMS.holzschild.sockets = 0;
ITEMS.altknorrstab.sockets = 2;
for (const id of ['kurzschwert', 'beil']) ITEMS[id].genus = 'n';
for (const id of ['kokonhuelle', 'borstenkrone', 'giftlingskappe', 'myzelkrone', 'knorrkrone']) ITEMS[id].genus = 'f';
ITEMS.wurzelstiefel.genus = 'pl';

/** Höchstens so viele Sockel kann ein Gegenstand haben */
export const MAX_SOCKETS = 3;

/** Klassenstufe eines Jobs: Novice 0, erste Klassen 1, zweite Klassen 2 */
export function jobTier(job: string): number {
  return job === 'Novice' ? 0 : 1;
}

/** Darf eine Figur mit diesem Job den Gegenstand anlegen? */
export function canWear(def: ItemDef, job: string): boolean {
  return jobTier(job) >= (def.minTier ?? 0) && (!def.jobs || def.jobs.includes(job));
}

/** Braucht die Waffe beide Hände? */
export function isTwoHanded(itemId: string): boolean {
  const d = ITEMS[itemId];
  return !!d && 'weapon' in d.icon && TWO_HANDED.has(d.icon.weapon);
}

/** Auf welche Plätze passt ein Gegenstand? */
export function slotsFor(def: ItemDef): EquipSlot[] {
  switch (def.kind) {
    // Zweite Einhandwaffe links erst, wenn eine Klasse das erlaubt
    case 'weapon': return ['right'];
    case 'shield': return ['left'];
    case 'top': case 'mid': case 'low': case 'armor': case 'garment': case 'shoes': return [def.kind];
    case 'accessory': return ['acc1', 'acc2'];
    default: return [];
  }
}

/** Tragkraft: wächst mit STR. Ab 50 % keine natürliche Erholung, ab 90 % kein Angriff. */
export function maxWeight(str: number): number {
  return 800 + str * 30;
}

/** Was ein einzelnes Stück Ausrüstung von anderen gleicher Art unterscheidet */
export interface ItemExtra {
  /** Sockel dieses Stücks, falls anders als im Katalog (z. B. Beute mit zwei Sockeln) */
  sockets?: number;
  /** Eingesetzte Kerne, in der Reihenfolge des Einsetzens */
  cores?: string[];
}

export interface InvItem extends ItemExtra {
  /** Kennung innerhalb des Inventars einer Figur */
  uid: number;
  itemId: string;
  count: number;
}

/** Sockel eines Stücks (eigene Angabe oder Katalog) */
export function socketsOf(it: { itemId: string; sockets?: number }): number {
  return it.sockets ?? ITEMS[it.itemId]?.sockets ?? 0;
}

/** Wohin passt ein Kern in diesen Gegenstand? */
export function coreFits(fits: CoreFits, def: ItemDef): boolean {
  if (fits === 'head') return def.kind === 'top' || def.kind === 'mid' || def.kind === 'low';
  return fits === def.kind;
}

/** Nur gültige Sockel und Kerne übernehmen (beim Laden aus der Datenbank) */
export function sanitizeExtra(itemId: string, raw: unknown): ItemExtra {
  const def = ITEMS[itemId];
  if (!def || !raw || typeof raw !== 'object' || !slotsFor(def).length) return {};
  const r = raw as { sockets?: unknown; cores?: unknown };
  const out: ItemExtra = {};
  if (Number.isInteger(r.sockets) && (r.sockets as number) >= 0 && (r.sockets as number) <= MAX_SOCKETS && r.sockets !== def.sockets) out.sockets = r.sockets as number;
  const n = out.sockets ?? def.sockets ?? 0;
  if (Array.isArray(r.cores)) {
    const cores = r.cores.filter((c): c is string => typeof c === 'string' && !!CORES[c] && coreFits(CORES[c].fits, def)).slice(0, n);
    if (cores.length) out.cores = cores;
  }
  return out;
}

/**
 * Was ein Händler für ein Stück zahlt: jeder Sockel über den üblichen verdoppelt den Preis,
 * eingesetzte Kerne zahlt er dazu. undefined: kauft niemand.
 */
export function sellPriceOf(it: { itemId: string; sockets?: number; cores?: string[] }): number | undefined {
  const d = ITEMS[it.itemId];
  if (!d?.sell) return undefined;
  const extra = Math.max(0, socketsOf(it) - (d.sockets ?? 0));
  return d.sell * 2 ** extra + (it.cores ?? []).reduce((sum, c) => sum + (CORES[c]?.sell ?? 0), 0);
}

/** Nur die Sockel-Angaben eines Stücks (zum Weiterreichen an Boden, Magen, Datenbank) */
export function extraOf(it: ItemExtra): ItemExtra {
  const out: ItemExtra = {};
  if (it.sockets !== undefined) out.sockets = it.sockets;
  if (it.cores?.length) out.cores = [...it.cores];
  return out;
}

const ENDING = { m: 'er', f: 'e', n: 'es', pl: 'e' } as const;

/**
 * Name eines Stücks mit Sockeln und Kernen. Der häufigste Kern (bei Gleichstand der zuerst
 * eingesetzte) gibt den Beinamen, mehrfach mit „zweifach“ oder „dreifach“; jeder weitere Kern
 * wird ein Eigenschaftswort davor. „Dolch [1]“, „Dolch des Nagers [2]“,
 * „Dolch des zweifachen Nagers [2]“, „Verpesteter, zäher Streitkolben des Rattenkönigs [3]“.
 */
export function itemDisplayName(it: { itemId: string; sockets?: number; cores?: string[] }): string {
  const def = ITEMS[it.itemId];
  if (!def) return it.itemId;
  const n = socketsOf(it);
  const groups: { c: CoreDef; n: number }[] = [];
  for (const id of it.cores ?? []) {
    const c = CORES[id];
    if (!c) continue;
    const g = groups.find((x) => x.c.id === id);
    if (g) g.n++;
    else groups.push({ c, n: 1 });
  }
  groups.sort((a, b) => b.n - a.n);
  const ending = ENDING[def.genus ?? 'm'];
  const pre = groups.slice(1).map((x, i) => {
    const a = x.c.adj + ending;
    return i ? a : a[0].toUpperCase() + a.slice(1);
  }).join(', ');
  let suf = '';
  const main = groups[0];
  if (main) {
    const [art, ...rest] = main.c.suffix.split(' ');
    suf = main.n > 1 ? ` ${art} ${main.n === 2 ? 'zweifachen' : 'dreifachen'} ${rest.join(' ')}` : ` ${main.c.suffix}`;
  }
  return `${pre ? `${pre} ` : ''}${def.name}${suf}${n > 0 ? ` [${n}]` : ''}`;
}

export interface GroundItem extends ItemExtra {
  id: number;
  itemId: string;
  count: number;
  /** Liegeplatz in Weltkoordinaten (Zelle + Bruchteil), nicht auf die Zellmitte gerastert */
  x: number;
  y: number;
  /** Nur beim Fallenlassen: Startpunkt des Wurfs, damit der Client den Bogen zeigen kann */
  toss?: [number, number];
}

/** Zelle, in der ein Bodengegenstand liegt. */
export const groundCell = (g: { x: number; y: number }): [number, number] => [Math.floor(g.x), Math.floor(g.y)];

/** Wie weit Gegenstände beim Fallenlassen höchstens fliegen (Meter = Zellen). */
export const TOSS_RANGE = 1.5;
