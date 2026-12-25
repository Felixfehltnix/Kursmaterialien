// Almas Weg: die Prüfung der Heiler, im Gewölbe unter der Laternenkirche. Drei Teile, jeder eine Karte:
// 1 „gewoelbe“ – eine Flamme durch zugige Gänge tragen, hinter Pfeilern warten, Laternen anzünden.
// 2 „krankenlager“ – sechs Kranke rufen, wer am schlechtesten dran ist, kommt zuerst.
// 3 „nebelnacht“ – Nebel kriecht heran; drei Laternen müssen bis zum Morgen brennen.
// Hier stehen Karten und Regeln; den Stand jeder Figur führt der Server (server/src/almasweg.ts).

import { GEWOELBE_START, KRANKENLAGER_START, NEBELNACHT_START, WEG_RETURN } from './links.js';
import { Ground, type MapData, type MapExit, type Structure } from './map.js';

export const WEG_MAPS = ['gewoelbe', 'krankenlager', 'nebelnacht'] as const;
export type WegMap = (typeof WEG_MAPS)[number];
export const isWegMap = (id: string): id is WegMap => (WEG_MAPS as readonly string[]).includes(id);
/** Ankunft in jedem Teil */
export const WEG_START = { gewoelbe: GEWOELBE_START, krankenlager: KRANKENLAGER_START, nebelnacht: NEBELNACHT_START };

type Rect = [number, number, number, number];
const inR = (x: number, y: number, r: Rect): boolean => x >= r[0] && x <= r[2] && y >= r[1] && y <= r[3];

/** Eine Karte aus Räumen (Rechtecken) im Gestein; Hindernisse sperren ihre Zellen. */
function vault(id: WegMap, name: string, W: number, H: number, rooms: Rect[], solid: Rect[], structures: Structure[], exits: MapExit[], start: { x: number; y: number }): MapData {
  const ground = new Uint8Array(W * H).fill(Ground.Stone);
  const walkable = new Uint8Array(W * H);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    if (!rooms.some((r) => inR(x, y, r))) continue;
    ground[y * W + x] = Ground.Cobble;
    if (!solid.some((r) => inR(x, y, r))) walkable[y * W + x] = 1;
  }
  return {
    id, name, width: W, height: H, heights: new Float32Array((W + 1) * (H + 1)), ground, walkable,
    trees: [], decorations: [], playerSpawn: { x: start.x, y: start.y }, dummySpawns: [], waterLevel: -5,
    structures: [{ kind: 'sewer', x: 0, y: 0, w: W, h: H }, ...structures],
    exits, npcs: [], monsters: false, outside: { ground: Ground.Stone, zones: [] },
    // etwas Luft rundum, damit am Rand niemand unter den Fenstern verschwindet
    view: { x0: -5, y0: -5, x1: W + 5, y1: H + 4 },
    walled: true, indoor: true, sewer: true, vault: true,
  };
}
const back = (x0: number, y0: number, x1: number, y1: number): MapExit => ({ x0, y0, x1, y1, to: 'laternenkirche', tx: WEG_RETURN.x, ty: WEG_RETURN.y, dir: WEG_RETURN.dir });
const wallTorch = (x: number, y: number, face = 0): Structure => ({ kind: 'sewertorch', x, y, w: 1, h: 1, face });

// ---------------------------------------------------------------- Teil 1: Die Flamme tragen

/** Zugluft: weht im Takt durch einen Streifen des Gangs, von Norden oder Süden */
export interface Draught { x0: number; x1: number; from: 'n' | 's'; period: number; offset: number; /** so lange weht es */ blow: number }
export const DRAUGHTS: Draught[] = [
  { x0: 11, x1: 14, from: 'n', period: 5200, offset: 0, blow: 1700 },
  { x0: 21, x1: 28, from: 'n', period: 5400, offset: 900, blow: 2400 },
  { x0: 34, x1: 45, from: 'n', period: 5200, offset: 2200, blow: 2700 },
  // am Ende weht es abwechselnd von beiden Seiten
  { x0: 52, x1: 59, from: 'n', period: 6400, offset: 0, blow: 1600 },
  { x0: 52, x1: 59, from: 's', period: 6400, offset: 3200, blow: 1600 },
];
/** So lange vorher rieselt Staub und die Flamme flackert */
export const DRAUGHT_WARN = 1200;
/** Der Gang (Zeilen) */
export const GANG = { y0: 4, y1: 12 };
/** Pfeiler, zwei Felder breit; drei Felder im Windschatten dahinter sind sicher */
export const PILLARS: { x: number; y: number }[] = [
  { x: 24, y: 6 }, { x: 37, y: 6 }, { x: 41, y: 8 }, { x: 55, y: 8 },
];
export const LEE = 3;
/** Laternen am Weg: brennen sie einmal, kann man sich dort neues Feuer holen (die erste brennt immer) */
export const STANDS: { x: number; y: number }[] = [{ x: 6, y: 5 }, { x: 18, y: 6 }, { x: 31, y: 10 }, { x: 49, y: 6 }, { x: 63, y: 8 }];

/** Zeit seit Beginn des letzten Windstoßes */
export function draughtPhase(d: { period: number; offset: number }, now: number): number {
  return (((now - d.offset) % d.period) + d.period) % d.period;
}
/** Steht die Zelle im Windschatten eines Pfeilers? */
export function inLee(x: number, y: number, from: 'n' | 's'): boolean {
  return PILLARS.some((p) => x >= p.x && x <= p.x + 1 && (from === 'n' ? y > p.y && y <= p.y + LEE : y < p.y && y >= p.y - LEE));
}
/** Weht es gerade auf diese Zelle? */
export function draughtAt(x: number, y: number, now: number): boolean {
  return DRAUGHTS.some((d) => x >= d.x0 && x <= d.x1 && draughtPhase(d, now) < d.blow && !inLee(x, y, d.from));
}

export function generateGewoelbe(): MapData {
  const S: Structure[] = [];
  for (const [k, d] of DRAUGHTS.entries()) S.push({ kind: 'draught', x: d.x0, y: GANG.y0, w: d.x1 - d.x0 + 1, h: GANG.y1 - GANG.y0 + 1, variant: k });
  for (const p of PILLARS) S.push({ kind: 'pillar', x: p.x, y: p.y, w: 2, h: 1 });
  for (const [k, s] of STANDS.entries()) S.push({ kind: 'lampstand', x: s.x, y: s.y, w: 1, h: 1, variant: k });
  for (const x of [3, 9, 17, 32, 48, 62]) S.push(wallTorch(x, GANG.y0));
  S.push({ kind: 'crypt', x: 30, y: 4, w: 2, h: 1 }, { kind: 'crypt', x: 16, y: 11, w: 2, h: 1 }, { kind: 'crypt', x: 47, y: 11, w: 2, h: 1 });
  S.push({ kind: 'vaultdoor', x: 2, y: 7, w: 1, h: 3, face: 2, label: 'Zurück in die Kirche' }, { kind: 'vaultdoor', x: 66, y: 7, w: 1, h: 3, face: 6, label: 'Zum Krankenlager' });
  return vault('gewoelbe', 'Almas Weg: Die Flamme', 69, 17, [[2, GANG.y0, 66, GANG.y1]],
    [...PILLARS.map((p): Rect => [p.x, p.y, p.x + 1, p.y]), ...STANDS.map((s): Rect => [s.x, s.y, s.x, s.y]), [30, 4, 31, 4], [16, 11, 17, 11], [47, 11, 48, 11]],
    S, [back(2, 7, 2, 9), { x0: 66, y0: 7, x1: 66, y1: 9, to: 'krankenlager', tx: KRANKENLAGER_START.x, ty: KRANKENLAGER_START.y, dir: KRANKENLAGER_START.dir }], GEWOELBE_START);
}

// ---------------------------------------------------------------- Teil 2: Das Krankenlager

export type Need = 'wasser' | 'decke' | 'verband' | 'tee';
export const NEEDS: Record<Need, { name: string; take: string; says: string[] }> = {
  wasser: { name: 'Wasser', take: 'einen Krug Wasser', says: ['So durstig …', 'Mein Mund ist ganz trocken.'] },
  decke: { name: 'Decke', take: 'eine warme Decke', says: ['Mir ist so kalt …', 'Ich zittere am ganzen Leib.'] },
  verband: { name: 'Verband', take: 'einen frischen Verband', says: ['Es blutet wieder!', 'Die Wunde ist offen!'] },
  tee: { name: 'Fiebertee', take: 'einen Becher Fiebertee', says: ['Mir ist so heiß …', 'Mein Kopf glüht.'] },
};
/** Wo was steht (Tisch, zwei Felder breit); wer daneben stehen bleibt, nimmt es */
export const SUPPLIES: { need: Need; x: number; y: number }[] = [
  { need: 'wasser', x: 8, y: 4 }, { need: 'decke', x: 15, y: 4 }, { need: 'verband', x: 8, y: 13 }, { need: 'tee', x: 15, y: 13 },
];
export const PATIENTS: { x: number; y: number; dir: number; shop: string }[] = [
  { x: 4, y: 5, dir: 6, shop: 'kranke1' }, { x: 4, y: 9, dir: 6, shop: 'kranke2' }, { x: 4, y: 13, dir: 6, shop: 'kranke3' },
  { x: 20, y: 5, dir: 2, shop: 'kranke4' }, { x: 20, y: 9, dir: 2, shop: 'kranke5' }, { x: 20, y: 13, dir: 2, shop: 'kranke6' },
];
/** So vielen muss geholfen werden; so viele dürfen höchstens vergeblich warten */
export const CARE_GOAL = 12;
export const CARE_LOST_MAX = 2;
/** Pause zwischen neuen Rufen, höchstens so viele zugleich, und wie lange jemand durchhält */
export const CALL_EVERY_MS = 4200;
export const CALLS_MAX = 3;
export const PATIENCE_MS = [15_000, 21_000, 28_000];

export function generateKrankenlager(): MapData {
  const S: Structure[] = [];
  for (const [k, p] of PATIENTS.entries()) S.push({ kind: 'mat', x: p.x - (p.x < 12 ? 1 : 0), y: p.y, w: 2, h: 1, variant: k });
  for (const [k, s] of SUPPLIES.entries()) S.push({ kind: 'supply', x: s.x, y: s.y, w: 2, h: 1, variant: k });
  for (const x of [4, 12, 20]) S.push(wallTorch(x, 2));
  S.push(wallTorch(2, 11, 6), wallTorch(22, 7, 2));
  S.push({ kind: 'vaultdoor', x: 11, y: 16, w: 3, h: 1, face: 0, label: 'Zurück in die Kirche' }, { kind: 'vaultdoor', x: 11, y: 2, w: 3, h: 1, face: 4, label: 'Hinaus in die Nacht' });
  return vault('krankenlager', 'Almas Weg: Das Krankenlager', 25, 19, [[2, 2, 22, 16]],
    [...PATIENTS.map((p): Rect => [p.x - (p.x < 12 ? 1 : 0), p.y, p.x + (p.x < 12 ? 0 : 1), p.y]), ...SUPPLIES.map((s): Rect => [s.x, s.y, s.x + 1, s.y])],
    S, [back(11, 16, 13, 16), { x0: 11, y0: 2, x1: 13, y1: 2, to: 'nebelnacht', tx: NEBELNACHT_START.x, ty: NEBELNACHT_START.y, dir: NEBELNACHT_START.dir }], KRANKENLAGER_START);
}

// ---------------------------------------------------------------- Teil 3: Die Nacht ohne Morgen

export const LAMPS: { x: number; y: number }[] = [{ x: 7, y: 7 }, { x: 19, y: 7 }, { x: 13, y: 15 }];
export const NIGHT_MS = 70_000;
/** Laternen: Helligkeit 0–1. So viel verliert sie je Sekunde (am Ende der Nacht mehr), so viel gibt Pflege */
export const LAMP_DRAIN = 1 / 26;
export const LAMP_DRAIN_END = 1.45;
export const LAMP_TEND = 0.36;
/** Nebelstoß: kündigt sich an, dann zehrt der Nebel eine Weile stärker an einer Laterne */
export const GUST_EVERY_MS = 9000;
export const GUST_WARN_MS = 1500;
export const GUST_MS = 4500;
export const GUST_DRAIN = 2.2;

export function generateNebelnacht(): MapData {
  const S: Structure[] = LAMPS.map((l, k) => ({ kind: 'nightlamp', x: l.x, y: l.y, w: 1, h: 1, variant: k }));
  S.push({ kind: 'nightfog', x: 2, y: 2, w: 23, h: 18 });
  for (const [x, y, v] of [[4, 4, 0], [22, 4, 1], [3, 16, 1], [23, 16, 0]] as const) S.push({ kind: 'crypt', x, y, w: 1, h: 1, variant: v });
  S.push({ kind: 'vaultdoor', x: 12, y: 19, w: 3, h: 1, face: 0, label: 'Zurück in die Kirche' }, { kind: 'vaultdoor', x: 12, y: 2, w: 3, h: 1, face: 4, label: 'In den Morgen' });
  return vault('nebelnacht', 'Almas Weg: Die Nacht ohne Morgen', 27, 22, [[2, 2, 24, 19]],
    [...LAMPS.map((l): Rect => [l.x, l.y, l.x, l.y]), [4, 4, 4, 4], [22, 4, 22, 4], [3, 16, 3, 16], [23, 16, 23, 16]],
    S, [back(12, 19, 14, 19), back(12, 2, 14, 2)], NEBELNACHT_START);
}

// ---------------------------------------------------------------- Stand einer Figur (Nachricht an den Client)

export type TrialState =
  /** Flamme in der Hand, angezündete Laternen (Bitmaske) */
  | { part: 'flamme'; lit: boolean; stands: number; done: boolean }
  /** Was man trägt, wer ruft (Restzeit in ms und Zeit insgesamt), wie vielen geholfen wurde */
  | { part: 'kranke'; carry: Need | null; calls: { npc: number; text: string; left: number; of: number }[]; helped: number; lost: number; done: boolean }
  /** Helligkeit der Laternen, welche gerade ein Nebelstoß trifft, Rest der Nacht (null: noch nicht angefangen) */
  | { part: 'nacht'; lamps: number[]; gust: number | null; left: number | null; done: boolean };
