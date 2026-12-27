// Der Käferwald: uralter Wald nördlich vom Moderbruch, Zugang von dort im Süden. Hier lebt die ganze
// Käferfamilie. In der Mitte die Käferlichtung, von der drei Wege abgehen: nach Norden zu den
// Sandgruben des Kugelkönigs, nach Osten zur Rollbahn des Alten Wälzers mit seinen Mistkugeln, nach
// Westen durch das Steinfeld der Steinkugler hinüber ins Irrlichtmoor. Überall Erdbauten, aus denen es krabbelt.

import { type P, backdropTrees, distTo, edgeExit, ell, emptyField, logLine, rim, rolling, scatterTrees } from './fieldkit.js';
import { IRRLICHTMOOR_EAST, KAEFERWALD_SOUTH, MODERBRUCH_NORTH } from './links.js';
import { Ground, type MapData } from './map.js';
import { Rng, fbm, hash2 } from './rng.js';

const W = 72;
const H = 72;

const PATH: P[] = [[36, 72], [36.5, 63], [33, 54], [35, 44], [36.5, 36]];
const NORTH_PATH: P[] = [[36.5, 36], [34, 26], [36, 17]];
const EAST_PATH: P[] = [[36.5, 36], [46, 34], [54, 30]];
const WEST_PATH: P[] = [[36.5, 36], [26, 37], [17, 34], [8, 35], [0, 34]];
const GLADE = { x: 36.5, y: 35, rx: 7.5, ry: 5.5 };
const SAND = { x: 36, y: 11.5, rx: 16, ry: 8 };
const ROLL = { x: 57, y: 27, rx: 10, ry: 8 };
const STONES = { x: 13.5, y: 33, rx: 9, ry: 10 };
/** Fangtrichter in den Sandgruben */
const PITS = [{ x: 27, y: 9.5, r: 3 }, { x: 36, y: 13, r: 3.6 }, { x: 45.5, y: 9, r: 3 }];
/** Erdbauten: Mitte und Durchmesser */
const BURROWS: [number, number, number][] = [[29, 31, 2.6], [43, 40, 2.2], [22, 52, 2.6], [50, 52, 2.4], [60, 45, 2.2], [14, 18, 2.4], [20, 62, 2.2], [57, 61, 2.6], [62, 12, 2.2], [47, 21, 2.2], [31.5, 6, 2.4], [40.5, 7, 2]];

export const KAEFERWALD_AREAS = {
  sand: [23, 5, 49, 18] as [number, number, number, number],
  roll: [48, 20, 66, 34] as [number, number, number, number],
  stones: [5, 24, 22, 42] as [number, number, number, number],
};

export function generateKaeferwald(seed = 1907): MapData {
  const map = emptyField('kaeferwald', 'Käferwald', W, H, KAEFERWALD_SOUTH, Ground.Forest);
  const { ground, walkable, heights } = map;
  const rng = new Rng(seed + 900);
  const ways = [PATH, NORTH_PATH, EAST_PATH, WEST_PATH];
  const wayDist = (x: number, y: number): number => Math.min(...ways.map((w) => distTo(x, y, w)));
  const onPath = (x: number, y: number): boolean => distTo(x, y, PATH) < 1.2 || wayDist(x, y) < 0.95;

  // ---- Boden: dunkler Waldboden mit Laub und Moos, Sand im Norden, Geröll im Westen
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const px = x + 0.5, py = y + 0.5;
    const ragged = (fbm(px * 0.25, py * 0.25, seed + 901, 2) - 0.5) * 0.7;
    let g: Ground;
    if (ell(px, py, SAND) + ragged < 1) g = Ground.Sand;
    else if (onPath(px, py)) g = Ground.Path;
    else if (ell(px, py, STONES) + ragged < 1) g = fbm(px * 0.3, py * 0.3, seed + 902, 2) > 0.52 ? Ground.Rock : Ground.Moss;
    else if (ell(px, py, ROLL) + ragged < 1) g = fbm(px * 0.3, py * 0.3, seed + 903, 2) > 0.55 ? Ground.Leaves : Ground.Grass;
    else if (ell(px, py, GLADE) + ragged < 1) g = fbm(px * 0.3, py * 0.3, seed + 904, 2) > 0.5 ? Ground.Grass : Ground.Moss;
    else {
      const k = fbm(px * 0.12, py * 0.12, seed + 905, 2);
      g = k > 0.6 ? Ground.Leaves : k < 0.42 ? Ground.Moss : Ground.Forest;
    }
    ground[y * W + x] = g;
  }

  // ---- Höhen: hügeliger als der Moderbruch, Lichtungen und Wege flacher, Trichter im Sand
  for (let y = 0; y <= H; y++) for (let x = 0; x <= W; x++) {
    let h = rolling(x, y, W, H, seed + 906, 4.2);
    const dp = wayDist(x, y);
    if (dp < 4) h *= 0.3 + (dp / 4) * 0.7;
    for (const e of [GLADE, ROLL, SAND]) if (ell(x, y, e) < 1.3) h *= 0.35 + Math.max(0, ell(x, y, e) - 0.3) * 0.65;
    for (const p of PITS) {
      const d = Math.hypot(x - p.x, y - p.y);
      // Trichter mit kleinem Wall drumherum
      if (d < p.r + 1.4) h += d < p.r ? -1.9 * (1 - d / p.r) + 0.3 * (d / p.r) : 0.3 * (1 - (d - p.r) / 1.4);
    }
    heights[y * (W + 1) + x] = h;
  }

  const S = map.structures;
  // ---- Erdbauten (sperren ihre Mitte) und die Mistkugeln des Alten Wälzers
  const blockRound = (cx: number, cy: number, r: number): void => {
    for (let y = Math.floor(cy - r); y <= cy + r; y++) for (let x = Math.floor(cx - r); x <= cx + r; x++) {
      if (Math.hypot(x + 0.5 - cx, y + 0.5 - cy) < r) walkable[y * W + x] = 0;
    }
  };
  for (const [x, y, d] of BURROWS) {
    S.push({ kind: 'burrow', x, y, w: d, h: d, face: Math.floor(hash2(x, y, seed + 907) * 3) - 1, label: 'Käferbau' });
    blockRound(x, y, d * 0.55);
  }
  for (const [x, y, d] of [[62, 23, 2.6], [64, 29.5, 1.8], [52.5, 21.5, 1.6]] as const) {
    S.push({ kind: 'mossball', x, y, w: d, h: d, label: 'Ballen des Alten Wälzers' });
    blockRound(x, y, d * 0.5);
  }
  const sign = (x: number, y: number, label: string): void => {
    S.push({ kind: 'signpost', x, y, w: 1, h: 1, face: 0, label });
    walkable[y * W + x] = 0;
  };
  sign(38, 31, 'Sandgruben');
  sign(41, 37, 'Rollbahn');
  sign(31, 39, 'Steinfeld');
  sign(38, 67, 'Moderbruch');
  sign(5, 32, 'Irrlichtmoor');

  // ---- Totholz: dicke, umgestürzte Stämme, unter denen sich Käfer verkriechen
  for (const [a, b] of [[[24, 45], [29, 48]], [[42, 46], [47, 44]], [[8, 53], [13, 56]], [[62, 52], [66, 55]], [[21, 23], [26, 21]], [[52, 41], [56, 39]], [[10, 10], [14, 12]], [[40, 57], [45, 59]]] as [P, P][]) logLine(map, a, b, 1.3);

  // ---- Felsen im Steinfeld (man kommt überall dazwischen durch)
  for (let k = 0; k < 60; k++) {
    const x = rng.int(4, 23), y = rng.int(22, 44), i = y * W + x;
    if (ell(x + 0.5, y + 0.5, STONES) > 1.1 || !walkable[i] || wayDist(x + 0.5, y + 0.5) < 1.6 || [i - 1, i + 1, i - W, i + W].some((j) => !walkable[j])) continue;
    map.decorations.push({ x: x + 0.5, y: y + 0.5, kind: 'boulder', scale: rng.range(0.8, 1.6), rot: rng.range(0, 6.28) });
    walkable[i] = 0;
  }

  // ---- In den Sandgruben: Brocken, bleiche Stümpfe und halb versunkene Stämme
  for (const [x, y] of [[24, 14], [30, 15], [42, 16], [47, 13], [49, 7], [38, 5], [23, 8], [33, 9], [41, 11]] as const) {
    map.decorations.push({ x: x + 0.5, y: y + 0.5, kind: (x + y) % 3 ? 'boulder' : 'stump', scale: 1 + hash2(x, y, seed + 908) * 0.5, rot: x });
    walkable[y * W + x] = 0;
  }
  logLine(map, [27, 15.5], [29, 16.5], 1);
  logLine(map, [43, 5.5], [45, 5], 1);

  // ---- Bäume: dicht und dunkel, Knorreichen und Tannen
  // Wegweiser bleiben lesbar: davor (südlich) steht nichts Hohes
  const signs = S.filter((o) => o.kind === 'signpost');
  const hidesSign = (x: number, y: number): boolean => signs.some((o) => x >= o.x - 1 && x <= o.x + 3 && y >= o.y - 1 && y <= o.y + 4);
  scatterTrees(
    map,
    seed + 910,
    (x, y, g) => {
      const px = x + 0.5, py = y + 0.5;
      if (hidesSign(x, y) || wayDist(px, py) < 2.5 || g === Ground.Sand || ell(px, py, SAND) < 1.1 || ell(px, py, GLADE) < 1.15 || ell(px, py, ROLL) < 1.1) return 0;
      if (ell(px, py, STONES) < 1.1) return 0.06;
      return g === Ground.Forest ? 0.5 : 0.36;
    },
    (x, y) => {
      const k = hash2(x, y, seed + 911);
      return fbm(x * 0.06, y * 0.06, seed + 912, 2) > 0.52 ? (k < 0.75 ? 1 : 4) : k < 0.6 ? 4 : k < 0.85 ? 0 : 1;
    },
  );
  rim(map, seed + 913, (x, y) => (y >= H - 2 && x >= 33 && x <= 39) || (x < 2 && y >= 31 && y <= 37), (x, y) => (hash2(x, y, seed + 914) > 0.5 ? 1 : 4));

  // ---- Unterwuchs: Farn, Laubhaufen, Pilze; im Sand ein paar Steine
  for (let k = 0; k < 300; k++) {
    const x = rng.int(2, W - 3), y = rng.int(2, H - 3), i = y * W + x, g = ground[i];
    if (!walkable[i] || g === Ground.Path) continue;
    const r = rng.next();
    const kind = g === Ground.Sand ? 'rock' : g === Ground.Rock ? 'rock' : r < 0.5 ? 'fern' : r < 0.7 ? 'leafpile' : r < 0.88 ? 'bush' : 'mushroom';
    if (g === Ground.Sand && r > 0.35) continue;
    map.decorations.push({ x: x + 0.5 + rng.range(-0.3, 0.3), y: y + 0.5 + rng.range(-0.3, 0.3), kind, scale: rng.range(0.7, 1.3), rot: rng.range(0, 6.28) });
  }

  // ---- Übergänge: nach Süden in den Moderbruch, nach Westen ins Irrlichtmoor
  const [a, b] = edgeExit(map, 's', 'moderbruch', MODERBRUCH_NORTH);
  map.outside.zones.push({ x0: a, y0: H, x1: b + 1, y1: H + 3, ground: Ground.Path });
  const [wa, wb] = edgeExit(map, 'w', 'irrlichtmoor', IRRLICHTMOOR_EAST);
  map.outside.zones.push({ x0: -4, y0: wa, x1: 0, y1: wb + 1, ground: Ground.Path });
  backdropTrees(map, seed + 920, 0.46, (x, y) => (hash2(x, y, seed + 921) > 0.5 ? 1 : 4), (x, y) => (y >= H && x >= a - 1 && x <= b + 1) || (x < 0 && y >= wa - 1 && y <= wb + 1));
  map.view = { x0: 0, y0: 0, x1: W, y1: H };

  map.spawns = [
    { id: 'mooswaelzer', count: 6 },
    { id: 'panzerkugler', count: 3 },
    { id: 'dornwaelzer', count: 3 },
    { id: 'kugelkaefer', count: 3 },
    { id: 'steinkugler', count: 3, area: KAEFERWALD_AREAS.stones },
    { id: 'alterwaelzer', count: 1, area: KAEFERWALD_AREAS.roll },
    { id: 'kugelkoenig', count: 1, area: KAEFERWALD_AREAS.sand },
  ];
  return map;
}
