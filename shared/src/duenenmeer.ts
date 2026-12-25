// Dünenmeer: tiefe Wüste südlich vom Glutsaum. Im Westen eine Oase mit Palmen, im Nordosten das
// Gerippe eines Riesen, im Südosten die Wolfsfelsen, wo Fahlmähne mit seinem Rudel lagert, und im
// Süden der gewaltige Ameisenhügel, durch dessen Loch es in die Ameisenhölle hinuntergeht.

import { type P, backdropTrees, distTo, edgeExit, ell, emptyField, rim, scatterTrees, smooth } from './fieldkit.js';
import { DUENENMEER_HILL, DUENENMEER_NORTH, GLUTSAUM_SOUTH, HOELLE1_TOP } from './links.js';
import { Ground, type MapData, idx } from './map.js';
import { Rng, fbm, hash2 } from './rng.js';

const W = 72;
const H = 72;

const PATH: P[] = [[33.5, -1], [33.5, 6], [37, 16], [32, 27], [37, 37], [43, 47], [41, 57], [35.5, 58.5]];
const OASIS = { x: 14.5, y: 25, rx: 5.4, ry: 3.8 };
const BONES = { x: 55, y: 17 };
const ROCKS = { x: 58, y: 46, rx: 10, ry: 9 };
/** Der große Hügel: Mitte und Durchmesser; das Loch liegt vorn (Süden) */
export const ANTHILL = { x: 35, y: 51, d: 9 };
const MESAS: [number, number, number][] = [[51, 38.5, 4.2], [58, 35.8, 5], [66, 40, 5.4], [67.5, 49, 4.4], [62, 56.5, 5], [53, 56, 3.4], [7, 44, 5], [24, 12, 3.6], [9, 9, 4.4], [16, 61, 4]];
const SMALL_HILLS: [number, number, number, number][] = [[26, 45, 3.2, 1], [24, 56, 3.8, 1], [45, 61, 3.4, -1], [30, 63, 2.8, 0]];

export const DUENENMEER_AREAS = {
  rocks: [49, 38, 66, 55] as [number, number, number, number],
  hill: [20, 42, 48, 68] as [number, number, number, number],
};

export function generateDuenenmeer(seed = 1907): MapData {
  const map = emptyField('duenenmeer', 'Dünenmeer', W, H, DUENENMEER_NORTH, Ground.Dune);
  map.mood = 'wueste';
  const { ground, walkable, heights } = map;
  const rng = new Rng(seed + 1600);

  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const px = x + 0.5, py = y + 0.5;
    const ragged = (fbm(px * 0.25, py * 0.25, seed + 1601, 2) - 0.5) * 0.9;
    const e = ell(px, py, OASIS);
    let g: Ground = fbm(px * 0.13, py * 0.13, seed + 1602, 2) > 0.6 ? Ground.Sand : Ground.Dune;
    if (distTo(px, py, PATH) < 1.2) g = Ground.Path;
    else if (e < 1) g = Ground.Water;
    else if (e + ragged < 2.1) g = Ground.Grass;
    else if (e + ragged < 3) g = Ground.Steppe;
    else if (ell(px, py, ROCKS) + ragged < 1) g = fbm(px * 0.3, py * 0.3, seed + 1603, 2) > 0.5 ? Ground.Cracked : Ground.Sand;
    else if (Math.hypot(px - ANTHILL.x, py - ANTHILL.y) + ragged * 2 < 7.5) g = Ground.Cracked;
    ground[y * W + x] = g;
    if (g === Ground.Water) walkable[y * W + x] = 0;
  }

  // Dünen: lange, gewundene Kämme, luvseits flach und leeseits steil
  const dune = (x: number, y: number): number => {
    const u = (x * 0.36 + y * 0.93) * 0.105 + fbm(x * 0.045, y * 0.045, seed + 1604, 2) * 2.4;
    const t = u - Math.floor(u);
    const ridge = t < 0.72 ? smooth(0, 0.72, t) : 1 - smooth(0.72, 1, t);
    return ridge * (1.3 + fbm(x * 0.06, y * 0.06, seed + 1605, 2) * 2.2);
  };
  for (let y = 0; y <= H; y++) for (let x = 0; x <= W; x++) {
    const border = Math.min(1, Math.min(x, y, W - x, H - y) / 5);
    let h = dune(x, y) * border;
    const dp = distTo(x, y, PATH);
    h *= 0.3 + smooth(1, 6, dp) * 0.7;
    h *= smooth(1.0, 3.2, ell(x, y, OASIS));
    h *= 0.25 + 0.75 * smooth(0.8, 1.6, ell(x, y, ROCKS));
    h *= 0.15 + 0.85 * smooth(5, 10, Math.hypot(x - ANTHILL.x, y - ANTHILL.y));
    h *= 0.4 + 0.6 * smooth(4, 9, Math.hypot(x - BONES.x, y - BONES.y));
    const e = ell(x, y, OASIS);
    if (e < 1.5) h -= (1 - smooth(0.75, 1.5, e)) * 1.0;
    // nur die Oase reicht unter den Wasserspiegel
    if (e >= 1.4) h = Math.max(h, -0.12);
    heights[y * (W + 1) + x] = h;
  }
  map.waterLevel = -0.3;

  const S = map.structures;
  const blockRound = (cx: number, cy: number, r: number): void => {
    for (let y = Math.floor(cy - r); y <= cy + r; y++) for (let x = Math.floor(cx - r); x <= cx + r; x++) if (x >= 0 && y >= 0 && x < W && y < H && Math.hypot(x + 0.5 - cx, y + 0.5 - cy) < r) walkable[y * W + x] = 0;
  };
  // ---- Der große Hügel mit dem Loch zur Ameisenhölle
  S.push({ kind: 'anthill', x: ANTHILL.x, y: ANTHILL.y, w: ANTHILL.d, h: ANTHILL.d, face: 0, variant: 1, label: 'Ameisenhölle' });
  blockRound(ANTHILL.x, ANTHILL.y, ANTHILL.d * 0.52);
  for (let x = 34; x <= 35; x++) for (let y = 55; y <= 58; y++) {
    walkable[y * W + x] = 1;
    if (y > 55) ground[y * W + x] = Ground.Path;
  }
  map.exits.push({ x0: 34, y0: 55, x1: 35, y1: 55, to: 'hoelle1', tx: HOELLE1_TOP.x, ty: HOELLE1_TOP.y, dir: HOELLE1_TOP.dir });
  for (const [x, y, d, face] of SMALL_HILLS) {
    S.push({ kind: 'anthill', x, y, w: d, h: d, face, label: 'Ameisenhügel' });
    blockRound(x, y, d * 0.5);
  }
  for (const [x, y, d] of MESAS) {
    S.push({ kind: 'mesa', x, y, w: d, h: d });
    blockRound(x, y, d * 0.52);
  }
  // ---- Gerippe: Wirbelsäule von West nach Ost, Rippenbögen, unter denen man hindurchgeht
  S.push({ kind: 'ribs', x: BONES.x, y: BONES.y, w: 13, h: 6 });
  blockRound(BONES.x - 8, BONES.y, 1.7);
  for (let k = 0; k < 6; k++) for (const sd of [-1, 1]) {
    const x = Math.floor(BONES.x - 5 + k * 2.1), y = Math.floor(BONES.y + sd * (2.9 - Math.abs(k - 2) * 0.25));
    walkable[y * W + x] = 0;
  }
  // ---- Felsbögen: nur die Füße sperren
  for (const [x, y] of [[21, 38], [47, 28]] as const) {
    S.push({ kind: 'rockarch', x, y, w: 6, h: 2 });
    blockRound(x - 2.6, y, 1.1);
    blockRound(x + 2.6, y, 1.1);
  }
  const sign = (x: number, y: number, label: string): void => {
    S.push({ kind: 'signpost', x, y, w: 1, h: 1, face: 0, label });
    walkable[y * W + x] = 0;
  };
  sign(36, 6, 'Glutsaum');
  sign(39, 34, 'Wolfsfelsen');
  sign(38, 60, 'Ameisenhölle');

  const hidesSign = (x: number, y: number): boolean => S.some((o) => o.kind === 'signpost' && x >= o.x - 1 && x <= o.x + 4 && y >= o.y - 1 && y <= o.y + 4);
  const busy = (x: number, y: number): boolean => [...MESAS, ...SMALL_HILLS].some(([a, b, d]) => Math.hypot(x - a, y - b) < d * 0.5 + 1.2) || Math.hypot(x - ANTHILL.x, y - ANTHILL.y) < 7.5 || (Math.abs(x - BONES.x) < 10.5 && Math.abs(y - BONES.y) < 4.5) || Math.hypot(x - 21, y - 38) < 5 || Math.hypot(x - 47, y - 28) < 5;
  scatterTrees(
    map,
    seed + 1610,
    (x, y, g) => {
      const px = x + 0.5, py = y + 0.5, e = ell(px, py, OASIS);
      if (hidesSign(x, y) || busy(px, py) || distTo(px, py, PATH) < 2.2) return 0;
      if (e > 1.1 && e < 2.9) return 0.4;
      if (ell(px, py, ROCKS) < 1.1) return 0.02;
      return g === Ground.Sand ? 0.05 : 0.012;
    },
    (x, y) => (ell(x + 0.5, y + 0.5, OASIS) < 2.9 ? 8 : hash2(x, y, seed + 1611) < 0.75 ? 9 : 11),
  );
  rim(map, seed + 1612, (x, y) => y < 2 && x >= 30 && x <= 37, () => 'sandrock');

  for (let k = 0; k < 230; k++) {
    const x = rng.int(2, W - 3), y = rng.int(2, H - 3), i = y * W + x, g = ground[i];
    if (!walkable[i] || g === Ground.Path) continue;
    const r = rng.next();
    const kind = g === Ground.Grass ? (r < 0.5 ? 'fern' : 'bush') : g === Ground.Steppe ? 'drygrass' : ell(x, y, ROCKS) < 1 ? (r < 0.45 ? 'bones' : 'rock') : r < 0.35 ? 'drygrass' : r < 0.55 ? 'cactusball' : r < 0.7 ? 'bones' : r < 0.85 ? 'rock' : 'sandrock';
    if (kind === 'sandrock') {
      if ([i - 1, i + 1, i - W, i + W].some((j) => !walkable[j])) continue;
      walkable[i] = 0;
    }
    map.decorations.push({ x: x + 0.5 + rng.range(-0.3, 0.3), y: y + 0.5 + rng.range(-0.3, 0.3), kind, scale: rng.range(0.75, 1.4), rot: rng.range(0, 6.28) });
  }
  walkable[idx(map, DUENENMEER_HILL.x, DUENENMEER_HILL.y)] = 1;

  const [a, b] = edgeExit(map, 'n', 'glutsaum', GLUTSAUM_SOUTH);
  map.outside.zones.push({ x0: a, y0: -4, x1: b + 1, y1: 0, ground: Ground.Path });
  backdropTrees(map, seed + 1620, 0.03, () => 9, (x, y) => y < 0 && x >= a - 1 && x <= b + 1);
  map.view = { x0: 0, y0: 0, x1: W, y1: H };

  map.spawns = [
    { id: 'wuestenwolf', count: 6 },
    { id: 'duenenschakal', count: 4 },
    { id: 'glutwolf', count: 3 },
    { id: 'glutwolf', count: 3, area: DUENENMEER_AREAS.rocks },
    { id: 'sandameise', count: 5, area: DUENENMEER_AREAS.hill },
    { id: 'feuerameise', count: 5, area: DUENENMEER_AREAS.hill },
    { id: 'fahlmaehne', count: 1, area: DUENENMEER_AREAS.rocks },
  ];
  return map;
}
