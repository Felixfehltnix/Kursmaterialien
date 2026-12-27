// Das Irrlichtmoor: westlich vom Käferwald. Schwarzes Wasser, Moosinseln und schmale Stege im Nebel.
// Der sichere Hauptweg führt von Osten über Wiebkes Hütte, die Alte Weide und die Krötenbank nach
// Westen zur Klapperschlucht; blaue Irrlichter ziehen dort entlang. Grüne Irrlichter locken auf
// Stege, die nur zu ihren Verstecken führen. Morsche Bohlen kürzen ab, sinken aber unter einem weg.

import { type Ellipse, type P, backdropTrees, distTo, edgeExit, ell, emptyField, isWay, logLine, plantTree, smooth } from './fieldkit.js';
import { KAEFERWALD_WEST } from './links.js';
import { Ground, type MapData, idx } from './map.js';
import { Rng, fbm, hash2 } from './rng.js';

const W = 72;
const H = 72;
/** Höhe der Stege */
export const MOOR_DECK = 0.3;

const HUT: Ellipse = { x: 49, y: 35.5, rx: 6.4, ry: 5 };
const WILLOW: Ellipse = { x: 33, y: 29.5, rx: 6.6, ry: 5.2 };
const BANK: Ellipse = { x: 21, y: 41, rx: 5.4, ry: 4.4 };
const TOWER: Ellipse = { x: 37, y: 12, rx: 6.2, ry: 4.4 };
const LURE_N: Ellipse = { x: 57, y: 14.5, rx: 4.4, ry: 3.6 };
const LURE_S: Ellipse = { x: 60, y: 57, rx: 4.6, ry: 3.6 };
const TOADS: Ellipse = { x: 42, y: 56, rx: 7.2, ry: 5 };
const BOSS: Ellipse = { x: 16, y: 60, rx: 8.6, ry: 6 };
const ISLANDS = [HUT, WILLOW, BANK, TOWER, LURE_N, LURE_S, TOADS, BOSS];

const SEED = 1907;
/** Wie viel Land hier aus dem Wasser ragt (0–1): Inseln, Ufer im Osten und Westen, Saum im Norden und Süden */
function land(x: number, y: number): number {
  const wob = (fbm(x * 0.2, y * 0.2, SEED + 1201, 3) - 0.5) * 2;
  let l = 0;
  for (const e of ISLANDS) l = Math.max(l, 1 - smooth(0.82, 1.2, Math.sqrt(ell(x, y, e)) + wob * 0.13));
  l = Math.max(l, smooth(59.5, 62.5, x + wob * 1.8), 1 - smooth(8, 11, x + wob * 1.8));
  return Math.max(l, 1 - smooth(2.2, 4.6, Math.min(y, H - y) + wob * 1.2));
}
/** Ab diesem Wert liegt der Boden über dem Wasser */
const SHORE = 0.77;

/**
 * Stege: x0, y0, x1, y1 (Zellen, einschließlich); `sink` = morsche Bohlen. `free` sagt, welche Enden
 * (Anfang, Ende) auf Land führen: Dort endet der Steg genau eine Zelle hinter der Uferlinie und liegt
 * auf einer flachen Landzunge auf. Die anderen Enden stoßen an einen Steg.
 */
interface Pier { r: [number, number, number, number]; sink?: boolean; free: [boolean, boolean] }
function pier(x0: number, y0: number, x1: number, y1: number, o: Partial<Pier> = {}): Pier {
  const r: Pier['r'] = [x0, y0, x1, y1], free = o.free ?? [true, true], along = x1 - x0 >= y1 - y0;
  const [a, b] = along ? [x0, x1] : [y0, y1], side = along ? y0 + 1 : x0 + 1, mid = Math.floor((a + b) / 2);
  const dry = (k: number): boolean => [-0.5, 0.5].every((q) => (along ? land(k + 0.5, side + q) : land(side + q, k + 0.5)) >= SHORE);
  [-1, 1].forEach((dir, n) => {
    if (!free[n]) return;
    let k = mid;
    while (!dry(k)) if (Math.abs((k += dir) - mid) > 40) throw new Error(`Steg ${r} findet kein Ufer`);
    // Zu weit weg heißt: an der gemeinten Insel vorbeigelaufen
    if (Math.abs(k - (n ? b : a)) > 6) throw new Error(`Steg ${r} verfehlt seine Insel`);
    r[(along ? 0 : 1) + n * 2] = k;
  });
  return { r, free, sink: o.sink };
}
export const MOOR_PIERS: Pier[] = [
  // Hauptweg
  pier(54, 36, 62, 37), pier(37, 32, 44, 33), pier(28, 32, 29, 41, { free: [true, false] }), pier(25, 40, 27, 41, { free: [true, false] }), pier(8, 40, 17, 41),
  // Nach Norden zum versunkenen Glockenturm
  pier(34, 15, 35, 26),
  // Lockstege der grünen Irrlichter
  pier(50, 15, 51, 32, { free: [false, true] }), pier(52, 15, 54, 16, { free: [false, true] }), pier(48, 56, 57, 57),
  // Nach Süden zu den Kröten und zum Schlammloch
  pier(47, 39, 48, 53), pier(23, 57, 36, 58), pier(19, 44, 20, 56),
  // Morsche Abkürzungen: von der Hütte quer durchs Moor und vom Irrlichtversteck zum Turm
  pier(25, 43, 46, 44, { sink: true, free: [true, false] }), pier(42, 12, 53, 13, { sink: true }),
];

/** Der sichere Weg von Ost nach West: hier ziehen die blauen Irrlichter entlang */
export const MOOR_ROUTE: P[] = [[70, 36], [63, 37], [54, 37], [49, 36.5], [44, 33], [37, 33], [31, 32], [29, 34], [29, 41], [21, 41], [9, 41], [3, 38]];
/** Hierhin locken die grünen */
export const MOOR_LURES: P[][] = [
  [[50, 33], [51, 25], [51, 16], [57, 15]],
  [[44, 57], [50, 57], [60, 57]],
];

const EAST_PATH: P[] = [[72, 36], [66, 36], [62, 37]];
const WEST_PATH: P[] = [[9, 41], [5, 39], [0, 38]];

/** Wo Wiebke steht: vor den Stufen ihrer Hütte */
export const WIEBKE_SPOT = { x: 49, y: 33 };

/** Liegt hier eine morsche Bohle? */
export function sinkingPlank(x: number, y: number): boolean {
  return MOOR_PIERS.some(({ r, sink }) => sink && x >= r[0] && x <= r[2] && y >= r[1] && y <= r[3]);
}
/** So lange trägt eine morsche Bohle, wenn man auf ihr stehen bleibt (ms) */
export const SINK_MS = 4000;

export const MOOR_AREAS = {
  hut: [44, 31, 54, 40] as [number, number, number, number],
  willow: [27, 25, 39, 34] as [number, number, number, number],
  bank: [16, 37, 26, 45] as [number, number, number, number],
  tower: [31, 8, 43, 16] as [number, number, number, number],
  lureN: [53, 11, 61, 18] as [number, number, number, number],
  lureS: [56, 54, 64, 60] as [number, number, number, number],
  toads: [35, 51, 49, 61] as [number, number, number, number],
  boss: [8, 54, 24, 66] as [number, number, number, number],
  east: [60, 24, 70, 48] as [number, number, number, number],
  west: [2, 24, 9, 52] as [number, number, number, number],
};

export function generateIrrlichtmoor(): MapData {
  const seed = SEED;
  const map = emptyField('irrlichtmoor', 'Irrlichtmoor', W, H, { x: 70, y: 36 }, Ground.Bog);
  map.mood = 'moor';
  map.waterLevel = -0.12;
  map.decks = [];
  const { ground, walkable, heights } = map;
  const rng = new Rng(seed + 1200);

  // ---- Höhen: überall Wasser, daraus ragen Inseln, die Ufer im Osten und Westen und ein Saum
  for (let y = 0; y <= H; y++) for (let x = 0; x <= W; x++) {
    // kleine Bülten, nur zum Ansehen
    const l = Math.max(land(x, y), fbm(x * 0.33 + 40, y * 0.33, seed + 1202, 2) > 0.7 ? 0.62 : 0), bump = (fbm(x * 0.16, y * 0.16, seed + 1203, 2) - 0.5) * 0.7;
    let h = -1.15 + l * (1.35 + Math.max(0, bump) * l);
    if (distTo(x, y, EAST_PATH) < 2 || distTo(x, y, WEST_PATH) < 2) h = Math.max(0.16, Math.min(h, 0.3));
    heights[y * (W + 1) + x] = x === 0 || y === 0 || x === W || y === H ? 0.1 : h;
  }

  // Unter den Stegen bleibt Wasser, an den Enden läuft das Land als flache Zunge bis knapp unter die Bohlen
  const hw = W + 1;
  for (const { r: [x0, y0, x1, y1], sink, free } of MOOR_PIERS) {
    const along = x1 - x0 >= y1 - y0, lo = along ? x0 : y0, hi = (along ? x1 : y1) + 1, mid = (along ? y0 : x0) + 1;
    const flat = MOOR_DECK - (sink ? 0.15 : 0.07);
    for (let y = 1; y < H; y++) for (let x = 1; x < W; x++) {
      const t = along ? x : y, b = Math.abs((along ? y : x) - mid), i = y * hw + x;
      if (b > 3.5 || t < lo - 5 || t > hi + 5) continue;
      if (b <= 1 && t >= lo + (free[0] ? 2 : 0) && t <= hi - (free[1] ? 2 : 0)) heights[i] = Math.min(heights[i], -0.5);
      for (const [n, a] of [lo - t, t - hi].entries()) {
        if (!free[n]) continue;
        const w = (1 - smooth(1.4, 3.2, b)) * smooth(-2, -1, a) * (1 - smooth(2.5, 4.5, a));
        heights[i] += (flat - heights[i]) * w;
      }
    }
  }

  // ---- Boden: Torf am Ufer, Moos weiter oben, schwarzes Wasser dazwischen
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const i = y * W + x, px = x + 0.5, py = y + 0.5;
    const h = (heights[y * hw + x] + heights[y * hw + x + 1] + heights[(y + 1) * hw + x] + heights[(y + 1) * hw + x + 1]) / 4;
    if (distTo(px, py, EAST_PATH) < 1.15 || distTo(px, py, WEST_PATH) < 1.15) ground[i] = Ground.Path;
    else if (h < map.waterLevel + 0.03) { ground[i] = Ground.Water; walkable[i] = 0; }
    else ground[i] = h > 0.16 && fbm(px * 0.22, py * 0.22, seed + 1204, 2) > (ell(px, py, BOSS) < 1.2 ? 0.66 : 0.43) ? Ground.Moss : Ground.Bog;
  }

  const S = map.structures;
  // ---- Stege: begehbar über dem Wasser. Morsche Bohlen sind einzelne Decks, damit sie sinken können
  for (const { r: [x0, y0, x1, y1], sink } of MOOR_PIERS) {
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) walkable[idx(map, x, y)] = 1;
    const along = x1 - x0 >= y1 - y0;
    if (sink) {
      for (let x = x0; x <= x1; x++) map.decks.push({ x0: x, y0: y0 + 0.1, x1: x + 1, y1: y1 + 0.9, h: MOOR_DECK - 0.08 });
      S.push({ kind: 'sinkpier', x: x0, y: y0, w: x1 - x0 + 1, h: y1 - y0 + 1, z: MOOR_DECK - 0.08 });
    } else {
      map.decks.push({ x0: x0 + (along ? 0 : 0.1), y0: y0 + (along ? 0.1 : 0), x1: x1 + (along ? 1 : 0.9), y1: y1 + (along ? 0.9 : 1), h: MOOR_DECK });
      S.push({ kind: 'pier', x: x0, y: y0, w: x1 - x0 + 1, h: y1 - y0 + 1, z: MOOR_DECK, z2: -1.3, variant: 2 });
    }
  }
  const onPier = (x: number, y: number, pad = 0): boolean => MOOR_PIERS.some(({ r }) => x >= r[0] - pad && x <= r[2] + 1 + pad && y >= r[1] - pad && y <= r[3] + 1 + pad);
  const put = (s: MapData['structures'][number], solid = true): void => {
    S.push(s);
    if (solid) for (let y = Math.floor(s.y); y < s.y + s.h; y++) for (let x = Math.floor(s.x); x < s.x + s.w; x++) walkable[idx(map, x, y)] = 0;
  };

  // ---- Wiebkes Hütte auf Stelzen, der schiefe Glockenturm im Wasser, Kähne, das Schlammloch
  put({ kind: 'moorhut', x: 44, y: 28, w: 5, h: 4 });
  put({ kind: 'belltower', x: 38, y: 7, w: 3, h: 3 });
  put({ kind: 'sunkboat', x: 55, y: 39, w: 3, h: 2, variant: 0 }, false);
  put({ kind: 'sunkboat', x: 13, y: 43, w: 3, h: 2, variant: 1 }, false);
  S.push({ kind: 'mudpool', x: BOSS.x - 4, y: BOSS.y - 2.4, w: 7, h: 4.4 });
  for (const [x, y] of [[35, 61.5], [48.5, 60], [39, 50], [52, 59.5]]) S.push({ kind: 'toadspawn', x, y, w: 1, h: 1 });
  const sign = (x: number, y: number, label: string): void => put({ kind: 'signpost', x, y, w: 1, h: 1, face: 0, label });
  sign(64, 34, 'Folge dem Blauen!');
  sign(24, 38, 'Klapperschlucht');
  sign(6, 36, 'Weg versperrt');
  sign(45, 53, 'Vorsicht, Kröten');
  // Laternen am Hauptweg: alle paar Schritte ein schiefer Pfahl mit blauem Licht
  for (const [x, y] of [[63, 38], [58, 35], [54, 38], [44, 34], [40, 31], [36, 34], [30, 35], [30, 39], [24, 42], [17, 39], [12, 42], [8, 39]]) put({ kind: 'moorlamp', x, y, w: 1, h: 1, variant: (x + y) % 2 }, !onPier(x + 0.5, y + 0.5));

  // ---- Irrlichter (nur zum Ansehen) und Nebelbänke
  S.push({ kind: 'wisproute', x: 0, y: 0, w: 0, h: 0, variant: 0 });
  for (let k = 0; k < MOOR_LURES.length; k++) S.push({ kind: 'wisproute', x: 0, y: 0, w: 0, h: 0, variant: k + 1 });
  for (let k = 0; k < 22; k++) S.push({ kind: 'mist', x: rng.range(4, W - 4), y: rng.range(5, H - 5), w: 0, h: 0, variant: k });

  // ---- Bäume: die Alte Weide in der Mitte, Weiden auf den Inseln, kahle Zypressen im Wasser
  const nearWay = (x: number, y: number): boolean => onPier(x, y, 1.1) || Math.min(distTo(x, y, EAST_PATH), distTo(x, y, WEST_PATH), distTo(x, y, MOOR_ROUTE)) < 2;
  const blocked = (x: number, y: number): boolean => S.some((s) => s.w > 0 && s.kind !== 'pier' && s.kind !== 'sinkpier' && x > s.x - 1.4 && x < s.x + s.w + 1.4 && y > s.y - 1.4 && y < s.y + s.h + 2.4);
  plantTree(map, 34, 27, seed, 12, 2.5);
  walkable[idx(map, 33, 27)] = walkable[idx(map, 35, 27)] = 0;
  for (let y = 2; y < H - 2; y++) for (let x = 2; x < W - 2; x++) {
    const px = x + 0.5, py = y + 0.5, i = idx(map, x, y), k = hash2(x, y, seed + 1210);
    if (nearWay(px, py) || blocked(px, py) || Math.hypot(px - 34.5, py - 27.5) < 4 || isWay(ground[i])) continue;
    if (ground[i] === Ground.Water) {
      if (k > 0.977) map.trees.push({ x: px, y: py, scale: 1.35 + hash2(x, y, seed + 1211) * 0.6, variant: 13, rot: k * 90 });
      continue;
    }
    const inner = ISLANDS.some((e) => ell(px, py, e) < 0.7);
    if (!walkable[i] || !walkable[i - 1] || !walkable[i - W]) continue;
    if (k > (inner ? 0.965 : 0.86)) plantTree(map, x, y, seed, hash2(x, y, seed + 1212) > 0.45 ? 12 : 13);
  }
  // Rand: dichter Saum aus Weiden und Zypressen
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    if (Math.min(x, y, W - 1 - x, H - 1 - y) > 1 || isWay(ground[idx(map, x, y)])) continue;
    if (walkable[idx(map, x, y)] && (x + y) % 2 === 0) plantTree(map, x, y, seed + 9, hash2(x, y, seed + 1213) > 0.5 ? 12 : 13);
    walkable[idx(map, x, y)] = 0;
  }

  // ---- Schilf an allen Ufern, Seerosen auf dem Wasser, Büsche, Stämme und Pilze auf den Inseln
  for (let y = 1; y < H - 1; y++) for (let x = 1; x < W - 1; x++) {
    const i = idx(map, x, y), px = x + rng.range(0.15, 0.85), py = y + rng.range(0.15, 0.85), k = rng.next();
    if (onPier(px, py, 0.25)) continue;
    const water = ground[i] === Ground.Water;
    const shore = [i - 1, i + 1, i - W, i + W].some((j) => (ground[j] === Ground.Water) !== water);
    if (shore && !isWay(ground[i]) && !nearWay(px, py) && k < 0.62) map.decorations.push({ x: px, y: py, kind: 'reed', scale: rng.range(0.8, 1.35), rot: rng.range(0, 6.28) });
    else if (shore && water && k < 0.35) map.decorations.push({ x: px, y: py, kind: 'reed', scale: rng.range(0.7, 1.05), rot: rng.range(0, 6.28) });
    else if (water && k > 0.93 && !onPier(px, py, 1.1)) map.decorations.push({ x: px, y: py, kind: 'lilypad', scale: rng.range(0.8, 1.5), rot: rng.range(0, 6.28) });
    else if (!water && walkable[i] && !nearWay(px, py) && ell(px, py, BOSS) > 0.6 && k > 0.86) map.decorations.push({ x: px, y: py, kind: k > 0.97 ? 'stump' : k > 0.93 ? 'glowshroom' : k > 0.9 ? 'mushroom' : 'fern', scale: rng.range(0.8, 1.4), rot: rng.range(0, 6.28) });
  }

  // ---- Übergänge und Kulisse
  const [ea, eb] = edgeExit(map, 'e', 'kaeferwald', KAEFERWALD_WEST);
  // Im Westen geht es einmal in die Klapperschlucht; bis dahin liegen umgestürzte Stämme quer über dem Weg
  const wa = 36, wb = 39;
  logLine(map, [3.4, 34.6], [3.9, 42.4], 1.3);
  logLine(map, [2.2, 35], [2.7, 41.4], 1.1);
  for (let y = 0; y < H; y++) for (let x = 0; x < 3; x++) walkable[idx(map, x, y)] = 0;
  map.outside.zones.push({ x0: W, y0: ea, x1: W + 80, y1: eb + 1, ground: Ground.Path }, { x0: -80, y0: wa, x1: 0, y1: wb + 1, ground: Ground.Path });
  backdropTrees(map, seed + 1220, 0.2, (x, y) => (hash2(x, y, seed + 1221) > 0.45 ? 12 : 13), (x, y) => (x >= W && y >= ea - 1 && y <= eb + 1) || (x < 0 && y >= wa - 1 && y <= wb + 1));
  // ---- Wiebke vor ihrer Hütte und die Gegner: am Hauptweg nur friedliche Kröten, alles andere abseits
  map.npcs.push({ x: WIEBKE_SPOT.x, y: WIEBKE_SPOT.y, dir: 0, shop: 'wiebke' });
  walkable[idx(map, WIEBKE_SPOT.x, WIEBKE_SPOT.y)] = 0;
  map.monsters = true;
  const A = MOOR_AREAS;
  map.spawns = [
    { id: 'moorkroete', count: 3, area: A.east }, { id: 'moorkroete', count: 2, area: A.willow }, { id: 'moorkroete', count: 3, area: A.bank }, { id: 'moorkroete', count: 2, area: A.west },
    { id: 'irrlicht', count: 3, area: A.lureN }, { id: 'irrlicht', count: 3, area: A.lureS }, { id: 'irrlicht', count: 1, area: A.tower },
    { id: 'moorlaterne', count: 2, area: A.tower }, { id: 'moorlaterne', count: 1, area: A.lureN }, { id: 'moorlaterne', count: 1, area: A.lureS },
    { id: 'feuerunke', count: 4, area: A.toads }, { id: 'moorkroete', count: 1, area: A.toads },
    { id: 'schlammschlucker', count: 1, area: A.boss },
  ];
  map.view = { x0: 0, y0: 0, x1: W, y1: H };
  return map;
}
