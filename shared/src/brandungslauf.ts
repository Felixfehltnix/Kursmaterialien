// Brandungslauf: die Prüfung der Schwertkämpfer. Ein Lauf über Stege, Planken und Felsen draußen
// in der Brandung, von West nach Ost. Quer über den Weg rollen in festem Takt Brecher heran; wer
// in einer ihrer Bahnen steht, wenn sie brechen, wird zurück zum letzten Wegstein gespült.
// Am Ende wartet Hauke mit dem Zeichen der Gilde, das Tor dahinter führt zurück in die Stadt.

import { BRANDUNGSLAUF_START, TRIAL_RETURN } from './links.js';
import { Ground, type MapData } from './map.js';
import { fbm } from './rng.js';

const W = 64;
const H = 40;
const SEA = -1.2;
const FLOOR = -3.6;
const DECK = 0.45;

/** Wellenbahnen: Spalten, über die ein Brecher rollt, Takt und Versatz in ms, Warnzeit davor */
export interface Breaker { x0: number; x1: number; period: number; offset: number; /** Mitte des Wegs in der Bahn */ y: number }
export const BREAKERS: Breaker[] = [
  { x0: 12, x1: 15, period: 5200, offset: 0, y: 18 },
  { x0: 22, x1: 25, period: 4600, offset: 1700, y: 16 },
  { x0: 31, x1: 33, period: 3800, offset: 900, y: 24 },
  { x0: 41, x1: 44, period: 4200, offset: 2600, y: 18 },
  { x0: 50, x1: 53, period: 3400, offset: 400, y: 18 },
];
/** So lange vorher sieht man den Brecher anrollen */
export const BREAKER_WARN = 1500;
/** Wegsteine: wer gespült wird, landet am letzten, den er erreicht hat */
export const CHECKPOINTS = [
  { x: 3, y: 20 },
  { x: 19, y: 16 },
  { x: 37, y: 23 },
  { x: 47, y: 17 },
];
/** Ziel: Haukes Felsen im Osten */
export const GOAL = { x0: 57, y0: 16, x1: 62, y1: 24 };
export const LAUF_HAUKE = { x: 60, y: 19 };

/** Zeit bis zum nächsten Brechen einer Bahn (ms) und ob sie gerade bricht */
export function breakerPhase(b: Breaker, now: number): number {
  return (((now - b.offset) % b.period) + b.period) % b.period;
}

type Rect = [number, number, number, number];
/** Der Weg: Planken (h = Höhe) und Felsen, verbunden zu einem Zickzack */
const PLANKS: Rect[] = [
  [1, 19, 9, 21], // Startsteg
  [9, 17, 11, 21],
  [10, 17, 17, 18], // erste Bahn quer
  [17, 14, 21, 18], // Felsen 1
  [21, 15, 27, 16],
  [26, 15, 28, 24],
  [27, 23, 35, 24], // dritte Bahn quer (schmal, Takt schnell)
  [35, 21, 39, 25], // Felsen 2
  [39, 17, 40, 22],
  [39, 17, 46, 18],
  [45, 15, 49, 19], // Felsen 3
  [49, 17, 56, 18],
  [55, 16, 62, 24], // Ziel
];
const ROCKS: Rect[] = [[17, 14, 21, 18], [35, 21, 39, 25], [45, 15, 49, 19], [55, 16, 62, 24]];
const inR = (x: number, y: number, r: Rect): boolean => x >= r[0] && x <= r[2] && y >= r[1] && y <= r[3];

export function generateBrandungslauf(seed = 77): MapData {
  const ground = new Uint8Array(W * H).fill(Ground.Water);
  const walkable = new Uint8Array(W * H);
  const heights = new Float32Array((W + 1) * (H + 1));
  for (let y = 0; y <= H; y++) for (let x = 0; x <= W; x++) heights[y * (W + 1) + x] = FLOOR + (fbm(x * 0.12, y * 0.12, seed, 2) - 0.5) * 1.4;
  const map: MapData = {
    id: 'brandungslauf',
    name: 'Brandungslauf',
    width: W,
    height: H,
    heights,
    ground,
    walkable,
    trees: [],
    decorations: [],
    playerSpawn: { x: BRANDUNGSLAUF_START.x, y: BRANDUNGSLAUF_START.y },
    dummySpawns: [],
    waterLevel: SEA,
    structures: [],
    exits: [],
    npcs: [],
    monsters: false,
    outside: { ground: Ground.Sand, zones: [] },
    outsideHeight: FLOOR,
    sea: { level: SEA },
    decks: [],
    view: { x0: 0, y0: 8, x1: W, y1: H - 8 },
  };
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const rock = ROCKS.some((r) => inR(x, y, r));
    const plank = PLANKS.some((r) => inR(x, y, r));
    if (!rock && !plank) continue;
    walkable[y * W + x] = 1;
    ground[y * W + x] = rock ? Ground.Rock : Ground.Wood;
  }
  // Felsen: Geländehöhe anheben (alle Ecken der Zellen)
  for (const r of ROCKS) {
    for (let y = r[1]; y <= r[3] + 1; y++) for (let x = r[0]; x <= r[2] + 1; x++) heights[y * (W + 1) + x] = DECK + 0.1 + (fbm(x * 0.5, y * 0.5, seed + 1, 2) - 0.5) * 0.25;
    map.structures.push({ kind: 'rocks', x: r[0], y: r[1], w: r[2] + 1 - r[0], h: r[3] + 1 - r[1], z: DECK, z2: FLOOR });
  }
  // Planken als Decks (über die Felsen laufen sie nicht)
  for (const r of PLANKS) {
    if (ROCKS.some((k) => k.every((v, i) => v === r[i]))) continue;
    map.decks!.push({ x0: r[0], y0: r[1] - 0.15, x1: r[2] + 1, y1: r[3] + 1.15, h: DECK });
    map.structures.push({ kind: 'pier', x: r[0], y: r[1], w: r[2] + 1 - r[0], h: r[3] + 1 - r[1], z: DECK, z2: FLOOR, variant: 2 });
  }
  // Wegsteine und Wellenbahnen (der Client zeichnet die Brecher)
  for (const [k, c] of CHECKPOINTS.entries()) if (k > 0) map.structures.push({ kind: 'cairn', x: c.x, y: c.y - 1, w: 1, h: 1, z: DECK });
  for (const [k, b] of BREAKERS.entries()) map.structures.push({ kind: 'breaker', x: b.x0, y: 6, w: b.x1 + 1 - b.x0, h: H - 12, variant: k });
  // Ringsum: Klippen in der Brandung und Bojen, die den Lauf markieren
  for (const [x, y, r] of [[8, 12, 1.3], [30, 10, 1.6], [6, 28, 1.1], [20, 29, 1.5], [44, 27, 1.2], [52, 9, 1.4], [60, 29, 1.6], [36, 14, 0.9]] as const) map.structures.push({ kind: 'searock', x, y, w: r * 2, h: r * 2, z: SEA });
  for (const [x, y] of [[12, 21], [29, 19], [48, 21], [55, 14]] as const) map.structures.push({ kind: 'buoy', x, y, w: 1, h: 1, z: SEA });
  // Hauke am Ziel und das Tor zurück nach Brandungswacht
  map.npcs.push({ x: LAUF_HAUKE.x, y: LAUF_HAUKE.y, dir: 6, shop: 'hauke' });
  walkable[LAUF_HAUKE.y * W + LAUF_HAUKE.x] = 0;
  map.structures.push({ kind: 'trialgate', x: 61, y: 23, w: 2, h: 1, z: DECK, face: 4, label: 'Zurück nach Brandungswacht' });
  map.exits.push({ x0: 61, y0: 24, x1: 62, y1: 24, to: 'brandungswacht', tx: TRIAL_RETURN.x, ty: TRIAL_RETURN.y, dir: TRIAL_RETURN.dir });
  // Zurück zum Start: ein Tor am Anfang des Stegs
  map.structures.push({ kind: 'trialgate', x: 1, y: 19, w: 1, h: 3, z: DECK, face: 2, label: 'Aufgeben' });
  map.exits.push({ x0: 1, y0: 19, x1: 1, y1: 21, to: 'brandungswacht', tx: TRIAL_RETURN.x, ty: TRIAL_RETURN.y, dir: TRIAL_RETURN.dir });
  return map;
}
