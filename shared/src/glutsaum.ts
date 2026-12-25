// Glutsaum: der Übergang vom Wald der Lichtung in die Wüste. Im Norden stehen noch Bäume, dann wird
// das Gras gelb, Schirmakazien und Kakteen übernehmen, und ab der Mitte liegt Sand. Von West nach Ost
// zieht sich ein ausgetrocknetes Flussbett, an seiner tiefsten Stelle hält sich ein letztes Wasserloch.
// Alles hier ist Level 20 und mehr; gleich hinter dem Übergang lebt nur Friedliches.

import { type P, backdropTrees, distTo, edgeExit, ell, emptyField, rim, rolling, scatterTrees, smooth } from './fieldkit.js';
import { DUENENMEER_NORTH, GLUTSAUM_NORTH, LICHTUNG_SOUTH } from './links.js';
import { Ground, type MapData } from './map.js';
import { Rng, fbm, hash2 } from './rng.js';

const W = 72;
const H = 72;

const PATH: P[] = [[38, -1], [38, 5], [35, 14], [38, 24], [35, 34], [37, 45], [32, 56], [33.5, 65], [33.5, 73]];
/** ausgetrocknetes Flussbett */
const RIVER: P[] = [[-2, 34], [10, 38], [20, 36], [30, 40], [44, 38], [56, 43], [74, 41]];
const POND = { x: 16, y: 37.5, rx: 4.2, ry: 2.6 };
const HILLS: [number, number, number, number][] = [[55, 26, 4, 1], [20, 53, 3.6, -1], [48, 58, 4.4, 0]];
const MESAS: [number, number, number][] = [[61, 33, 5.5], [65.5, 28.5, 3.6], [9, 56, 5], [57, 52, 3.4], [23, 28, 3]];

export function generateGlutsaum(seed = 1907): MapData {
  const map = emptyField('glutsaum', 'Glutsaum', W, H, GLUTSAUM_NORTH, Ground.Sand);
  map.mood = 'wueste';
  const { ground, walkable, heights } = map;
  const rng = new Rng(seed + 1500);
  /** 0 = Wald im Norden, 1 = Wüste im Süden */
  const dry = (x: number, y: number): number => y / H + (fbm(x * 0.09, y * 0.09, seed + 1501, 3) - 0.5) * 0.34;
  const river = (x: number, y: number): number => distTo(x, y, RIVER) + (fbm(x * 0.3, y * 0.3, seed + 1502, 2) - 0.5) * 1.2;

  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const px = x + 0.5, py = y + 0.5, d = dry(px, py);
    const patch = fbm(px * 0.22, py * 0.22, seed + 1503, 2);
    let g: Ground;
    if (distTo(px, py, PATH) < 1.25) g = Ground.Path;
    else if (ell(px, py, POND) < 1) g = Ground.Water;
    else if (ell(px, py, POND) < 2.3 && patch > 0.36) g = Ground.Grass;
    else if (river(px, py) < 2.2) g = Ground.Cracked;
    else if (d < 0.12) g = patch > 0.5 ? Ground.Forest : Ground.Grass;
    else if (d < 0.22) g = patch > 0.52 ? Ground.Grass : Ground.Steppe;
    else if (d < 0.42) g = patch > 0.62 ? Ground.Sand : Ground.Steppe;
    else if (d < 0.6) g = patch > 0.6 ? Ground.Steppe : Ground.Sand;
    else g = patch > 0.56 ? Ground.Dune : Ground.Sand;
    ground[y * W + x] = g;
    if (g === Ground.Water) walkable[y * W + x] = 0;
  }
  for (let y = 0; y <= H; y++) for (let x = 0; x <= W; x++) {
    let h = rolling(x, y, W, H, seed + 1504, 3.4);
    const dp = distTo(x, y, PATH), dr = distTo(x, y, RIVER);
    if (dp < 4) h *= 0.35 + (dp / 4) * 0.65;
    // Flussbett eingetieft, der Teich noch tiefer
    h -= (1 - smooth(1.2, 4, dr)) * 0.75 * (dp < 3 ? 0.4 : 1) * Math.min(1, Math.min(x, W - x) / 4 + 0.4);
    const e = ell(x, y, POND);
    if (e < 1.9) h = h * smooth(0.8, 1.9, e) + (e < 1.05 ? -1.15 : -0.45) * (1 - smooth(0.8, 1.9, e));
    // nur das Wasserloch reicht unter den Wasserspiegel
    if (e >= 1.5) h = Math.max(h, -0.45);
    heights[y * (W + 1) + x] = h;
  }
  map.waterLevel = -0.62;

  const S = map.structures;
  const blockRound = (cx: number, cy: number, r: number): void => {
    for (let y = Math.floor(cy - r); y <= cy + r; y++) for (let x = Math.floor(cx - r); x <= cx + r; x++) if (Math.hypot(x + 0.5 - cx, y + 0.5 - cy) < r) walkable[y * W + x] = 0;
  };
  for (const [x, y, d, face] of HILLS) {
    S.push({ kind: 'anthill', x, y, w: d, h: d, face, label: 'Ameisenhügel' });
    blockRound(x, y, d * 0.5);
  }
  for (const [x, y, d] of MESAS) {
    S.push({ kind: 'mesa', x, y, w: d, h: d });
    blockRound(x, y, d * 0.52);
  }
  const sign = (x: number, y: number, label: string): void => {
    S.push({ kind: 'signpost', x, y, w: 1, h: 1, face: 0, label });
    walkable[y * W + x] = 0;
  };
  sign(41, 5, 'Lichtung');
  sign(35, 63, 'Dünenmeer');

  const hidesSign = (x: number, y: number): boolean => S.some((o) => o.kind === 'signpost' && x >= o.x - 1 && x <= o.x + 4 && y >= o.y - 1 && y <= o.y + 4);
  const nearStone = (x: number, y: number): boolean => [...HILLS, ...MESAS].some(([a, b, d]) => Math.hypot(x - a, y - b) < d * 0.5 + 1.4);
  scatterTrees(
    map,
    seed + 1510,
    (x, y, g) => {
      const px = x + 0.5, py = y + 0.5, d = dry(px, py), e = ell(px, py, POND);
      if (hidesSign(x, y) || nearStone(px, py) || distTo(px, py, PATH) < 2.3) return 0;
      if (e > 1.1 && e < 2.8) return 0.42;
      if (g === Ground.Cracked) return 0.012;
      return d < 0.14 ? 0.4 : d < 0.24 ? 0.16 : d < 0.42 ? 0.055 : 0.045;
    },
    (x, y) => {
      const d = dry(x + 0.5, y + 0.5), k = hash2(x, y, seed + 1511);
      if (ell(x + 0.5, y + 0.5, POND) < 2.8) return 8;
      if (d < 0.14) return k < 0.75 ? 0 : 11;
      if (d < 0.24) return k < 0.3 ? 0 : k < 0.6 ? 11 : 10;
      if (d < 0.42) return k < 0.62 ? 10 : k < 0.8 ? 11 : 9;
      return k < 0.72 ? 9 : k < 0.86 ? 11 : 10;
    },
  );
  rim(map, seed + 1512, (x, y) => (y < 2 && x >= 35 && x <= 41) || (y >= H - 2 && x >= 30 && x <= 37), (x, y) => (dry(x, y) < 0.2 ? 0 : 'sandrock'));

  for (let k = 0; k < 330; k++) {
    const x = rng.int(2, W - 3), y = rng.int(2, H - 3), i = y * W + x, g = ground[i];
    if (!walkable[i] || g === Ground.Path) continue;
    const r = rng.next(), d = dry(x, y);
    const kind = d < 0.2 ? (r < 0.6 ? 'bush' : 'fern') : g === Ground.Cracked ? (r < 0.5 ? 'rock' : r < 0.62 ? 'bones' : 'drygrass') : r < 0.62 ? 'drygrass' : r < 0.78 ? 'cactusball' : r < 0.9 ? 'rock' : r < 0.94 ? 'bones' : 'sandrock';
    if (kind === 'sandrock') {
      if ([i - 1, i + 1, i - W, i + W].some((j) => !walkable[j])) continue;
      walkable[i] = 0;
    }
    map.decorations.push({ x: x + 0.5 + rng.range(-0.3, 0.3), y: y + 0.5 + rng.range(-0.3, 0.3), kind, scale: rng.range(0.75, 1.3), rot: rng.range(0, 6.28) });
  }

  const [n0, n1] = edgeExit(map, 'n', 'lichtung', LICHTUNG_SOUTH);
  const [s0, s1] = edgeExit(map, 's', 'duenenmeer', DUENENMEER_NORTH);
  map.outside.zones.push({ x0: -60, y0: -60, x1: W + 60, y1: 6, ground: Ground.Forest }, { x0: -60, y0: 6, x1: W + 60, y1: 30, ground: Ground.Steppe });
  map.outside.zones.push({ x0: n0, y0: -4, x1: n1 + 1, y1: 0, ground: Ground.Path }, { x0: s0, y0: H, x1: s1 + 1, y1: H + 4, ground: Ground.Path });
  backdropTrees(map, seed + 1520, 0.34, (_x, y) => (y < 8 ? 0 : y < 30 ? 10 : 9), (x, y) => (y < 0 && x >= n0 - 1 && x <= n1 + 1) || (y >= H && x >= s0 - 1 && x <= s1 + 1) || (y >= 8 && hash2(x, y, seed + 1521) > 0.2));
  map.view = { x0: 0, y0: 0, x1: W, y1: H };

  map.spawns = [
    { id: 'duenenschakal', count: 9 },
    { id: 'sandameise', count: 6, area: [42, 18, 66, 40] },
    { id: 'sandameise', count: 5, area: [10, 44, 32, 66] },
    { id: 'feuerameise', count: 3, area: [40, 50, 64, 68] },
    // Wölfe erst ein gutes Stück hinter dem Übergang
    { id: 'wuestenwolf', count: 4, area: [6, 42, 66, 68] },
  ];
  return map;
}
