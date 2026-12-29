// Aufbau der Spielfigur aus Kugeln und Ellipsoiden: Körper mit Klassengewand, Haltungen für
// Stehen, Laufen, Schlagen und Sitzen, Waffen, Schilde, Frisuren und Kopfschmuck.
// Koordinaten: y nach oben (Füße bei 0), x zur linken Seite der Figur, z nach vorn.
// Die Waffenhand ist die rechte Hand (x < 0).

import type { ItemIcon, ItemShape } from '../../../shared/src/items.js';
import { CORE_GEMS, type CoreGem } from '../../../shared/src/cores.js';
import { type Look, TWO_HANDED, type WeaponKind, defaultLook } from '../../../shared/src/look.js';
import { type Figure, type Fx, type MatSpec, type Material, type Prim, type Vec3, add, clamp, cross, lerp, norm, ramp, rotY, rotZ, sub } from './render.js';

export type Anim = 'idle' | 'walk' | 'attack' | 'sit' | 'hurt' | 'stoop';
/** headfull: Kopf samt hinterem Haar in einem Durchgang (eine zusammenhängende Haarfläche). */
export type Part = 'body' | 'head' | 'hairback' | 'headfull';

const TAU = Math.PI * 2;
const n3 = (x: number, y: number, z: number): Vec3 => norm([x, y, z]);
const neg = (v: Vec3): Vec3 => [-v[0], -v[1], -v[2]];

/** Proportionen: etwa 3,5 Köpfe, großer Kopf, eher kurze Beine. */
const PR = { leg: 12.3, up: 9.4, fore: 8.6, HS: 1.3, eyeX: 2.9, eyeY: 65.7, jaw: [5.0, 4.0, 5.1] as Vec3, jawY: 64.8, foot: 1.08 };

// ---------------------------------------------------------------- Materialien

/** Novice-Gewand: hängt an der Klasse, nicht an der Ausrüstung. */
const NOVICE = { shirt: [42, 34, 84], vest: [26, 36, 46], cape: [100, 24, 46], trim: [44, 50, 66], pants: [220, 12, 46], boots: [22, 34, 32] } as const;
/** Schwertkämpfer: blauer Waffenrock, Kettenhemd am Ausschnitt, Stahlschultern, roter Kragen und Saum. */
const SCHWERT = { shirt: [216, 40, 42], vest: [216, 40, 42], cape: [358, 54, 42], trim: [358, 54, 42], pants: [26, 14, 30], boots: [22, 38, 28] } as const;

/** Heiler: helle Robe, Schulterkragen und Mittelbahn in der Ordensfarbe, goldene Säume, Laterne am Gürtel. */
const HEILER = { robe: [40, 32, 87], fold: [34, 24, 72], cloth: [340, 44, 38], pants: [30, 14, 40], boots: [24, 36, 32] };
const isHeiler = (look: Look): boolean => look.outfit === 'heiler';

/** Entwurf für die zweite Klasse des Magiers: offener Mantel mit hohem Kragen, Halbumhang über einer Schulter, Zauberbuch an der Hüfte, glimmende Zeichen im Saum. */
const ERZMAGIER = { coat: [270, 10, 17], fold: [270, 12, 10], lining: [288, 52, 26], cloth: [284, 48, 42], under: [280, 14, 78], hem: [276, 14, 66], glow: [300, 90, 76], pants: [270, 8, 20], boots: [270, 10, 15], book: [284, 40, 30] };
/** Magier: schlichtes, kurzes Schülergewand mit Spitzkapuze, eine Ledertasche am Gürtel, wenig Zierrat. */
const MAGIER = { robe: [262, 32, 42], fold: [260, 34, 31], cloth: [262, 36, 25], hem: [42, 26, 80], glow: [188, 80, 70], pants: [250, 12, 27], boots: [24, 34, 30] };
const magierOf = (look: Look): typeof MAGIER | undefined => (look.outfit === 'magier' ? MAGIER : undefined);
const erzOf = (look: Look): typeof ERZMAGIER | undefined => (look.outfit === 'erzmagier' ? ERZMAGIER : undefined);

function materials(look: Look): Record<string, Material> {
  const m = baseMaterials(look);
  if (isHeiler(look)) {
    const H = HEILER;
    const mk = (c: number[], x: Partial<Material> = {}): Material => ({ r: ramp(c[0], c[1], c[2]), ...x });
    const robe = mk(H.robe, { edge: true }), cloth = mk(H.cloth, { edge: true }), hem = mk([42, 66, 56], { shine: true });
    Object.assign(m, { vest: robe, shirt: robe, robe, robeFold: mk(H.fold), cloth, hem, trim: hem, pants: mk(H.pants), boots: mk(H.boots, { shine: true, edge: true }), belt: mk([30, 46, 38], { edge: true }), buckle: hem });
  }
  const L = magierOf(look);
  if (L) {
    const mk = (c: number[], x: Partial<Material> = {}): Material => ({ r: ramp(c[0], c[1], c[2]), ...x });
    const robe = mk(L.robe), hem = mk(L.hem);
    Object.assign(m, { robe, robeFold: mk(L.fold), vest: robe, shirt: robe, cloth: mk(L.cloth), hood: mk([L.cloth[0], L.cloth[1], L.cloth[2] + 5]), hem, trim: hem, glow: mk(L.glow, { shine: true }), pants: mk(L.pants), boots: mk(L.boots, { shine: true, edge: true }), belt: mk([26, 40, 32], { edge: true }), page: mk([42, 36, 84]) });
  }
  const M = erzOf(look);
  if (M) {
    const mk = (c: number[], x: Partial<Material> = {}): Material => ({ r: ramp(c[0], c[1], c[2]), ...x });
    const coat = mk(M.coat), hem = mk(M.hem, { shine: true });
    Object.assign(m, {
      coat, coatFold: mk(M.fold), lining: mk(M.lining), cloth: mk(M.cloth), hem, glow: mk(M.glow, { shine: true }), under: mk(M.under), vest: coat, shirt: coat, trim: hem,
      pants: mk(M.pants), boots: mk(M.boots, { shine: true, edge: true }), belt: mk([24, 34, 26], { edge: true }), buckle: hem, book: mk(M.book, { edge: true }), page: mk([42, 34, 86]),
    });
  }
  if (look.outfit === 'schwert') Object.assign(m, { bracer: m.steel, belt: m.strap, buckle: m.steelHi });
  return m;
}

/** Kerne: Farbe des Steins je Art (Grundton H, S, L) */
const CORE_HUES: Record<CoreGem, readonly [number, number, number]> = {
  Glibber: [150, 45, 62], Moss: [100, 35, 40], Brook: [195, 50, 55], Ur: [140, 55, 45],
  Caterpillar: [95, 45, 45], Thistle: [285, 35, 55], Rust: [18, 55, 45], Cocoon: [48, 18, 82], Moth: [330, 30, 60], Mother: [75, 40, 42],
  Kuller: [25, 40, 40], Waelzer: [125, 25, 28], Thorn: [8, 60, 42], Ancient: [90, 20, 45], Ball: [80, 30, 40], Armor: [215, 35, 50], Stone: [30, 4, 58], BallKing: [52, 60, 50],
  Spore: [50, 55, 70], Cap: [28, 45, 38], Poison: [110, 60, 45], Glow: [190, 60, 65], Morel: [35, 25, 52], Mycel: [300, 25, 40],
  Twig: [70, 30, 55], Acorn: [32, 55, 42], Bark: [25, 25, 30], Knorz: [105, 30, 35],
  Rat: [28, 30, 52], Runner: [62, 26, 62], Pest: [78, 42, 44], King: [44, 80, 56],
  Bat: [268, 22, 46], Scream: [205, 34, 62], Blood: [356, 62, 44], Night: [248, 42, 32], Mud: [20, 44, 30], Pipe: [160, 36, 48],
  Eagle: [36, 46, 48], Wolf: [28, 40, 62], Ant: [356, 38, 34], Storm: [208, 62, 58], Mane: [44, 16, 84], Queen: [34, 88, 54], Ember: [6, 90, 54],
  Toad: [70, 36, 40], Wisp: [198, 84, 66], Unke: [22, 88, 50], Lantern: [48, 78, 60], Gulp: [26, 34, 28],
  Scree: [208, 10, 54], Rattle: [44, 40, 78], Marrow: [248, 32, 56], Monitor: [16, 82, 46], Harpy: [178, 62, 52],
};
/** Kerne von Bossen sitzen in Gold */
const BOSS_GEMS = new Set<CoreGem>(['Ur', 'Mother', 'Ancient', 'BallKing', 'Mycel', 'King', 'Night', 'Storm', 'Mane', 'Queen', 'Gulp', 'Harpy']);
type CoreName = CoreGem;

function baseMaterials(look: Look): Record<string, Material> {
  const O = look.outfit === 'schwert' ? SCHWERT : NOVICE;
  const mk = (c: readonly number[], x: Partial<Material> = {}): Material => ({ r: ramp(c[0], c[1], c[2]), ...x });
  return {
    skin: { r: ramp(26, 44, 82, 0.2) },
    hair: mk([look.hue, 46, 52], { shine: true }),
    hairLine: mk([look.hue, 50, 39]), // Strähnenlinien
    hairHi: mk([look.hue, 40, 68], { shine: true }), // Glanzring auf vollem Haar
    eye: mk([look.hue, 36, 30]),
    shirt: mk(O.shirt), vest: mk(O.vest, { edge: true }), cape: mk(O.cape, { edge: true }), trim: mk(O.trim, { edge: true }),
    pants: mk(O.pants), boots: mk(O.boots, { shine: true, edge: true }), belt: mk([24, 30, 30], { edge: true }),
    buckle: mk([45, 62, 64], { shine: true }), bracer: mk([28, 34, 42], { edge: true }), tie: mk([350, 50, 56]),
    wood: mk([30, 42, 48]), woodD: mk([22, 40, 34]), leather: mk([20, 34, 32], { edge: true }), metal: mk([212, 12, 66], { shine: true, edge: true }),
    blade: mk([205, 16, 80], { shine: true }), bladeDark: mk([210, 14, 58], { shine: true }), bladeEdge: mk([200, 22, 93], { shine: true }), leatherDark: mk([18, 36, 21], { edge: true }), leatherLight: mk([24, 40, 44]), gold: mk([42, 72, 58], { shine: true }), crystal: mk([190, 66, 62], { shine: true }),
    // Holzschild: warme Bretter mit dunklen Fugen, Eisenrand mit hellen Nieten, dunkle Rückseite
    shieldWood: mk([30, 44, 54]), shieldSeam: mk([24, 42, 36]), shieldBack: mk([24, 34, 38]),
    iron: mk([34, 9, 56], { shine: true, edge: true }), rivet: mk([40, 10, 84], { shine: true }),
    string: mk([45, 20, 86]),
    band: mk([354, 56, 52], { edge: true }), capCloth: mk([214, 34, 48], { edge: true }), felt: mk([32, 26, 42], { edge: true }),
    hatband: mk([8, 48, 40], { edge: true }), feather: mk([40, 26, 90], { shine: true }), ribbon: mk([346, 60, 64], { shine: true, edge: true }),
    patch: mk([24, 14, 22], { edge: true }), scarf: mk([188, 34, 46], { edge: true }), grass: mk([92, 48, 46]), appleRed: mk([2, 62, 52], { shine: true }), leaf: mk([100, 46, 44]),
    // Glibberschleim: dasselbe Gelee wie der Glibber, unten heller (durchscheinend)
    slime: mk([154, 50, 54], { shine: true, edge: true }), slimeGlow: mk([146, 52, 70], { shine: true }), slimeBubble: mk([140, 46, 86], { shine: true }),
    // Taler: warmes Messing mit geprägtem Stern
    // Schürze der Händlerin: blaues Leinen, Band und Tasche etwas dunkler
    apron: mk([208, 28, 62], { edge: true }), apronBand: mk([212, 30, 44], { edge: true }), apronPocket: mk([206, 24, 54], { edge: true }),
    // Beute der Raupen-Familie
    bristleGreenBase: mk([98, 42, 54], { shine: true }), bristleVioletBase: mk([292, 30, 66]), bristleRustBase: mk([20, 26, 30]),
    bristlePale: mk([46, 34, 82]), bristleVioletTip: mk([300, 24, 86]), bristleRustTip: mk([30, 22, 54]), twine: mk([30, 34, 40], { edge: true }),
    silk: mk([44, 26, 84], { shine: true }), silkLine: mk([40, 20, 68]), shellInside: mk([36, 24, 52]),
    thistle: mk([290, 46, 52], { shine: true }), thistleTip: mk([300, 46, 76]), thistleBract: mk([100, 30, 38], { edge: true }),
    thistleBractLight: mk([84, 32, 52]), thistleSpine: mk([78, 30, 62]), thistleLeaf: mk([110, 28, 40], { edge: true }),
    potRed: mk([356, 72, 48], { shine: true }), potOrange: mk([24, 86, 54], { shine: true }), potYellow: mk([46, 88, 56], { shine: true }), potBlue: mk([214, 70, 52], { shine: true }),
    resin: mk([28, 80, 40], { shine: true }), resinLight: mk([40, 92, 62], { shine: true }), glass: mk([196, 18, 82], { shine: true, edge: true }), vialDust: mk([40, 60, 70], { shine: true }), cork: mk([28, 40, 46], { edge: true }),
    scaleWing: mk([330, 18, 68]), scaleSpot: mk([40, 62, 62]), scaleEdge: mk([316, 14, 38], { edge: true }),
    capSilk: mk([40, 24, 78]), capSilkLine: mk([34, 22, 58]),
    // Borstenkrone: geflochtenes Band, helle lange Stacheln
    crownBand: mk([74, 24, 32], { edge: true }), crownSpike: mk([38, 42, 70], { shine: true }), crownTip: mk([42, 24, 92], { shine: true }),
    crownRing: mk([30, 30, 34]), crownGold: mk([42, 64, 56], { shine: true, edge: true }),
    gemGreen: mk([110, 52, 50], { shine: true }), gemViolet: mk([280, 40, 56], { shine: true }), gemRust: mk([18, 62, 48], { shine: true }),
    // Kanal-Ausrüstung: Rattenzahn, Lumpen, Kupferrohr mit Grünspan, Fledermausohren, Pestmaske
    toothEnamel: mk([30, 72, 50], { shine: true, edge: true }), toothIvory: mk([44, 24, 86], { shine: true }), toothShade: mk([38, 16, 68], { edge: true }), toothRoot: mk([30, 18, 56]),
    rag: mk([36, 12, 48], { edge: true }), ratFur: mk([30, 8, 38], { edge: true }), ragDark: mk([30, 12, 32], { edge: true }), tailPink: mk([352, 36, 64]),
    copper: mk([22, 52, 50], { shine: true, edge: true }), copperLight: mk([28, 62, 66], { shine: true }), verdigris: mk([158, 22, 44]), verdigrisLight: mk([152, 22, 58]),
    pipeRust: mk([16, 48, 30], { edge: true }), pipeHole: mk([20, 20, 10]),
    batEar: mk([255, 12, 30], { edge: true }), batEarIn: mk([350, 26, 50]), batEarRidge: mk([255, 12, 20]),
    // Fahlzahn (Mondklinge mit Wolfsfell), Bernsteinzepter der Ameisenkönigin
    moonBlade: mk([214, 24, 74], { shine: true }), moonDark: mk([222, 26, 40], { shine: true }), moonEdge: mk([198, 34, 94], { shine: true }),
    wolfFur: mk([40, 14, 84]), wolfFurDark: mk([34, 12, 58]),
    antPlate: mk([350, 44, 24], { shine: true, edge: true }), antPlateLight: mk([354, 42, 40], { shine: true }),
    amber: mk([38, 96, 62], { shine: true }), amberHi: mk([46, 96, 76], { shine: true }), amberDeep: mk([28, 92, 48]),
    // Heil- und Zauberkost aus Adlerhorst, Wüste und Ameisenbau
    egg: mk([36, 26, 84], { shine: true }), eggSpot: mk([24, 34, 48]), nestTwig: mk([30, 34, 38], { edge: true }), nestTwigLight: mk([36, 36, 56]),
    fig: mk([338, 58, 46], { shine: true, edge: true }), figHi: mk([350, 62, 62], { shine: true }), figGreen: mk([88, 42, 44]), figSpine: mk([46, 40, 88]),
    dewGlass: mk([200, 26, 88], { shine: true }), dew: mk([196, 72, 62], { shine: true }), dewHi: mk([186, 80, 84], { shine: true }),
    jelly: mk([336, 66, 72], { shine: true }), jellyHi: mk([346, 80, 92], { shine: true }), jellyDeep: mk([326, 50, 54]), waxCell: mk([34, 66, 48], { edge: true }),
    stormVane: mk([212, 40, 40], { shine: true }), stormVaneHi: mk([200, 60, 72], { shine: true }), stormQuill: mk([44, 30, 88]),
    // Irrlichtmoor: Schilf, Rohrkolben, Irrlichtflamme, Laterne, Seerose
    reed: mk([62, 34, 56], { edge: true }), reedDark: mk([70, 32, 36], { edge: true }), reedLeaf: mk([88, 36, 42], { edge: true }), cattail: mk([22, 46, 28], { edge: true }), cattailHi: mk([26, 42, 42]),
    wisp: mk([202, 88, 62], { shine: true }), wispHi: mk([190, 80, 88], { shine: true }), wispDeep: mk([216, 74, 44]),
    lampIron: mk([210, 8, 30], { shine: true, edge: true }), lampBrass: mk([38, 48, 46], { shine: true, edge: true }), lampGlow: mk([48, 98, 72], { shine: true }), lampHot: mk([54, 100, 90], { shine: true }), oldGlass: mk([92, 34, 66], { shine: true, edge: true }), oldGlassHi: mk([80, 44, 86], { shine: true }),
    lily: mk([334, 54, 82], { shine: true, edge: true }), lilyIn: mk([340, 64, 66]), lilyHeart: mk([46, 90, 62], { shine: true }), lilyPad: mk([128, 34, 36], { edge: true }), lilyPadHi: mk([110, 34, 50]),
    toadGoo: mk([72, 38, 42], { shine: true, edge: true }), toadGooHi: mk([64, 52, 66], { shine: true }), unke: mk([20, 92, 52], { shine: true }), unkeDark: mk([14, 40, 16], { shine: true }),
    // Klapperschlucht: Basalt mit Glutadern, Knochen, Harpyienfedern, gebleichtes Holz
    basalt: mk([10, 14, 27], { shine: true, edge: true }), basaltHi: mk([14, 16, 42], { shine: true }), glut: mk([22, 94, 54], { shine: true }), glutHi: mk([44, 98, 72], { shine: true }), hideRed: mk([12, 44, 36], { edge: true }),
    boneW: mk([42, 32, 84], { edge: true }), boneD: mk([36, 26, 62]), boneHole: mk([20, 34, 18]),
    bandRed: mk([4, 64, 44], { edge: true }), bandRedD: mk([2, 60, 30], { edge: true }), bandDot: mk([42, 44, 84]),
    slouch: mk([26, 32, 33], { edge: true }), slouchHi: mk([28, 34, 42]), slouchBand: mk([176, 40, 34], { edge: true }),
    harpRust: mk([12, 60, 46], { edge: true }), harpDark: mk([4, 46, 26], { edge: true }), harpCream: mk([36, 54, 84], { edge: true }), harpTeal: mk([178, 56, 44], { shine: true, edge: true }), harpTip: mk([176, 60, 66], { shine: true }),
    drift: mk([34, 22, 66], { edge: true }), driftD: mk([28, 22, 46], { edge: true }), windGem: mk([176, 66, 62], { shine: true }), windGemHi: mk([170, 80, 88], { shine: true }),
    steelSky: mk([198, 34, 70], { shine: true }), steelSkyD: mk([204, 36, 48], { shine: true }), steelSkyHi: mk([188, 50, 92], { shine: true }),
    tack: mk([34, 52, 66], { edge: true }), tackD: mk([28, 50, 46], { edge: true }), scree: mk([206, 8, 46], { edge: true }), screeHi: mk([40, 12, 66]), screeVein: mk([174, 48, 50], { shine: true }),
    // Kanal-Beute
    cheese: mk([46, 78, 70], { shine: true }), cheeseHole: mk([42, 70, 50]), cheeseRind: mk([28, 56, 40], { edge: true }),
    pestFur: mk([84, 18, 36], { edge: true }), pestFurLight: mk([78, 22, 50]), pestBare: mk([350, 24, 54]),
    mud: mk([30, 28, 22], { shine: true, edge: true }), mudLight: mk([34, 26, 34], { shine: true }),
    nightSkin: mk([268, 22, 20], { edge: true }), nightSkinLight: mk([272, 20, 32]), bloodTip: mk([356, 64, 40], { shine: true }),
    maskLeather: mk([30, 30, 34], { edge: true }), maskLeatherLight: mk([32, 32, 46]), maskStitch: mk([40, 26, 72]), maskBuckle: mk([42, 40, 60], { shine: true }),
    ...Object.fromEntries(Object.entries(CORE_HUES).flatMap(([n, [h, sa, l]]) => [
      [`core${n}`, mk([h, sa, l], { shine: true, edge: true })],
      [`core${n}Hi`, mk([h, Math.max(10, sa - 6), Math.min(88, l + 16)], { shine: true })],
      [`core${n}Deep`, mk([h, Math.min(90, sa + 8), Math.max(10, l - 20)], { edge: true })],
    ])),
    coin: mk([40, 66, 56], { shine: true, edge: true }), coinRelief: mk([44, 74, 70], { shine: true }), coinRim: mk([34, 60, 44], { edge: true }),
    // Käfer: Moos, Chitin, Panzerplatten, Kletten
    moss: mk([96, 36, 40]), mossLight: mk([78, 44, 56]), mossDark: mk([104, 30, 28]),
    chitin: mk([24, 56, 34], { shine: true, edge: true }), chitinLight: mk([30, 50, 54], { shine: true }), chitinDark: mk([18, 40, 16]),
    shellOlive: mk([80, 30, 40], { shine: true, edge: true }), shellOliveRidge: mk([62, 34, 60], { shine: true }), shellOliveSeam: mk([84, 26, 22]),
    plateBlue: mk([212, 16, 40], { shine: true, edge: true }), plateBlueRidge: mk([205, 18, 62], { shine: true }), plateBlueSeam: mk([216, 20, 18]),
    plateStone: mk([38, 8, 48], { edge: true }), plateStoneSpeck: mk([38, 8, 64]), plateStoneSeam: mk([30, 10, 24]), plateMoss: mk([100, 26, 38]),
    burr: mk([34, 40, 34], { edge: true }), burrLight: mk([40, 44, 48]), thorn: mk([42, 30, 74], { shine: true }),
    rustShell: mk([352, 42, 32], { shine: true, edge: true }), rustShellLight: mk([356, 40, 50], { shine: true }), rustSeam: mk([350, 40, 13]),
    royal: mk([150, 30, 26], { shine: true, edge: true }), royalGold: mk([44, 70, 54], { shine: true, edge: true }), royalSeam: mk([150, 30, 11]),
    lichen: mk([88, 16, 50]), oldShell: mk([30, 24, 28], { shine: true, edge: true }), oldSeam: mk([30, 20, 12]),
    mushStem: mk([40, 30, 80]), mushCap: mk([14, 56, 46], { shine: true }),
    // Pilzbeute
    sporeCap: mk([24, 62, 58], { shine: true, edge: true }), sporeSpot: mk([42, 60, 90], { shine: true }), sporeGill: mk([36, 40, 78]),
    hutCap: mk([26, 46, 36], { shine: true, edge: true }), hutCapRim: mk([24, 44, 24], { edge: true }), hutCapLight: mk([30, 44, 50], { shine: true }), hutGill: mk([44, 40, 74]),
    giftCap: mk([282, 38, 44], { shine: true, edge: true }), giftSpot: mk([96, 70, 58], { shine: true }), giftGill: mk([290, 24, 70]),
    pilzStem: mk([40, 34, 86], { edge: true }), pilzStemShade: mk([36, 26, 72]),
    sporeDust: mk([50, 52, 84]), poisonDust: mk([96, 64, 52], { shine: true }), glowBlue: mk([196, 80, 70], { shine: true }), glowPale: mk([190, 70, 88], { shine: true }),
    root: mk([28, 36, 30], { edge: true }), rootLight: mk([32, 34, 44]), morel: mk([34, 40, 38], { edge: true }), morelPit: mk([30, 40, 18]),
    // Schwertkämpfer
    steel: mk([214, 10, 66], { shine: true, edge: true }), steelDark: mk([216, 12, 44], { shine: true, edge: true }), steelHi: mk([210, 14, 86], { shine: true }),
    mail: mk([214, 8, 58], { shine: true }), mailDark: mk([216, 10, 40]), strap: mk([24, 40, 30], { edge: true }), tunicDark: mk([218, 40, 30], { edge: true }), capeDark: mk([356, 50, 32]), capeBack: mk([358, 54, 42]),
    // Holzbeute
    bark: mk([28, 34, 30], { edge: true }), barkLight: mk([32, 32, 42]), barkDeep: mk([24, 34, 18]), ring: mk([36, 46, 66]), ringDark: mk([30, 40, 48]),
    nut: mk([30, 60, 46], { shine: true }), nutHi: mk([36, 66, 62], { shine: true }), nutCap: mk([30, 30, 34], { edge: true }), nutCapDark: mk([26, 30, 22]),
    bread: mk([26, 44, 32], { edge: true }), breadLight: mk([32, 46, 48]), honey: mk([38, 86, 50], { shine: true }), honeyHi: mk([44, 90, 70], { shine: true }),
    leafAutumnI: mk([32, 70, 50]),
    clay: mk([18, 42, 44], { edge: true }), clayDark: mk([16, 40, 32]), fern: mk([104, 42, 42]), ember: mk([28, 96, 58], { shine: true }), emberHi: mk([44, 100, 72], { shine: true }),
    myzel: mk([40, 18, 90], { shine: true }), kingCap: mk([2, 72, 46], { shine: true, edge: true }), kingRoot: mk([24, 30, 18], { edge: true }), kingRootLight: mk([28, 30, 30]), kingSpot: mk([40, 30, 94]), myzelShade: mk([38, 14, 72]), sack: mk([36, 30, 62], { edge: true }), sackShade: mk([32, 28, 48]),
  };
}

// ---------------------------------------------------------------- Körperbau

interface BodyShape { sh: number; chest: Vec3; abd: Vec3; pel: Vec3; hipX: number; legR: number; armR: number; foot: Vec3; cape: Vec3; boot: number }
const BODY: Record<string, BodyShape> = {
  'm-strong': { sh: 10.4, chest: [9.3, 7.6, 5.7], abd: [7.5, 6.2, 5.1], pel: [7.7, 5.2, 5.2], hipX: 4.7, legR: 3.7, armR: 3.25, foot: [3.2, 2.9, 5.3], cape: [12.8, 4.4, 8.2], boot: 3.5 },
  'm-slim': { sh: 8.4, chest: [7.4, 7.0, 5.0], abd: [5.6, 5.8, 4.3], pel: [7.6, 5.4, 5.2], hipX: 4.2, legR: 3.1, armR: 2.5, foot: [2.6, 2.5, 4.6], cape: [10.6, 4.0, 7.2], boot: 2.9 },
  // weiblich: schmalere Schultern und Taille, breitere Hüfte, etwas mehr Brust im Profil, feinere Hände und Füße
  'f-strong': { sh: 8.8, chest: [8.0, 7.0, 5.7], abd: [5.9, 5.7, 4.5], pel: [8.5, 5.7, 5.6], hipX: 4.6, legR: 3.4, armR: 2.6, foot: [2.6, 2.5, 4.7], cape: [11.0, 4.1, 7.5], boot: 3.0 },
  'f-slim': { sh: 7.5, chest: [6.9, 6.7, 5.4], abd: [4.9, 5.4, 4.0], pel: [7.9, 5.6, 5.4], hipX: 4.3, legR: 2.95, armR: 2.2, foot: [2.3, 2.3, 4.3], cape: [9.7, 3.8, 6.9], boot: 2.7 },
};

// ---------------------------------------------------------------- Animationen

export const FRAMES: Record<Anim, number> = { idle: 4, walk: 8, attack: 4, sit: 1, hurt: 1, stoop: 3 };
// Laufen: 8 Bilder je Doppelschritt; bei 210 ms pro Feld ergibt 72 ms je Bild Schritte, die zum Tempo passen
const FRAME_MS: Record<Exclude<Anim, 'attack'>, number[]> = { idle: [420, 420, 420, 420], walk: Array(8).fill(72), sit: [1000], hurt: [260], stoop: [90, 150, 80] };

type Stance = (sx: number) => number[];
const STANCE: Record<string, Stance> = {
  ready: () => [0, 0.05, 0, 0.05],
  wind: (sx) => (sx === -1 ? [-0.14, 0.08, -0.2, 0.08] : [0.12, 0.08, 0.05, 0.08]),
  lunge: (sx) => (sx === -1 ? [-0.3, 0.08, -0.3, 0.08] : [0.32, 0.08, 0.1, 0.08]),
  wide: () => [0, 0.2, 0, 0.12],
  crouch: (sx) => (sx === -1 ? [-0.28, 0.16, -0.6, 0.12] : [0.42, 0.16, -0.15, 0.12]),
};

/** Schlüsselbild: Griff relativ zur Körpermitte auf Schulterhöhe, Waffenrichtung, Drehung, Heben/Senken, Stand. */
interface KeyFrame { h: Vec3; d: Vec3; tw: number; br: number; st: string }
interface Style { name: string; ms: number[]; two?: boolean; thrust?: boolean; frames?: KeyFrame[] }

export const STYLES: Record<string, Style> = {
  side: { name: 'Seitlicher Hieb', ms: [240, 300, 70, 420], frames: [
    { h: [-10, -12, 5], d: n3(-0.45, 0.7, 0.55), tw: 0, br: 0, st: 'ready' },
    { h: [-12, 0, -5], d: n3(-0.25, 0.75, -0.6), tw: -0.5, br: 0.3, st: 'wind' },
    { h: [-7, -3, 9], d: n3(-1, 0.15, 0.3), tw: 0, br: 0, st: 'lunge' },
    { h: [5, -5, 9], d: n3(0.85, 0.05, 0.55), tw: 0.45, br: -0.8, st: 'lunge' }] },
  slash: { name: 'Schräger Schnitt', ms: [240, 300, 70, 420], frames: [
    { h: [-9, -11, 6], d: n3(-0.4, 0.75, 0.55), tw: 0, br: 0, st: 'ready' },
    { h: [-11, 5, -2], d: n3(-0.35, 0.55, -0.75), tw: -0.4, br: 0.3, st: 'wind' },
    { h: [-7, 2, 8], d: n3(-0.45, 0.8, 0.4), tw: -0.05, br: 0, st: 'lunge' },
    { h: [5, -10, 8], d: n3(0.55, -0.55, 0.6), tw: 0.4, br: -0.8, st: 'lunge' }] },
  thrust: { name: 'Stich', ms: [220, 260, 60, 380], thrust: true, frames: [
    { h: [-9, -11, 5], d: n3(0, 0.15, 1), tw: 0, br: 0, st: 'ready' },
    { h: [-10, -7, -3], d: n3(0.05, 0.1, 1), tw: -0.35, br: 0.2, st: 'wind' },
    { h: [-7, -5, 6], d: n3(0.1, 0.05, 1), tw: 0, br: 0, st: 'lunge' },
    { h: [-3, -4, 14], d: n3(0.12, 0, 1), tw: 0.3, br: -0.6, st: 'lunge' }] },
  great: { name: 'Zweihändiger Schnitt', ms: [260, 380, 70, 460], two: true, frames: [
    { h: [-4, -11, 7], d: n3(0.35, 0.75, 0.55), tw: 0, br: 0, st: 'wide' },
    { h: [-7, 6, -1], d: n3(-0.3, 0.35, -0.9), tw: -0.45, br: 0.4, st: 'wind' },
    { h: [-4, 7, 6], d: n3(-0.3, 0.9, 0.3), tw: -0.1, br: 0, st: 'lunge' },
    { h: [3, -12, 9], d: n3(0.45, -0.55, 0.7), tw: 0.35, br: -1.2, st: 'crouch' }] },
  smash: { name: 'Schlag von oben', ms: [260, 400, 70, 480], two: true, frames: [
    { h: [-4, -11, 7], d: n3(0.35, 0.75, 0.55), tw: 0, br: 0, st: 'wide' },
    { h: [-4, 9, -1], d: n3(-0.55, 0.35, -0.75), tw: -0.2, br: 0.6, st: 'wind' },
    { h: [0, 9, 5], d: n3(0, 1, 0.2), tw: 0, br: 0.2, st: 'lunge' },
    { h: [0, -13, 9], d: n3(0, -0.7, 0.72), tw: 0.05, br: -1.6, st: 'crouch' }] },
  bow: { name: 'Schuss', ms: [240, 320, 120, 420] },
};
export const STYLE_OF: Record<WeaponKind, string> = {
  none: 'thrust', dagger: 'thrust', zahndolch: 'thrust', sword: 'slash', fahlzahn: 'slash', zackenklinge: 'slash', sturmklinge: 'great', windstab: 'side', zepter: 'side', club: 'side', mace: 'side', axe: 'side', staff: 'side', knorrstab: 'side', schilfstab: 'side', greatsword: 'great', bigclub: 'smash', bow: 'bow',
};
const CARRY: KeyFrame = { h: [-5, -12, 6], d: n3(0.35, 0.75, 0.55), tw: 0, br: 0, st: 'ready' }; // Zweihänder schräg vor dem Körper
const HURT_CARRY: KeyFrame = { h: [4, -9, 3], d: n3(0.45, -0.8, 0.4), tw: 0.18, br: -0.8, st: 'ready' }; // getroffen: Zweihänder sackt tief zur Seite weg

/** Bildzeiten einer Animation; beim Schlag abhängig von der Waffe. */
export function frameTimes(anim: Anim, weapon: WeaponKind): number[] {
  return anim === 'attack' ? STYLES[STYLE_OF[weapon]].ms : FRAME_MS[anim];
}

/** Welches Bild läuft nach t Millisekunden (Schleife)? */
export function frameAt(anim: Anim, t: number, weapon: WeaponKind): number {
  const ms = frameTimes(anim, weapon);
  const total = ms.reduce((a, b) => a + b, 0);
  let r = ((t % total) + total) % total;
  for (let i = 0; i < ms.length; i++) {
    if (r < ms[i]) return i;
    r -= ms[i];
  }
  return 0;
}

function sampleKF(frames: KeyFrame[], k: number): { h: Vec3; d: Vec3 } {
  const i = clamp(Math.floor(k), 0, frames.length - 2), t = k - i;
  const P = (j: number): Vec3 => frames[clamp(j, 0, frames.length - 1)].h;
  const p0 = P(i - 1), p1 = P(i), p2 = P(i + 1), p3 = P(i + 2);
  const h = p1.map((_, c) => 0.5 * (2 * p1[c] + (-p0[c] + p2[c]) * t + (2 * p0[c] - 5 * p1[c] + 4 * p2[c] - p3[c]) * t * t + (-p0[c] + 3 * p1[c] - 3 * p2[c] + p3[c]) * t * t * t)) as Vec3;
  const d = norm(frames[i].d.map((v, c) => lerp(v, frames[i + 1].d[c], t)) as Vec3);
  return { h, d };
}

const dirFrom = (sx: number, pitch: number, ab: number): Vec3 => [sx * Math.sin(ab), -Math.cos(ab) * Math.cos(pitch), Math.cos(ab) * Math.sin(pitch)];

interface Pose {
  breath: number; sit: boolean; lift: number; tw: number;
  leg: Stance; arm: (sx: number) => number[]; wrel: [number, number];
  kf: KeyFrame | null; style: Style | null; f: number; smearFrom: number | null;
  bowDraw: number; release: boolean; staffUp: boolean;
}

function pose(anim: Anim, f: number, look: Look): Pose {
  const bow = look.weapon === 'bow', two = TWO_HANDED.has(look.weapon), shield = look.shield !== 'none' && !two;
  const P: Pose = {
    breath: 0, sit: false, lift: 0, tw: 0, leg: () => [0, 0.05, 0, 0.05], arm: () => [0.08, 0.16, 0.45, 0.1], wrel: [0.45, 0.45],
    kf: null, style: null, f, smearFrom: null, bowDraw: 0, release: false, staffUp: false,
  };
  const off = (sx: number, a: number[]): number[] => (sx === 1 && shield ? [0.15, 0.12, 1.05, 0.0] : a); // Schildarm vor dem Körper
  if (anim === 'idle') {
    P.breath = [0, -0.35, -0.7, -0.35][f] ?? 0;
    P.arm = (sx) => off(sx, [0.08 + (f === 2 ? 0.03 : 0), 0.16, 0.45, 0.1]);
  } else if (anim === 'walk') {
    const ph = (f / 8) * TAU, s = Math.sin(ph), c = Math.cos(ph);
    P.leg = (sx) => {
      const p1 = 0.46 * s * sx;
      return [p1, 0.04, p1 - (0.1 + 0.65 * Math.max(0, c * sx)), 0.04];
    };
    P.arm = (sx) => {
      const p1 = -0.42 * s * sx;
      return sx === 1 && shield ? [0.15 + p1 * 0.3, 0.12, 1.05 + p1 * 0.3, 0] : [p1, 0.15, p1 + 0.5, 0.1];
    };
  } else if (anim === 'attack') {
    const st = STYLES[STYLE_OF[look.weapon]];
    if (bow) {
      P.leg = (sx) => (f === 0 ? [0, 0.05, 0, 0.05] : sx === -1 ? [-0.2, 0.12, -0.2, 0.08] : [0.22, 0.12, 0.1, 0.08]);
      const draw = [[0.08, 0.16, 0.45, 0.1], [1.35, 0.0, -1.2, -0.3], [1.22, 0.1, -1.75, -0.3], [0.9, 0.4, -2.2, 0.25]][f];
      P.arm = (sx) => (sx === 1 ? (f === 0 ? [0.1, 0.16, 0.4, 0.1] : [1.45, -0.08, 1.5, -0.12]) : draw);
      P.bowDraw = f === 1 ? 0.6 : f === 2 ? 1 : 0;
      P.release = f === 3;
    } else if (st.frames) {
      const K = st.frames[f];
      P.kf = K;
      P.style = st;
      P.leg = STANCE[K.st];
      P.breath = K.br;
      P.tw = K.tw;
      if (f === 2) P.smearFrom = 1;
      if (f === 3) P.smearFrom = 1.6;
      const other = [0.25, 0.45, -0.1, -0.45][f];
      P.arm = () => (shield ? [0.25 + 0.15 * f, 0.1, 1.15 + 0.1 * f, 0] : [other, 0.2, other + 0.6, 0.1]);
    }
  } else if (anim === 'hurt') {
    // Getroffen: zusammenzucken – in die Knie, ein Fuß weicht zurück, die Arme schützend vor den Kopf
    P.breath = -0.8;
    P.tw = 0.18;
    P.leg = (sx) => (sx === -1 ? [-0.55, 0.12, 0.05, 0.08] : [0.45, 0.14, -0.35, 0.1]);
    // Arme nach unten und hinten, ein Stück vom Körper weg (wie vom Stoß zurückgeworfen)
    P.arm = (sx) => (sx === 1 && shield ? [-0.25, 0.42, -0.05, 0.5] : [-0.4, 0.5, -0.2, 0.62]);
    P.wrel = [0.9, 0.9];
  } else if (anim === 'stoop') {
    // Bücken zum Aufheben: in die Knie, Oberkörper sackt nach vorn, die Waffenhand greift zum Boden
    const k = [0.6, 1, 0.55][f] ?? 0;
    P.breath = -1.6 * k;
    P.leg = (sx) => (sx === -1 ? [1.35 * k, 0.12, -0.75 * k, 0.08] : [0.75 * k, 0.12, -1.15 * k, 0.08]);
    P.arm = (sx) => (sx === -1 ? [0.08 + 0.32 * k, 0.1, 0.3 + 0.2 * k, 0.04] : off(sx, [0.1 + 0.2 * k, 0.22, 0.45 + 0.15 * k, 0.1]));
  } else if (anim === 'sit') {
    P.sit = true;
    P.lift = -29;
    P.leg = () => [1.42, 0.55, 1.5, -1.2];
    P.arm = () => [0.55, 0.3, 1.2, 0.05];
    P.wrel = [0.5, -0.3];
  }
  if (two && !bow && anim !== 'attack') {
    P.kf = anim === 'hurt' ? HURT_CARRY : CARRY;
    P.style = { name: '', ms: [], two: true };
  }
  if ((look.weapon === 'staff' || look.weapon === 'knorrstab' || look.weapon === 'zepter' || look.weapon === 'schilfstab' || look.weapon === 'windstab') && anim !== 'attack') P.staffUp = true;
  return P;
}

// ---------------------------------------------------------------- Werkzeugkasten

interface Kit {
  S: (c: Vec3, r: number, m: MatSpec, g: number) => void;
  E: (c: Vec3, R: Vec3, m: MatSpec, g: number, clip?: ((p: Vec3) => boolean) | null, yaw?: number, roll?: number) => void;
  chain: (a: Vec3, b: Vec3, r1: number, r2: number, m: MatSpec, g: number) => void;
  poly: (pts: Vec3[], r1: number, r2: number, m: MatSpec, g: number) => void;
  G: () => number;
}
interface WeaponKit extends Kit { g: number }
interface HeadKit extends Kit { Hd: (x: number, y: number, z: number) => Vec3; local: (p: Vec3) => Vec3; HS: number; hat: boolean; /** Gruppe der Grundfrisur: langes Haar hängt daran ohne Kante */ capG?: number }

function kit(prims: Prim[]): Kit & { weaponG: Set<number>; WG: () => number } {
  let gid = 0;
  const G = (): number => ++gid;
  const weaponG = new Set<number>();
  const S: Kit['S'] = (c, r, m, g) => void prims.push({ t: 's', c, r, m, g });
  const E: Kit['E'] = (c, R, m, g, clip, yaw, roll) => void prims.push({ t: 'e', c, R, m, g, clip, yaw, roll });
  const chain: Kit['chain'] = (a, b, r1, r2, m, g) => {
    const len = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
    const n = Math.max(2, Math.ceil(len / (Math.min(r1, r2) * 0.4)));
    for (let i = 0; i <= n; i++) {
      const t = i / n;
      S([lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)], lerp(r1, r2, t), m, g);
    }
  };
  const poly: Kit['poly'] = (pts, r1, r2, m, g) => {
    for (let i = 0; i < pts.length - 1; i++) chain(pts[i], pts[i + 1], lerp(r1, r2, i / (pts.length - 1)), lerp(r1, r2, (i + 1) / (pts.length - 1)), m, g);
  };
  return { S, E, chain, poly, G, weaponG, WG: () => { const g = G(); weaponG.add(g); return g; } };
}

// ---------------------------------------------------------------- Figur

/** Baut eine Ebene der Figur: Körper (mit Waffe und Schild), Kopf (mit Frisur und Kopfschmuck) oder hinteres Haar. */
export function buildFigure(look: Look, anim: Anim, f: number, part: Part): Figure {
  const prims: Prim[] = [];
  const K0 = kit(prims);
  const { S, E, chain, poly, G, weaponG, WG } = K0;
  const mats = materials(look);

  if (part !== 'body') return buildHead(look, part, prims, K0, mats, anim === 'hurt');

  const B = BODY[`${look.sex}-${look.build}`];
  const P = pose(anim, f, look);
  const bow = look.weapon === 'bow';
  const sw = look.outfit === 'schwert', he = isHeiler(look), ma = erzOf(look) !== undefined, ml = magierOf(look) !== undefined;
  const legs = [-1, 1].map((sx) => {
    const lp = P.leg(sx);
    const d1 = dirFrom(sx, lp[0], lp[1]), d2 = dirFrom(sx, lp[2], lp[3]);
    const k = add([0, 0, 0], d1, PR.leg), a = add(k, d2, PR.leg);
    return { sx, k, a };
  });
  // Der Körper sinkt so weit, dass ein Fuß den Boden berührt
  const lift = P.sit ? P.lift : 6 - Math.min(...legs.map((l) => l.a[1])) - 37;
  const br = P.breath, tw = P.tw;
  const Lw = (x: number, y: number, z: number): Vec3 => [x, y + lift, z];
  const U = (x: number, y: number, z: number): Vec3 => rotY([x, y + lift + br, z], tw); // Oberkörper dreht mit
  const fx: Fx = {};

  for (const l of legs) {
    const hip = Lw(l.sx * B.hipX, 37, 0);
    const knee = add(hip, l.k, 1), ankle = add(hip, l.a, 1);
    const g = G();
    chain(hip, knee, B.legR, B.legR * 0.86, 'pants', g);
    chain(knee, ankle, B.legR * 0.84, B.legR * 0.7, 'pants', g);
    const bootTop: Vec3 = [lerp(knee[0], ankle[0], 0.36), lerp(knee[1], ankle[1], 0.36), lerp(knee[2], ankle[2], 0.36)];
    S(bootTop, B.boot + 0.45, 'boots', g);
    chain(bootTop, ankle, B.boot, B.boot * 0.9, 'boots', g);
    E([ankle[0], ankle[1] - 2.9, ankle[2] + 1.8], B.foot.map((v) => v * PR.foot) as Vec3, 'boots', g);
    if (sw) {
      // Kniekachel aus Stahl, vorn auf dem Knie
      E(add(knee, [0, 0.3, B.legR * 0.55], 1), [B.legR * 0.95, B.legR * 0.85, B.legR * 0.75], (p) => (p[1] < knee[1] - 0.6 ? 'steelDark' : 'steel'), G());
    }
  }
  const torsoMat = (p: Vec3): string => {
    const y = p[1] - lift;
    if (he) {
      // Mittelbahn in der Ordensfarbe mit goldenen Kanten, nur vorn
      if (y > 41.4 && y < 43.4) return 'belt';
      const ax = p[2] > 0 ? Math.abs(p[0]) : 9;
      return ax < 2.1 ? 'cloth' : ax < 2.9 ? 'hem' : 'robe';
    }
    if (ml) return y > 41.2 && y < 43.2 ? (Math.abs(p[0]) < 1.3 && p[2] > 2 ? 'buckle' : 'belt') : 'robe';
    if (ma) {
      // offener Mantel: helles Hemd im Ausschnitt, dunkle Weste, silberne Kanten
      if (y > 41.4 && y < 43.6) return Math.abs(p[0]) < 1.5 && p[2] > 2 ? 'buckle' : 'belt';
      if (y <= 41.4) return p[2] > 1 && Math.abs(p[0]) < 3 ? 'cloth' : 'coat';
      const w = 1.9 + (y - 43) * 0.17, ax = p[2] > 1 ? Math.abs(p[0]) : 9;
      if (ax < w) return y > 50 && ax < (y - 50) * 0.42 ? 'under' : ax < 0.45 && Math.round(y * 0.62) % 2 === 0 ? 'hem' : 'cloth';
      return ax < w + 0.85 ? 'hem' : 'coat';
    }
    if (y > 41.3 && y < 43.7) return Math.abs(p[0]) < 1.5 && p[2] > 2 ? 'buckle' : 'belt';
    if (y <= 41.3) return y > 35.2 ? 'vest' : 'pants';
    if (y > 46 && p[2] > 1.2 && Math.abs(p[0]) < 1.4 + (y - 46) * 0.24) return sw ? (Math.floor(y * 1.6) % 2 ? 'mail' : 'mailDark') : 'shirt';
    if (sw && y > 35.2 && y < 41.3 && p[2] > 1.5 && Math.abs(p[0]) < 0.45) return 'tunicDark';
    return 'vest';
  };
  const gT = G();
  E(Lw(0, 38.6, 0), B.pel, torsoMat, gT);
  const torsoTw = (p: Vec3): string => torsoMat(rotY(p, -tw));
  E(U(0, 44, 0.1), B.abd, torsoTw, gT, null, tw);
  E(U(0, 50.5, 0), B.chest, torsoTw, gT, null, tw);
  S(Lw(-B.pel[0] * 0.82, 40.4, 2.2), 2.1, 'belt', G());
  if (he) {
    // Lange Robe: eine Glocke von der Hüfte bis über die Knöchel. Sie wird so weit, dass beide Beine
    // in jeder Haltung hineinpassen, und schwingt dadurch beim Laufen mit.
    const f0 = look.sex === 'f', hemY = P.sit ? 3.2 : f0 ? 5.6 : 7.6, top = 41.8 + lift;
    let hgt = (top - hemY) * 1.22;
    const at = (y: number): number => Math.sqrt(Math.max(0.12, 1 - ((y - hemY) / hgt) ** 2));
    let rx = B.pel[0] * (f0 ? 1.72 : 1.5), z0 = -B.pel[2] * (f0 ? 1.8 : 1.55), z1 = -z0;
    const inside: Vec3[] = [];
    for (const l of legs) {
      const hip = Lw(l.sx * B.hipX, 37, 0);
      for (let i = 2; i <= 16; i++) {
        const t = i / 8, a = t <= 1 ? [0, 0, 0] as Vec3 : l.k, b = t <= 1 ? l.k : l.a, u = t <= 1 ? t : t - 1;
        const q: Vec3 = [hip[0] + lerp(a[0], b[0], u), hip[1] + lerp(a[1], b[1], u), hip[2] + lerp(a[2], b[2], u)];
        if (q[1] < hemY - 1) continue;
        inside.push(q);
        const w = at(q[1]), r = B.boot + 1;
        rx = Math.max(rx, (Math.abs(q[0]) + r) / w);
        z0 = Math.min(z0, (q[2] - r) / w);
        z1 = Math.max(z1, (q[2] + r) / w);
      }
    }
    const cz = (z0 + z1) / 2;
    let rz = (z1 - z0) / 2, need = 1;
    // bei weitem Schritt oben schmal bleiben, sonst steht der Rock an der Hüfte kastig ab
    hgt = Math.min(hgt, (top - hemY) / Math.sqrt(1 - Math.min(0.57, (B.pel[2] * 1.15) / rz) ** 2));
    // steht ein Bein schräg heraus, reicht die Breite je Achse nicht: dann insgesamt etwas weiter
    for (const q of inside) need = Math.max(need, q[1] > top - 6 ? 1 : Math.hypot((Math.abs(q[0]) + (B.boot + 1) * 0.8) / rx, (Math.abs(q[2] - cz) + (B.boot + 1) * 0.8) / rz) / at(q[1]));
    rx *= Math.min(1.35, need);
    rz *= Math.min(1.35, need);
    E([0, hemY, cz], [rx, hgt, rz], (p) => {
      const h = p[1] - hemY, ax = Math.abs(p[0]) / (1 + (top - p[1]) * 0.012);
      if (h < 1.7) return 'hem';
      if (p[2] > cz && ax < 2.3) return 'cloth';
      if (p[2] > cz && ax < 3.1) return 'hem';
      // Falten: laufen nach oben aus
      const ang = (Math.atan2(p[0] / rx, (p[2] - cz) / rz) / Math.PI) * 5 + 0.5, k = Math.round(ang);
      return h < (top - hemY) * (k % 2 ? 0.72 : 0.5) && Math.abs(ang - k) < 0.085 ? 'robeFold' : 'robe';
    }, G(), (p) => p[1] < hemY || p[1] > top);
    // Laterne am Gürtel, an der linken Hüfte: das Zeichen des Ordens
    const lx = B.pel[0] * 0.86, lz = B.pel[2] * 1.12 + 0.6, gl = G();
    const lt = Lw(lx, 40.6, lz);
    chain(lt, add(lt, [0, -1, 0], 2), 0.4, 0.4, 'hem', gl);
    S(add(lt, [0, -1, 0], 2.6), 1.15, 'hem', gl);
    E(add(lt, [0, -1, 0], 4.5), [1.6, 1.75, 1.6], 'amberHi', gl);
    E(add(lt, [0, -1, 0], 6.2), [1.6, 0.7, 1.6], 'hem', gl);
  } else if (ml) {
    // Kurzes Gewand: endet beim Mann am Knie, bei der Frau darüber und weiter ausgestellt
    const f0 = look.sex === 'f', hemY = P.sit ? 5.4 : (f0 ? 24.5 : 21.5) + lift, top = 41.8 + lift, hgt = (top - hemY) * 1.3;
    const at = (y: number): number => Math.sqrt(Math.max(0.2, 1 - ((y - hemY) / hgt) ** 2));
    let rx = B.pel[0] * (f0 ? 1.62 : 1.36), z0 = -B.pel[2] * (f0 ? 1.7 : 1.45), z1 = -z0;
    for (const l of legs) for (let i = 2; i <= 16; i++) {
      const t = i / 8, a: Vec3 = t <= 1 ? [0, 0, 0] : l.k, b = t <= 1 ? l.k : l.a, u = t <= 1 ? t : t - 1;
      const q = Lw(l.sx * B.hipX + lerp(a[0], b[0], u), 37 + lerp(a[1], b[1], u), lerp(a[2], b[2], u));
      if (q[1] < hemY - 1 || P.sit) continue;
      const w = at(q[1]), rr = B.legR + 0.9;
      rx = Math.max(rx, (Math.abs(q[0]) + rr) / w);
      z0 = Math.min(z0, (q[2] - rr) / w);
      z1 = Math.max(z1, (q[2] + rr) / w);
    }
    const cz = (z0 + z1) / 2, rz = (z1 - z0) / 2;
    E([0, hemY, cz], [rx, hgt, rz], (p) => {
      const h = p[1] - hemY;
      if (h < 1.5) return 'hem';
      const ang = (Math.atan2(p[0] / rx, (p[2] - cz) / rz) / Math.PI) * 5 + 0.5, k = Math.round(ang);
      return h < (top - hemY) * (k % 2 ? 0.7 : 0.45) && Math.abs(ang - k) < 0.1 ? 'robeFold' : 'robe';
    }, G(), (p) => p[1] < hemY || p[1] > top);
    // kleine Ledertasche am Riemen, an der rechten Hüfte
    const bx = -Math.max(B.pel[0] * 1.1, rx * at(35 + lift)) - 0.4, gb = G();
    chain(Lw(-B.pel[0] * 0.95, 41.6, 0.6), Lw(bx, 37.4, 0.4), 0.5, 0.5, 'belt', G());
    for (let i = 0; i <= 5; i++) for (let j = 0; j <= 3; j++) {
      const p = Lw(bx, 32.6 + i, -1.5 + j * 1.1);
      S(add(p, [0.8, 0, 0], 1), 0.9, j === 3 || i === 0 ? 'page' : 'leather', gb);
      S(add(p, [-0.4, 0, 0], 1), 0.9, i === 3 ? 'hem' : 'leatherLight', gb);
    }
  } else if (ma) {
    // Mantelschöße: eine vorn offene Glocke bis unters Knie, hinten länger und geschlitzt. Nur nach hinten
    // und zur Seite muss sie die Beine fassen, nach vorn treten sie durch die Öffnung.
    const f0 = look.sex === 'f', hemY = P.sit ? 3.6 : f0 ? 10.5 : 11.5, top = 42 + lift, hgt = (top - hemY) * 1.2;
    const at = (y: number): number => Math.sqrt(Math.max(0.12, 1 - ((y - hemY) / hgt) ** 2));
    let rx = B.pel[0] * (f0 ? 1.75 : 1.5), z0 = -B.pel[2] * (f0 ? 1.95 : 1.7);
    for (const l of legs) for (let i = 4; i <= 16; i++) {
      const t = i / 8, a: Vec3 = t <= 1 ? [0, 0, 0] : l.k, b = t <= 1 ? l.k : l.a, u = t <= 1 ? t : t - 1;
      const q = Lw(l.sx * B.hipX + lerp(a[0], b[0], u), 37 + lerp(a[1], b[1], u), lerp(a[2], b[2], u));
      if (q[1] < hemY - 1) continue;
      rx = Math.max(rx, (Math.abs(q[0]) + B.boot + 0.6) / at(q[1]));
      z0 = Math.min(z0, (q[2] - B.boot - 0.8) / at(q[1]));
    }
    rx = Math.min(rx, B.pel[0] * 2.6);
    const z1 = B.pel[2] * 1.5, cz = (z0 + z1) / 2, rz = (z1 - z0) / 2;
    // Öffnung vorn: am Gürtel schmal, nach unten weit
    const open = (p: Vec3): number => (p[2] > cz + rz * 0.1 ? Math.abs(p[0]) - (1.2 + (top - p[1]) * 0.2) : 9);
    const low = (p: Vec3): number => hemY + 3.4 * clamp((p[2] - cz) / rz + 0.35, 0, 1);
    const slit = (p: Vec3): number => (p[2] < cz && p[1] < hemY + 11 ? Math.abs(p[0]) - (hemY + 11 - p[1]) * 0.1 : 9);
    E([0, hemY, cz], [rx, hgt, rz], (p) => {
      const h = p[1] - low(p), an = Math.atan2(p[0] / rx, (p[2] - cz) / rz) / Math.PI;
      if (h < 1.2 || open(p) < 0.95 || slit(p) < 0.8) return 'hem';
      // Zeichen über dem Saum: kurze glimmende Striche in wechselnder Höhe
      const n = Math.floor(an * 13), at0 = an * 13 - n;
      if (h > 2.5 && h < (n % 2 ? 4.4 : 5.6) && at0 > 0.3 && at0 < 0.66) return 'glow';
      const ang = an * 5 + 0.5, k = Math.round(ang);
      return h > 6.4 && p[1] < top - (k % 2 ? 9 : 15) && Math.abs(ang - k) < 0.085 ? 'coatFold' : 'coat';
    }, G(), (p) => p[1] < low(p) || p[1] > top || open(p) < 0 || slit(p) < 0);
    // Futter: die Innenseite der hinteren Bahn, von vorn zwischen den Beinen zu sehen
    if (!P.sit) E([0, hemY + 1.5, cz - rz * 0.45], [rx * 0.86, hgt * 0.94, 1.2], 'lining', G(), (p) => p[1] < hemY + 1.8 || p[1] > top - 4 || p[2] < cz - rz * 0.45 || Math.abs(p[0]) < 0.5);
    // Zauberbuch an der rechten Hüfte, am Riemen, mit leuchtender Schließe
    const bx = -Math.max(B.pel[0] * 1.12, rx * at(33 + lift) + 0.5), gb = G(), by = 34.6 + lift;
    chain(Lw(-B.pel[0] * 0.95, 41.6, 1), [bx, by + 3, 0.6], 0.55, 0.55, 'belt', G());
    for (let i = 0; i <= 6; i++) for (let j = 0; j <= 4; j++) {
      const p: Vec3 = [bx, by - 3 + i, 0.6 - 2.2 + j * 1.1];
      S(add(p, [0.9, 0, 0], 1), 0.95, j === 4 ? 'page' : 'book', gb);
      S(add(p, [-0.5, 0, 0], 1), 0.95, (i === 0 || i === 6) && (j === 0 || j === 3) ? 'gold' : 'book', gb);
    }
    S([bx - 0.9, by, 2.2], 0.95, 'glow', gb);
  } else if (look.sex === 'f') {
    // Rock des weiblichen Gewands, unten mit Borte
    E(Lw(0, 35.2, 0.2), [B.pel[0] * 1.24, 6.6, B.pel[2] * 1.34], (p) => (p[1] - lift < 31 ? 'trim' : 'vest'), G(), (p) => p[1] - lift < 29.2 || p[1] - lift > 41.4);
  } else if (sw) {
    // Waffenrock: kurze Schöße über der Hüfte, vorn und hinten geschlitzt, roter Saum
    E(Lw(0, 36.2, 0.1), [B.pel[0] * 1.2, 6.2, B.pel[2] * 1.3], (p) => (p[1] - lift < 32.4 ? 'trim' : 'vest'), G(), (p) => p[1] - lift < 31.2 || p[1] - lift > 41.4 || (Math.abs(p[0]) < 0.7 && p[1] - lift < 37));
  }
  if (look.apron) {
    // Schürze: Rockteil vorn bis übers Knie, Latz über dem Bauch, Band um die Hüfte, Träger zum Hals
    const ga = G();
    // hohe, flache Form: hängt fast senkrecht herab statt sich zu wölben
    E(Lw(0, 38, 0.3), [B.pel[0] * 1.16, 16, B.pel[2] * 1.38], (p) => (p[1] - lift < 34 && p[1] - lift > 30 && Math.abs(p[0] - 2.4) < 1.9 ? 'apronPocket' : 'apron'), ga, (p) => p[2] < 1.2 || p[1] - lift < 26.6 || p[1] - lift > 42);
    E(U(0, 46.6, 0.5), [B.abd[0] * 0.92, 6.4, B.chest[2] * 1.1], 'apron', ga, (p) => rotY(p, -tw)[2] < 1.2 || p[1] - lift - br > 51.6 || p[1] - lift - br < 41.5, tw);
    E(Lw(0, 42.4, 0), [B.pel[0] * 1.06, 1.15, B.pel[2] * 1.12], 'apronBand', G());
    for (const sx of [-1, 1]) K0.chain(U(sx * 2.6, 51.2, B.chest[2] * 0.7), U(sx * 2.2, 56.2, 0.2), 0.55, 0.5, 'apronBand', G());
  }

  // Arme: aus Winkeln oder per zweigelenkiger IK zu einem Griffpunkt
  interface Arm { sh: Vec3; el: Vec3; wr: Vec3; d2: Vec3; hand: Vec3 }
  const armAt = (sx: number, ap: number[]): Arm => {
    const sh = U(sx * B.sh, 54.2, -0.3);
    const d1 = dirFrom(sx, ap[0], ap[1]), d2 = dirFrom(sx, ap[2], ap[3]);
    const el = add(sh, d1, PR.up), wr = add(el, d2, PR.fore);
    return { sh, el, wr, d2, hand: add(wr, d2, 1.3) };
  };
  const ikArm = (sx: number, target: Vec3, pole: Vec3): Arm => {
    const sh = U(sx * B.sh, 54.2, -0.3);
    const v = sub(target, sh);
    const dist = Math.hypot(v[0], v[1], v[2]) || 1;
    const u: Vec3 = [v[0] / dist, v[1] / dist, v[2] / dist];
    const la = PR.up, lb = PR.fore, d = clamp(dist, Math.abs(la - lb) + 0.5, la + lb - 0.05);
    const x = (la * la - lb * lb + d * d) / (2 * d), hgt = Math.sqrt(Math.max(0, la * la - x * x));
    const pn = norm(pole), pu = pn[0] * u[0] + pn[1] * u[1] + pn[2] * u[2];
    const w = norm([pn[0] - u[0] * pu, pn[1] - u[1] * pu, pn[2] - u[2] * pu]);
    const el = add(add(sh, u, x), w, hgt), wr = add(sh, u, d);
    const d2 = norm(sub(wr, el));
    return { sh, el, wr, d2, hand: add(wr, d2, 1.3) };
  };
  const C: Vec3 = [0, 54.2 + lift + br, 0];
  const K = P.kf;
  const hands: Record<number, Arm> = {};
  if (K) {
    const grip = add(C, K.h, 1);
    hands[-1] = ikArm(-1, grip, [-0.5, -1, -0.7]);
    hands[1] = P.style?.two ? ikArm(1, add(grip, K.d, -3.4), [0.6, -1, -0.5]) : armAt(1, P.arm(1));
  } else for (const sx of [-1, 1]) hands[sx] = armAt(sx, P.arm(sx));
  for (const sx of [-1, 1]) {
    const A = hands[sx];
    const g = G();
    S(A.sh, B.armR * 1.15, 'shirt', g);
    chain(A.sh, A.el, B.armR, B.armR * 0.86, 'shirt', g);
    if (ml) {
      // schlichter, etwas zu weiter Ärmel mit dunklem Umschlag
      chain(A.el, A.wr, B.armR * 0.9, B.armR * 0.6 + 1.2, 'robe', g);
      chain(add(A.wr, A.d2, -1.6), add(A.wr, A.d2, -0.1), B.armR * 0.6 + 1.25, B.armR * 0.6 + 1.35, 'cloth', G());
    } else if (he) {
      // weiter Ärmel, zum Handgelenk hin offen, mit goldenem Saum
      chain(A.el, A.wr, B.armR * 0.95, B.armR * 1.3, 'robe', g);
      E(A.wr, [B.armR * 1.42, B.armR * 1.42, B.armR * 1.42], 'hem', G(), (p) => {
        const q = sub(p, A.wr), d = q[0] * A.d2[0] + q[1] * A.d2[1] + q[2] * A.d2[2];
        return d < -0.3 || d > 0.95;
      });
    } else if (ma) {
      // Mantelärmel mit breitem Umschlag
      chain(A.el, A.wr, B.armR * 0.9, B.armR * 0.95, 'coat', g);
      const gu = G(), c0 = add(A.el, A.d2, PR.fore * 0.5), c1 = add(A.wr, A.d2, -1.4), cr = B.armR * 0.55 + 1.15;
      chain(c0, c1, cr, cr * 1.14, 'cloth', gu);
      S(add(c0, A.d2, -0.4), cr, 'hem', gu);
    } else chain(A.el, A.wr, B.armR * 0.82, B.armR * 0.7, 'bracer', g);
    S(he || ml ? add(A.hand, A.d2, 1.5) : A.hand, B.armR * 0.85, 'skin', g);
  }
  if (sw) {
    // Schulterstücke: zwei übereinanderliegende Stahlplatten, die untere ragt über den Oberarm
    for (const sx of [-1, 1]) {
      const sh = hands[sx].sh, r = B.armR, g = G();
      const c2 = add(sh, rotY([sx * 1.1, -1.3, 0], tw), 1);
      E(c2, [r * 1.75, r * 1.25, r * 1.8], (p) => (p[1] < c2[1] - r * 0.25 ? 'steelDark' : 'steel'), g, (p) => p[1] < c2[1] - r * 0.55, tw);
      const c1 = add(sh, rotY([sx * 0.5, 0.6, 0], tw), 1);
      E(c1, [r * 1.6, r * 1.3, r * 1.65], (p) => (p[1] > c1[1] + r * 0.9 ? 'steelHi' : p[1] < c1[1] - r * 0.1 ? 'steelDark' : 'steel'), g, (p) => p[1] < c1[1] - r * 0.35, tw);
      S(add(c1, rotY([sx * r * 0.9, r * 0.75, r * 0.6], tw), 1), 0.55, 'steelHi', g);
    }
  }

  // Waffe und Comic-Effekte
  const W = WEAPONS[look.weapon];
  if (W && !bow) {
    const ap = P.arm(-1);
    const cd = K ? K.d : P.staffUp ? n3(-0.1, 1, 0.15) : dirFrom(-1, ap[2] + P.wrel[0], P.wrel[1]);
    W.build(hands[-1].hand, cd, { ...K0, g: WG() });
  }
  if (K && P.style?.frames && anim === 'attack') {
    const len = W ? W.len : 1.5, tip = add(hands[-1].hand, K.d, len);
    if (P.style.thrust) {
      if (f >= 2) fx.streaks = { from: add(tip, K.d, -2), to: add(tip, K.d, f === 3 ? -18 : -9) };
      if (f === 3) fx.star = tip;
    } else if (P.smearFrom !== null && W) {
      const samples: { hand: Vec3; cd: Vec3 }[] = [];
      for (let i = 0; i <= 16; i++) {
        const q = sampleKF(P.style.frames, lerp(P.smearFrom, f, i / 16));
        samples.push({ hand: add(C, q.h, 1), cd: q.d });
      }
      fx.smear = { samples, len };
      if (f === 3) fx.star = tip;
    }
  }
  if (bow) {
    const A = hands[1], g = WG();
    const up: Vec3 = [0, 1, 0], fw: Vec3 = [0, 0, 1];
    const pts: Vec3[] = [];
    for (let i = -6; i <= 6; i++) {
      const t = i / 6;
      pts.push(add(add(A.hand, up, t * 11), fw, -3 * t * t));
    }
    poly(pts.slice(0, 7), 0.7, 1.25, 'wood', g);
    poly(pts.slice(6), 1.25, 0.7, 'wood', g);
    chain(add(A.hand, up, -1.6), add(A.hand, up, 1.6), 1.45, 1.45, 'leather', g);
    const top = pts[0], bot = pts[12];
    if (P.bowDraw > 0) {
      const pull = hands[-1].hand;
      chain(top, pull, 0.5, 0.5, 'string', g);
      chain(pull, bot, 0.5, 0.5, 'string', g);
      const dir = norm(sub(A.hand, pull));
      chain(pull, add(A.hand, dir, 3), 0.5, 0.5, 'wood', WG());
      chain(add(A.hand, dir, 3), add(A.hand, dir, 4.6), 0.9, 0.3, 'metal', WG());
    } else chain(top, bot, 0.5, 0.5, 'string', g);
    if (P.release) fx.streaks = { from: add(A.hand, fw, 4), to: add(A.hand, fw, 30) };
  }
  const shield = SHIELDS[look.shield];
  if (shield && !TWO_HANDED.has(look.weapon)) {
    const A = hands[1];
    const mid: Vec3 = [lerp(A.el[0], A.wr[0], 0.55), lerp(A.el[1], A.wr[1], 0.55), lerp(A.el[2], A.wr[2], 0.55)];
    // Schild sitzt außen auf dem Unterarm und dreht mit dem Oberkörper
    const yaw = SHIELD_YAW + tw;
    // etwas nach außen versetzt, damit er neben dem Körper sitzt und nicht vor dem Bauch
    const n = rotY([1, 0, 0], yaw);
    let c = add(add(mid, n, 2.2), rotY([0, 0, -1], yaw), 2.0);
    // Unterarm und Hand halten den Schild von hinten am Riemen: Nichts davon darf durch die
    // Vorderseite ragen. Notfalls rückt der Schild so weit vor, dass alles hinter der Rückseite liegt.
    const back = -(SHIELD_THICK + 0.4);
    for (const [q, r] of [[A.el, B.armR * 0.82], [mid, B.armR * 0.76], [A.wr, B.armR * 0.7], [A.hand, B.armR * 0.85]] as [Vec3, number][]) {
      const d = (q[0] - c[0]) * n[0] + (q[1] - c[1]) * n[1] + (q[2] - c[2]) * n[2];
      if (d + r > back) c = add(c, n, d + r - back);
    }
    shield(c, yaw, { ...K0, g: G() });
  }

  // Schulterumhang mit Kapuze, Schließe (Mann) oder Schleife (Frau), Hals
  const gC = G();
  if (sw) {
    // roter Kragen statt Umhang, hinten ein kurzer Halbumhang bis zur Mitte des Rückens, vorn eine Stahlschließe
    E(U(0, 56.2, -0.3), [B.sh * 0.72, 2.2, B.chest[2] * 1.02], 'cape', gC, null, tw);
    // Halbumhang: von den Schultern bis über die Hüfte, unten etwas breiter, dunkler Saum
    for (let i = 0; i <= 9; i++) {
      const t = i / 9, y = lerp(55.4, 36.4, t);
      const back = y > 47 ? B.chest[2] : y > 41 ? B.abd[2] * 1.05 : B.pel[2] * 1.05;
      E(U(0, y, -back - 0.35 - t * 1.1), [lerp(B.sh * 0.86, B.sh * 1.02, t), 2.6, 1.1], t > 0.86 ? 'capeDark' : 'capeBack', gC, (p) => rotY(p, -tw)[2] > -back + 0.6, tw);
    }
    S(U(0, 56.4, B.chest[2] * 0.98 + 0.5), 1.15, 'steelHi', gC);
    // Schwertgurt quer über die Brust, von der linken Schulter zur rechten Hüfte
    const gs = G();
    const pts: Vec3[] = [];
    for (let i = 0; i <= 8; i++) {
      const t = i / 8, x = lerp(B.sh * 0.62, -B.pel[0] * 0.78, t), y = lerp(55.2, 41.2, t);
      const R = y > 47 ? B.chest : B.abd, cy = y > 47 ? 50.5 : 44;
      const q = 1 - (x / (R[0] * 1.02)) ** 2 - ((y - cy) / (R[1] * 1.08)) ** 2;
      pts.push(U(x, y, Math.sqrt(Math.max(0.05, q)) * R[2] + 0.35));
    }
    poly(pts, 0.75, 0.75, 'strap', gs);
    S(pts[4], 0.8, 'steelHi', gs);
    chain(U(0, 55.5, -0.6), U(0, 61.5, -0.3), 2.5, 2.4, 'skin', G());
    return { prims, eyes: [], mats, anchor: lift + br, weaponG, fx };
  }
  if (he) {
    // Schulterkragen bis über die Oberarme, goldener Saum, hinten das Laternenzeichen; Stehkragen
    const base = 54.2 + lift + br, low = base - 4.6;
    const R: Vec3 = [B.cape[0] * 1.1, B.cape[1] * 1.5, B.cape[2] * 1.12];
    E(U(0, 54.2, -0.3), R, (p) => {
      const q = rotY(p, -tw), dx = Math.abs(q[0]), dy = p[1] - (base + 0.7);
      if (p[1] < low + 1.5) return 'hem';
      if (q[2] < 0 && Math.abs(Math.hypot(dx, dy) - 2.1) < 0.6) return 'hem';
      return q[2] < 0 && Math.hypot(dx, dy) < 1.2 ? 'amberHi' : 'cloth';
    }, gC, (p) => p[1] < low, tw);
    E(U(0, 58.6, -0.4), [3.7, 1.9, 3.7], 'robe', G(), null, tw);
    const gs = G();
    S(U(0, 55.6, B.cape[2] * 0.98 + 0.4), 1.7, 'hem', gs);
    S(U(0, 55.6, B.cape[2] * 0.98 + 1.4), 1.05, 'amberHi', gs);
    chain(U(0, 55.5, -0.6), U(0, 61.5, -0.3), 2.5, 2.4, 'skin', G());
    return { prims, eyes: [], mats, anchor: lift + br, weaponG, fx };
  }
  if (ml) {
    // kurzer Kragenumhang, vorn und hinten spitz; dazu die Spitzkapuze, die auf den Rücken fällt
    const base = 54.2 + lift + br;
    const low = (p: Vec3): number => base - 5.8 + Math.abs(rotY(p, -tw)[0]) * 0.42;
    E(U(0, 54.2, -0.3), [B.cape[0] * 0.99, B.cape[1] * 1.7, B.cape[2] * 1.04], (p) => (p[1] < low(p) + 1.15 ? 'hem' : 'cloth'), gC, (p) => p[1] < low(p), tw);
    // zurückgeschlagen: breiter Wulst um den Nacken, darunter der Beutel, der spitz am Rücken ausläuft
    const gh = G(), hw = B.sh * 0.42 + 3, bk = -B.cape[2] * 0.62;
    for (let i = 0; i <= 10; i++) {
      const t = i / 10, w = hw * (1 - t ** 1.5) + 0.7;
      E(U(0, lerp(55.8, 46.4, t), bk - 1.6 + t * 0.5), [w, 2.2 - t * 0.9, lerp(3.4, 1.5, t)], 'hood', i < 3 ? gC : gh, null, tw);
    }
    E(U(0, 57.4, -3), [hw + 0.3, 2.3, 4.6], 'hood', gC, null, tw);
    S(U(0, 55.4, B.cape[2] * 0.96 + 0.7), 1.25, 'glow', G());
    chain(U(0, 55.5, -0.6), U(0, 61.5, -0.3), 2.5, 2.4, 'skin', G());
    return { prims, eyes: [], mats, anchor: lift + br, weaponG, fx };
  }
  if (ma) {
    const base = 54.2 + lift + br;
    // Schulterpasse, darüber der Halbumhang: links bis zum Ellbogen, schräg über Brust und Rücken geschnitten
    E(U(0, 54.4, -0.3), [B.cape[0] * 0.94, B.cape[1] * 0.95, B.cape[2] * 0.92], (p) => (p[1] < base - 1.5 ? 'hem' : 'coat'), gC, (p) => p[1] < base - 2.4, tw);
    const cut = (q: Vec3, y: number): number => y - (base - 10.5 + Math.max(0, 7 - q[0]) * 0.95);
    E(U(1.4, 53, -0.4), [B.cape[0] * 1.06, B.cape[1] * 2.9, B.cape[2] * 1.16], (p) => {
      const q = rotY(p, -tw), c = cut(q, p[1]);
      if (c < 1.5) return 'hem';
      // Sternbild hinten auf dem Umhang
      if (q[2] < 0) for (const [sx, sy, sr] of [[4.6, -3.4, 1.5], [1, -0.6, 0.6], [7.4, -0.4, 0.6], [3.4, 1.6, 0.6], [7, -5.8, 0.6]]) if (Math.abs(q[0] - sx) + Math.abs(p[1] - base - sy) < sr) return 'glow';
      return 'cloth';
    }, G(), (p) => cut(rotY(p, -tw), p[1]) < 0 || p[1] > base + 3.4, tw);
    // hoher Kragen, vorn offen, die Spitzen stehen ab
    E(U(0, 57.6, -0.5), [5.6, 4.4, 5.2], (p) => (p[1] > base + 5.6 ? 'hem' : 'coat'), G(), (p) => {
      const q = rotY(p, -tw);
      return p[1] > base + 6.6 || (q[2] > 0 && Math.abs(q[0]) < 1.4 + (p[1] - base) * 0.5);
    }, tw);
    // Schließe: ein gefasster Kristall
    const gs = G(), kx = -B.sh * 0.2;
    S(U(kx, 54.2, B.cape[2] * 0.98 + 0.5), 1.75, 'hem', gs);
    S(U(kx, 54.2, B.cape[2] * 0.98 + 1.5), 1.1, 'glow', gs);
    chain(U(0, 55.5, -0.6), U(0, 61.5, -0.3), 2.5, 2.4, 'skin', G());
    return { prims, eyes: [], mats, anchor: lift + br, weaponG, fx };
  }
  E(U(0, 54.6, -0.3), B.cape, (p) => (p[1] - lift - br < 52.3 ? 'trim' : 'cape'), gC, null, tw);
  E(U(0, 57.8, -6.2), [6.2, 3.2, 3.2], 'cape', gC, null, tw);
  if (look.sex === 'f') {
    const gR = G();
    for (const sx of [-1, 1]) E(U(sx * 1.7, 57.2, 7.0), [1.7, 1.1, 0.9], 'tie', gR);
    S(U(0, 57.2, 7.3), 0.9, 'tie', gR);
  } else S(U(0, 57.4, 7.2), 1.3, 'buckle', gC);
  chain(U(0, 55.5, -0.6), U(0, 61.5, -0.3), 2.5, 2.4, 'skin', G());
  return { prims, eyes: [], mats, anchor: lift + br, weaponG, fx };
}

/** Kopfebene: immer in Grundhaltung; der Körper liefert pro Bild den Ankerpunkt. */
function buildHead(look: Look, part: Part, prims: Prim[], K0: Kit, mats: Record<string, Material>, squint = false): Figure {
  const { S, E, chain, G } = K0;
  const HS = PR.HS;
  const Hd = (x: number, y: number, z: number): Vec3 => [x * HS, 60 + (y - 60) * HS, z * HS];
  const local = (p: Vec3): Vec3 => [p[0] / HS, 60 + (p[1] - 60) / HS, p[2] / HS];
  const eyes: Figure['eyes'] = [];
  const female = look.sex === 'f';
  if (part === 'head' || part === 'headfull') {
    const gH = G();
    const skullC = Hd(0, 69.5, -0.4);
    E(skullC, [6.9 * HS, 7.5 * HS, 7.1 * HS], 'skin', gH);
    E(Hd(0, PR.jawY + (female ? 0.25 : 0), 0.9), PR.jaw.map((v) => v * HS * (female ? 0.94 : 1)) as Vec3, 'skin', gH);
    if (look.mid === 'elf') for (const sx of [-1, 1]) chain(Hd(sx * 6.5, 67.2, -0.6), Hd(sx * 10.2, 71.6, -2.4), 1.7 * HS, 0.35, 'skin', gH);
    else for (const sx of [-1, 1]) S(Hd(sx * 6.6, 67.1, -0.6), 1.6 * HS, 'skin', gH);
    const ez = 0.5 + 7.1 * Math.sqrt(Math.max(0, 1 - (PR.eyeX / 6.9) ** 2 - ((PR.eyeY - 69.5) / 7.5) ** 2)) - 0.9;
    for (const sx of [-1, 1]) eyes.push({ p: Hd(sx * PR.eyeX, PR.eyeY, ez), c: skullC });
  }
  const k: HeadKit = { ...K0, Hd, local, HS, hat: look.top === 'cap' || look.top === 'hat' || look.top === 'kokonkappe' || look.top === 'schalenhelm' || look.top === 'asselhelm' || look.top === 'waelzerhelm' || look.top === 'pilzhut' || look.top === 'giftlingskappe' || look.top === 'myzelkrone' || look.top === 'eichelhut' || look.top === 'knorrkrone' || look.top === 'kopflaterne' || look.top === 'schlapphut' };
  const hb = HAIR_BUILD[look.hair] ?? HAIR_BUILD.spiky;
  if (part === 'head' || part === 'headfull') {
    hb.front(k);
    // im selben Durchgang: das lange Haar hängt ohne Kante an der Grundfrisur
    if (part === 'headfull') hb.back?.(k);
    HEAD_TOP[look.top]?.(k);
    HEAD_MID[look.mid]?.(k);
    HEAD_LOW[look.low]?.(k);
  } else hb.back?.(k);
  // getroffen: Augen zusammengekniffen
  return { prims, eyes, mats, anchor: 0, weaponG: new Set(), fx: {}, lash: female, ...(squint ? { eyeStyle: 'squint' as const } : {}) };
}

/** Hängt das hintere Haar von hinten über dem Kopf (Zöpfe) oder darunter (lange Haare)? */
export const backHairOverHead = (look: Look): boolean => look.hair !== 'long';

/**
 * Wird das hintere Haar in dieser Ansicht zusammen mit dem Kopf gezeichnet? Lange Haare und Mähne
 * von schräg hinten und hinten (dort liegen sie über dem Rücken), zwei Zöpfe immer (sie hängen
 * seitlich neben den Schultern und müssen auch von der Seite zu sehen sein).
 */
export const backHairWithHead = (look: Look, view: number): boolean => look.hair === 'twin' || ((look.hair === 'long' || look.hair === 'mane') && view > 2);

// ---------------------------------------------------------------- Waffen

const perp = (cd: Vec3): Vec3 => {
  const p = cross(cd, [0, 1, 0]);
  return Math.hypot(p[0], p[1], p[2]) < 0.2 ? [1, 0, 0] : norm(p);
};
interface Weapon { len: number; build: (h: Vec3, cd: Vec3, k: WeaponKit) => void }
const WEAPONS: Record<WeaponKind, Weapon | null> = {
  none: null,
  // Dolch: Messingknauf, Griff mit Lederwicklung, zur Klinge gebogene Parierstange mit Kugelenden,
  // spitz zulaufende Klinge mit dunkler Hohlkehle in der Mitte und heller Schneide
  dagger: { len: 14, build: (h, cd, k) => {
    // Querachse in der Bildebene (quer zur Klinge, nicht zum Betrachter hin), damit Parierstange,
    // Hohlkehle und Schneide von vorn zu sehen sind
    const pz = cross(cd, [0, 0, 1]);
    const p = Math.hypot(pz[0], pz[1], pz[2]) > 0.3 ? norm(pz) : perp(cd);
    const along = (q: Vec3): number => { const v = sub(q, h); return v[0] * cd[0] + v[1] * cd[1] + v[2] * cd[2]; };
    const across = (q: Vec3): number => { const v = sub(q, h); return v[0] * p[0] + v[1] * p[1] + v[2] * p[2]; };
    k.S(add(h, cd, -2.3), 0.95, 'gold', k.g);
    k.S(add(h, cd, -3.0), 0.5, 'gold', k.g);
    // schräg gewickelte Lederriemen: helle Bahnen mit dunklen Fugen
    k.chain(add(h, cd, -1.7), add(h, cd, 1.3), 0.8, 0.86, (q) => ((along(q) + across(q) * 0.7 + 6) % 1.0 < 0.3 ? 'leatherDark' : 'leatherLight'), k.g);
    const guard = (sd: number): Vec3 => add(add(h, cd, 1.8 + Math.abs(sd) * 0.13), p, sd);
    k.poly([guard(-2.9), guard(-1.5), guard(0), guard(1.5), guard(2.9)], 0.72, 0.72, 'gold', k.g);
    k.S(guard(-3.1), 0.78, 'gold', k.g);
    k.S(guard(3.1), 0.78, 'gold', k.g);
    // Klinge: lang und schlank, die Schneiden laufen fast parallel und erst im letzten Viertel zur Spitze
    const t0 = 2.5, tm = 10.8, t1 = 14, r0 = 1.08, rm = 0.82, r1 = 0.16;
    const rAt = (t: number): number => (t < tm ? r0 + ((rm - r0) * (t - t0)) / (tm - t0) : rm + ((r1 - rm) * (t - tm)) / (t1 - tm));
    const bladeMat = (q: Vec3): string => {
      const t = along(q), a = Math.abs(across(q));
      if (a > rAt(t) * 0.68) return 'bladeEdge';
      return t < tm + 0.8 && a < 0.28 ? 'bladeDark' : 'blade';
    };
    k.chain(add(h, cd, t0), add(h, cd, tm), r0, rm, bladeMat, k.g);
    k.chain(add(h, cd, tm), add(h, cd, t1), rm, r1, bladeMat, k.g);
  } },
  // Kurzschwert der Stadtwache: Scheibenknauf, langer Griff mit Lederwicklung und Messingringen,
  // gerade Parierstange mit verdickter Mitte und Kugelenden, lange gerade Klinge mit Fehlschärfe
  // an der Wurzel, Hohlkehle über zwei Drittel und Spitze erst ganz vorn
  sword: { len: 30.5, build: (h, cd, k) => {
    const pz = cross(cd, [0, 0, 1]);
    const p = Math.hypot(pz[0], pz[1], pz[2]) > 0.3 ? norm(pz) : perp(cd);
    const along = (q: Vec3): number => { const v = sub(q, h); return v[0] * cd[0] + v[1] * cd[1] + v[2] * cd[2]; };
    const across = (q: Vec3): number => { const v = sub(q, h); return v[0] * p[0] + v[1] * p[1] + v[2] * p[2]; };
    // Scheibenknauf: flach, quer zur Klinge, mit kleiner Kappe
    k.chain(add(add(h, cd, -2.95), p, -0.6), add(add(h, cd, -2.95), p, 0.6), 0.72, 0.72, 'gold', k.g);
    k.S(add(h, cd, -3.6), 0.38, 'gold', k.g);
    // Griff mit Messingringen an beiden Enden
    k.chain(add(h, cd, -2.4), add(h, cd, 1.5), 0.82, 0.86, (q) => {
      const t = along(q);
      if (t < -2.0 || t > 1.15) return 'gold';
      return (t + across(q) * 0.7 + 6) % 0.95 < 0.3 ? 'leatherDark' : 'leatherLight';
    }, k.g);
    // gerade Parierstange, in der Mitte dicker, Kugeln an den Enden
    const g0 = 2.0;
    k.chain(add(add(h, cd, g0), p, -3.4), add(add(h, cd, g0), p, 0), 0.6, 0.85, 'gold', k.g);
    k.chain(add(add(h, cd, g0), p, 0), add(add(h, cd, g0), p, 3.4), 0.85, 0.6, 'gold', k.g);
    k.S(add(add(h, cd, g0), p, -3.6), 0.72, 'gold', k.g);
    k.S(add(add(h, cd, g0), p, 3.6), 0.72, 'gold', k.g);
    // Klinge: parallele Schneiden bis kurz vor die Spitze
    // so lang, dass die Spitze im Stehen knapp über dem Boden hängt
    const t0 = 2.6, tr = 4.2, tm = 27.2, t1 = 30.5, r0 = 1.12, rm = 0.96, r1 = 0.16;
    const rAt = (t: number): number => (t < tm ? r0 + ((rm - r0) * (t - t0)) / (tm - t0) : rm + ((r1 - rm) * (t - tm)) / (t1 - tm));
    const bladeMat = (q: Vec3): string => {
      const t = along(q), a = Math.abs(across(q));
      // Fehlschärfe an der Wurzel: ungeschliffen, dunkler
      if (t < tr) return a > rAt(t) * 0.7 ? 'blade' : 'bladeDark';
      if (a > rAt(t) * 0.68) return 'bladeEdge';
      return t < tr + (tm - tr) * 0.68 && a < 0.3 ? 'bladeDark' : 'blade';
    };
    k.chain(add(h, cd, t0), add(h, cd, tm), r0, rm, bladeMat, k.g);
    k.chain(add(h, cd, tm), add(h, cd, t1), rm, r1, bladeMat, k.g);
  } },
  greatsword: { len: 23, build: (h, cd, k) => { const p = perp(cd); k.S(add(h, cd, -5), 1.3, 'gold', k.g); k.chain(add(h, cd, -4.4), add(h, cd, 1.4), 1.0, 1.0, 'leather', k.g); k.chain(add(add(h, cd, 2), p, -4.4), add(add(h, cd, 2), p, 4.4), 1.0, 1.0, 'gold', k.g); k.chain(add(h, cd, 2.6), add(h, cd, 23), 1.7, 0.6, 'blade', k.g); } },
  bigclub: { len: 19, build: (h, cd, k) => { const p = perp(cd), q = norm(cross(cd, p)); k.chain(add(h, cd, -5), add(h, cd, 19), 1.1, 3.1, 'wood', k.g); for (const t of [12.5, 16]) for (const d of [p, q, neg(p), neg(q)]) k.S(add(add(h, cd, t), d, 1.1 + t * 0.105), 0.85, 'metal', k.g); } },
  club: { len: 13.5, build: (h, cd, k) => k.chain(add(h, cd, -2.2), add(h, cd, 13.5), 0.95, 1.95, 'wood', k.g) },
  mace: { len: 13.5, build: (h, cd, k) => { const p = perp(cd), q = norm(cross(cd, p)); k.chain(add(h, cd, -2), add(h, cd, 10), 0.8, 0.8, 'woodD', k.g); const c = add(h, cd, 11.8); k.S(c, 2.6, 'metal', k.g); for (const d of [p, q, neg(p), neg(q), cd]) k.chain(add(c, d, 2.2), add(c, d, 3.6), 0.9, 0.4, 'metal', k.g); } },
  axe: { len: 13.5, build: (h, cd, k) => { const p = perp(cd); k.chain(add(h, cd, -2.5), add(h, cd, 13.5), 0.85, 0.85, 'woodD', k.g); for (let i = 0; i <= 6; i++) { const t = i / 6, w = 1 - Math.abs(t - 0.5) * 0.9; k.chain(add(h, cd, 8.6 + t * 4.8), add(add(h, cd, 8.6 + t * 4.8), p, -(1.5 + 3.6 * w)), 1.15, 1.05, 'metal', k.g); } } },
  staff: { len: 19, build: (h, cd, k) => { const p = perp(cd); k.chain(add(h, cd, -9), add(h, cd, 15.5), 0.95, 1.05, 'wood', k.g); k.S(add(h, cd, 18), 2.3, 'crystal', k.g); for (const s of [-1, 1]) k.chain(add(add(h, cd, 15.2), p, s * 1.2), add(add(h, cd, 19.6), p, s * 2.6), 0.7, 0.45, 'gold', k.g); } },
  // Altknorrstab: knorriger, leicht gewundener Ast mit Knoten; oben eine Gabel, in der ein Stück
  // glimmendes Herzholz sitzt, dazu zwei Laubbüschel
  knorrstab: { len: 20, build: (h, cd, k) => {
    const p = perp(cd), q = norm(cross(cd, p));
    const pts: Vec3[] = [];
    for (let i = 0; i <= 10; i++) {
      const t = -9 + i * 2.5;
      pts.push(add(add(add(h, cd, t), p, Math.sin(i * 1.3) * 0.45), q, Math.cos(i * 1.1) * 0.35));
    }
    k.poly(pts, 1.0, 1.2, (pt) => (Math.sin((pt[0] - h[0]) * cd[0] * 1.4 + (pt[1] - h[1]) * cd[1] * 1.4 + (pt[2] - h[2]) * cd[2] * 1.4) > 0.6 ? 'barkDeep' : 'bark'), k.g);
    for (const t of [-2, 7]) k.S(add(add(h, cd, t), p, 0.9), 1.1, 'bark', k.g);
    const top = add(h, cd, 16);
    for (const s of [-1, 1]) k.chain(top, add(add(top, cd, 4.2), p, s * 2.4), 0.9, 0.5, 'bark', k.g);
    k.S(add(top, cd, 2.6), 1.7, 'emberHi', k.g);
    k.S(add(top, cd, 2.4), 2.1, 'ember', k.g);
    for (const s of [-1, 1]) k.E(add(add(top, cd, 4.6), p, s * 3.0), [1.5, 1.0, 1.5], 'leaf', k.g);
  } },
  // Rattenzahndolch (Rattenkönig): ein riesiger, gebogener Nagezahn als Klinge, vorn orangegelber
  // Schmelz, hinten Elfenbein, meißelförmige Spitze; Griff mit grauen Lumpen umwickelt, als Knauf
  // ein Knoten aus Rattenschwanz, statt Parierstange zwei kleinere Zähne
  zahndolch: { len: 14, build: (h, cd, k) => {
    const pz = cross(cd, [0, 0, 1]);
    const p = Math.hypot(pz[0], pz[1], pz[2]) > 0.3 ? norm(pz) : perp(cd);
    const along = (q: Vec3): number => { const v = sub(q, h); return v[0] * cd[0] + v[1] * cd[1] + v[2] * cd[2]; };
    const across = (q: Vec3): number => { const v = sub(q, h); return v[0] * p[0] + v[1] * p[1] + v[2] * p[2]; };
    // Knauf: kleiner Knoten aus Rattenschwanz
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * TAU;
      k.S(add(add(h, cd, -2.5 + Math.sin(a) * 0.35), p, Math.cos(a) * 0.6), 0.55, 'tailPink', k.g);
    }
    // Griff: dunkles Leder, schräg gewickelt
    k.chain(add(h, cd, -1.8), add(h, cd, 1.3), 0.8, 0.85, (q) => ((along(q) * 1.4 + across(q) * 0.8 + 9) % 1.0 < 0.3 ? 'leatherDark' : 'leather'), k.g);
    // Eisenzwinge, in der der Zahn steckt, mit zwei kleinen Zähnen als Parierstange
    k.E(add(h, cd, 2.0), [0.9, 0.9, 0.9], 'iron', k.g);
    k.chain(add(add(h, cd, 1.9), p, -1.6), add(add(h, cd, 1.9), p, 1.6), 0.6, 0.6, 'iron', k.g);
    for (const sd of [-1, 1]) k.chain(add(add(h, cd, 1.9), p, sd * 1.7), add(add(h, cd, 1.0), p, sd * 2.2), 0.45, 0.2, 'toothIvory', k.g);
    // Klinge: breiter, flacher Nagezahn – fast gerade, erst an der Spitze ein leichter Haken zur
    // Schneide hin, oben schräg abgeschnitten wie ein Meißel. Elfenbein, an der Schneide ein schmaler
    // Streifen Schmelz, quer ein paar feine Risse.
    const t0 = 2.6, t1 = 13.6;
    const half = (t: number): number => 0.45 + 1.35 * (1 - t) ** 0.7;
    const hook = (t: number): number => t * t * 1.1;
    const mat = (q: Vec3): string => {
      const t = (along(q) - t0) / (t1 - t0), a = across(q) - hook(t);
      if (t < 0.07) return 'toothRoot';
      if (a > half(t) * 0.2) return 'toothEnamel';
      if (Math.abs(Math.sin(t * 17)) < 0.08 && a > -half(t) * 0.5) return 'toothShade';
      return a < -half(t) * 0.5 ? 'toothShade' : 'toothIvory';
    };
    const n = 12;
    for (let i = 0; i <= n; i++) {
      const t = i / n;
      // Meißel: die Rückseite endet früher als die Schneide
      const w = half(t), m = 3;
      for (let j = 0; j <= m; j++) {
        const u = j / m * 2 - 1;
        if (t > 0.85 && u < -1 + ((t - 0.85) / 0.15) * 1.6) continue;
        k.S(add(add(h, cd, t0 + t * (t1 - t0)), p, u * w * 0.75 + hook(t)), 0.3 + w * 0.28, mat, k.g);
      }
    }
  } },
  // Fahlzahn (Fahlmähne): schlanke, nach hinten geschwungene Mondklinge aus hellem Stahl mit dunklem
  // Rücken. Statt der Parierstange zwei Wolfsfänge, darunter ein Kragen aus fahlem Fell.
  fahlzahn: { len: 29, build: (h, cd, k) => {
    const pz = cross(cd, [0, 0, 1]);
    const p = Math.hypot(pz[0], pz[1], pz[2]) > 0.3 ? norm(pz) : perp(cd);
    const along = (q: Vec3): number => { const v = sub(q, h); return v[0] * cd[0] + v[1] * cd[1] + v[2] * cd[2]; };
    const across = (q: Vec3): number => { const v = sub(q, h); return v[0] * p[0] + v[1] * p[1] + v[2] * p[2]; };
    k.S(add(h, cd, -3.2), 1.0, 'moonDark', k.g);
    k.S(add(h, cd, -4.0), 0.55, 'gold', k.g);
    k.chain(add(h, cd, -2.4), add(h, cd, 1.2), 0.84, 0.88, (q) => ((along(q) + across(q) * 0.7 + 6) % 1.0 < 0.3 ? 'leatherDark' : 'leather'), k.g);
    // Fellkragen
    for (let i = -2; i <= 2; i++) k.chain(add(add(h, cd, 2.0), p, i * 0.7), add(add(h, cd, 0.5 - Math.abs(i) * 0.1), p, i * 1.05), 0.75, 0.3, i % 2 ? 'wolfFurDark' : 'wolfFur', k.g);
    // zwei Fänge, zur Klinge hin gebogen
    for (const sd of [-1, 1]) k.poly([add(add(h, cd, 2.3), p, sd * 0.8), add(add(h, cd, 2.5), p, sd * 2.6), add(add(h, cd, 4.0), p, sd * 3.9), add(add(h, cd, 5.8), p, sd * 4.0)], 0.85, 0.2, 'toothIvory', k.g);
    k.E(add(h, cd, 2.3), [1.05, 1.05, 1.05], 'gold', k.g);
    // Klinge: erst gerade, dann sanft geschwungen, im vorderen Drittel am breitesten
    const t0 = 3.0, t1 = 29, n = 26;
    const bend = (u: number): number => -4.4 * u * u;
    const half = (u: number): number => (u < 0.62 ? 1.05 + u * 0.75 : 1.52 * Math.pow(Math.max(0, (1 - u) / 0.38), 0.72));
    const mat = (q: Vec3): string => {
      const u = (along(q) - t0) / (t1 - t0), a = across(q) - bend(u), w = Math.max(0.3, half(u));
      if (a > w * 0.42) return 'moonEdge';
      return a < -w * 0.45 ? 'moonDark' : 'moonBlade';
    };
    for (let i = 0; i <= n; i++) {
      const u = i / n, w = half(u);
      for (let j = -2; j <= 2; j++) k.S(add(add(h, cd, t0 + u * (t1 - t0)), p, bend(u) + (j / 2) * w * 0.72), 0.22 + w * 0.3, mat, k.g);
    }
  } },
  // Bernsteinzepter (Ameisenkönigin): Schaft aus dunklen Chitingliedern mit Goldringen; oben halten
  // zwei Zangen einen großen, leuchtenden Bernstein, darunter ein kleiner Kranz aus Goldzacken
  zepter: { len: 21, build: (h, cd, k) => {
    const pz = cross(cd, [0, 0, 1]);
    const p = Math.hypot(pz[0], pz[1], pz[2]) > 0.3 ? norm(pz) : perp(cd);
    const along = (q: Vec3): number => { const v = sub(q, h); return v[0] * cd[0] + v[1] * cd[1] + v[2] * cd[2]; };
    k.chain(add(h, cd, -10.5), add(h, cd, -9), 0.3, 0.9, 'gold', k.g);
    k.chain(add(h, cd, -9), add(h, cd, 12.6), 0.86, 1.0, (q) => {
      const t = (along(q) + 20) % 3.6;
      return t < 0.55 ? 'gold' : t < 1.5 ? 'antPlateLight' : 'antPlate';
    }, k.g);
    const top = add(h, cd, 13);
    k.E(top, [1.5, 1.5, 1.5], 'gold', k.g);
    for (const sd of [-1, 1]) k.chain(add(top, cd, 0.2), add(add(top, cd, 1.8), p, sd * 3.0), 0.7, 0.25, 'gold', k.g);
    const gem = add(top, cd, 4.6);
    k.S(gem, 3.1, (q) => {
      const v = sub(q, gem), d = v[0] * p[0] + v[1] * p[1] + v[2] * p[2], u = v[0] * cd[0] + v[1] * cd[1] + v[2] * cd[2];
      return Math.hypot(d - 0.7, u - 0.8) < 1.35 ? 'amberHi' : d * 0.6 + u < -1.3 ? 'amberDeep' : 'amber';
    }, k.G());
    for (const sd of [-1, 1]) {
      k.poly([add(add(top, cd, 0.8), p, sd * 1.2), add(add(top, cd, 2.6), p, sd * 4.0), add(add(top, cd, 5.4), p, sd * 4.7), add(add(top, cd, 8.2), p, sd * 3.6), add(add(top, cd, 10.0), p, sd * 1.5)], 0.95, 0.3, (q) => (along(q) > 20.4 ? 'gold' : 'antPlate'), k.g);
    }
  } },
  // Schilfstab (Alter Schlammschlucker): drei Schilfrohre, mit Bast umwickelt; oben biegen sie sich
  // auseinander und halten eine blaue Irrlichtflamme. Seitlich zwei Rohrkolben und ein Schilfblatt.
  schilfstab: { len: 23, build: (h, cd, k) => {
    const pz = cross(cd, [0, 0, 1]);
    const p = Math.hypot(pz[0], pz[1], pz[2]) > 0.3 ? norm(pz) : perp(cd), q = norm(cross(cd, p));
    const at = (t: number, a: number, b = 0): Vec3 => add(add(add(h, cd, t), p, a), q, b);
    const along = (v: Vec3): number => { const d = sub(v, h); return d[0] * cd[0] + d[1] * cd[1] + d[2] * cd[2]; };
    const cane = (tone: string) => (v: Vec3): string => ((along(v) + 20) % 5.2 < 0.6 ? 'reedDark' : tone);
    k.chain(at(-10, -0.55, 0.3), at(12.4, -0.6, 0.3), 0.72, 0.72, cane('reed'), k.g);
    k.chain(at(-9.2, 0.6, 0.35), at(12.4, 0.65, 0.3), 0.72, 0.72, cane('reed'), k.g);
    k.chain(at(-8.6, 0, -0.6), at(12.4, 0, -0.6), 0.72, 0.72, cane('reedDark'), k.g);
    // Bastwicklungen
    for (const t of [-6.4, 3.4, 11.4]) k.chain(at(t, 0), at(t + 1.5, 0), 1.5, 1.5, (v) => ((along(v) + 20) % 0.8 < 0.3 ? 'twine' : 'reed'), k.G());
    // oben: drei gebogene Rohre um die Flamme
    for (const [a, b] of [[-1, 0.1], [1, 0.1], [0, -1]]) k.poly([at(12.6, a * 0.7, b * 0.6), at(14.2, a * 3.2, b * 2.6), at(16.8, a * 4.3, b * 3.2), at(19.4, a * 4.1, b * 2.6)], 0.8, 0.3, 'reed', k.G());
    const f = k.G();
    k.S(at(16.4, 0, 0.5), 3.0, 'wisp', f);
    k.poly([at(17, 0, 0.5), at(19.6, 0.7, 0.5), at(21.4, 0.1, 0.5), at(23.6, 0.9, 0.5)], 2.4, 0.3, 'wisp', f);
    k.S(at(15.9, 0, 2.3), 1.9, 'wispHi', f);
    k.chain(at(16.2, 0, 2.3), at(19.2, 0.3, 1.8), 1.4, 0.35, 'wispHi', f);
    // Rohrkolben und Blatt
    for (const [sd, t, l] of [[1, 10.2, 4.6], [-1, 8.6, 3.8]]) {
      const tip = at(t + l * 0.55, sd * (2 + l * 0.62), 0.3), root = at(t - 1.4, sd * 0.8, 0.3), d = norm(sub(tip, root));
      k.chain(root, tip, 0.36, 0.34, 'reedLeaf', k.G());
      k.chain(add(tip, d, -0.2), add(tip, d, 2.6), 0.95, 0.9, sd > 0 ? 'cattail' : 'cattailHi', k.G());
      k.chain(add(tip, d, 3), add(tip, d, 4.2), 0.3, 0.16, 'reed', k.G());
    }
    k.poly([at(4.2, -1, 0.5), at(2.4, -3, 0.6), at(-0.6, -4, 0.6), at(-3.2, -3.8, 0.5)], 0.72, 0.18, 'reedLeaf', k.G());
  } },
  // Zackenklinge (Kluftwaran): breite Klinge aus schwarzem Basalt, an der Schneide vier glühende
  // Rückenzacken des Warans, längs eine Glutader; Griff in roter Echsenhaut, Krallen als Parierstange
  zackenklinge: { len: 27, build: (h, cd, k) => {
    const { p, at, along, across } = frame(h, cd);
    k.S(at(-3.1, 0), 1.05, 'basaltHi', k.g);
    k.chain(at(-2.4, 0), at(1.3, 0), 0.84, 0.9, (q) => ((along(q) + across(q) * 0.7 + 6) % 1.0 < 0.3 ? 'leatherDark' : 'hideRed'), k.g);
    k.E(at(2.2, 0), [1.15, 1.15, 1.15], 'gold', k.g);
    for (const sd of [-1, 1]) k.poly([at(2.1, sd * 0.8), at(1.9, sd * 2.4), at(2.7, sd * 3.7), at(4.4, sd * 4.1)], 0.85, 0.2, 'boneW', k.g);
    const t0 = 3, t1 = 27, half = (u: number): number => (u < 0.72 ? 1.35 + u * 0.35 : 1.6 * Math.pow(Math.max(0, (1 - u) / 0.28), 0.8));
    const mat = (q: Vec3): string => {
      const u = (along(q) - t0) / (t1 - t0), a = across(q);
      if (u > 0.06 && u < 0.8 && Math.abs(a - 0.1) < 0.26) return 'glut';
      return a < -half(u) * 0.45 ? 'basaltHi' : 'basalt';
    };
    for (let i = 0; i <= 26; i++) for (let j = -2; j <= 2; j++) {
      const u = i / 26, w = half(u);
      k.S(at(t0 + u * (t1 - t0), (j / 2) * w * 0.7), 0.24 + w * 0.32, mat, k.g);
    }
    for (let i = 0; i < 4; i++) {
      const t = 5.6 + i * 4.8, l = 3.4 - i * 0.35;
      k.chain(at(t, 1.1), add(at(t + 2.4, 1.1), p, l), 1.25, 0.25, (q) => (across(q) > 3 ? 'glutHi' : across(q) > 1.9 ? 'glut' : 'basalt'), k.g);
    }
  } },
  // Sturmklinge (Schluchtharpyie): Zweihänder aus himmelblauem Stahl, die Klinge wie eine Schwungfeder
  // mit Kiel und Kerben; statt der Parierstange zwei kleine Harpyienflügel, dazwischen ein Windstein
  sturmklinge: { len: 39, build: (h, cd, k) => {
    const { at, along, across } = frame(h, cd);
    k.S(at(-6.6, 0), 1.25, 'gold', k.g);
    k.chain(at(-7.6, 0), at(-8.8, 0), 0.8, 0.2, 'harpTeal', k.g);
    k.chain(at(-5.8, 0), at(1.6, 0), 0.95, 1.0, (q) => ((along(q) + across(q) * 0.7 + 12) % 1.2 < 0.35 ? 'gold' : 'leatherDark'), k.g);
    const t0 = 3.4, t1 = 39, half = (u: number): number => (u < 0.6 ? 1.7 + u * 0.9 : 2.24 * Math.pow(Math.max(0, (1 - u) / 0.4), 0.7));
    const bend = (u: number): number => -2.2 * u * u;
    const mat = (q: Vec3): string => {
      const u = (along(q) - t0) / (t1 - t0), a = across(q) - bend(u), w = Math.max(0.3, half(u));
      if (Math.abs(a) < 0.36 && u < 0.88) return 'steelSkyHi';
      if (a > w * 0.62) return 'steelSkyHi';
      // Fahne: schräge Strahlen wie bei einer Feder
      return (along(q) - Math.abs(a) * 1.2 + 20) % 2.6 < 0.7 ? 'steelSkyD' : a < 0 ? 'steelSkyD' : 'steelSky';
    };
    for (let i = 0; i <= 42; i++) for (let j = -3; j <= 3; j++) {
      const u = i / 42, w = half(u);
      if ((j >= 2 && (i === 21 || i === 22)) || (j <= -2 && (i === 13 || i === 14 || i === 29))) continue;
      k.S(at(t0 + u * (t1 - t0), bend(u) + (j / 3) * w * 0.8), 0.26 + w * 0.22, mat, k.g);
    }
    for (const sd of [-1, 1]) for (let i = 0; i < 4; i++) k.poly([at(2.4 - i * 0.35, sd * 0.8), at(3.6 - i * 1.2, sd * (3.6 - i * 0.2)), at(5.2 - i * 2.0, sd * (6.6 - i * 0.9))], 0.95, 0.35, (q) => (Math.abs(across(q)) > 5.2 - i * 0.7 ? 'harpTeal' : i % 2 ? 'harpCream' : 'harpRust'), k.g);
    k.S(at(2.4, 0, 0.5), 1.45, 'windGem', k.g);
  } },
  // Windstab (Schluchtharpyie): gebleichter, vom Wind gedrehter Ast; oben greift eine Harpyienkralle
  // nach einem türkisen Windstein, darunter hängen zwei lange Federn und ein Knochenklangspiel
  windstab: { len: 24, build: (h, cd, k) => {
    const { at, along } = frame(h, cd);
    const pts: Vec3[] = [];
    for (let i = 0; i <= 13; i++) pts.push(at(-14 + i * 2.05, Math.sin(i * 0.9) * 0.6, Math.cos(i * 0.9) * 0.4));
    k.poly(pts, 0.8, 1.15, (q) => (Math.sin(along(q) * 1.5) > 0.55 ? 'driftD' : 'drift'), k.g);
    k.chain(at(11.6, 0.1), at(13.8, 0), 1.6, 1.6, (q) => ((along(q) + 20) % 0.9 < 0.35 ? 'gold' : 'leatherDark'), k.G());
    const gem = at(18.6, 0, 0.2);
    k.S(gem, 2.7, (q) => (Math.hypot(q[0] - gem[0] + 0.9, q[1] - gem[1] - 0.9) < 1.1 ? 'windGemHi' : 'windGem'), k.G());
    for (const [a, b] of [[-1, 0.2], [1, 0.2], [0, -1]]) k.poly([at(13.8, a * 0.8, b * 0.8), at(15.6, a * 3.6, b * 2.9), at(18.6, a * 4.6, b * 3.6), at(21.4, a * 3.6, b * 2.6), at(23.8, a * 1.6, b * 1)], 1.15, 0.28, (q) => (along(q) > 19.6 ? 'boneW' : 'driftD'), k.G());
    for (const [sd, l, m] of [[-1, 8.4, 'harpRust'], [1, 6.4, 'harpTeal']] as const) {
      const g = k.G();
      for (let i = 0; i <= 10; i++) { const u = i / 10; k.S(at(12 - u * l, sd * (1.7 + Math.sin(u * 2.4) * 1.1), 0.6), 0.35 + Math.sin(Math.min(1, u + 0.1) * Math.PI) * 0.62, u > 0.72 ? 'harpDark' : m, g); }
    }
    k.chain(at(9.6, 0.4, 1.3), at(6.4, 0.7, 1.5), 0.6, 0.5, 'boneW', k.G());
  } },
  bow: null,
};

/** Achsen einer Waffe in der Hand: längs der Klinge, quer dazu und durch sie hindurch */
function frame(h: Vec3, cd: Vec3): { p: Vec3; at: (t: number, a: number, b?: number) => Vec3; along: (v: Vec3) => number; across: (v: Vec3) => number } {
  const pz = cross(cd, [0, 0, 1]);
  const p = Math.hypot(pz[0], pz[1], pz[2]) > 0.3 ? norm(pz) : perp(cd), q = norm(cross(cd, p));
  const on = (v: Vec3, d: Vec3): number => (v[0] - h[0]) * d[0] + (v[1] - h[1]) * d[1] + (v[2] - h[2]) * d[2];
  return { p, at: (t, a, b = 0) => add(add(add(h, cd, t), p, a), q, b), along: (v) => on(v, cd), across: (v) => on(v, p) };
}

// Schilde. Lokale Achsen: x = Dicke (positiv = Vorderseite), y = oben, z = waagerecht über die Fläche.
// `yaw` dreht den Schild um die Hochachse; bei yaw = -π/2 zeigt die Vorderseite nach vorn (+z).
type ShieldBuild = (c: Vec3, yaw: number, k: WeaponKit) => void;

/** Holzschild: rund, etwa 0,4 m, Bretter mit Fugen, Eisenrand mit Nieten, Buckel in der Mitte. */
const SHIELD_R = 9.2;
/** Halbe Dicke des Schilds (Holz mit Rand) */
const SHIELD_THICK = 1.4;
const roundShield: ShieldBuild = (c, yaw, k) => {
  const R = SHIELD_R;
  const mat = (p: Vec3): string => {
    const l = rotY(sub(p, c), -yaw);
    if (l[0] < 0) return Math.abs(l[1]) < 1.5 ? 'leather' : 'shieldBack'; // Rückseite mit Riemen
    const r = Math.hypot(l[1], l[2]) / R;
    if (r > 0.8) {
      // Eisenrand mit acht Nieten
      const a = Math.atan2(l[1], l[2]) / (Math.PI / 4);
      return Math.abs(a - Math.round(a)) < 0.12 && r > 0.84 && r < 0.95 ? 'rivet' : 'iron';
    }
    // senkrechte Bretter, Fugen alle gut drei Einheiten
    const u = (l[2] + R) / 3.3;
    return u - Math.floor(u) < 0.2 ? 'shieldSeam' : 'shieldWood';
  };
  k.E(c, [SHIELD_THICK, R, R], mat, k.g, null, yaw);
  // Buckel: gewölbte Eisenkappe vorn in der Mitte
  k.S(add(c, rotY([1, 0, 0], yaw), 1.1), 2.6, 'iron', k.g);
};

/**
 * Chitinschild (Kugelkäfer): ovale, gewölbte Panzerschale. Quer laufende Platten wie beim
 * eingerollten Kugelkäfer, jede vorn hell und hinten mit dunkler Kante; Rückseite mit Riemen.
 */
const chitinShield: ShieldBuild = (c, yaw, k) => {
  const H = SHIELD_R * 1.12, W = SHIELD_R * 0.86;
  const mat = (p: Vec3): string => {
    const l = rotY(sub(p, c), -yaw);
    if (l[0] < 0) return Math.abs(l[1]) < 1.5 ? 'leather' : 'shellOliveSeam';
    const u = ((l[1] + H) / (2 * H)) * 5.5, fr = u - Math.floor(u);
    if (fr < 0.14) return 'shellOliveSeam';
    if (fr < 0.38) return Math.abs(l[2]) < W * 0.45 ? 'shellOliveRidge' : 'shellOlive';
    return 'shellOlive';
  };
  k.E(c, [SHIELD_THICK * 1.9, H, W], mat, k.g, null, yaw);
};

/**
 * Dornenschild (Dornwälzer): zwei rostrote Deckflügel mit dunkler Mittelnaht, rundum ein Kranz
 * kurzer heller Dornen.
 */
const thornShield: ShieldBuild = (c, yaw, k) => {
  const H = SHIELD_R * 1.05, W = SHIELD_R * 0.92;
  const mat = (p: Vec3): string => {
    const l = rotY(sub(p, c), -yaw);
    if (l[0] < 0) return Math.abs(l[1]) < 1.5 ? 'leather' : 'rustSeam';
    if (Math.abs(l[2]) < 0.6) return 'rustSeam';
    const r = Math.hypot(l[1] / H, l[2] / W);
    if (r > 0.86) return 'rustSeam';
    return l[1] > H * 0.2 && Math.abs(l[2]) > 1.2 && Math.abs(l[2]) < 4 ? 'rustShellLight' : 'rustShell';
  };
  k.E(c, [SHIELD_THICK * 1.5, H, W], mat, k.g, null, yaw);
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    const at = add(c, rotY([0.2, Math.sin(a) * H * 0.95, Math.cos(a) * W * 0.95], yaw), 1);
    const d = norm(rotY([0.35, Math.sin(a), Math.cos(a)], yaw));
    k.chain(at, add(at, d, 2.2), 0.55, 0.15, 'thorn', k.g);
  }
};

/**
 * Hutschild (Hutling): der breite braune Hut eines Hutlings, flach gewölbt, mit hellen Flecken;
 * hinten die hellen Lamellen und ein Riemen.
 */
const hutShield: ShieldBuild = (c, yaw, k) => {
  const R = SHIELD_R * 1.08;
  const mat = (p: Vec3): string => {
    const l = rotY(sub(p, c), -yaw);
    if (l[0] < 0) {
      if (Math.abs(l[1]) < 1.5) return 'leather';
      const a = Math.atan2(l[1], l[2]);
      return Math.sin(a * 22) > 0.4 ? 'pilzStemShade' : 'hutGill';
    }
    const r = Math.hypot(l[1], l[2]) / R;
    if (r > 0.88) return 'hutCapRim';
    // weicher Glanz oben links wie auf einem gewölbten Hut
    return Math.hypot(l[1] / R - 0.35, l[2] / R + 0.3) < 0.32 ? 'hutCapLight' : 'hutCap';
  };
  k.E(c, [SHIELD_THICK * 2.2, R, R], mat, k.g, null, yaw);
};

/**
 * Rindenschild (Rindenwicht): hohe ovale Rindenplatte mit tiefen senkrechten Furchen, oben ein
 * Moospolster; hinten helles Holz mit Jahresringen und ein Riemen.
 */
const barkShield: ShieldBuild = (c, yaw, k) => {
  const H = SHIELD_R * 1.15, W = SHIELD_R * 0.85;
  const mat = (p: Vec3): string => {
    const l = rotY(sub(p, c), -yaw);
    if (l[0] < 0) return Math.abs(l[1]) < 1.5 ? 'leather' : Math.hypot(l[1] * 0.8, l[2]) % 2.2 < 0.7 ? 'ringDark' : 'ring';
    if (l[1] > H * 0.62 && Math.sin(l[2] * 1.3) + l[1] * 0.2 > H * 0.13) return l[1] > H * 0.75 ? 'mossLight' : 'moss';
    const f = Math.sin(l[2] * 1.5 + Math.sin(l[1] * 0.45) * 1.2);
    return f > 0.62 ? 'barkDeep' : f < -0.7 ? 'barkLight' : 'bark';
  };
  k.E(c, [SHIELD_THICK * 1.9, H, W], mat, k.g, null, yaw);
};

/**
 * Rohrschild (Rohrkugler): runde, leicht gewölbte Platte aus altem Kupfer, großflächig grünspanig,
 * eine waagerechte Lötnaht, rostiger Rand mit Nieten; in der Mitte steht ein Rohrstutzen mit
 * Flansch heraus, innen dunkel.
 */
const pipeShield: ShieldBuild = (c, yaw, k) => {
  const R = SHIELD_R * 1.02;
  const mat = (p: Vec3): string => {
    const l = rotY(sub(p, c), -yaw);
    if (l[0] < 0) return Math.abs(l[1]) < 1.5 ? 'leather' : 'pipeRust';
    const r = Math.hypot(l[1], l[2]) / R;
    if (r > 0.82) {
      const a = Math.atan2(l[1], l[2]) / (Math.PI / 5);
      return Math.abs(a - Math.round(a)) < 0.14 && r > 0.85 && r < 0.95 ? 'rivet' : 'pipeRust';
    }
    if (Math.abs(l[1] + 2.6) < 0.35) return 'copperLight';
    const n = Math.sin(l[1] * 0.9 + Math.sin(l[2] * 0.7) * 1.6) + Math.sin(l[2] * 0.6 - l[1] * 0.4);
    return n > 0.9 ? 'copper' : n > 0.4 ? 'verdigrisLight' : 'verdigris';
  };
  k.E(c, [SHIELD_THICK * 1.1, R, R], mat, k.g, null, yaw);
  // Rohrstutzen mit Flansch
  const fwd = rotY([1, 0, 0], yaw);
  k.E(add(c, fwd, 1.2), [0.6, 3.6, 3.6], 'copperLight', k.g, null, yaw);
  k.chain(add(c, fwd, 1.0), add(c, fwd, 2.6), 2.2, 2.1, 'pipeRust', k.g);
  k.E(add(c, fwd, 2.9), [0.5, 1.8, 1.8], 'pipeHole', k.g, null, yaw);
};

const SHIELDS: Record<string, ShieldBuild | null> = {
  none: null,
  round: roundShield,
  chitin: chitinShield,
  dorn: thornShield,
  hut: hutShield,
  rinde: barkShield,
  rohr: pipeShield,
};

/**
 * Drehung des Schilds am linken Arm: Die Vorderseite zeigt fast nach vorn, nur 12° nach außen.
 * So ist die Fläche von vorn und auch schräg von vorn gut zu erkennen.
 */
const SHIELD_YAW = -Math.PI / 2 + (12 * Math.PI) / 180;

// ---------------------------------------------------------------- Frisuren

const SPIKES: [Vec3, number][] = [[[0, 1, 0.15], 5.5], [[-0.45, 0.88, 0.05], 5], [[0.45, 0.88, 0.05], 5.2], [[-0.8, 0.55, -0.15], 4.6], [[0.8, 0.55, -0.15], 4.8],
  [[0, 0.75, -0.65], 5], [[-0.55, 0.45, -0.7], 4.5], [[0.55, 0.45, -0.7], 4.4], [[0, 0.2, -1], 4.2], [[-0.35, 0, -0.95], 3.5], [[0.35, 0, -0.95], 3.5],
  [[-0.95, 0.05, 0.1], 3], [[0.95, 0.05, 0.1], 3.2], [[-0.25, 0.9, 0.4], 4], [[0.3, 0.85, 0.45], 3.8]];

// Dreieckswelle 0…1 für gezackte Ränder
const tri = (t: number): number => Math.abs((((t % 2) + 2) % 2) - 1);

/**
 * Ponyschnitt: Unterkante des Haars über der Stirn (abhängig von x, Kopfkoordinaten), dazu
 * Neigung und Abstand der Strähnenlinien und wo ein Scheitel liegt.
 */
interface Fringe { edge: (x: number) => number; slant: number; period: number; part?: number }
const FRINGE: Record<string, Fringe> = {
  // gerader Pony mit drei weichen Spitzen
  straight: { edge: (x) => 69.7 + 1.5 * tri((x + 0.9) / 2.1), slant: 0.15, period: 2.1 },
  // seitlich gekämmt: zur rechten Gesichtshälfte hin länger, Scheitel links
  swept: { edge: (x) => 68.6 + Math.max(0, x + 5.5) * 0.36 + 0.6 * tri(x / 1.6), slant: -0.75, period: 1.9, part: 3.2 },
  // kurz und hoch
  high: { edge: (x) => 71.4 + 0.9 * tri((x + 0.4) / 1.8), slant: 0.1, period: 1.8 },
  // stumpf gerade geschnitten
  blunt: { edge: (x) => 69.4 + Math.max(0, Math.abs(x) - 4.4) * 0.6, slant: 0, period: 1.7 },
  // Mittelscheitel, zu beiden Seiten fallend
  curtain: { edge: (x) => 72.8 - Math.min(Math.abs(x), 5) * 0.62, slant: 0.9, period: 2.0, part: 0 },
  // kurz und zerzaust: unregelmäßige Spitzen, etwas schräg
  tousled: { edge: (x) => 70.9 + 1.4 * tri((x + 0.6) / 1.45) + 0.5 * tri((x + 3) / 3.7), slant: 0.4, period: 1.6 },
};

/**
 * Haarkappe mit Pony aus einem Stück: Die Kappe liegt eng am Schädel an und reicht über der Stirn
 * bis zur Ponykante herunter. Weil alles eine Fläche ist, entstehen keine Zinken wie bei einem Kamm,
 * und unter Kopfbedeckungen schaut nur der Rand hervor. Strähnen und Scheitel sind dunklere Linien.
 */
function hairCap(k: HeadKit, fr: Fringe = FRINGE.straight, size = 1): { hc: Vec3; g: number } {
  const hc = k.Hd(0, 70.4, -1.1);
  const g = k.G();
  const clip = (p: Vec3): boolean => {
    const [x, y, z] = k.local(p);
    if (y < 62) return true;
    if (z > -3 && y < 66.7) return true; // Ohren und Wangen frei
    // Stirn: bis zur Ponykante; an den Schläfen reicht das Haar bis zu den Koteletten
    return z > 1.2 && y < (Math.abs(x) > 5.8 ? 66.7 : fr.edge(x));
  };
  const strands = (p: Vec3): string => {
    const [x, y, z] = k.local(p);
    // Scheitel oben auf dem Kopf
    if (fr.part !== undefined && !k.hat && y > 74.5 && z > -5 && Math.abs(x - fr.part) < 0.32) return 'hairLine';
    // Strähnenlinien im Pony, zur Kante hin auslaufend
    if (z > 1 && y < 74.8 && y > fr.edge(x) + 0.5) {
      const u = (x + (y - 70) * fr.slant) / fr.period;
      if (Math.abs(u - Math.round(u)) < 0.16) return 'hairLine';
    }
    return 'hair';
  };
  k.E(hc, [7.7 * k.HS * size, 7.9 * k.HS * size, 7.9 * k.HS * size], strands, g, clip);
  // Etwas Volumen über der Stirn, als Teil derselben Fläche (gleiche Gruppe, also ohne Trennlinie)
  k.E(k.Hd(0, 73.2, 2.2), [6.6 * k.HS, 3.6 * k.HS, 5.9 * k.HS], strands, g, (p) => {
    const [x, y] = k.local(p);
    return y < fr.edge(x);
  });
  // Koteletten vor den Ohren, ebenfalls aus einem Stück mit der Kappe
  for (const sx of [-1, 1]) k.chain(k.Hd(sx * 6.9, 71.5, 0.2), k.Hd(sx * 7.1, 66.4, 0.9), 1.9, 1.0, 'hair', g);
  k.capG = g;
  return { hc, g };
}
function spikes(k: HeadKit, hc: Vec3, scale: number, tip: number, list = SPIKES): void {
  for (const [d, len] of list) {
    const u = norm(d);
    // Hut oder Kappe drücken das Haar flach: nur nach hinten unten schaut noch etwas heraus
    if (k.hat && u[1] > -0.05) continue;
    const l = k.hat ? Math.min(len * scale, 1.2) : len * scale;
    k.chain(add(hc, u, 6.2 * k.HS), add(hc, u, (6.2 + l) * k.HS), 2.7 * k.HS, tip, 'hair', k.G());
  }
}
/** Weiche, runde Wölbungen statt Zacken – für glatte Frisuren. */
function puffs(k: HeadKit, hc: Vec3, list: [Vec3, number][], r = 2.4): void {
  for (const [d, len] of list) {
    const u = norm(d);
    if (k.hat && u[1] > -0.05) continue;
    k.S(add(hc, u, (6.0 + len) * k.HS), r * k.HS, 'hair', k.G());
  }
}
// Kleine Büschel für kurzes, lockeres Haar: kurz, unregelmäßig, mit stumpfen Spitzen
const TUFTS: [Vec3, number][] = [[[0.15, 1, 0.3], 2.4], [[-0.5, 0.85, 0.2], 1.9], [[0.6, 0.8, -0.05], 2.2], [[-0.85, 0.45, -0.2], 1.5], [[0.9, 0.4, -0.1], 1.7],
  [[-0.2, 0.75, -0.65], 2.0], [[0.4, 0.55, -0.75], 1.7], [[0, 0.15, -1], 1.6], [[-0.6, 0.1, -0.8], 1.3], [[0.75, 0.05, -0.65], 1.2], [[-0.3, 0.95, 0.55], 1.6]];
const SWEPT_BACK: [Vec3, number][] = [[[0, 0.8, -0.6], 1.2], [[-0.5, 0.6, -0.6], 1.1], [[0.5, 0.6, -0.6], 1.1], [[0, 0.3, -1], 1.3], [[-0.85, 0.3, -0.4], 0.8], [[0.85, 0.3, -0.4], 0.8]];

/**
 * Geflochtener Zopf entlang eines Pfads (Kopfkoordinaten): versetzte, schräg liegende Glieder,
 * oben und unten ein Band, am Ende ein kleiner Pinsel.
 */
function braid(k: HeadKit, path: Vec3[], n: number, s: number): void {
  const at = (t: number): Vec3 => {
    const f = t * (path.length - 1), i = Math.min(path.length - 2, Math.floor(f)), u = f - i;
    const a = path[i], b = path[i + 1];
    return [lerp(a[0], b[0], u), lerp(a[1], b[1], u), lerp(a[2], b[2], u)];
  };
  const p0 = at(0);
  k.S(k.Hd(p0[0], p0[1] + 0.4, p0[2]), 1.55 * s, 'tie', k.G());
  for (let i = 0; i < n; i++) {
    const side = i % 2 ? 1 : -1, taper = 1 - i * 0.05;
    const q = at((i + 0.6) / (n + 0.6));
    k.E(k.Hd(q[0] + side * 0.6 * s * taper, q[1], q[2]), [1.95 * s * taper, 1.35 * s * taper, 1.6 * s * taper], 'hair', k.G(), null, 0, side * 0.55);
  }
  const e = at(1);
  k.S(k.Hd(e[0], e[1] + 0.6, e[2]), 0.95 * s, 'tie', k.G());
  k.chain(k.Hd(e[0], e[1] - 0.2, e[2]), k.Hd(e[0], e[1] - 2.4, e[2] + 0.2), 1.05 * s, 0.35 * s, 'hair', k.G());
}

/** Welliges, volles Haar: dichte, leicht geschwungene Strähnenlinien statt einer glatten Fläche. */
const wavy = (k: HeadKit) => (p: Vec3): string => {
  const [x, y] = k.local(p);
  const u = (x + Math.sin(y * 0.5) * 1.1) / 2.4;
  return Math.abs(u - Math.round(u)) < 0.12 ? 'hairLine' : 'hair';
};

/** Glatte Haarfläche mit feinen senkrechten Strähnenlinien (für langes Haar). */
const sheet = (k: HeadKit, period = 2.2) => (p: Vec3): string => {
  const [x] = k.local(p);
  const u = x / period;
  return Math.abs(u - Math.round(u)) < 0.12 ? 'hairLine' : 'hair';
};

/**
 * Volles Haar im Stil klassischer Pixel-MMOs: Das Haar ist eine große, runde Masse, die den ganzen
 * Schädel weit umschließt – nicht eine enge Kappe mit Anbauten. Vorn bleibt nur ein Fenster fürs
 * Gesicht frei, darüber hängt ein schwerer Pony aus spitzen Büscheln bis zu den Augenbrauen,
 * seitlich rahmen Strähnen das Gesicht. Ein heller Glanzring liegt quer über dem Oberkopf.
 * Alles ist eine Gruppe, also eine Form mit einem Umriss.
 */
interface Volume { R: Vec3; c?: Vec3; fringe: [number, number][]; side: number; hiY?: number }
function volumeHair(k: HeadKit, v: Volume): number {
  const g = k.G();
  k.capG = g;
  const c = v.c ?? [0, 70.9, -1.3];
  const hiY = v.hiY ?? 75.4;
  const top = k.hat ? 72.6 : 99; // unter Kopfbedeckungen wird das Haar oben flach gedrückt
  const mat = (p: Vec3): string => {
    const [x, y, z] = k.local(p);
    if (!k.hat && Math.abs(y - hiY + z * 0.12) < 0.75 && z > -4) return 'hairHi';
    // Strähnenlinien von oben zur Kante hin
    const u = (x + Math.sin(y * 0.45) * 0.6) / 3.4;
    return y > 66 && Math.abs(u - Math.round(u)) < 0.07 ? 'hairLine' : 'hair';
  };
  const R: Vec3 = k.hat ? [v.R[0] * 0.92, v.R[1], v.R[2] * 0.92] : v.R;
  k.E(k.Hd(c[0], c[1], c[2]), [R[0] * k.HS, R[1] * k.HS, R[2] * k.HS], mat, g, (p) => {
    const [x, y, z] = k.local(p);
    if (y > top) return true;
    if (y < 62) return true;
    // Gesichtsfenster: vorn unterhalb der Stirn frei (der Pony kommt extra)
    return z > -1 && y < 73 && Math.abs(x) < 7.0;
  });
  // Pony: spitze Büschel von der Stirn bis zu den Brauen
  for (const [x, end] of v.fringe) {
    k.chain(k.Hd(x * 0.75, 75.4, 4.6), k.Hd(x, end, 7.0 - Math.abs(x) * 0.14), 1.9 * k.HS, 0.35 * k.HS, mat, g);
  }
  // seitliche Strähnen vor den Ohren bis zur Wange oder zum Kinn
  for (const sx of [-1, 1]) {
    k.chain(k.Hd(sx * 7.4, 72.5, 2.6), k.Hd(sx * 7.6, v.side, 3.4), 1.5 * k.HS, 0.35 * k.HS, mat, g);
    k.chain(k.Hd(sx * 8.2, 72, -0.4), k.Hd(sx * 8.6, v.side - 0.8, 0), 1.9 * k.HS, 0.45 * k.HS, mat, g);
  }
  return g;
}
/** Spitze Haarbüschel (Kopfkoordinaten), alle in der Gruppe der Haarmasse */
const locks = (k: HeadKit, g: number, list: [Vec3, Vec3, number][]): void => {
  for (const [a, b, r] of list) k.chain(k.Hd(a[0], a[1], a[2]), k.Hd(b[0], b[1], b[2]), r * k.HS, 0.4 * k.HS, 'hair', g);
};
const FRINGE_HEAVY: [number, number][] = [[-5.0, 68.9], [-2.5, 68.3], [0, 68.8], [2.5, 68.2], [5.0, 68.9]];
const FRINGE_BLUNT: [number, number][] = [[-5.2, 68.7], [-2.6, 68.5], [0, 68.5], [2.6, 68.5], [5.2, 68.7]];
const FRINGE_WILD: [number, number][] = [[-5.6, 69.2], [-3.2, 68.0], [-0.8, 68.9], [1.7, 67.9], [4.2, 68.7], [6.2, 69.8]];

const HAIR_BUILD: Record<string, { front: (k: HeadKit) => void; back?: (k: HeadKit) => void }> = {
  // große, wilde Zacken mit geradem Pony
  spiky: { front: (k) => spikes(k, hairCap(k).hc, 1, 0.8) },
  // kurz und locker: zerzauster Pony, kleine Büschel in verschiedene Richtungen
  short: { front: (k) => spikes(k, hairCap(k, FRINGE.tousled).hc, 1, 1.1, TUFTS) },
  // seitlich gekämmter Pony mit Scheitel, Volumen zur Seite
  parted: { front: (k) => { const { hc } = hairCap(k, FRINGE.swept); puffs(k, hc, [[[0.6, 0.75, 0.1], 1.4], [[0.9, 0.35, 0], 1.2], [[-0.3, 0.9, -0.2], 1.0], [[0, 0.4, -0.95], 1.0]], 2.6); } },
  // Mittelscheitel, glatt nach hinten zum Zopf
  // Mittelscheitel, glatt nach hinten zu einem geflochtenen Zopf, der tief im Nacken ansetzt
  tail: {
    front: (k) => { const { hc } = hairCap(k, FRINGE.curtain); puffs(k, hc, SWEPT_BACK, 2.0); },
    back: (k) => braid(k, [[0, 68.4, -8.6], [0, 62, -9.4], [0, 55, -8.6]], 8, 1),
  },
  // hoher Pony, Dutt oben am Hinterkopf
  bun: { front: (k) => { const { hc } = hairCap(k, FRINGE.high); puffs(k, hc, SWEPT_BACK, 1.9); if (!k.hat) { k.S(k.Hd(0, 76.5, -7.4), 3.3 * k.HS, 'hair', k.G()); k.S(k.Hd(0, 74.4, -6.6), 1.4 * k.HS, 'tie', k.G()); } } },
  // stumpf geschnittener Pony und zwei Zöpfe
  twin: {
    // volles Haar mit stumpfem Pony, darunter kurze Strähnen bis zur Wange
    front: (k) => { volumeHair(k, { R: [8.6, 8.5, 8.7], fringe: FRINGE_BLUNT, side: 64.2 }); },
    // zwei dicke geflochtene Zöpfe, die seitlich hinten aus der Haarmasse kommen und über die Schultern fallen
    back: (k) => { for (const sx of [-1, 1]) braid(k, [[sx * 7.9, 70, -4.6], [sx * 10.4, 65.5, -4.8], [sx * 11, 60, -4.2], [sx * 10.6, 54.5, -3.4]], 7, 1.05); },
  },
  // lange, glatte Haare: volle Masse mit schwerem Pony, Strähnen vor den Schultern
  long: {
    // vorn rahmen Strähnen das Gesicht bis zum Kinn
    front: (k) => {
      const g = volumeHair(k, { R: [8.7, 8.6, 8.8], fringe: FRINGE_HEAVY, side: 62.5 });
      // vor den Schultern fallen zwei glatte Strähnen bis zur Brust
      locks(k, g, [[[-8.0, 65, 0.6], [-8.6, 56, 1.4], 1.9], [[8.0, 65, 0.6], [8.6, 56, 1.4], 1.9]]);
    },
    // hinten fällt die volle Masse glatt über den Rücken bis zu den Schulterblättern, unten in Spitzen
    back: (k) => {
      const g = k.capG ?? k.G();
      k.E(k.Hd(0, 62, -5.2), [9.6 * k.HS, 11 * k.HS, 4.6 * k.HS], sheet(k, 2.4), g, (p) => k.local(p)[1] < 53 || k.local(p)[2] > -1);
      for (const sx of [-1, 1]) k.E(k.Hd(sx * 8.4, 61, -2.4), [2.8 * k.HS, 8.5 * k.HS, 3.4 * k.HS], sheet(k, 2.4), g, (p) => k.local(p)[1] < 54);
      const tips: [number, number][] = [[-8.4, 3.2], [-5.6, 4.6], [-2.8, 3.8], [0, 5.0], [2.8, 3.9], [5.6, 4.5], [8.4, 3.2]];
      for (const [x, len] of tips) k.chain(k.Hd(x, 55, -7.0 + Math.abs(x) * 0.42), k.Hd(x * 1.04, 55 - len, -6.6 + Math.abs(x) * 0.42), 2.4 * k.HS, 0.35 * k.HS, 'hair', g);
    },
  },
  mane: {
    // wilde Mähne: noch mehr Volumen, zerzauster Pony und große, spitze Büschel nach außen
    front: (k) => {
      const g = volumeHair(k, { R: [9.4, 9.1, 9.5], c: [0, 71.2, -1.6], fringe: FRINGE_WILD, side: 61 });
      if (!k.hat) locks(k, g, [[[-5.5, 76, -3], [-10.6, 74, -5.4], 2.3], [[5.5, 76, -3], [10.8, 74.6, -5.2], 2.3]]);
      locks(k, g, [[[-6.5, 70, -2], [-11.4, 63, -1.6], 2.4], [[6.5, 70, -2], [11.6, 63.6, -1.6], 2.4]]);
    },
    // hinten eine breite, wellige Masse bis über die Schulterblätter, die Büschel stehen nach außen
    back: (k) => {
      const g = k.capG ?? k.G();
      k.E(k.Hd(0, 62, -5.6), [10.4 * k.HS, 10.4 * k.HS, 5.0 * k.HS], wavy(k), g, (p) => k.local(p)[1] < 53.5 || k.local(p)[2] > -1);
      locks(k, g, [[[-5, 72, -7], [-11.4, 67, -8], 2.6], [[5, 72, -7], [11.6, 67.4, -8], 2.6], [[-7, 62, -5], [-13, 57, -4.4], 2.6], [[7, 62, -5], [13.2, 57.6, -4.4], 2.6]]);
      const tips: [number, number, number][] = [[-9.4, 4.0, 1.4], [-6.4, 5.4, 0.6], [-3.2, 4.4, 0.2], [0, 6.0, 0], [3.2, 4.6, -0.2], [6.4, 5.6, -0.6], [9.4, 4.2, -1.4]];
      for (const [x, len, dx] of tips) k.chain(k.Hd(x, 55.5, -7.2 + Math.abs(x) * 0.3), k.Hd(x * 1.08 - dx, 55.5 - len, -6.8 + Math.abs(x) * 0.3), 2.6 * k.HS, 0.35 * k.HS, 'hair', g);
    },
  },
};

// ---------------------------------------------------------------- Kopfschmuck (oben, Mitte, unten)

function ring(k: HeadKit, cy: number, rx: number, rz: number, cz: number, r: number, m: string): void {
  const pts: Vec3[] = [];
  for (let i = 0; i <= 24; i++) {
    const a = (i / 24) * TAU;
    pts.push(k.Hd(Math.cos(a) * rx, cy, cz + Math.sin(a) * rz));
  }
  k.poly(pts, r, r, m, k.G());
}
/** Pilzhut auf dem Kopf: gewölbter Hut mit überstehendem Rand, darunter die Lamellen. */
function capHat(k: HeadKit, cap: string, gill: string, spot: string | null, w: number, h: number): void {
  const g = k.G();
  const mat = (p: Vec3): string => {
    const l = k.local(p);
    if (l[1] < 73.6) return gill;
    if (spot) {
      const a = Math.atan2(l[2] + 1.2, l[0]);
      if (Math.sin(a * 5) * Math.sin(l[1] * 1.4) > 0.55) return spot;
    }
    return cap;
  };
  // gewölbte Kappe, darunter die flache helle Lamellenseite, die rundum unter dem Rand hervorschaut
  k.E(k.Hd(0, 73.2, -1.2), [w * k.HS, h * k.HS, (w + 0.3) * k.HS], mat, g, (p) => k.local(p)[1] < 73.0);
  k.E(k.Hd(0, 72.9, -1.2), [(w - 0.5) * k.HS, 0.9 * k.HS, (w - 0.2) * k.HS], gill, g);
}
const HEAD_TOP: Record<string, ((k: HeadKit) => void) | undefined> = {
  // Flederhaube (Flederlinge): eng anliegende Haube aus dunkelvioletter Schwingenhaut. Über der
  // Stirn sitzt ein kleiner Nasenaufsatz wie bei Blattnasen; an den Seiten liegen zwei gefaltete
  // Flügel nach hinten an, die Fingerknochen als Rippen, oben eine kleine Kralle.
  flederhaube: (k) => {
    const g = k.G();
    k.E(k.Hd(0, 72.6, -1.4), [9.3 * k.HS, 8.4 * k.HS, 9.6 * k.HS], (p) => {
      const l = k.local(p);
      return Math.sin(Math.atan2(l[2] + 1.4, l[0]) * 6) > 0.85 ? 'nightSkinLight' : 'nightSkin';
    }, g, (p) => k.local(p)[1] < 70.6);
    // Stirnrand aus schwarzem Fell
    ring(k, 71.0, 9.3, 9.6, -1.4, 0.8 * k.HS, 'ragDark');
    // Nasenaufsatz: kleines, spitzes Hautblatt mittig über der Stirn
    k.E(k.Hd(0, 74.6, 7.9), [1.5 * k.HS, 2.6 * k.HS, 0.5 * k.HS], 'nightSkinLight', k.G());
    k.S(k.Hd(0, 72.4, 8.3), 0.7 * k.HS, 'batEarIn', k.G());
    for (const sd of [-1, 1]) {
      // gefalteter Flügel: steht schräg nach hinten oben ab, drei Fingerknochen fächern vom
      // Gelenk über der Schläfe aus, die Haut dazwischen ist am hinteren Rand bogig eingeschnitten
      const root = k.Hd(sd * 8.6, 75.0, 1.0);
      const tips: Vec3[] = [k.Hd(sd * 12.2, 85.2, -5.4), k.Hd(sd * 12.8, 80.6, -9.2), k.Hd(sd * 11.8, 75.4, -10.2)];
      k.E(k.Hd(sd * 11.0, 79.4, -5.0), [0.8 * k.HS, 5.6 * k.HS, 5.4 * k.HS], (p) => {
        const l = k.local(p);
        return Math.sin(l[1] * 1.2 - l[2] * 0.8) > 0.7 ? 'nightSkinLight' : 'nightSkin';
      }, k.G(), (p) => {
        const l = k.local(p);
        // Bogenkanten zwischen den Knochen hinten unten
        const ang = Math.atan2(l[1] - 75.0, -(l[2] - 1.0));
        const r = Math.hypot(l[1] - 75.0, l[2] - 1.0);
        return r > 10.6 - Math.abs(Math.sin(ang * 3.2)) * 2.4;
      });
      for (const t of tips) k.chain(root, t, 0.6 * k.HS, 0.32 * k.HS, 'batEarRidge', k.G());
      // Daumenkralle am Gelenk
      k.chain(root, k.Hd(sd * 9.4, 78.0, 3.4), 0.6 * k.HS, 0.2 * k.HS, 'toothIvory', k.G());
    }
  },
  // Lauscherohren (Kreischer): schmaler Lederreif, darauf zwei große Fledermausohren, außen
  // dunkel mit Rippen, innen rosig; sie stehen schräg nach außen
  lauscher: (k) => {
    k.E(k.Hd(0, 75.2, -1.2), [8.6 * k.HS, 1.5 * k.HS, 8.8 * k.HS], 'leatherDark', k.G(), (p) => k.local(p)[1] < 74.2);
    for (const sd of [-1, 1]) {
      const g = k.G();
      const base = k.Hd(sd * 5.6, 77.2, -1.6);
      const roll = sd * 0.8;
      // breite, spitze Ohrmuschel: unten breit, oben eine nach außen gebogene Spitze
      k.E(k.Hd(sd * 8.6, 80.6, -1.8), [4.0 * k.HS, 4.4 * k.HS, 0.9 * k.HS], (p) => {
        const l = k.local(p);
        return Math.sin((l[1] - 76) * 1.3 + l[0] * 0.4) > 0.8 ? 'batEarRidge' : 'batEar';
      }, g, null, sd * 0.2, roll);
      k.E(k.Hd(sd * 8.6, 80.4, -1.05), [2.6 * k.HS, 3.1 * k.HS, 0.45 * k.HS], 'batEarIn', g, null, sd * 0.2, roll);
      k.chain(k.Hd(sd * 10.4, 83.4, -1.8), k.Hd(sd * 13.4, 85.6, -2.0), 1.6 * k.HS, 0.35 * k.HS, 'batEar', g);
      k.S(base, 1.2 * k.HS, 'batEar', g);
    }
  },
  // Kopflaterne (Moorlaterne): abgewetzte Lederkappe mit Eisenreif, vorn über der Stirn eine kleine
  // alte Laterne, in der noch Licht brennt
  kopflaterne: (k) => {
    const g = k.G();
    k.E(k.Hd(0, 73.4, -1.3), [9.0 * k.HS, 7.2 * k.HS, 9.3 * k.HS], (p) => {
      const l = k.local(p);
      return Math.abs(l[0]) < 0.8 || Math.abs(Math.sin(Math.atan2(l[2] + 1.3, l[0]) * 3)) < 0.1 ? 'leatherDark' : 'leather';
    }, g, (p) => k.local(p)[1] < 71.8);
    ring(k, 72.4, 9.0, 9.3, -1.3, 0.95 * k.HS, 'lampIron');
    // Halter und Laterne
    k.chain(k.Hd(0, 73, 7.4), k.Hd(0, 74.4, 9.4), 1.0 * k.HS, 0.8 * k.HS, 'lampIron', k.G());
    k.E(k.Hd(0, 74.6, 9.8), [3.1 * k.HS, 0.8 * k.HS, 2.4 * k.HS], 'lampBrass', k.G());
    const c = k.Hd(0, 78.0, 9.8);
    k.E(c, [2.5 * k.HS, 3.0 * k.HS, 2.1 * k.HS], (p) => (Math.hypot(p[0] - c[0], (p[1] - c[1]) * 0.8 + 0.5) < 1.35 * k.HS ? 'lampHot' : 'lampGlow'), k.G());
    for (const [x, z] of [[-2.6, 10.6], [2.6, 10.6], [-2.4, 8.4], [2.4, 8.4]]) k.chain(k.Hd(x, 74.8, z), k.Hd(x * 0.92, 81, z), 0.42 * k.HS, 0.42 * k.HS, 'lampIron', k.G());
    k.chain(k.Hd(0, 80.9, 9.8), k.Hd(0, 83.2, 9.8), 2.9 * k.HS, 0.8 * k.HS, 'lampBrass', k.G());
    k.poly([k.Hd(-1.1, 83.4, 9.8), k.Hd(-0.8, 85.2, 9.8), k.Hd(0.8, 85.2, 9.8), k.Hd(1.1, 83.4, 9.8)], 0.42 * k.HS, 0.42 * k.HS, 'lampIron', k.G());
  },
  // Mooskrone (Alter Schlammschlucker): dichter Moosreif, darauf Schilfspitzen und Rohrkolben;
  // vorn eine rosa Seerose, an den Seiten zwei blaue Irrlichtfunken
  mooskrone: (k) => {
    k.E(k.Hd(0, 74.2, -1.1), [9.4 * k.HS, 2.7 * k.HS, 9.7 * k.HS], (p) => {
      const l = k.local(p), a = Math.atan2(l[2] + 1.1, l[0]);
      const v = Math.sin(a * 9 + l[1] * 1.6) + Math.sin(a * 17 - l[1] * 2.3) * 0.7;
      return v > 0.8 ? 'mossLight' : v < -0.9 ? 'mossDark' : 'moss';
    }, k.G());
    const tips: [number, number, boolean][] = [[62, 8.6, true], [118, 8.6, true], [32, 6.4, false], [148, 6.4, false], [2, 7.2, true], [178, 7.2, true], [-32, 5.6, false], [-148, 5.6, false], [-66, 7, true], [-114, 7, true]];
    for (const [deg, h, cat] of tips) {
      const a = (deg * Math.PI) / 180, x = Math.cos(a) * 8.8, z = Math.sin(a) * 9;
      const pt = (t: number): Vec3 => k.Hd(x * (1 + t * 0.2), 75.6 + t * h, -1.1 + z * (1 + t * 0.2));
      if (cat) {
        k.chain(pt(0), pt(0.6), 0.5 * k.HS, 0.45 * k.HS, 'reedLeaf', k.G());
        k.chain(pt(0.55), pt(0.95), 1.15 * k.HS, 1.05 * k.HS, 'cattail', k.G());
        k.chain(pt(1.02), pt(1.18), 0.36 * k.HS, 0.18 * k.HS, 'reed', k.G());
      } else k.chain(pt(0), pt(1), 1.15 * k.HS, 0.22 * k.HS, 'reedLeaf', k.G());
    }
    // Seerose
    const c = k.Hd(0, 75.8, 9.2);
    k.E(k.Hd(0, 73.6, 9.2), [3.6 * k.HS, 0.9 * k.HS, 1.6 * k.HS], 'lilyPad', k.G());
    for (let i = 0; i < 7; i++) {
      const a = (i / 6) * Math.PI;
      k.chain(add(c, [0, -0.6, 0], k.HS), add(c, [Math.cos(a) * 3.7, Math.sin(a) * 3.9 - 0.4, 0.4], k.HS), 1.15 * k.HS, 0.4 * k.HS, i % 2 ? 'lilyIn' : 'lily', k.G());
    }
    k.S(add(c, [0, -0.1, 1.3], k.HS), 1.15 * k.HS, 'lilyHeart', k.G());
    for (const sd of [-1, 1]) k.S(k.Hd(sd * 6.2, 74.6, 6.6), 1.15 * k.HS, 'wispHi', k.G());
  },
  // Räuberband (Klapperbein): breites rotes Tuch mit hellen Punkten über der Stirn, seitlich
  // geknotet; die ausgefransten Enden hängen hinten herab
  raeuberband: (k) => {
    k.E(k.Hd(0, 73.4, -1), [9.7 * k.HS, 3.2 * k.HS, 10.0 * k.HS], (p) => {
      const l = k.local(p), a = Math.atan2(l[2] + 1, l[0]) * 1.592 + 0.5, n = Math.round(a);
      return Math.hypot((a - n) * 5.9, l[1] - 73.5) < 1.05 ? 'bandDot' : l[1] < 72 ? 'bandRedD' : 'bandRed';
    }, k.G(), (p) => Math.abs(k.local(p)[1] - 73.5) > 2.2);
    const g = k.G(), kn = k.Hd(6.4, 73.4, -8.2);
    k.S(kn, 2.2 * k.HS, 'bandRed', g);
    k.poly([kn, k.Hd(9.2, 71, -10), k.Hd(9.8, 66, -11), k.Hd(11.4, 61.6, -10.6)], 1.7 * k.HS, 0.8 * k.HS, 'bandRed', g);
    k.poly([kn, k.Hd(6.2, 70.4, -11.2), k.Hd(5.4, 66, -12.4), k.Hd(6.2, 62.6, -12.2)], 1.5 * k.HS, 0.7 * k.HS, 'bandRedD', k.G());
  },
  // Schlapphut (Knochenschütze): breite, vorn hochgeschlagene und seitlich hängende Krempe, türkises
  // Band mit Messingschnalle, an der Seite eine lange Harpyienfeder nach hinten
  schlapphut: (k) => {
    const g = k.G();
    for (let i = 0; i < 72; i++) {
      const a = (i / 72) * TAU, c = Math.cos(a), s = Math.sin(a);
      // seitlich hängend, vorn leicht angehoben
      for (const r of [7.6, 9.6, 11.4, 13]) k.S(k.Hd(c * r * 1.06, 74.4 - (r - 7) * (Math.abs(c) * 0.42 - 0.1) + (s > 0 ? (r - 7) * 0.18 * s : 0), -1 + s * r), (r > 12 ? 0.85 : 1.15) * k.HS, r > 12 ? 'slouchHi' : 'slouch', g);
    }
    const crown = k.G();
    k.E(k.Hd(0, 77.4, -1.4), [7.7 * k.HS, 6.0 * k.HS, 7.8 * k.HS], (p) => (k.local(p)[1] < 77 ? 'slouchBand' : k.local(p)[1] < 77.5 ? 'gold' : 'slouch'), crown, (p) => k.local(p)[1] < 74.4);
    // Delle in der Krone: zwei Wülste
    for (const sd of [-1, 1]) k.chain(k.Hd(sd * 2.7, 82, 2.6), k.Hd(sd * 2.4, 82.6, -4.6), 1.9 * k.HS, 2.2 * k.HS, 'slouchHi', crown);
    k.E(k.Hd(3.6, 75.8, 6.0), [1.4 * k.HS, 1.3 * k.HS, 0.7 * k.HS], 'gold', k.G());
    // Feder: rostrot, zur Spitze türkis
    const f = k.G(), P = (u: number): Vec3 => k.Hd(-6.8 - Math.sin(u * 2.1) * 4.2, 76 + u * 12 - u * u * 3, -0.5 - u * 9.5);
    for (let i = 0; i <= 14; i++) { const u = i / 14; k.S(P(u), (0.7 + Math.sin(Math.min(1, u * 0.92 + 0.08) * Math.PI) * 1.35) * k.HS, u > 0.8 ? 'harpTip' : u > 0.62 ? 'harpTeal' : i % 4 === 2 ? 'harpDark' : 'harpRust', f); }
  },
  // Federkrone (Schluchtharpyie): schmaler Goldreif, an den Schläfen je eine kleine Harpyienschwinge,
  // die nach hinten oben ausläuft; über der Stirn fassen zwei Krallen einen Windstein
  federkrone: (k) => {
    ring(k, 73.6, 8.9, 9.2, -1.1, 0.95 * k.HS, 'gold');
    for (const sd of [-1, 1]) {
      // vier Federn je Seite, von unten nach oben länger; türkise Spitzen
      for (let i = 0; i < 4; i++) {
        const g = k.G(), l = 7 + i * 2.1, up = 0.12 + i * 0.27;
        for (let j = 0; j <= 14; j++) {
          const u = j / 14;
          k.S(k.Hd(sd * (8.6 + Math.sin(u * 1.5) * (3.4 - i * 0.5)), 73.2 + i * 0.7 + l * up * u + u * u * 1.6, 3.4 - i * 0.9 - l * (1.05 - up * 0.45) * u), (0.95 + Math.sin(Math.min(1, u * 0.84 + 0.14) * Math.PI) * 0.75) * k.HS, u > 0.72 ? 'harpTeal' : i % 2 ? 'harpCream' : 'harpRust', g);
        }
      }
      k.S(k.Hd(sd * 9.2, 73.8, 3.6), 1.7 * k.HS, 'gold', k.G());
      k.poly([k.Hd(sd * 4.6, 73.8, 7.6), k.Hd(sd * 3.6, 76, 8.6), k.Hd(sd * 1.7, 78, 8.9)], 1.05 * k.HS, 0.35 * k.HS, 'gold', k.G());
    }
    k.E(k.Hd(0, 75, 8.7), [1.9 * k.HS, 2.4 * k.HS, 1.3 * k.HS], (p) => (k.local(p)[1] > 75.6 ? 'windGemHi' : 'windGem'), k.G());
  },
  // Pilzhut (Sporling): cremig-oranger runder Hut mit hellen Tupfen, breit über den Kopf gestülpt
  pilzhut: (k) => capHat(k, 'sporeCap', 'sporeGill', 'sporeSpot', 13.6, 7.6),
  // Giftlingskappe: violetter, etwas höherer Hut mit giftgrünen Tupfen, oben spitz zulaufend
  giftlingskappe: (k) => {
    capHat(k, 'giftCap', 'giftGill', 'giftSpot', 12.6, 9.2);
    k.chain(k.Hd(0, 81.4, -1.4), k.Hd(0.4, 84.6, -2.6), 1.8 * k.HS, 0.5 * k.HS, 'giftCap', k.G());
  },
  // Zweigkranz (Zweigling): Kranz aus zwei, drei verdrehten Zweigen, Blätter stehen schräg heraus
  zweigkranz: (k) => {
    for (let n = 0; n < 3; n++) {
      const pts: Vec3[] = [];
      for (let i = 0; i <= 28; i++) {
        const a = (i / 28) * TAU + n * 2.1;
        pts.push(k.Hd(Math.cos(a) * 8.9, 74.6 + Math.sin(a * 3 + n) * 0.5, -1.1 + Math.sin(a) * 9.1));
      }
      k.poly(pts, 0.75 * k.HS, 0.75 * k.HS, n === 1 ? 'barkLight' : 'bark', k.G());
    }
    for (let i = 0; i < 9; i++) {
      const a = (i / 9) * TAU + 0.3, x = Math.cos(a) * 9.4, z = -1.1 + Math.sin(a) * 9.6;
      k.E(k.Hd(x, 76.2, z), [1.0 * k.HS, 2.4 * k.HS, 0.5 * k.HS], i % 3 === 0 ? 'leafAutumnI' : 'leaf', k.G(), null, -a + Math.PI / 2, Math.cos(a) * -0.6);
    }
  },
  // Eichelhut (Eichling): geschuppte Eichelkappe tief über dem Kopf, oben ein Stielchen
  eichelhut: (k) => {
    const g = k.G();
    k.E(k.Hd(0, 73.6, -1.2), [10.4 * k.HS, 8.6 * k.HS, 10.6 * k.HS], (p) => {
      const l = k.local(p);
      if (l[1] < 74.8) return 'nutCapDark';
      const a = Math.atan2(l[2] + 1.2, l[0]);
      return Math.sin(a * 9 + l[1] * 0.9) * Math.sin(l[1] * 2.3) > 0.2 ? 'nutCapDark' : 'nutCap';
    }, g, (p) => k.local(p)[1] < 73.4);
    k.chain(k.Hd(0, 81.6, -1.4), k.Hd(0.8, 84.4, -2.2), 1.1 * k.HS, 0.8 * k.HS, 'nutCapDark', k.G());
  },
  // Knorrkrone (Altknorr): Reif aus Rinde, darauf verdrehte Äste mit kleinen Laubbüscheln;
  // vorn glimmt ein Stück Herzholz
  knorrkrone: (k) => {
    k.E(k.Hd(0, 74.2, -1.1), [9.0 * k.HS, 2.4 * k.HS, 9.2 * k.HS], (p) => (Math.sin(Math.atan2(k.local(p)[2] + 1.1, k.local(p)[0]) * 13) > 0.4 ? 'barkDeep' : 'bark'), k.G());
    const branches: [number, number][] = [[90, 9.5], [50, 8], [130, 8], [15, 6.5], [165, 6.5], [-40, 5.5], [-140, 5.5], [-90, 6]];
    for (const [deg, h] of branches) {
      const a = (deg * Math.PI) / 180, x = Math.cos(a) * 8.6, z = -1.1 + Math.sin(a) * 8.8;
      const pts: Vec3[] = [];
      for (let i = 0; i <= 5; i++) {
        const t = i / 5, out = 1 + t * 0.32;
        pts.push(k.Hd(x * out + Math.sin(t * 5 + deg) * 0.5, 75.8 + t * h, -1.1 + (z + 1.1) * out));
      }
      k.poly(pts, 1.1 * k.HS, 0.35 * k.HS, 'bark', k.G());
      const tip = pts[5];
      if (deg % 2 === 0) k.S(tip, 1.5 * k.HS, deg === 90 ? 'leafAutumnI' : 'leaf', k.G());
    }
    k.S(k.Hd(0, 74.4, 8.4), 1.7 * k.HS, 'emberHi', k.G());
    k.S(k.Hd(0, 74.4, 8.0), 2.1 * k.HS, 'ember', k.G());
  },
  // Myzelkrone (Myzelkönig): Reif aus verflochtenen weißen Pilzfäden, darauf fünf kleine
  // Fliegenpilze, der mittlere vorn am größten
  myzelkrone: (k) => {
    // Reif aus dunklen, verdrehten Wurzeln, durchzogen von blau leuchtendem Myzel
    const band = (p: Vec3): string => {
      const l = k.local(p);
      const a = Math.atan2(l[2] + 1.1, l[0]);
      // wenige, durchgehende Leuchtadern; sonst dunkle Wurzel mit helleren Strängen
      const vein = Math.abs(Math.sin(a * 3 + l[1] * 0.55));
      if (vein < 0.08) return 'glowBlue';
      return Math.sin(a * 11 + l[1] * 1.8) > 0.6 ? 'kingRootLight' : 'kingRoot';
    };
    k.E(k.Hd(0, 73.9, -1.1), [8.6 * k.HS, 2.2 * k.HS, 8.8 * k.HS], band, k.G());
    // Wurzeldornen: unten breit, nach oben spitz und nach außen gebogen; vorn in der Mitte am höchsten
    const spikes: [number, number][] = [[90, 11.5], [60, 8.4], [120, 8.4], [30, 6.6], [150, 6.6], [0, 5.6], [180, 5.6], [-35, 5.0], [-145, 5.0], [-90, 5.6]];
    for (const [deg, h] of spikes) {
      const a = (deg * Math.PI) / 180;
      const x = Math.cos(a) * 8.4, z = -1.1 + Math.sin(a) * 8.6;
      const pts: Vec3[] = [];
      for (let i = 0; i <= 5; i++) {
        const t = i / 5, out = 1 + t * t * 0.22;
        pts.push(k.Hd(x * out, 75.4 + t * h, -1.1 + (z + 1.1) * out));
      }
      k.poly(pts, 1.5 * k.HS, 0.22 * k.HS, (p) => (k.local(p)[1] > 75.4 + h * 0.8 ? 'glowPale' : band(p)), k.G());
    }
    // vorn mitten auf dem Reif: ein großer roter Fliegenpilz als Schmuckstück
    k.chain(k.Hd(0, 73.2, 7.9), k.Hd(0, 76.6, 8.6), 1.3 * k.HS, 1.1 * k.HS, 'pilzStem', k.G());
    const capC = k.Hd(0, 77.2, 8.8);
    const g = k.G();
    k.E(capC, [3.6 * k.HS, 2.4 * k.HS, 3.0 * k.HS], (p) => {
      const l = sub(p, capC);
      return Math.sin(l[0] * 3.1 + 0.6) * Math.sin(l[2] * 2.9 + l[1] * 1.7) > 0.55 ? 'kingSpot' : 'kingCap';
    }, g, (p) => p[1] < capC[1] - 0.2 * k.HS);
    k.E(capC, [3.4 * k.HS, 0.55 * k.HS, 2.8 * k.HS], 'pilzStemShade', g);
    // zwei leuchtende Sporen als Edelsteine vorn im Reif
    for (const deg of [66, 114]) {
      const a = (deg * Math.PI) / 180;
      k.S(k.Hd(Math.cos(a) * 9.0, 73.9, -1.1 + Math.sin(a) * 9.2), 1.05 * k.HS, 'glowBlue', k.G());
    }
  },


  band: (k) => { ring(k, 73.6, 8.1, 8.3, -1.1, 1.25 * k.HS, 'band'); const g = k.G(); for (const s of [-1, 1]) k.poly([k.Hd(s * 0.8, 73.4, -9.3), k.Hd(s * 2.6, 70, -10.6), k.Hd(s * 3.4, 66.5, -10.4)], 1.2, 0.6, 'band', g); k.S(k.Hd(0, 73.4, -9.4), 1.5, 'band', g); },
  cap: (k) => { const g = k.G(); k.E(k.Hd(0, 74.2, -1.4), [8.6 * k.HS, 5.4 * k.HS, 8.8 * k.HS], 'capCloth', g, (p) => k.local(p)[1] < 73.4); k.E(k.Hd(0, 73.6, 6.6), [5.4 * k.HS, 0.9 * k.HS, 3.4 * k.HS], 'capCloth', g); k.S(k.Hd(0, 79.6, -1.4), 1.2 * k.HS, 'band', g); },
  hat: (k) => { const g = k.G(); k.E(k.Hd(0, 74.4, -1), [12.6 * k.HS, 1.0 * k.HS, 12.6 * k.HS], 'felt', g); k.E(k.Hd(0, 77.6, -1.2), [7.4 * k.HS, 4.8 * k.HS, 7.6 * k.HS], (p) => (k.local(p)[1] < 76.4 ? 'hatband' : 'felt'), g, (p) => k.local(p)[1] < 74.6); k.poly([k.Hd(5.6, 77, -4.8), k.Hd(8.4, 81, -6.8), k.Hd(9.4, 86, -8)], 1.4, 0.4, 'feather', k.G()); },
  ribbon: (k) => { const g = k.G(); for (const s of [-1, 1]) k.E(k.Hd(s * 3.4 + 2.2, 78.6, -1.6), [3.4 * k.HS, 2.4 * k.HS, 1.7 * k.HS], 'ribbon', g); k.S(k.Hd(2.2, 78.6, -1.2), 1.4 * k.HS, 'ribbon', k.G()); },
  // Borstenkrone: geflochtenes Band um den Kopf, darauf ein Kranz langer heller Stacheln –
  // vorn kürzer, oben und hinten länger, leicht nach außen geneigt
  // Fühlerreif (Kullerkäfer): schmaler kupferbrauner Reif, vorn zwei Käferfühler mit Fächerkeule
  fuehlerreif: (k) => {
    ring(k, 73.6, 8.15, 8.35, -1.1, 1.2 * k.HS, 'chitin');
    ring(k, 75.4, 7.9, 8.1, -1.1, 1.1 * k.HS, 'chitinLight');
    for (const s of [-1, 1]) {
      const g = k.G();
      const a = k.Hd(s * 3.2, 75.4, 5.6), b = k.Hd(s * 4.6, 81.5, 7.2);
      k.chain(a, b, 0.6 * k.HS, 0.5 * k.HS, 'chitinDark', g);
      for (let i = 0; i < 3; i++) k.E(k.Hd(s * (4.9 + i * 0.5), 82.4 + i * 1.1, 7.6), [1.25 * k.HS, 0.5 * k.HS, 1.0 * k.HS], 'chitinLight', g, null, 0, s * (0.35 + i * 0.25));
    }
  },
  // Asselhelm (Panzerkugler): Haube aus stahlblauen Platten, die von vorn nach hinten übereinanderliegen
  asselhelm: (k) => {
    const plates = (p: Vec3): string => {
      const l = k.local(p);
      const u = ((l[2] + 10) / 20) * 6, fr = u - Math.floor(u);
      return fr < 0.16 ? 'plateBlueSeam' : fr < 0.4 && Math.abs(l[0]) < 4 ? 'plateBlueRidge' : 'plateBlue';
    };
    const g = k.G();
    k.E(k.Hd(0, 74.4, -1.2), [9.2 * k.HS, 7.4 * k.HS, 9.6 * k.HS], plates, g, (p) => k.local(p)[1] < 71.6);
    // Randlippe über der Stirn und an den Seiten
    k.E(k.Hd(0, 72.2, -1.0), [9.6 * k.HS, 0.9 * k.HS, 10 * k.HS], 'plateBlueSeam', g, (p) => k.local(p)[2] < -6 && Math.abs(k.local(p)[0]) < 5);
  },
  // Wälzerhelm (Der Alte Wälzer): uralte, grau-braune Käferhaube voller Flechten, vorn ein kurzer
  // Stirnkamm und zwei Fächerfühler, oben ein kleiner roter Pilz
  waelzerhelm: (k) => {
    const shell = (p: Vec3): string => {
      const l = k.local(p);
      if (l[1] < 73.2) return 'oldSeam';
      if (Math.abs(l[0]) < 0.6 && l[2] < 6) return 'oldSeam';
      const n = Math.sin(l[0] * 0.9 + l[2] * 0.6) + Math.sin(l[2] * 1.1 - l[1] * 0.8);
      return n > 1.2 ? 'lichen' : 'oldShell';
    };
    const g = k.G();
    k.E(k.Hd(0, 75.2, -1.4), [9.4 * k.HS, 7.8 * k.HS, 9.8 * k.HS], shell, g, (p) => k.local(p)[1] < 72.4);
    k.E(k.Hd(0, 79.6, 5.2), [1.4 * k.HS, 3.4 * k.HS, 2.6 * k.HS], 'oldShell', g);
    for (const s of [-1, 1]) {
      const fg = k.G();
      k.chain(k.Hd(s * 3, 77.4, 6.8), k.Hd(s * 5.6, 82, 8.4), 0.55 * k.HS, 0.45 * k.HS, 'oldSeam', fg);
      for (let i = 0; i < 3; i++) k.E(k.Hd(s * (5.9 + i * 0.45), 82.8 + i * 1.0, 8.8), [1.2 * k.HS, 0.5 * k.HS, 0.95 * k.HS], 'chitinLight', fg, null, 0, s * (0.35 + i * 0.25));
    }
    const mg = k.G();
    k.chain(k.Hd(-3.2, 81.6, -3.4), k.Hd(-3.4, 84.2, -3.6), 0.7 * k.HS, 0.6 * k.HS, 'mushStem', mg);
    k.E(k.Hd(-3.4, 84.8, -3.6), [2.4 * k.HS, 1.2 * k.HS, 2.4 * k.HS], 'mushCap', mg);
  },
  // Schalenhelm (vom Hutmacher Kuno): runde Haube aus der Schale von Kugelkäfern, quer umlaufende
  // olivgrüne Platten mit hellen Graten, vorn ein kurzer Schirm, an den Seiten Lederriemen, oben ein Knauf
  schalenhelm: (k) => {
    const bands = (p: Vec3): string => {
      const l = k.local(p);
      const u = (l[1] - 70.8) / 2.3, fr = u - Math.floor(u);
      return fr < 0.18 ? 'shellOliveSeam' : fr < 0.45 ? 'shellOliveRidge' : 'shellOlive';
    };
    const g = k.G();
    k.E(k.Hd(0, 72.4, -1.1), [9.2 * k.HS, 6.4 * k.HS, 9.5 * k.HS], bands, g, (p) => k.local(p)[1] < 70.8);
    // kurzer Schirm über der Stirn
    k.E(k.Hd(0, 71.1, 6.6), [5.6 * k.HS, 0.8 * k.HS, 3.0 * k.HS], 'shellOliveSeam', g, (p) => k.local(p)[2] < 6.4);
    // Knauf oben
    k.S(k.Hd(0, 78.6, -1.2), 1.1 * k.HS, 'shellOliveRidge', k.G());
    // Lederriemen an den Seiten
    for (const s of [-1, 1]) k.chain(k.Hd(s * 8.5, 71.2, 0.8), k.Hd(s * 7.4, 65.6, 2.4), 0.7 * k.HS, 0.6 * k.HS, 'leather', k.G());
  },
  // Kokonhülle als Kappe: helle Seide mit schräg umlaufenden Fäden, unten ein aufgerissener Rand
  // mit losen Fäden, oben die kleine Spitze des Kokons
  kokonkappe: (k) => {
    const silk = (p: Vec3): string => {
      const l = k.local(p);
      const a = Math.atan2(l[2] + 1.2, l[0]);
      // kreuz und quer gewickelt: dünne Fäden in beide Richtungen
      return Math.sin(l[1] * 0.9 + a * 2) > 0.86 || Math.sin(l[1] * 1.2 - a * 3 + 1.3) > 0.9 ? 'capSilkLine' : 'capSilk';
    };
    const g = k.G();
    // hoch und nach oben schmaler wie ein Kokon
    k.E(k.Hd(0, 74.8, -1.3), [9.0 * k.HS, 7.2 * k.HS, 9.2 * k.HS], silk, g, (p) => k.local(p)[1] < 72.4);
    k.E(k.Hd(0, 80.2, -1.8), [6.2 * k.HS, 5.6 * k.HS, 6.4 * k.HS], silk, g);
    // Spitze oben, leicht nach hinten gebogen
    k.chain(k.Hd(0, 84.4, -2.4), k.Hd(0.6, 86.8, -4.4), 1.5 * k.HS, 0.45 * k.HS, silk, g);
    // aufgerissener Rand: kleine Zacken und lose Fäden rundherum
    for (let i = 0; i < 11; i++) {
      const a = (i / 11) * TAU + 0.2;
      const x = Math.cos(a) * 8.9, z = -1.3 + Math.sin(a) * 9.1;
      const len = i % 3 === 0 ? 2.4 : 1.2;
      k.chain(k.Hd(x, 72.8, z), k.Hd(x * 1.04, 72.8 - len, z * 1.04), 0.55 * k.HS, 0.2 * k.HS, 'capSilk', k.G());
    }
  },
  borstenkrone: (k) => {
    // Band in dunklem Oliv mit schmalem Goldrand oben und unten
    const ringAt = (y: number, r: number, m: string): void => {
      const pts: Vec3[] = [];
      for (let i = 0; i <= 28; i++) {
        const a = (i / 28) * TAU;
        pts.push(k.Hd(Math.cos(a) * 8.25, y, -1.1 + Math.sin(a) * 8.45));
      }
      k.poly(pts, r * k.HS, r * k.HS, m, k.G());
    };
    ringAt(74.2, 1.5, 'crownBand');
    ringAt(75.6, 0.55, 'crownGold');
    ringAt(72.8, 0.55, 'crownGold');
    // vorn drei Steine in den Farben der drei Raupen, in Gold gefasst
    ([[-3.1, 'gemGreen'], [0, 'gemViolet'], [3.1, 'gemRust']] as [number, string][]).forEach(([x, m]) => {
      const z = -1.1 + Math.sqrt(Math.max(0, 1 - (x / 8.25) ** 2)) * 8.45 + 1.0;
      k.S(k.Hd(x, 74.2, z - 0.3), 1.25 * k.HS, 'crownGold', k.G());
      k.S(k.Hd(x, 74.25, z + 0.25), 0.95 * k.HS, m, k.G());
    });
    // sieben lange Stacheln: warm am Grund, hell an der Spitze; Mitte hinten am längsten
    for (let i = 0; i < 7; i++) {
      const a = Math.PI / 2 + ((i - 3) / 3) * Math.PI * 0.85;
      const x = Math.cos(a), z = Math.sin(a);
      const len = 8.5 + (3 - Math.abs(i - 3)) * 1.5;
      const base = k.Hd(-x * 8.1, 75.4, -1.1 - z * 8.3);
      const dir = norm([-x * 0.36, 1, -z * 0.36]);
      const g = k.G();
      const mid = add(base, dir, len * 0.5 * k.HS), tip = add(base, dir, len * k.HS);
      k.chain(base, mid, 1.3 * k.HS, 0.85 * k.HS, 'crownSpike', g);
      k.chain(mid, tip, 0.85 * k.HS, 0.22 * k.HS, 'crownTip', g);
    }
  },
};
const HEAD_MID: Record<string, ((k: HeadKit) => void) | undefined> = {
  glasses: (k) => {
    const g = k.G();
    for (const s of [-1, 1]) {
      const pts: Vec3[] = [];
      for (let i = 0; i <= 20; i++) { const a = (i / 20) * TAU; pts.push(k.Hd(s * PR.eyeX + Math.cos(a) * 1.85, PR.eyeY + 0.2 + Math.sin(a) * 1.75, 7.5)); }
      k.poly(pts, 0.62, 0.62, 'gold', g);
      k.chain(k.Hd(s * 4.7, PR.eyeY + 0.4, 6.4), k.Hd(s * 6.9, PR.eyeY + 1.2, 0.5), 0.55, 0.55, 'gold', g);
    }
    k.chain(k.Hd(-1.1, PR.eyeY + 0.5, 7.4), k.Hd(1.1, PR.eyeY + 0.5, 7.4), 0.55, 0.55, 'gold', g);
  },
  patch: (k) => { k.E(k.Hd(PR.eyeX, PR.eyeY + 0.2, 6.6), [2.3 * k.HS, 2.1 * k.HS, 1.1 * k.HS], 'patch', k.G()); k.poly([k.Hd(-5.4, 72.8, 4.6), k.Hd(PR.eyeX, PR.eyeY + 1.6, 7), k.Hd(7.2, 64.8, 1), k.Hd(5.5, 63.8, -6), k.Hd(0, 66, -8.4), k.Hd(-6.4, 70.5, -4.6), k.Hd(-5.4, 72.8, 4.6)], 0.6, 0.6, 'patch', k.G()); },
  elf: undefined, // Ohrform wird am Kopf selbst getauscht
};
const HEAD_LOW: Record<string, ((k: HeadKit) => void) | undefined> = {
  // Pestmaske (Pestratte): lederner Schnabel über Nase und Mund mit heller Naht, Riemen um den
  // Kopf mit Messingschnalle
  pestmaske: (k) => {
    const g = k.G();
    k.E(k.Hd(0, 64.4, 3.0), [6.2 * k.HS, 3.6 * k.HS, 5.6 * k.HS], 'maskLeather', g, (p) => k.local(p)[2] < 2.2);
    const pts: Vec3[] = [];
    for (let i = 0; i <= 6; i++) {
      const t = i / 6;
      pts.push(k.Hd(0, 64.6 - t * 3.6 - t * t * 1.4, 6.6 + t * 7.4));
    }
    k.poly(pts, 2.9 * k.HS, 0.5 * k.HS, (p) => (Math.abs(k.local(p)[0]) < 0.35 ? 'maskStitch' : k.local(p)[1] > 63.6 ? 'maskLeatherLight' : 'maskLeather'), g);
    k.E(k.Hd(0, 67.4, -0.6), [7.3 * k.HS, 0.9 * k.HS, 7.5 * k.HS], 'leatherDark', k.G(), (p) => k.local(p)[2] > 3.6);
    k.S(k.Hd(6.6, 67.4, -1.2), 0.9 * k.HS, 'maskBuckle', k.G());
  },
  pipe: (k) => { const g = k.G(); k.chain(k.Hd(1.4, 62.6, 5.4), k.Hd(4.2, 61.4, 8.4), 0.6, 0.6, 'woodD', g); k.chain(k.Hd(4.4, 61.2, 8.8), k.Hd(4.6, 63.6, 9.2), 1.35, 1.5, 'woodD', g); },
  scarf: (k) => { const g = k.G(); k.E(k.Hd(0, 63.2, 0.6), [6.1 * k.HS, 3.9 * k.HS, 6.4 * k.HS], 'scarf', g, (p) => k.local(p)[1] > 64.0); for (const s of [-1, 1]) k.poly([k.Hd(s * 1, 62.6, -6.2), k.Hd(s * 2.8, 59, -7.6), k.Hd(s * 3.4, 55.5, -7)], 1.3, 0.7, 'scarf', g); },
  straw: (k) => { const g = k.G(); k.chain(k.Hd(-1.4, 62.6, 5.5), k.Hd(-6.4, 64.6, 8.4), 0.55, 0.5, 'grass', g); k.S(k.Hd(-6.8, 64.9, 8.6), 0.9, 'grass', g); },
};

// ---------------------------------------------------------------- Gegenstands-Symbole

/** Eigene kleine Formen für Gegenstände, die nicht an der Figur getragen werden. */
/** Bündel aus drei Borsten mit Bindfaden: Grund in der Farbe der Raupe, helle Spitzen. */
function bristles(c: Vec3, K: Kit, base: string, tip: string): void {
  const root = add(c, [0, -5.5, 0], 1);
  for (const [dx, dz, len] of [[-2.2, 0.4, 10], [0.2, -0.6, 12], [2.4, 0.6, 9.5]] as [number, number, number][]) {
    const d = norm([dx * 0.16, 1, dz * 0.16]);
    const g = K.G();
    K.chain(root, add(root, d, len * 0.5), 0.95, 0.75, base, g);
    K.chain(add(root, d, len * 0.5), add(root, d, len), 0.75, 0.2, tip, g);
  }
  K.E(add(root, [0, 1.6, 0], 1), [1.9, 0.8, 1.6], 'twine', K.G());
}

/** Bauchige Trankflasche: Glas mit Flüssigkeit bis über die Mitte, Hals, Korken */
function potion(c: Vec3, K: Kit, liquid: string): void {
  const g = K.G();
  K.E(c, [4.3, 4.1, 4.3], (p) => (p[1] < c[1] + 1.3 ? liquid : 'glass'), g);
  K.chain(add(c, [0, 3.4, 0], 1), add(c, [0, 6.0, 0], 1), 1.5, 1.3, 'glass', g);
  K.chain(add(c, [0, 6.2, 0], 1), add(c, [0, 7.8, 0], 1), 1.55, 1.35, 'cork', K.G());
}
/** Moosmuster: helle und dunkle Flecken. */
const mossy = (c: Vec3) => (p: Vec3): string => {
  const x = p[0] - c[0], y = p[1] - c[1], z = p[2] - c[2];
  const n = Math.sin(x * 1.7 + y * 0.9) + Math.sin(y * 1.9 - z * 1.3) + Math.sin(z * 2.1 + x * 0.7);
  return n > 1.25 ? 'mossLight' : n < -1.3 ? 'mossDark' : 'moss';
};
/** Gewölbtes Panzerstück mit Querplatten (Schale, Panzerplatte, Steinplatte), zum Betrachter gewölbt. */
function platePiece(c: Vec3, K: Kit, base: string, ridge: string, seam: string, speck?: string): void {
  const plates = (p: Vec3): string => {
    const y = p[1] - c[1], x = p[0] - c[0];
    if (p[2] < c[2] - 0.4) return seam;
    const u = (y + 7) / 2.9, fr = u - Math.floor(u);
    if (fr < 0.17) return seam;
    if (speck && Math.sin(x * 2.9 + y * 1.7) * Math.sin(x * 1.3 - y * 2.3) > 0.55) return speck;
    return fr < 0.45 && Math.abs(x) < 3.4 ? ridge : base;
  };
  K.E(c, [6.6, 6.0, 3.2], plates, K.G(), (p) => p[2] < c[2] - 1.0);
}
/**
 * Brustpanzer (Symbol): gewölbte Brustplatte mit zwei Schulterstücken, quer laufende Platten.
 * `trim`: Material der Plattenkanten, `patch`: Flecken (Moos) obendrauf.
 */
function breastplate(c: Vec3, K: Kit, base: string, ridge: string, seam: string, trim: string, patch?: string): void {
  const g = K.G();
  const mat = (p: Vec3): string => {
    const x = p[0] - c[0], y = p[1] - c[1];
    if (p[2] < c[2] - 0.5) return seam;
    if (Math.abs(x) < 0.5) return seam;
    const u = (y + 9) / 3.2, fr = u - Math.floor(u);
    if (fr < 0.15) return trim;
    if (patch && Math.sin(x * 0.9 + y * 0.7) + Math.sin(y * 1.3 - x * 0.5) > 1.2) return patch;
    return fr < 0.4 && Math.abs(x) > 1 && Math.abs(x) < 4 ? ridge : base;
  };
  K.E(c, [7.4, 9.2, 4.2], mat, g, (p) => p[2] < c[2] - 1.5);
  for (const s of [-1, 1]) K.E(add(c, [s * 7.2, 6.4, -0.4], 1), [3.6, 2.6, 3.4], (p) => (p[1] < c[1] + 5 ? trim : base), K.G());
  // Halsausschnitt
  K.E(add(c, [0, 8.6, 1.2], 1), [3.4, 1.2, 1.6], seam, K.G());
}

/**
 * Kern: geschliffener Stein in einer Fassung mit vier Krallen. Oben links glänzende Facetten,
 * unten rechts tief, innen glimmt ein heller Punkt. Kerne von Bossen sitzen in Gold.
 */
function core(c: Vec3, K: Kit, n: CoreName, boss = false): void {
  const g = K.G();
  const k = boss ? 1.18 : 1;
  const W = 4.4 * k, D = 3.6 * k, gy = c[1] + 0.6 * k;
  // Facetten: acht Sektoren rundum, abwechselnd hell und dunkel; links oben fällt das Licht ein
  const facet = (p: Vec3, top: boolean): string => {
    const a = Math.atan2(p[2] - c[2], p[0] - c[0]);
    const s8 = ((Math.floor((a / TAU) * 8 + 8.5) % 8) + 8) % 8;
    const lit = p[0] - c[0] < 0;
    if (top) return s8 % 2 ? (lit ? `core${n}Hi` : `core${n}`) : `core${n}`;
    return s8 % 2 ? `core${n}Deep` : lit ? `core${n}` : `core${n}Deep`;
  };
  // Unterteil (Pavillon): spitz nach unten
  for (let i = 0; i < 5; i++) {
    const t = i / 4;
    K.E([c[0], gy - t * 4.2 * k, c[2]], [W * (1 - t * 0.85), 0.9 * k, D * (1 - t * 0.85)], (p) => facet(p, false), g);
  }
  // Oberteil (Krone) mit flacher Tafel
  K.E([c[0], gy + 0.9 * k, c[2]], [W * 0.95, 1.3 * k, D * 0.95], (p) => facet(p, true), g);
  K.E([c[0], gy + 1.9 * k, c[2]], [W * 0.62, 0.6 * k, D * 0.62], (p) => (p[0] - c[0] < W * 0.15 ? `core${n}Hi` : `core${n}`), g);
  // Lichtpunkt im Stein
  K.S([c[0] - W * 0.3, gy + 1.6 * k, c[2] + D * 0.5], 0.7 * k, `core${n}Hi`, g);
  // Fassung: schmaler Ring an der Rundiste, vier Krallen greifen über die Krone
  const metal = boss ? 'gold' : 'iron';
  const gm = K.G();
  K.E([c[0], gy, c[2]], [W * 1.04, 0.45 * k, D * 1.04], metal, gm);
  for (const a of [0.6, 2.2, 3.8, 5.4]) K.chain([c[0] + Math.cos(a) * W * 1.0, gy, c[2] + Math.sin(a) * D * 1.0], [c[0] + Math.cos(a) * W * 0.8, gy + 1.5 * k, c[2] + Math.sin(a) * D * 0.8], 0.45, 0.35, metal, gm);
}

const SHAPES: Record<ItemShape, (c: Vec3, K: Kit) => void> = {
  // Moosbällchen: kleine Kugel aus Moos, hell und dunkel gefleckt
  mossBall: (c, K) => K.E(c, [4.4, 4.2, 4.4], mossy(c), K.G()),
  // Wälzerballen: großer, dichter Moosballen mit zwei Zweiglein
  waelzerBall: (c, K) => {
    K.E(c, [6.2, 5.9, 6.2], mossy(c), K.G());
    K.chain(add(c, [2.4, 4.4, 1.6], 1), add(c, [4.2, 7.4, 2.4], 1), 0.55, 0.35, 'woodD', K.G());
    K.chain(add(c, [-3.6, 3.2, 2.6], 1), add(c, [-6, 4.4, 3.6], 1), 0.5, 0.3, 'woodD', K.G());
  },
  // Chitinsplitter: drei glänzende, kupferbraune Splitter, schräg übereinander
  chitinShard: (c, K) => {
    for (const [dx, dy, dz, rx, ry, yaw, roll] of [[-2.4, -1, 0, 3.6, 0.7, 0.4, 0.5], [1.8, 0.6, 1.2, 3.0, 0.6, -0.6, -0.3], [0.2, -2.4, 2.6, 2.4, 0.55, 1.2, 0.2]] as number[][]) {
      K.E(add(c, [dx, dy, dz], 1), [rx, ry, rx * 0.6], (p) => (p[1] > c[1] + dy + 0.2 ? 'chitinLight' : 'chitin'), K.G(), null, yaw, roll);
    }
  },
  // Panzerschale (Kugelkäfer): gewölbtes olivgrünes Schalenstück mit Querplatten
  shellPiece: (c, K) => platePiece(c, K, 'shellOlive', 'shellOliveRidge', 'shellOliveSeam'),
  // Panzerplatte (Panzerkugler): stahlblau
  plateBlue: (c, K) => platePiece(c, K, 'plateBlue', 'plateBlueRidge', 'plateBlueSeam'),
  // Steinplatte (Steinkugler): grau mit Sprenkeln, Moos in den Fugen
  plateStone: (c, K) => platePiece(c, K, 'plateStone', 'plateStoneSpeck', 'plateMoss', 'plateStoneSpeck'),
  // Klette: brauner Ballen voller kleiner Hakendornen
  burr: (c, K) => {
    K.E(c, [3.8, 3.6, 3.8], (p) => (Math.sin((p[0] - c[0]) * 2.1 + (p[2] - c[2]) * 1.7) > 0.5 ? 'burrLight' : 'burr'), K.G());
    for (let i = 0; i < 22; i++) {
      const a = i * 2.39996, y = 1 - (2 * (i + 0.5)) / 22, r = Math.sqrt(1 - y * y);
      const d: Vec3 = [Math.cos(a) * r, y, Math.sin(a) * r];
      const b = add(c, d, 3.5);
      K.chain(b, add(b, d, 1.1), 0.38, 0.14, 'thorn', K.G());
    }
  },
  // ---- Pilzbeute
  // Sporenbeutel: kleiner Stoffbeutel, oben zugebunden, gelber Sporenstaub quillt heraus
  sporePouch: (c, K) => {
    K.E(add(c, [0, -1, 0], 1), [4.2, 3.8, 4.0], (p) => (Math.sin((p[0] - c[0]) * 1.6) > 0.7 ? 'sackShade' : 'sack'), K.G());
    K.chain(add(c, [0, 2.4, 0], 1), add(c, [0, 3.6, 0], 1), 1.6, 1.3, 'sack', K.G());
    K.E(add(c, [0, 2.6, 0], 1), [1.9, 0.6, 1.9], 'twine', K.G());
    for (const [x, y, z, r] of [[-1.6, 4.4, 0.4, 1.3], [1.5, 4.8, 0.2, 1.2], [-2.8, 6.0, 0, 0.8], [2.9, 6.4, 0.5, 0.7], [0, 6.8, 0.6, 0.6]]) K.S(add(c, [x, y, z], 1), r, 'sporeDust', K.G());
  },
  // Pilzstiel: dickes weißes Stielstück, schräg liegend, mit Ring
  stemPiece: (c, K) => {
    const a = add(c, [-4.2, -1.6, 0], 1), b = add(c, [4.2, 1.6, 0], 1);
    K.chain(a, b, 2.2, 1.9, (p) => (p[2] < c[2] - 0.8 ? 'pilzStemShade' : 'pilzStem'), K.G());
    K.chain(add(c, [0.6, 0.15, 0], 1), add(c, [1.3, 0.4, 0], 1), 2.6, 2.6, 'pilzStemShade', K.G());
  },
  // Hutlingskappe: ein brauner Pilzhut, leicht gekippt, unten die hellen Lamellen
  capPiece: (c, K) => {
    K.E(c, [6.2, 3.6, 6.0], (p) => (p[1] < c[1] - 0.2 ? 'hutGill' : Math.sin(p[0] * 0.9) + Math.sin(p[2] * 1.1) > 1.2 ? 'hutCapLight' : 'hutCap'), K.G(), (p) => p[1] < c[1] - 1.4, 0, 0.35);
  },
  // Giftsporen: Fläschchen mit giftgrünem Staub
  poisonVial: (c, K) => {
    const g = K.G();
    K.E(c, [2.9, 4.6, 2.9], (p) => (p[1] < c[1] + 0.4 ? 'poisonDust' : 'glass'), g);
    K.chain(add(c, [0, 4, 0], 1), add(c, [0, 5.6, 0], 1), 1.3, 1.3, 'glass', g);
    K.chain(add(c, [0, 5.8, 0], 1), add(c, [0, 7.2, 0], 1), 1.25, 1.15, 'cork', K.G());
  },
  // Leuchtstaub: kleines Häufchen hellblau schimmernder Staub mit Funken
  glowDust: (c, K) => {
    K.E(add(c, [0, -1.6, 0], 1), [4.6, 2.2, 4.2], (p) => (Math.sin(p[0] * 2.3 + p[2] * 1.9) > 0.5 ? 'glowPale' : 'glowBlue'), K.G(), (p) => p[1] < c[1] - 1.8);
    for (const [x, y, z] of [[-2.6, 2.2, 1], [2.4, 3.2, 0.4], [0.2, 4.6, 0.8]]) K.S(add(c, [x, y, z], 1), 0.7, 'glowPale', K.G());
  },
  // Wurzelfaser: Bündel verdrehter brauner Wurzeln, in der Mitte zusammengebunden
  rootFiber: (c, K) => {
    for (let i = 0; i < 5; i++) {
      const o = (i - 2) * 0.9;
      const pts: Vec3[] = [];
      for (let j = 0; j <= 6; j++) {
        const t = j / 6;
        pts.push(add(c, [-5.5 + t * 11, o * 0.6 + Math.sin(t * 6 + i) * 0.7, o * 0.5 + Math.cos(t * 5 + i) * 0.5], 1));
      }
      K.poly(pts, 0.75, 0.35, i % 2 ? 'rootLight' : 'root', K.G());
    }
    K.E(c, [1.0, 2.4, 2.0], 'twine', K.G());
  },
  // Steinpilz: dicker heller Stiel, brauner Hut
  porcini: (c, K) => {
    K.E(add(c, [0, -1.6, 0], 1), [2.8, 3.6, 2.8], (p) => (p[2] < c[2] - 1 ? 'pilzStemShade' : 'pilzStem'), K.G());
    K.E(add(c, [0, 2.4, 0], 1), [5.0, 3.0, 5.0], (p) => (p[1] < c[1] + 1.4 ? 'hutGill' : Math.sin(p[0] * 0.9) + Math.sin(p[2] * 1.1) > 1.3 ? 'hutCapLight' : 'hutCap'), K.G(), (p) => p[1] < c[1] + 0.9);
  },
  // Morchel: hoher wabiger Hut auf kurzem Stiel
  morel: (c, K) => {
    K.chain(add(c, [0, -5, 0], 1), add(c, [0, -1.8, 0], 1), 1.8, 1.6, 'pilzStem', K.G());
    K.E(add(c, [0, 1.8, 0], 1), [3.2, 5.0, 3.2], (p) => {
      const y = p[1] - c[1], a = Math.atan2(p[2] - c[2], p[0] - c[0]);
      return Math.sin(y * 2.2) * Math.sin(a * 5 + y * 0.4) > 0.35 ? 'morelPit' : 'morel';
    }, K.G());
  },
  // Leuchtpilz-Anhänger: Lederband mit einem kleinen leuchtend blauen Glockenpilz
  glowPendant: (c, K) => {
    const pts: Vec3[] = [];
    for (let i = 0; i <= 24; i++) {
      const a = (i / 24) * TAU;
      pts.push(add(c, [Math.sin(a) * 4.4, 5.2 + Math.cos(a) * 5.4, 0], 1));
    }
    K.poly(pts, 0.28, 0.28, 'leatherLight', K.G());
    K.chain(add(c, [0, -0.6, 0], 1), add(c, [0, -3.2, 0], 1), 0.8, 0.7, 'glowPale', K.G());
    K.E(add(c, [0, -0.6, 0], 1), [2.4, 2.6, 2.4], (p) => (p[1] < c[1] - 1.2 ? 'glowPale' : 'glowBlue'), K.G(), (p) => p[1] < c[1] - 1.6);
  },
  // Wurzelstiefel: brauner Stiefel, von Wurzeln umrankt
  rootBoots: (c, K) => {
    const g = K.G();
    K.chain(add(c, [-0.6, 5, 0], 1), add(c, [-0.4, -2, 0], 1), 2.6, 2.4, 'leather', g);
    K.E(add(c, [0.8, -3.2, 0.6], 1), [4.2, 2.0, 2.6], 'leather', g);
    for (let i = 0; i < 3; i++) {
      const pts: Vec3[] = [];
      for (let j = 0; j <= 8; j++) {
        const t = j / 8, a = t * 7 + i * 2.1;
        pts.push(add(c, [-0.5 + Math.cos(a) * 2.8, -3 + t * 8, Math.sin(a) * 2.8], 1));
      }
      K.poly(pts, 0.55, 0.3, i ? 'root' : 'rootLight', K.G());
    }
  },
  // ---- Holzbeute
  // Moosmantel: Umhang aus dichtem Moos, oben ein Lederband mit Holzknebel, unten gezackt
  mossCloak: (c, K) => {
    const g = K.G();
    K.E(add(c, [0, -0.6, 0], 1), [7.4, 7.6, 2.6], (p) => {
      const y = p[1] - c[1], x = p[0] - c[0];
      if (y > 5.4) return 'leather';
      return Math.sin(x * 2.1 + y * 0.7) + Math.sin(y * 2.4 - x * 0.6) > 1 ? 'mossLight' : y < -5 ? 'mossDark' : 'moss';
    }, g, (p) => p[1] < c[1] - 7.4 + Math.abs(Math.sin((p[0] - c[0]) * 1.4)) * 1.6 || p[2] < c[2] - 0.6 || Math.abs(p[0] - c[0]) > 2.6 + (c[1] + 6 - p[1]) * 0.42);
    K.chain(add(c, [-2.6, 6.4, 1.6], 1), add(c, [2.6, 6.4, 1.6], 1), 0.6, 0.6, 'bark', K.G());
    for (const sd of [-1, 1]) K.E(add(c, [sd * 2.4, 2.2, 2.2], 1), [0.6, 2.2, 0.4], 'fern', K.G(), null, 0, sd * 0.4);
  },
  // Trockenzweig: Bündel trockener Zweige, in der Mitte mit Gras gebunden
  twigBundle: (c, K) => {
    for (let i = 0; i < 6; i++) {
      const o = (i - 2.5) * 0.8, a = add(c, [-5.6, -2.4 + o * 0.5, o * 0.5], 1), b2 = add(c, [5.6, 2.4 + o * 0.4 + Math.sin(i) * 0.6, o * 0.4], 1);
      K.chain(a, b2, 0.62, 0.4, i % 2 ? 'barkLight' : 'bark', K.G());
      if (i % 2) K.chain(add(c, [2.4, 1.2 + o * 0.4, o * 0.5], 1), add(c, [4.2, 3.8 + o * 0.3, o * 0.5], 1), 0.32, 0.2, 'barkLight', K.G());
    }
    K.E(c, [1.0, 2.8, 2.4], 'grass', K.G());
  },
  // Eichel: glänzende Nuss mit geschuppter Kappe und Stielchen
  acorn: (c, K) => {
    K.E(add(c, [0, -1.2, 0], 1), [3.6, 4.4, 3.6], (p) => (p[0] - c[0] > 1.2 && p[1] - c[1] > -1 ? 'nutHi' : 'nut'), K.G());
    K.E(add(c, [0, 2.2, 0], 1), [4.1, 2.4, 4.1], (p) => (Math.sin((p[0] - c[0]) * 2.4) * Math.sin((p[1] - c[1]) * 2.6) > 0.25 ? 'nutCapDark' : 'nutCap'), K.G(), (p) => p[1] < c[1] + 1.2);
    K.chain(add(c, [0, 4.4, 0], 1), add(c, [0.6, 6.0, 0], 1), 0.45, 0.35, 'nutCapDark', K.G());
  },
  // Eichelbrot: runder dunkler Laib mit Einschnitten und zwei Eicheln
  acornBread: (c, K) => {
    K.E(add(c, [0, -1, 0], 1), [5.8, 3.6, 5.2], (p) => (Math.abs(Math.sin((p[0] - c[0]) * 0.9)) < 0.18 && p[1] > c[1] + 0.5 ? 'breadLight' : 'bread'), K.G(), (p) => p[1] < c[1] - 2.6);
    for (const sd of [-1, 1]) {
      K.E(add(c, [sd * 1.6, 2.6, 0.8], 1), [1.2, 1.5, 1.2], 'nut', K.G());
      K.E(add(c, [sd * 1.6, 3.6, 0.8], 1), [1.4, 0.8, 1.4], 'nutCap', K.G());
    }
  },
  // Rindenstück: gewölbte, tief gefurchte Rindenplatte, innen helles Holz
  barkPiece: (c, K) => {
    K.E(c, [6.0, 4.6, 2.2], (p) => (p[2] < c[2] - 0.6 ? 'ring' : Math.sin((p[0] - c[0]) * 1.9 + Math.sin((p[1] - c[1]) * 0.7) * 1.4) > 0.45 ? 'barkDeep' : 'bark'), K.G(), null, 0, 0.35);
  },
  // Moospolster: flaches, weiches Moospolster mit zwei Farnwedeln
  mossPad: (c, K) => {
    K.E(add(c, [0, -1, 0], 1), [6.0, 2.8, 5.0], (p) => (Math.sin((p[0] - c[0]) * 2.1) + Math.sin((p[2] - c[2]) * 1.7) > 0.9 ? 'mossLight' : p[1] < c[1] - 2 ? 'mossDark' : 'moss'), K.G());
    for (const sd of [-1, 1]) K.E(add(c, [sd * 1.8, 2.6, -0.6], 1), [0.9, 3.0, 0.5], 'fern', K.G(), null, sd * 0.4, sd * 0.5);
  },
  // Adlerei: großes, gesprenkeltes Ei in einem kleinen Nest aus Zweigen
  eagleEgg: (c, K) => {
    K.E(add(c, [0, 1.6, 0], 1), [3.9, 5.2, 3.9], (p) => (Math.sin((p[0] - c[0]) * 2.7 + p[1] * 1.1) * Math.sin(p[1] * 2.3 - (p[2] - c[2]) * 1.9) > 0.52 ? 'eggSpot' : 'egg'), K.G());
    for (let r = 0; r < 3; r++) for (let i = 0; i < 9; i++) {
      const a = (i / 9) * TAU + r * 0.35, b = a + 0.95, q = 5.0 + r * 0.45, y = -4.0 + r * 1.05;
      K.chain(add(c, [Math.cos(a) * q, y, Math.sin(a) * q], 1), add(c, [Math.cos(b) * q, y + 0.6, Math.sin(b) * q], 1), 0.62, 0.45, (i + r) % 3 ? 'nestTwig' : 'nestTwigLight', K.G());
    }
  },
  // Kaktusfeige: pralle rote Frucht mit Stachelpunkten, daneben eine aufgeschnittene Hälfte
  cactusFig: (c, K) => {
    K.E(add(c, [-1.4, 0.8, -0.4], 1), [3.9, 5.2, 3.7], (p) => (p[1] < c[1] - 2.6 ? 'figGreen' : p[0] < c[0] - 2.4 && p[1] > c[1] + 1 ? 'figHi' : 'fig'), K.G(), null, 0, 0.16);
    for (const [x, y] of [[-3.6, 2.6], [-1.6, 4.0], [-2.6, -0.4], [-0.6, 1.6], [-0.8, -2.0], [0.8, 3.4]]) K.S(add(c, [x, y, 3.2 - Math.abs(x + 1.4) * 0.3], 1), 0.42, 'figSpine', K.G());
    K.E(add(c, [-2.2, 5.9, -0.4], 1), [2.0, 0.6, 1.8], 'figGreen', K.G());
    const h = add(c, [4.0, -2.4, 2.4], 1);
    K.E(h, [3.0, 3.4, 1.3], (p) => {
      const r = Math.hypot((p[0] - h[0]) / 3, (p[1] - h[1]) / 3.4);
      return r > 0.8 || p[2] < h[2] ? 'figGreen' : Math.sin((p[0] - h[0]) * 3.4) * Math.sin((p[1] - h[1]) * 3.2) > 0.6 ? 'figSpine' : 'figHi';
    }, K.G());
  },
  // ---- Irrlichtmoor
  // Krötenschleim: bauchiges Glas, zäher olivgrüner Schleim läuft über den Rand
  toadSlime: (c, K) => {
    K.E(add(c, [0, -1.4, 0], 1), [4.6, 4.6, 4.6], (p) => (Math.sin((p[0] - c[0]) * 1.7 + 1) * Math.sin((p[1] - c[1]) * 1.5) > 0.66 ? 'toadGooHi' : 'toadGoo'), K.G());
    K.E(add(c, [0, 3.0, 0], 1), [3.6, 0.9, 3.6], 'glass', K.G());
    const g = K.G();
    K.E(add(c, [0.2, 3.9, 0], 1), [3.0, 1.4, 3.0], 'toadGooHi', g);
    K.chain(add(c, [2.4, 3.4, 2.2], 1), add(c, [3.0, -0.8, 3.6], 1), 0.95, 0.8, 'toadGooHi', g);
    K.S(add(c, [3.0, -1.4, 3.6], 1), 1.15, 'toadGooHi', g);
    K.S(add(c, [-1.0, 5.4, 1.0], 1), 1.1, 'toadGoo', K.G());
  },
  // Irrlichtfunke: kleine blaue Flamme mit hellem Kern, ringsum ein paar Funken
  wispSpark: (c, K) => {
    const g = K.G();
    K.S(add(c, [0, -1.8, 0], 1), 3.7, 'wisp', g);
    K.poly([add(c, [0, -0.8, 0], 1), add(c, [0.9, 2.4, 0], 1), add(c, [0.2, 4.8, 0], 1), add(c, [1.5, 7.4, 0], 1)], 3.0, 0.3, 'wisp', g);
    K.poly([add(c, [-2.2, -0.6, 0], 1), add(c, [-3.2, 1.8, 0], 1), add(c, [-2.8, 3.8, 0], 1)], 1.4, 0.25, 'wispDeep', g);
    K.S(add(c, [-0.2, -2.2, 2.6], 1), 1.9, 'wispHi', g);
    K.chain(add(c, [-0.1, -1.6, 2.6], 1), add(c, [0.4, 1.8, 2.0], 1), 1.5, 0.35, 'wispHi', g);
    for (const [x, y, r] of [[-5.0, -3.4, 0.6], [4.8, 2.6, 0.7], [-4.4, 5.6, 0.5], [5.0, -4.0, 0.45]]) K.S(add(c, [x, y, 0], 1), r, 'wispHi', K.G());
  },
  // Unkengift: schmale Phiole, orange mit dunklen Schlieren wie der Bauch der Feuerunke
  unkeVial: (c, K) => {
    K.E(add(c, [0, -1, 0], 1), [3.1, 5, 3.1], (p) => (p[1] > c[1] + 1.6 ? 'glass' : Math.sin((p[0] - c[0]) * 1.5 + 0.6) * Math.sin((p[1] - c[1]) * 1.3 + 0.8) > 0.42 ? 'unkeDark' : 'unke'), K.G());
    K.chain(add(c, [0, 3.4, 0], 1), add(c, [0, 5.2, 0], 1), 1.25, 1.25, 'glass', K.G());
    K.chain(add(c, [0, 5.4, 0], 1), add(c, [0, 7, 0], 1), 1.5, 1.2, 'cork', K.G());
    K.E(add(c, [0, 4.0, 0], 1), [1.7, 0.6, 1.7], 'twine', K.G());
  },
  // Altes Laternenglas: gewölbte grünliche Scherbe in einem Rest Messingfassung
  lanternGlass: (c, K) => {
    K.E(c, [4.8, 6.2, 1.5], (p) => (Math.abs((p[0] - c[0]) * 0.8 - (p[1] - c[1]) * 0.5 + 0.6) < 0.7 ? 'oldGlassHi' : 'oldGlass'), K.G(), (p) => {
      const x = p[0] - c[0], y = p[1] - c[1];
      return y > 4.6 - x * 0.9 || y > 3.2 + x * 1.1 || (x > 2.6 && y > -1 - (x - 2.6) * 2) || p[2] < c[2] - 0.4;
    }, 0.2, 0.2);
    const g = K.G();
    K.poly([add(c, [-4.6, -2.4, 0.4], 1), add(c, [-2.8, -5.4, 0.9], 1), add(c, [0.6, -6.4, 1.1], 1), add(c, [3.8, -5.0, 0.9], 1)], 1.05, 0.95, 'lampBrass', g);
    for (const [x, y] of [[-2.8, -5.4], [2.4, -5.8]]) K.S(add(c, [x, y, 1.8], 1), 0.55, 'gold', K.G());
  },
  // Seerosentrank: grünes Fläschchen auf einem Seerosenblatt, als Stopfen eine rosa Blüte
  lilyPotion: (c, K) => {
    K.E(add(c, [0, -5.6, 0], 1), [6, 0.7, 5], (p) => (Math.abs(Math.sin(Math.atan2(p[2] - c[2], p[0] - c[0]) * 3)) < 0.16 ? 'lilyPadHi' : 'lilyPad'), K.G());
    K.E(add(c, [0, -1.8, 0], 1), [3.9, 3.9, 3.9], (p) => (p[1] > c[1] + 0.4 ? 'glass' : Math.hypot(p[0] - c[0] + 1.3, p[1] - c[1] + 1.2) < 1.1 ? 'lily' : 'lilyIn'), K.G());
    K.chain(add(c, [0, 1.6, 0], 1), add(c, [0, 3.2, 0], 1), 1.4, 1.4, 'glass', K.G());
    for (let i = 0; i < 7; i++) {
      const a = (i / 6) * Math.PI;
      K.chain(add(c, [0, 3.4, 0.4], 1), add(c, [Math.cos(a) * 3.6, 4 + Math.sin(a) * 3.3, 0.6], 1), 1.0, 0.35, i % 2 ? 'lilyIn' : 'lily', K.G());
    }
    K.S(add(c, [0, 4, 1.6], 1), 1.0, 'lilyHeart', K.G());
  },
  // ---- Klapperschlucht
  // Räuberzwieback: zwei harte, eckige Scheiben mit Löchern, mit rotem Garn verschnürt
  hardtack: (c, K) => {
    // Bildebene des schräg gezeigten Symbols: u nach rechts, v nach oben, w zum Betrachter
    const s2 = Math.SQRT1_2, at = (u: number, v: number, w: number): Vec3 => [c[0] + (u - w) * s2, c[1] + v, c[2] + (u + w) * s2];
    for (const [ox, oy, w] of [[1.5, 1.7, -2], [-1.3, -1.4, 0.8]]) {
      const g = K.G();
      for (let i = -5; i <= 5; i++) for (let j = -4; j <= 4; j++) {
        const bite = w > 0 && Math.hypot(i - 5, j - 4) < 2.6, corner = Math.abs(i) === 5 && Math.abs(j) === 4;
        if (!bite && !corner) K.S(at(ox + i * 0.95, oy + j * 0.95, w), 0.95, Math.abs(i) === 5 || Math.abs(j) === 4 || (i % 2 === 0 && j % 2 === 0 && Math.abs(i) < 4) ? 'tackD' : 'tack', g);
      }
    }
    const g = K.G();
    K.chain(at(-2.6, 3.2, 2), at(-2.6, -5.8, 2), 0.55, 0.55, 'bandRed', g);
    for (const sd of [-1, 1]) K.chain(at(-2.6, 0, 2.6), at(-2.6 + sd * 2.2, 1.4, 2.6), 0.6, 0.9, 'bandRed', g);
  },
  // Panzerstein: kantige Rückenplatte der Geröllechse, graue Schichten mit einer türkisen Ader
  scaleStone: (c, K) => {
    const m = (p: Vec3): string => { const x = p[0] - c[0], y = p[1] - c[1]; return Math.abs(x * 0.7 + y * 0.9 + Math.sin(x * 1.2) * 0.6 - 0.6) < 0.55 ? 'screeVein' : (y * 1.1 + x * 0.25 + 20) % 2.3 < 0.8 ? 'screeHi' : 'scree'; };
    const g = K.G();
    K.E(add(c, [0, -1.8, 0], 1), [6.2, 3.4, 3.6], m, g, (p) => p[1] < c[1] - 4.2);
    K.chain(add(c, [-1.8, -0.6, 0], 1), add(c, [-0.4, 6.0, 0], 1), 3.4, 0.7, m, g);
    K.chain(add(c, [3.0, -1.4, 0.4], 1), add(c, [4.4, 2.8, 0], 1), 2.3, 0.5, m, g);
  },
  // Klapperknochen: zwei gekreuzte Knochen, mit einem Rest rotem Tuch zusammengebunden
  rattleBone: (c, K) => {
    for (const sd of [-1, 1]) {
      const a = add(c, [-5 * sd, -4.6, sd], 1), b = add(c, [5 * sd, 4.8, sd], 1), d = norm(sub(b, a)), s: Vec3 = [d[1], -d[0], 0], g = K.G();
      K.chain(a, b, 1.05, 1.05, 'boneW', g);
      for (const [e, w] of [[a, -0.6], [b, 0.6]] as const) for (const q of [-1, 1]) K.S(add(add(e, s, q * 1.15), d, w), 1.55, 'boneW', g);
    }
    const g = K.G();
    K.S(add(c, [0, 0, 1.8], 1), 2.0, 'bandRed', g);
    K.chain(add(c, [0.6, -0.6, 2.4], 1), add(c, [2.2, -5.4, 2.4], 1), 1.1, 0.6, 'bandRed', g);
    K.chain(add(c, [-0.6, -0.6, 2.4], 1), add(c, [-1.4, -4.4, 2.4], 1), 1.0, 0.5, 'bandRedD', g);
  },
  // Glutzacke: lange, gebogene Rückenzacke des Warans, unten Basalt, zur Spitze hin glühend
  emberSpike: (c, K) => {
    const m = (p: Vec3): string => { const y = p[1] - c[1]; return y > 4 ? 'glutHi' : y > 0.4 + Math.sin(p[0] * 2.4) * 0.8 ? 'glut' : Math.abs(p[0] - c[0] + 0.6 + Math.sin(y * 1.4) * 0.6) < 0.38 ? 'glut' : y < -5.4 ? 'hideRed' : 'basalt'; };
    const g = K.G();
    K.poly([add(c, [-2.4, -6.4, -2.4], 1), add(c, [-2.2, -2.6, -2.2], 1), add(c, [-0.8, 1.8, -0.8], 1), add(c, [1.8, 5.4, 1.8], 1), add(c, [4.4, 7.4, 4.4], 1)], 3.2, 0.3, m, g);
    K.chain(add(c, [1.4, -6, 1.4], 1), add(c, [3.2, -1.4, 3.2], 1), 2.0, 0.3, m, g);
  },
  // Honigtau: Fläschchen aus dünnem Glas voll türkis schimmerndem Tau, mit Wachspfropfen
  honeydew: (c, K) => {
    K.E(add(c, [0, -0.8, 0], 1), [3.4, 4.8, 3.4], (p) => (p[1] > c[1] + 1.6 ? 'dewGlass' : Math.hypot(p[0] - c[0] + 1.2, p[1] - c[1] + 0.4) < 1.1 ? 'dewHi' : 'dew'), K.G());
    K.chain(add(c, [0, 3.4, 0], 1), add(c, [0, 5.0, 0], 1), 1.4, 1.3, 'dewGlass', K.G());
    K.chain(add(c, [0, 5.4, 0], 1), add(c, [0, 6.8, 0], 1), 1.6, 1.2, 'waxCell', K.G());
    K.S(add(c, [4.6, -4.2, 2.2], 1), 1.0, 'dew', K.G());
  },
  // Königinnengelee: bauchiges Glas mit rosig schimmerndem Gelee, Goldring am Hals und Krone als Deckel
  queenJelly: (c, K) => {
    K.E(add(c, [0, -2.2, 0], 1), [5.2, 4.6, 5.0], (p) => (Math.hypot(p[0] - c[0] + 2.0, p[1] - c[1] + 0.8) < 1.3 ? 'jellyHi' : p[1] > c[1] + 0.8 ? 'dewGlass' : p[1] < c[1] - 4.6 ? 'jellyDeep' : 'jelly'), K.G());
    K.E(add(c, [0, 2.4, 0], 1), [3.7, 1.0, 3.7], 'gold', K.G());
    const g = K.G();
    K.E(add(c, [0, 3.6, 0], 1), [3.3, 1.2, 3.3], 'gold', g);
    for (const [x, y] of [[-3.0, 6.4], [0, 7.6], [3.0, 6.4]]) {
      K.chain(add(c, [x * 0.8, 3.8, 1.4], 1), add(c, [x, y, 1.2], 1), 1.0, 0.45, 'gold', g);
      K.S(add(c, [x, y + 0.3, 1.2], 1), 0.75, 'jelly', K.G());
    }
  },
  // Sturmfeder: große blaue Schwungfeder mit hellem Kiel, an einer goldenen Kapsel mit Lederschnur
  stormFeather: (c, K) => {
    const a = add(c, [-4.4, -5.2, 0], 1), b2 = add(c, [4.6, 6.6, 0], 1), d = norm(sub(b2, a)), s: Vec3 = [d[1], -d[0], 0];
    const at = (t: number, x: number): Vec3 => add(add(a, d, t * 14.8 + Math.abs(x) * 0.35), s, x + Math.sin(t * Math.PI) * 0.9);
    const g = K.G();
    for (let i = 3; i <= 24; i++) {
      const t = i / 24, w = Math.sin(Math.min(1, t * 0.86 + 0.13) * Math.PI) * 3.1;
      // zwei Kerben in der Fahne
      for (const sd of [-1, 1]) if (!(sd > 0 && (i === 10 || i === 17)) && !(sd < 0 && i === 14)) K.chain(at(t, 0), at(t, sd * w), 0.62, 0.42, t > 0.74 ? 'stormVaneHi' : (i + (sd > 0 ? 1 : 0)) % 5 === 0 ? 'stormVaneHi' : 'stormVane', g);
    }
    K.chain(at(0, 0), at(0.96, 0), 0.5, 0.25, 'stormQuill', K.G());
    K.chain(at(-0.05, 0), at(0.12, 0), 1.15, 1.0, 'gold', K.G());
    K.poly([at(-0.05, 0), add(c, [-6.6, -4.0, 0], 1), add(c, [-7.2, -0.6, 0], 1), add(c, [-5.6, 2.0, 0], 1)], 0.42, 0.42, 'leatherLight', K.G());
  },
  // Waldhonig: kleiner Tontopf, Honig läuft über den Rand
  honeyJar: (c, K) => {
    K.E(add(c, [0, -1.2, 0], 1), [4.2, 4.4, 4.2], (p) => (p[1] > c[1] + 1.4 && Math.sin((p[0] - c[0]) * 1.4) > -0.2 ? 'honey' : p[0] < c[0] - 1.8 ? 'clayDark' : 'clay'), K.G());
    K.E(add(c, [0, 3.0, 0], 1), [3.2, 0.9, 3.2], 'clayDark', K.G());
    K.E(add(c, [0, 3.6, 0], 1), [2.6, 0.7, 2.6], 'honeyHi', K.G());
    K.chain(add(c, [1.6, 3.2, 2.4], 1), add(c, [2.0, 0.6, 3.6], 1), 0.6, 0.45, 'honey', K.G());
  },
  // Knorrholz: kurzes knorriges Aststück mit Astloch und Jahresringen an der Schnittfläche
  knorrWood: (c, K) => {
    const a = add(c, [-5, -1.6, 0], 1), b2 = add(c, [4.4, 1.6, 0], 1);
    K.chain(a, b2, 3.2, 2.8, (p) => (Math.sin((p[0] - c[0]) * 0.8 + (p[1] - c[1]) * 2.4) > 0.5 ? 'barkDeep' : 'bark'), K.G());
    K.E(add(b2, [0.2, 0.06, 0], 1), [0.7, 2.7, 2.7], (p) => (Math.hypot(p[1] - b2[1], p[2] - b2[2]) % 1.2 < 0.45 ? 'ringDark' : 'ring'), K.G(), null, 0, 0.32);
    K.S(add(c, [-1, 2.4, 1.6], 1), 1.4, 'bark', K.G());
    K.S(add(c, [-1, 2.8, 2.4], 1), 0.7, 'barkDeep', K.G());
  },
  // ---- Kanal-Beute
  // Rattenschwanz: langer, nackter, rosa Schwanz in einer S-Kurve, am Ansatz ein Fellbüschel
  ratTail: (c, K) => {
    K.poly([add(c, [-6, -1, 0], 1), add(c, [-3, 1.6, 0.6], 1), add(c, [0, -0.6, 1.2], 1), add(c, [3, -2.4, 0.6], 1), add(c, [5.6, -0.4, 0], 1), add(c, [7, 2, -0.4], 1)], 1.1, 0.3, (p) => (Math.sin((p[0] - c[0]) * 3) > 0.7 ? 'pestBare' : 'tailPink'), K.G());
    K.E(add(c, [-6.6, -1.2, 0], 1), [1.8, 1.6, 1.6], 'ragDark', K.G());
  },
  // Käserinde: Käsekeil mit Löchern, dicke Rinde hinten, eine Ecke angenagt
  cheeseRind: (c, K) => {
    const g = K.G();
    K.E(c, [6, 3.2, 4], (p) => {
      if (p[2] < c[2] - 2.6) return 'cheeseRind';
      return Math.sin((p[0] - c[0]) * 1.7) * Math.cos((p[1] - c[1]) * 2.1) > 0.75 ? 'cheeseHole' : 'cheese';
    }, g, (p) => p[1] - c[1] > 2.2 - (p[0] - c[0]) * 0.45 || Math.hypot(p[0] - c[0] - 4.6, p[1] - c[1] - 1, p[2] - c[2] - 2.6) < 1.8);
  },
  // Pestfell: zottiges grünlich-graues Fellstück mit kahlen Stellen
  pestFur: (c, K) => {
    K.E(c, [6.2, 1.6, 4.6], (p) => (Math.hypot(p[0] - c[0] - 2, p[2] - c[2] - 1) < 1.2 ? 'pestBare' : Math.sin((p[0] - c[0]) * 2.4 + (p[2] - c[2]) * 1.3) > 0.4 ? 'pestFurLight' : 'pestFur'), K.G());
    for (const [dx, dz] of [[-4.4, 2], [-2, 3.4], [3.6, 3.2], [5, 0.4]]) K.chain(add(c, [dx * 0.8, 0.4, dz * 0.7], 1), add(c, [dx, -0.6, dz], 1), 0.9, 0.35, 'pestFur', K.G());
  },
  // Fledermausflügel: ledrige Flughaut zwischen drei Fingerknochen
  batWing: (c, K) => {
    const root = add(c, [-5, 0, 0], 1);
    const tips: Vec3[] = [add(c, [5.4, 4.2, 0], 1), add(c, [6.4, 0.2, 0.4], 1), add(c, [4, -3.8, 0.8], 1)];
    for (const tip of tips) K.chain(root, tip, 0.55, 0.3, 'batEarRidge', K.G());
    const g = K.G();
    K.E(add(c, [0.6, 0.2, 0.2], 1), [5.6, 4.0, 0.4], (p) => (Math.sin((p[1] - c[1]) * 1.2 - (p[0] - c[0]) * 0.3) > 0.6 ? 'batEarIn' : 'batEar'), g, (p) => p[0] > c[0] + 2 && Math.abs(p[1] - c[1] - 0.2) < (p[0] - c[0] - 2) * 0.35);
  },
  // Fledermauszahn: kleiner, gekrümmter, nadelspitzer Eckzahn mit Wurzel
  batFang: (c, K) => {
    K.poly([add(c, [0, 4, 0], 1), add(c, [0.3, 1.2, 0.2], 1), add(c, [-0.4, -2, 0.4], 1), add(c, [-1.6, -4.6, 0.6], 1)], 1.6, 0.25, (p) => (p[1] > c[1] + 2.6 ? 'toothRoot' : 'toothIvory'), K.G());
  },
  // Blutzahn: längerer Fangzahn, an der Spitze rot
  bloodFang: (c, K) => {
    K.poly([add(c, [0.2, 5.4, 0], 1), add(c, [0.4, 2, 0.2], 1), add(c, [-0.3, -1.6, 0.4], 1), add(c, [-1.8, -5.4, 0.6], 1)], 1.9, 0.3, (p) => (p[1] > c[1] + 3.8 ? 'toothRoot' : p[1] < c[1] - 2.2 ? 'bloodTip' : 'toothIvory'), K.G());
  },
  // Schlammklumpen: dunkler, glänzender Klumpen mit kleineren Klecksen
  mudLump: (c, K) => {
    K.E(c, [5, 3.8, 4.6], (p) => (Math.sin((p[0] - c[0]) * 1.8 + (p[2] - c[2]) * 1.4) > 0.6 ? 'mudLight' : 'mud'), K.G());
    K.S(add(c, [3.6, 2.4, 1.2], 1), 1.8, 'mud', K.G());
    K.S(add(c, [-3.4, -2.4, 2.4], 1), 1.4, 'mudLight', K.G());
  },
  // Grünspanplatte: gewölbte Kupferplatte, grün angelaufen, mit Nietenrand
  verdigrisPlate: (c, K) => {
    K.E(c, [6, 2.2, 5], (p) => {
      const r = Math.hypot((p[0] - c[0]) / 6, (p[2] - c[2]) / 5);
      return r > 0.82 ? 'copper' : Math.sin((p[0] - c[0]) * 1.3 + (p[2] - c[2]) * 0.9) > 0.3 ? 'verdigrisLight' : 'verdigris';
    }, K.G(), (p) => p[1] < c[1]);
    for (let i = 0; i < 7; i++) {
      const a = (i / 7) * Math.PI * 2;
      K.S(add(c, [Math.cos(a) * 5.1, 0.7, Math.sin(a) * 4.2], 1), 0.55, 'pipeRust', K.G());
    }
  },
  // Kupferdraht: gewickelte Rolle mit losem Ende
  copperWire: (c, K) => {
    for (let i = 0; i < 5; i++) K.E(add(c, [(i - 2) * 1.05, 0, 0], 1), [0.6, 4, 4], (p) => (p[1] > c[1] + 1 ? 'copperLight' : 'copper'), K.G(), (p) => Math.hypot(p[1] - c[1], p[2] - c[2]) < 2.6);
    K.poly([add(c, [2.6, 0, 3.6], 1), add(c, [4.4, -1.6, 4.4], 1), add(c, [6.2, -0.8, 3], 1), add(c, [7.4, -2.6, 2.2], 1)], 0.45, 0.4, 'copper', K.G());
  },
  // Königsknoten: drei ineinander verschlungene Schwanzschlingen
  ratKnot: (c, K) => {
    for (let k = 0; k < 3; k++) {
      const pts: Vec3[] = [];
      for (let i = 0; i <= 12; i++) {
        const a = (i / 12) * Math.PI * 2;
        const o = (k / 3) * Math.PI * 2;
        pts.push(add(c, [Math.cos(o) * 1.8 + Math.cos(a) * 3, Math.sin(a * 2) * 0.8 + (k - 1) * 0.6, Math.sin(o) * 1.8 + Math.sin(a) * 3], 1));
      }
      K.poly(pts, 1.0, 1.0, k === 1 ? 'pestBare' : 'tailPink', K.G());
    }
    K.S(c, 1.8, 'ragDark', K.G());
  },
  // Schwingenhaut: großes, dunkelviolettes Hautstück mit gezacktem Rand
  nightWing: (c, K) => {
    K.E(c, [7, 0.8, 5.4], (p) => (Math.sin((p[0] - c[0]) * 0.9 + (p[2] - c[2]) * 1.6) > 0.55 ? 'nightSkinLight' : 'nightSkin'), K.G(), (p) => {
      // Zacken am vorderen Rand
      const z = p[2] - c[2];
      return z > 3.2 + Math.abs(Math.sin((p[0] - c[0]) * 0.9)) * 2;
    });
    for (const dx of [-4, 0, 4]) K.chain(add(c, [dx * 0.3, 0.6, -4], 1), add(c, [dx, 0.6, 3.6], 1), 0.45, 0.3, 'batEarRidge', K.G());
  },
  // Rattenzahnkette: Lederband, unten fünf orange Nagezähne, dazwischen Knochenperlen
  ratToothChain: (c, K) => {
    const pts: Vec3[] = [];
    for (let i = 0; i <= 24; i++) {
      const a = (i / 24) * TAU;
      pts.push(add(c, [Math.sin(a) * 4.2, 3.6 + Math.cos(a) * 4.4, Math.cos(a) * 0.6], 1));
    }
    K.poly(pts, 0.3, 0.3, 'leatherDark', K.G());
    for (let i = 0; i < 5; i++) {
      const a = Math.PI + (i - 2) * 0.46, x = Math.sin(a) * 4.2, y = 3.6 + Math.cos(a) * 4.4;
      const out = [Math.sin(a), Math.cos(a)];
      const len = i === 2 ? 5.0 : 4.0;
      K.poly([add(c, [x, y, 0.4], 1), add(c, [x + out[0] * len * 0.55, y + out[1] * len * 0.55, 0.5], 1), add(c, [x + out[0] * len + 0.5, y + out[1] * len, 0.5], 1)], 1.3, 0.35, (p) => (Math.hypot(p[0] - c[0] - x, p[1] - c[1] - y) > len * 0.55 ? 'toothEnamel' : 'toothIvory'), K.G());
      if (i < 4) K.S(add(c, [Math.sin(a + 0.23) * 4.2, 3.6 + Math.cos(a + 0.23) * 4.4, 0.5], 1), 0.6, 'toothRoot', K.G());
    }
  },
  // Läuferschuhe: leichte, flache Schuhe aus grauem Rattenfell, Sohle aus dünnem Leder,
  // geschnürt mit einem rosa Schwanzriemen, der hinten als Schlaufe absteht
  runnerShoes: (c, K) => {
    for (const [dx, dz] of [[-2.6, -1.6], [2.4, 1.4]] as const) {
      const g = K.G();
      K.E(add(c, [dx, -1.8, dz], 1), [2.4, 1.0, 5.0], 'leatherDark', g);
      K.E(add(c, [dx, -0.4, dz - 0.4], 1), [2.2, 1.9, 4.4], (p) => (Math.sin((p[2] - c[2]) * 2.6 + (p[0] - c[0])) > 0.5 ? 'rag' : 'ratFur'), g, (p) => p[1] > c[1] + 0.6 && p[2] > c[2] + dz - 1);
      K.E(add(c, [dx, 1.2, dz - 2.6], 1), [2.0, 1.8, 1.4], 'ratFur', g);
      for (const t of [-0.4, 1.0]) K.chain(add(c, [dx - 2.1, 0.6, dz + t], 1), add(c, [dx + 2.1, 0.6, dz + t], 1), 0.32, 0.32, 'tailPink', K.G());
      K.poly([add(c, [dx, 2.6, dz - 3.4], 1), add(c, [dx + 0.4, 3.8, dz - 4.6], 1), add(c, [dx - 0.2, 2.4, dz - 5.0], 1)], 0.35, 0.3, 'tailPink', K.G());
    }
  },
  // Nachtumhang: Umhang aus dunkelvioletter Schwingenhaut, oben ein Kragen aus schwarzem Fell,
  // durch die Haut laufen Fingerknochen wie Rippen, der Saum ist zwischen ihnen gezackt
  nightCloak: (c, K) => {
    const g = K.G();
    const ribs = [-4.2, -1.4, 1.4, 4.2];
    K.E(add(c, [0, -0.8, 0], 1), [7.6, 7.8, 2.4], (p) => {
      const y = p[1] - c[1];
      return y < -4 && Math.sin((p[0] - c[0]) * 1.1) > 0.2 ? 'nightSkinLight' : 'nightSkin';
    }, g, (p) => {
      const x = p[0] - c[0], y = p[1] - c[1];
      // Zacken: zwischen den Rippen schneidet der Saum bogenförmig ein
      const nearest = Math.min(...ribs.map((r) => Math.abs(x - r)));
      return y < -8.4 + (1.4 - nearest) * 1.2 || p[2] < c[2] - 0.4 || Math.abs(x) > 2.8 + (c[1] + 6 - p[1]) * 0.44;
    });
    for (const r of ribs) K.chain(add(c, [r * 0.42, 5.4, 1.9], 1), add(c, [r * 1.12, -7.2, 1.8], 1), 0.42, 0.26, 'batEarRidge', K.G());
    K.E(add(c, [0, 6.0, 0.8], 1), [3.6, 1.6, 2.2], (p) => (Math.sin((p[0] - c[0]) * 3.2) > 0.3 ? 'ragDark' : 'batEarRidge'), K.G());
    K.S(add(c, [0, 5.6, 2.6], 1), 0.7, 'bloodTip', K.G());
  },
  // Schlammstiefel: hohe, schwere Lederstiefel, bis über den Knöchel mit trockenem Schlamm
  // überzogen, oben eine Schnalle aus Grünspan-Kupfer
  mudBoots: (c, K) => {
    const g = K.G();
    const crust = (p: Vec3): string => {
      const y = p[1] - c[1] + Math.sin((p[0] - c[0]) * 2.1 + (p[2] - c[2]) * 1.7) * 0.7;
      return y < -0.6 ? (Math.sin((p[0] - c[0]) * 3.3 + (p[1] - c[1]) * 2.4) > 0.55 ? 'mudLight' : 'mud') : 'leather';
    };
    K.chain(add(c, [-0.8, 5.6, 0], 1), add(c, [-0.6, -2.2, 0], 1), 2.9, 2.6, crust, g);
    K.E(add(c, [0.9, -3.3, 0.6], 1), [4.6, 2.2, 2.9], crust, g);
    K.E(add(c, [-0.8, 5.4, 0], 1), [3.3, 0.9, 3.3], 'leatherDark', K.G());
    K.chain(add(c, [-3.6, 3.0, 0.6], 1), add(c, [2.1, 3.0, 0.6], 1), 0.6, 0.6, 'leatherDark', K.G());
    K.E(add(c, [1.6, 3.0, 2.4], 1), [1.0, 1.1, 0.4], (p) => (Math.abs(p[0] - c[0] - 1.6) > 0.5 ? 'copper' : 'verdigrisLight'), K.G());
    for (const [x, z, r] of [[-3, 2.4, 0.9], [3.6, -1.4, 0.8], [-1.2, -4.6, 0.7]]) K.S(add(c, [x, -4.8 + r * 0.3, z], 1), r, 'mud', K.G());
  },
  // Herzholz: rötlicher Holzkern, in dem eine Glut glimmt
  ...(Object.fromEntries(CORE_GEMS.map((n) => [`core${n}`, (c: Vec3, K: Kit) => core(c, K, n, BOSS_GEMS.has(n))])) as Record<`core${CoreGem}`, (c: Vec3, K: Kit) => void>),
  heartwood: (c, K) => {
    K.E(c, [4.2, 5.0, 3.8], (p) => {
      const d = Math.hypot(p[0] - c[0] - 0.6, p[1] - c[1] - 0.4, p[2] - c[2] - 3);
      return d < 1.6 ? 'emberHi' : d < 2.8 ? 'ember' : Math.sin((p[1] - c[1]) * 2.2) > 0.5 ? 'ringDark' : 'ring';
    }, K.G());
  },
  // Brustpanzer aus Käferschalen
  armorMoss: (c, K) => breastplate(c, K, 'chitinDark', 'chitin', 'oldSeam', 'oldSeam', 'moss'),
  armorStone: (c, K) => breastplate(c, K, 'plateStone', 'plateStoneSpeck', 'plateStoneSeam', 'plateMoss'),
  armorRoyal: (c, K) => breastplate(c, K, 'royal', 'royal', 'royalSeam', 'royalGold'),
  bristleGreen: (c, K) => bristles(c, K, 'bristleGreenBase', 'bristlePale'),
  bristleViolet: (c, K) => bristles(c, K, 'bristleVioletBase', 'bristleVioletTip'),
  bristleRust: (c, K) => bristles(c, K, 'bristleRustBase', 'bristleRustTip'),
  // Seidenfaden: ein gewickelter Knäuel, ein loses Fadenende ringelt sich heraus
  silkSkein: (c, K) => {
    K.E(c, [4.6, 4.0, 4.2], (p) => (Math.sin((p[1] - c[1]) * 2.2 + (p[0] - c[0]) * 1.1) > 0.55 ? 'silkLine' : 'silk'), K.G());
    K.poly([add(c, [3.8, -1.5, 1.8], 1), add(c, [6, -3, 2.4], 1), add(c, [7.4, -2.2, 1], 1), add(c, [8.6, -3.6, 0.4], 1)], 0.42, 0.32, 'silk', K.G());
  },
  // Kokonhülle: leere, liegende Hülle, an einem Ende aufgerissen (dunkles Inneres sichtbar)
  cocoonShell: (c, K) => {
    // liegt längs zum Betrachter, das offene Ende zeigt nach vorn
    const g = K.G();
    K.E(c, [4.4, 4.6, 8.4], (p) => (Math.sin((p[2] - c[2]) * 1.3 + (p[1] - c[1]) * 0.9) > 0.8 ? 'silkLine' : 'silk'), g, (p) => p[2] > c[2] + 4.6);
    K.E(add(c, [0, 0, 4.6], 1), [3.6, 3.8, 0.5], 'shellInside', g);
    for (const [x, y] of [[2.8, 1.8], [-2.6, 1.4], [0.4, -3.4], [-1.4, 3.2]]) K.chain(add(c, [x, y, 4.4], 1), add(c, [x * 1.15, y * 1.15, 6.2], 1), 0.5, 0.2, 'silk', K.G());
  },
  // Distelblüte: bauchiger Kelch aus geschuppten Hüllblättern mit kleinen Dornen, darauf ein dichter
  // Büschel feiner Blütenfäden (innen tief lila, an den Spitzen heller); Stiel mit gezacktem Blatt
  thistle: (c, K) => {
    const stem = K.G();
    K.poly([add(c, [0.6, -9, 0], 1), add(c, [0.2, -6, 0.2], 1), add(c, [0, -2.6, 0], 1)], 0.75, 0.85, 'thistleLeaf', stem);
    // Blatt: schmal, mit drei Zacken auf jeder Seite
    const leafBase = add(c, [0.3, -6.4, 0.2], 1);
    const leafTip = add(c, [5.4, -4.2, 1.4], 1);
    K.chain(leafBase, leafTip, 1.0, 0.25, 'thistleLeaf', K.G());
    for (let i = 1; i <= 3; i++) {
      const p = add(leafBase, sub(leafTip, leafBase), i / 4.2);
      for (const sd of [-1, 1]) K.chain(p, add(p, [0.4, sd * 1.4, 0.3], 1), 0.45, 0.15, 'thistleLeaf', K.G());
    }
    // Kelch: Schuppenmuster in zwei Grüntönen
    const kc = add(c, [0, -1.2, 0], 1);
    const scales = (p: Vec3): string => {
      const a = Math.atan2(p[2] - kc[2], p[0] - kc[0]), h = p[1] - kc[1];
      // drei Reihen Schuppen, versetzt
      const row = Math.floor((h + 3.2) / 1.6);
      return Math.sin(a * 5 + row * 1.6) > 0.2 ? 'thistleBractLight' : 'thistleBract';
    };
    K.E(kc, [3.5, 3.1, 3.5], scales, K.G());
    // kleine Dornen rundherum, nach außen und leicht nach oben
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2 + (i % 2) * 0.35, h = i % 2 ? -0.6 : 0.8;
      const b = add(kc, [Math.cos(a) * 3.2, h, Math.sin(a) * 3.2], 1);
      K.chain(b, add(b, norm([Math.cos(a), 0.55, Math.sin(a)]), 1.6), 0.38, 0.1, 'thistleSpine', K.G());
    }
    // Blütenbüschel: viele feine Fäden in einem Fächer, Mitte dichter und höher
    const top = add(kc, [0, 2.4, 0], 1);
    K.E(add(top, [0, 0.6, 0], 1), [2.9, 1.5, 2.9], 'thistle', K.G());
    for (let i = 0; i < 15; i++) {
      const a = i * 2.39996, r = Math.sqrt((i + 0.5) / 15);
      const d = norm([Math.cos(a) * r * 1.05, 1, Math.sin(a) * r * 1.05]);
      const len = 6.6 - r * 1.8;
      const base = add(top, [Math.cos(a) * r * 1.8, 0.4, Math.sin(a) * r * 1.8], 1);
      const g = K.G();
      K.chain(base, add(base, d, len * 0.6), 0.75, 0.6, 'thistle', g);
      K.chain(add(base, d, len * 0.6), add(base, d, len), 0.6, 0.38, 'thistleTip', g);
    }
  },
  // Harzklumpen: bernsteinfarben, glänzend, unregelmäßig
  resin: (c, K) => {
    // innen leuchtet er heller durch, wie Bernstein
    const g = K.G();
    const glow = (p: Vec3): string => (Math.hypot(p[0] - c[0] - 0.8, p[1] - c[1] - 0.6, p[2] - c[2] - 3) < 2.2 ? 'resinLight' : 'resin');
    K.E(c, [3.6, 2.8, 3.3], glow, g);
    K.S(add(c, [2.2, 1.6, 0.4], 1), 1.9, glow, g);
    K.S(add(c, [-2, -1, 1.2], 1), 1.6, glow, g);
    K.chain(add(c, [-1, -2.6, 0], 1), add(c, [-1.4, -4.6, 0.4], 1), 0.9, 0.4, 'resin', g);
  },
  // Falterstaub: kleines Glasfläschchen mit Korken, unten goldener Staub
  dustVial: (c, K) => {
    const g = K.G();
    K.E(c, [2.9, 4.6, 2.9], (p) => (p[1] < c[1] - 0.6 ? 'vialDust' : 'glass'), g);
    K.chain(add(c, [0, 4, 0], 1), add(c, [0, 5.6, 0], 1), 1.3, 1.3, 'glass', g);
    K.chain(add(c, [0, 5.8, 0], 1), add(c, [0, 7.2, 0], 1), 1.25, 1.15, 'cork', K.G());
  },
  // Kräutertränke: bauchige Flasche, unten der farbige Trank, oben Hals und Korken
  potionRed: (c, K) => potion(c, K, 'potRed'),
  potionOrange: (c, K) => potion(c, K, 'potOrange'),
  potionYellow: (c, K) => potion(c, K, 'potYellow'),
  potionBlue: (c, K) => potion(c, K, 'potBlue'),
  // Flügelschuppe: ein einzelnes, schräg liegendes Stück Falterflügel mit Augenfleck
  wingScale: (c, K) => {
    const yaw = 0.3, roll = 0.9;
    K.E(c, [6.4, 0.5, 4.2], (p) => {
      // in die Lage der Schuppe zurückrechnen, damit Rand und Fleck mitgedreht sind
      const l = rotZ(rotY(sub(p, c), -yaw), -roll);
      const dx = l[0] / 6.4, dz = l[2] / 4.2;
      const r = Math.hypot(dx, dz * 0.9);
      if (r > 0.88) return 'scaleEdge';
      if (Math.hypot(dx - 0.15, dz) < 0.14) return 'scaleEdge';
      return Math.hypot(dx - 0.15, dz) < 0.42 ? 'scaleSpot' : 'scaleWing';
    }, K.G(), null, yaw, roll);
  },
  // Apfel: rot glänzend, mit Stiel und Blatt
  apple: (c, K) => {
    K.S(c, 5, 'appleRed', K.G());
    K.chain(add(c, [0, 1, 0], 4), add(c, [0.4, 1, 0], 7), 0.6, 0.5, 'woodD', K.G());
    K.E(add(c, [2.6, 6, 0], 1), [2.4, 1.0, 1.2], 'leaf', K.G());
  },
  // Glibberschleim: ein weicher Klecks mit eingedrehter Spitze wie beim Glibber, zwei Bläschen
  // und zwei abgetropfte Tröpfchen daneben
  slime: (c, K) => {
    const g = K.G();
    // unten durchscheinend heller, wie beim Glibber
    K.E(add(c, [0, -0.6, 0], 1), [4.9, 3.1, 4.4], (p) => (p[1] < c[1] - 2.7 ? 'slimeGlow' : 'slime'), g);
    K.S(add(c, [-0.3, 2.1, 0.1], 1), 1.9, 'slime', g);
    K.poly([add(c, [-0.4, 3.4, 0.1], 1), add(c, [0.3, 4.4, 0.1], 1), add(c, [1.3, 4.6, 0], 1), add(c, [1.8, 4.0, 0], 1)], 1.05, 0.5, 'slime', g);
    K.S(add(c, [1.8, -0.6, 3.7], 1), 0.75, 'slimeBubble', K.G());
    K.S(add(c, [-1.6, 0.9, 3.3], 1), 0.45, 'slimeBubble', K.G());
    K.E(add(c, [5.4, -3.1, 3.4], 1), [1.15, 0.7, 1.05], 'slime', K.G());
    K.E(add(c, [-5.4, -3.3, 1.2], 1), [0.8, 0.5, 0.75], 'slime', K.G());
  },
  // Gambila: Messingmünze mit dunklem Rand und geprägtem Zeichen – ein G mit zwei Strichen in der Mitte
  coin: (c, K) => {
    const g = K.G();
    K.E(c, [5.6, 5.6, 0.9], 'coinRim', g);
    K.E(add(c, [0, 0, 1], 0.25), [4.7, 4.7, 0.9], 'coin', g);
    const rg = K.G();
    const z = c[2] + 1.0;
    const at = (x: number, y: number): Vec3 => [c[0] + x, c[1] + y, z];
    // Bogen des G: oben rechts offen, unten rechts endet er
    const arc: Vec3[] = [];
    for (let a = 48; a <= 330; a += 18) arc.push(at(Math.cos((a * Math.PI) / 180) * 2.9, Math.sin((a * Math.PI) / 180) * 2.9));
    K.poly(arc, 0.6, 0.6, 'coinRelief', rg);
    // die beiden Striche durch die Mitte
    for (const y of [0.75, -0.75]) K.chain(at(-0.6, y), at(3.1, y), 0.5, 0.5, 'coinRelief', rg);
  },
};

/**
 * Gerüst für ein Gegenstands-Symbol: Waffen und Schilde wie an der Figur, Kopfschmuck ohne Kopf,
 * dazu ein paar eigene kleine Formen. Gerendert wird es wie eine Figur, also im selben Pixelstil.
 */
export function buildIcon(icon: ItemIcon): Figure {
  const prims: Prim[] = [];
  const K0 = kit(prims);
  const mats = materials(defaultLook('m'));
  const fig: Figure = { prims, eyes: [], mats, anchor: 0, weaponG: new Set(), fx: {} };
  const c: Vec3 = [0, 40, 0];
  if ('weapon' in icon) {
    const W = WEAPONS[icon.weapon];
    if (W) {
      const cd = n3(0.68, 0.72, 0.1);
      W.build(add(c, cd, -W.len * 0.45), cd, { ...K0, g: K0.G() });
    } else if (icon.weapon === 'bow') {
      const pts: Vec3[] = [];
      for (let i = -6; i <= 6; i++) {
        const t = i / 6;
        pts.push([c[0] + t * 8, c[1] + t * 8, -3 * t * t]);
      }
      const g = K0.G();
      K0.poly(pts, 0.8, 0.8, 'wood', g);
      K0.chain(pts[0], pts[12], 0.5, 0.5, 'string', g);
      K0.chain(add(c, n3(1, 1, 0), -1.4), add(c, n3(1, 1, 0), 1.4), 1.4, 1.4, 'leather', g);
    }
  } else if ('shield' in icon) {
    // fast von vorn, leicht gedreht, damit Rand und Wölbung zu sehen sind
    SHIELDS[icon.shield]?.(c, -Math.PI / 2 + 0.35, { ...K0, g: K0.G() });
  } else if ('shape' in icon) {
    SHAPES[icon.shape](c, K0);
  } else {
    // Kopfschmuck allein, ohne Kopf: um die Kopfmitte zentriert
    const HS = PR.HS;
    const Hd = (x: number, y: number, z: number): Vec3 => [x * HS, 40 + (y - 70) * HS, z * HS];
    const local = (p: Vec3): Vec3 => [p[0] / HS, 70 + (p[1] - 40) / HS, p[2] / HS];
    const k: HeadKit = { ...K0, Hd, local, HS, hat: false };
    if ('top' in icon) HEAD_TOP[icon.top]?.(k);
    else if ('mid' in icon) {
      if (icon.mid === 'elf') for (const sx of [-1, 1]) K0.chain(Hd(sx * 4, 67.2, -0.6), Hd(sx * 7.7, 71.6, -2.4), 1.7 * HS, 0.35, 'skin', K0.G());
      else HEAD_MID[icon.mid]?.(k);
    } else if ('low' in icon) HEAD_LOW[icon.low]?.(k);
  }
  return fig;
}
