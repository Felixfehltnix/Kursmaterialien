// Die Pilzwelt: westlich vom Moderbruch, Zugang nur von Osten. Statt Bäumen stehen hier Riesenpilze,
// der Boden ist von Myzel durchzogen, und im Dämmerlicht glimmen blaue Leuchtpilze. Der Weg führt
// am Leuchtweiher und am Morchelfeld vorbei tief in den Westen, wo der Myzelkönig unter seinem
// gewaltigen Hut thront.

import { type P, backdropTrees, distTo, edgeExit, ell, emptyField, rim, rolling, scatterTrees } from './fieldkit.js';
import { MODERBRUCH_WEST, PILZWELT_EAST } from './links.js';
import { Ground, type MapData } from './map.js';
import { Rng, fbm, hash2 } from './rng.js';

const W = 72;
const H = 72;

const PATH: P[] = [[72, 34], [62, 33], [52, 36.5], [43, 33], [33, 37], [24, 36], [18, 34]];
const NORTH_PATH: P[] = [[43, 33], [41, 25], [37, 19]];
const SOUTH_PATH: P[] = [[52, 36.5], [51, 43], [47, 47]];
const KING = { x: 12.5, y: 33, rx: 9, ry: 8 };
const MORELS = { x: 35.5, y: 13.5, rx: 12, ry: 7.5 };
const POND = { x: 44, y: 53, rx: 7, ry: 4.4 };
/** Thron des Myzelkönigs (Mitte und Durchmesser des Stiels) */
export const THRONE = { x: 9.5, y: 29.5, d: 2.6 };

export const PILZWELT_AREAS = {
  king: [6, 26, 20, 40] as [number, number, number, number],
  morels: [24, 7, 47, 20] as [number, number, number, number],
  pond: [34, 45, 55, 61] as [number, number, number, number],
  entry: [50, 20, 69, 48] as [number, number, number, number],
};

export function generatePilzwelt(seed = 1907): MapData {
  const map = emptyField('pilzwelt', 'Pilzwelt', W, H, PILZWELT_EAST, Ground.Mycel);
  map.mood = 'pilz';
  const { ground, walkable, heights } = map;
  const rng = new Rng(seed + 1000);
  const ways = [PATH, NORTH_PATH, SOUTH_PATH];
  const wayDist = (x: number, y: number): number => Math.min(...ways.map((w) => distTo(x, y, w)));
  const onPath = (x: number, y: number): boolean => distTo(x, y, PATH) < 1.2 || wayDist(x, y) < 0.95;

  // ---- Boden: Myzel, dazwischen Moospolster; am Eingang noch der Waldboden des Moderbruchs
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const px = x + 0.5, py = y + 0.5, i = y * W + x;
    const ragged = (fbm(px * 0.25, py * 0.25, seed + 1001, 2) - 0.5) * 0.7;
    let g: Ground;
    if (ell(px, py, POND) < 1) g = Ground.Water;
    else if (onPath(px, py)) g = Ground.Path;
    else if (ell(px, py, POND) < 1.9) g = Ground.Moss;
    else if ((px - 62) / 10 + ragged > 0.25) g = fbm(px * 0.2, py * 0.2, seed + 1002, 2) > 0.5 ? Ground.Moss : Ground.Forest;
    else g = fbm(px * 0.13, py * 0.13, seed + 1003, 2) > 0.6 ? Ground.Moss : Ground.Mycel;
    ground[i] = g;
    if (g === Ground.Water) walkable[i] = 0;
  }

  // ---- Höhen: weiche Buckel, der Thron auf einer Kuppe, der Weiher als Mulde
  for (let y = 0; y <= H; y++) for (let x = 0; x <= W; x++) {
    let h = Math.max(-0.2, rolling(x, y, W, H, seed + 1004, 3.8));
    const dp = wayDist(x, y);
    if (dp < 4) h *= 0.3 + (dp / 4) * 0.7;
    if (ell(x, y, KING) < 1.3) h = h * 0.35 + 0.5 * Math.max(0, 1 - Math.hypot(x - THRONE.x, y - THRONE.y) / 7);
    const p = ell(x, y, POND);
    if (p < 1.6) h = Math.min(h, -0.75 + Math.max(0, p - 1) * 1.2);
    heights[y * (W + 1) + x] = h;
  }

  const S = map.structures;
  // ---- Der Thron: der größte Pilz von allen
  S.push({ kind: 'pilzthron', x: THRONE.x, y: THRONE.y, w: THRONE.d, h: THRONE.d, label: 'Thron des Myzelkönigs' });
  for (let y = Math.floor(THRONE.y - 2); y <= THRONE.y + 2; y++) for (let x = Math.floor(THRONE.x - 2); x <= THRONE.x + 2; x++) if (Math.hypot(x + 0.5 - THRONE.x, y + 0.5 - THRONE.y) < 1.7) walkable[y * W + x] = 0;
  const sign = (x: number, y: number, label: string): void => {
    S.push({ kind: 'signpost', x, y, w: 1, h: 1, face: 0, label });
    walkable[y * W + x] = 0;
  };
  sign(45, 30, 'Morchelfeld');
  sign(54, 39, 'Leuchtweiher');
  sign(65, 30, 'Moderbruch');
  sign(23, 33, 'Vorsicht, der König!');

  // ---- Riesenpilze statt Bäumen: rot (5), blau leuchtend (6), braun (7)
  // Wegweiser bleiben lesbar: davor (südlich) steht nichts Hohes
  const signs = S.filter((o) => o.kind === 'signpost');
  const hidesSign = (x: number, y: number): boolean => signs.some((o) => x >= o.x - 1 && x <= o.x + 3 && y >= o.y - 1 && y <= o.y + 4);
  scatterTrees(
    map,
    seed + 1010,
    (x, y, g) => {
      const px = x + 0.5, py = y + 0.5;
      if (hidesSign(x, y) || wayDist(px, py) < 2.7 || ell(px, py, KING) < 1.1 || ell(px, py, POND) < 2.1) return 0;
      if (ell(px, py, MORELS) < 1.1) return 0.05;
      return g === Ground.Mycel ? 0.27 : 0.21;
    },
    (x, y) => {
      const k = hash2(x, y, seed + 1011);
      if (x > 62) return k < 0.55 ? 0 : k < 0.8 ? 7 : 5; // Übergang aus dem Moderbruch
      const zone = fbm(x * 0.06, y * 0.06, seed + 1012, 2);
      return k < 0.18 ? 6 : zone > 0.5 ? (k < 0.8 ? 5 : 7) : k < 0.75 ? 7 : 5;
    },
  );
  rim(map, seed + 1013, (x, y) => x >= W - 2 && y >= 30 && y <= 38, (x, y) => (x > 60 ? 0 : 5 + Math.floor(hash2(x, y, seed + 1014) * 3)));

  // ---- Leuchtpilze in kleinen Gruppen: am Weiher, am Weg und verstreut
  const glow = (cx: number, cy: number, n: number): void => {
    for (let k = 0; k < n; k++) {
      const x = cx + rng.range(-0.9, 0.9), y = cy + rng.range(-0.7, 0.7);
      const i = Math.floor(y) * W + Math.floor(x);
      if (x < 1 || y < 1 || x > W - 1 || y > H - 1 || !walkable[i] || ground[i] === Ground.Path) continue;
      map.decorations.push({ x, y, kind: 'glowshroom', scale: rng.range(0.7, 1.5), rot: rng.range(0, 6.28) });
    }
  };
  for (let k = 0; k < 18; k++) {
    const a = (k / 18) * Math.PI * 2;
    glow(POND.x + Math.cos(a) * POND.rx * 1.2, POND.y + Math.sin(a) * POND.ry * 1.25, 3);
  }
  for (let k = 0; k < 90; k++) glow(rng.range(3, W - 4), rng.range(3, H - 4), 2 + Math.floor(rng.next() * 3));
  for (let k = 0; k < 14; k++) glow(KING.x + Math.cos(k * 0.45) * 8, KING.y + Math.sin(k * 0.45) * 7, 3);

  // ---- Morchelfeld: dicht an dicht gewöhnliche Pilze; sonst Farn, Büsche, Stümpfe
  for (let k = 0; k < 90; k++) {
    const x = MORELS.x + rng.range(-1, 1) * MORELS.rx, y = MORELS.y + rng.range(-1, 1) * MORELS.ry;
    if (ell(x, y, MORELS) > 1 || !walkable[Math.floor(y) * W + Math.floor(x)] || ground[Math.floor(y) * W + Math.floor(x)] === Ground.Path) continue;
    map.decorations.push({ x, y, kind: 'mushroom', scale: rng.range(1, 2.4), rot: rng.range(0, 6.28) });
  }
  for (let k = 0; k < 260; k++) {
    const x = rng.int(2, W - 3), y = rng.int(2, H - 3), i = y * W + x;
    if (!walkable[i] || ground[i] === Ground.Path || ell(x, y, KING) < 0.7) continue;
    const r = rng.next();
    map.decorations.push({ x: x + 0.5 + rng.range(-0.3, 0.3), y: y + 0.5 + rng.range(-0.3, 0.3), kind: r < 0.55 ? 'mushroom' : r < 0.85 ? 'fern' : 'leafpile', scale: rng.range(0.8, 1.7), rot: rng.range(0, 6.28) });
  }

  // ---- Übergang nach Osten in den Moderbruch
  const [a, b] = edgeExit(map, 'e', 'moderbruch', MODERBRUCH_WEST);
  map.outside.zones.push({ x0: W, y0: -60, x1: W + 80, y1: H + 60, ground: Ground.Forest }, { x0: W, y0: a, x1: W + 3, y1: b + 1, ground: Ground.Path });
  backdropTrees(map, seed + 1020, 0.28, (x, y) => (x >= W - 6 ? (hash2(x, y, seed + 1021) > 0.5 ? 1 : 0) : 5 + Math.floor(hash2(x, y, seed + 1022) * 3)), (x, y) => x >= W && y >= a - 1 && y <= b + 1);
  map.view = { x0: 0, y0: 0, x1: W, y1: H };

  map.spawns = [
    { id: 'giftling', count: 8 },
    { id: 'leuchtling', count: 3, area: PILZWELT_AREAS.pond },
    { id: 'leuchtling', count: 3 },
    { id: 'morchling', count: 4, area: PILZWELT_AREAS.morels },
    { id: 'morchling', count: 2 },
    { id: 'hutling', count: 5, area: PILZWELT_AREAS.entry },
    { id: 'sporling', count: 4, area: PILZWELT_AREAS.entry },
    { id: 'myzelkoenig', count: 1, area: PILZWELT_AREAS.king },
  ];
  return map;
}
