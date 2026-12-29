// Die Klapperschlucht: westlich vom Irrlichtmoor. Zwei Schluchten schneiden das Hochland in drei
// Tafeln. Der Hauptweg führt über drei Hängebrücken; Böen fegen die Schlucht entlang, vorher
// klappern die Windspiele aus Knochen. Im Norden schwebt ein Korb am Seil hinüber, im Süden führt
// die Klamm unten herum: windstill, aber dort hausen die Klapperbeine. Zwischen den Schluchten, auf
// einer Tafel ganz im Norden, liegt der Horst der Schluchtharpyie.

import { type Ellipse, type P, distTo, edgeExit, ell, emptyField, logLine, plantTree, smooth } from './fieldkit.js';
import { IRRLICHTMOOR_WEST } from './links.js';
import { Ground, type MapData, idx } from './map.js';
import { Rng, fbm, hash2 } from './rng.js';

const W = 72, H = 72, SEED = 1907;
/** Höhe des Flusses unten in der Schlucht */
export const CANYON_RIVER = -8.6;
/** Laufhöhe der Brücken an ihren Enden */
export const CANYON_DECK = 0.06;

const CANYON_A: P[] = [[54, -40], [51, -2], [48, 10], [50, 22], [49, 35], [51, 47], [49, 61]];
const CANYON_B: P[] = [[16, -40], [22, 0], [20, 13], [23, 26], [22, 37], [24, 49], [23, 61]];
/** Seitenschlucht: trennt den Horst vom Hauptweg */
const CANYON_N: P[] = [[49, 20], [42, 21.5], [35, 20.5], [28, 21.5], [21, 20]];
/** Die Klamm: im Osten hinunter, unten herum, im Westen wieder herauf */
export const KLAMM: P[] = [[62, 41], [62, 56], [56, 60.5], [48, 61], [36, 59.5], [24, 61], [14, 60.5], [9.5, 56], [9.5, 41]];
const NEEDLE = { x: 49.3, y: 35.5, r: 2.9 };
/** Felsnadeln in der Schlucht, nur zum Ansehen: x, y, Radius, Höhe der Spitze */
const SPIRES: [number, number, number, number][] = [[47.6, 6, 1.5, -2.2], [51.2, 17.5, 1.2, -4], [49.5, 45.5, 1.6, -2.6], [21.5, 8, 1.7, -3], [23.6, 45.6, 1.7, -1.8], [21.4, 29.5, 1.3, -3.6], [40, 21.4, 1.0, -3.4], [29.5, 21.4, 1.1, -2.6], [50.4, 27.4, 1.1, -5], [20.6, 19, 1.4, -4.6]];

const EAST_PATH: P[] = [[72, 36], [66, 36.5], [60, 35.5], [54, 35.5]];
const MID_PATH: P[] = [[44, 35.5], [39, 35], [34, 37], [28, 37.5]];
const WEST_PATH: P[] = [[16, 37.5], [10, 37], [5, 36], [0, 36]];
const SIDE_PATHS: P[][] = [[[61, 35.5], [62, 41], [62, 56]], [[10, 37], [9.5, 41], [9.5, 56]], [[36, 36], [35.5, 30], [36, 25]], [[36, 17], [36, 12]], [[62, 36], [62.5, 26], [60, 17], [59, 5]], [[9, 37], [9, 26], [11, 17], [12, 5]]];
const WAYS = [EAST_PATH, MID_PATH, WEST_PATH, ...SIDE_PATHS];
const HORST: Ellipse = { x: 36, y: 9.5, rx: 6.5, ry: 5.2 };

const wayDist = (x: number, y: number): number => Math.min(...WAYS.map((w) => distTo(x, y, w)));

/**
 * Geländehöhe an einer beliebigen Stelle, auch außerhalb der Karte: Hochland bei 0, Schluchten bis
 * unter den Fluss, die Klamm bei −4. Server und Client nutzen dieselbe Funktion (die Darstellung
 * tastet sie feiner ab, damit die Felswände Stufen und Kanten haben).
 */
export function canyonHeight(x: number, y: number): number {
  const wob = (fbm(x * 0.32 + 50, y * 0.32 + 50, SEED + 1401, 3) - 0.5) * 2;
  // Der Süden liegt tiefer, sonst verdeckt der Rand die Klamm
  const top = -2.5 * smooth(61.5, 64.5, y + wob * 0.8);
  const dw = wayDist(x, y);
  let h = top + (fbm(x * 0.1 + 20, y * 0.1 + 20, SEED + 1402, 3) - 0.5) * 1.1 * smooth(1.5, 5, dw);
  // Abstand hinter der Kante (positiv: in der Schlucht)
  const into = Math.max(5.4 - distTo(x, y, CANYON_A), 6 - distTo(x, y, CANYON_B), 3.4 - distTo(x, y, CANYON_N)) + wob * 0.75;
  if (into > 0) {
    const cut = 9.6 * (0.62 * smooth(0, 1.1, into) + 0.38 * smooth(1.1, 3, into));
    h -= cut;
    // Gesimse: harte Schichten stehen als Stufen vor
    const step = Math.round(h / 1.55) * 1.55;
    h += (step - h) * 0.62 * smooth(0.25, 0.7, into);
  }
  const nd = Math.hypot(x - NEEDLE.x, y - NEEDLE.y) + wob * 0.25;
  if (nd < NEEDLE.r + 1.4) h = Math.max(h, -9.6 * smooth(NEEDLE.r - 0.35, NEEDLE.r + 1.3, nd));
  for (const [sx, sy, r, t] of SPIRES) {
    const d = Math.hypot(x - sx, y - sy) + wob * 0.3;
    if (d < r + 1.2) h = Math.max(h, t - (9.8 + t) * smooth(r * 0.35, r + 1.1, d));
  }
  // Klamm: eigener Boden, an den Enden Rampen hinauf aufs Hochland
  const kd = distTo(x, y, KLAMM) + wob * 0.3;
  if (kd < 5) {
    const floor = -4 * smooth(43, 56, y);
    h = floor + (h - floor) * smooth(2.5, 3.9, kd);
  }
  return h;
}

export interface RopeBridge { r: [number, number, number, number]; along: boolean; sag: number }
/** Hängebrücke zwischen zwei Kanten: sucht von der Mitte aus festen Boden und liegt je eine Zelle auf. */
function bridge(along: boolean, side: number, mid: number, sag: number): RopeBridge {
  const dry = (k: number): boolean => [0, 1, 2].every((s) => [0, 1].every((e) => canyonHeight(...((along ? [k + e, side + s] : [side + s, k + e]) as P)) > -0.35));
  const end = (dir: number): number => {
    let k = mid;
    while (!dry(k)) if (Math.abs((k += dir) - mid) > 14) throw new Error(`Brücke bei ${side}/${mid} findet keine Kante`);
    return k;
  };
  const a = end(-1), b = end(1);
  return { r: along ? [a, side, b, side + 1] : [side, a, side + 1, b], along, sag };
}
/** Ost: zwei kurze Brücken über die Nadel, West: die lange, Nord: hinüber zum Horst */
export const CANYON_BRIDGES: RopeBridge[] = [bridge(true, 35, 53, 0.35), bridge(true, 35, 45, 0.35), bridge(true, 37, 22, 0.95), bridge(false, 35, 21, 0.45)];

/** Der sichere Hauptweg von Ost nach West */
export const CANYON_ROUTE: P[] = [...EAST_PATH, ...MID_PATH, ...WEST_PATH];
/** Seil des Korbs: Station Ost, Station West (Mitte der Plattformen) */
export const CANYON_CABLE: [P, P] = [[57.5, 3.5], [13.5, 3.5]];

export const CANYON_AREAS = {
  east: [57, 22, 69, 48] as [number, number, number, number],
  mid: [29, 26, 43, 46] as [number, number, number, number],
  west: [3, 22, 15, 48] as [number, number, number, number],
  north: [57, 7, 68, 20] as [number, number, number, number],
  northWest: [4, 7, 14, 20] as [number, number, number, number],
  klamm: [12, 58, 58, 63] as [number, number, number, number],
  horst: [30, 5, 42, 14] as [number, number, number, number],
};

export function generateKlapperschlucht(): MapData {
  const seed = SEED;
  const map = emptyField('klapperschlucht', 'Klapperschlucht', W, H, { x: 70, y: 36 }, Ground.Steppe);
  map.mood = 'schlucht';
  map.waterLevel = -50;
  map.outsideHeight = -12;
  map.outside = { ground: Ground.Rock, zones: [] };
  map.decks = [];
  const { ground, walkable, heights } = map, rng = new Rng(seed + 1400), hw = W + 1, S = map.structures;
  for (let y = 0; y <= H; y++) for (let x = 0; x <= W; x++) heights[y * hw + x] = canyonHeight(x, y);

  // ---- Boden: trockene Heide auf den Tafeln, nackter Fels an den Kanten, unten in der Klamm Geröll
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const i = y * W + x, px = x + 0.5, py = y + 0.5;
    const c = [heights[y * hw + x], heights[y * hw + x + 1], heights[(y + 1) * hw + x], heights[(y + 1) * hw + x + 1]];
    const lo = Math.min(...c), hi = Math.max(...c), kd = distTo(px, py, KLAMM), low = kd < 2.6 && py > 43;
    if (low ? hi - lo > 1.1 : lo < -0.8 || hi - lo > 0.8) walkable[i] = 0;
    if (py > 64) walkable[i] = 0;
    const edge = lo < -0.35 && !low;
    if (low) ground[i] = py > 55 ? (fbm(px * 0.3, py * 0.3, seed + 1403, 2) > 0.62 ? Ground.Rock : kd < 1.1 ? Ground.Path : Ground.Cracked) : kd < 1.1 ? Ground.Path : Ground.Rock;
    else if (edge) ground[i] = Ground.Rock;
    else if (wayDist(px, py) < 1.15) ground[i] = Ground.Path;
    else {
      const near = canyonHeight(px + 1.6, py) < -1 || canyonHeight(px - 1.6, py) < -1 || canyonHeight(px, py + 1.6) < -1 || canyonHeight(px, py - 1.6) < -1;
      const n = fbm(px * 0.17, py * 0.17, seed + 1404, 2);
      ground[i] = near ? (n > 0.5 ? Ground.Rock : Ground.Cracked) : ell(px, py, HORST) < 0.75 ? Ground.Rock : n > 0.52 ? Ground.Heath : Ground.Steppe;
    }
  }

  S.push({ kind: 'canyonshell', x: 0, y: 0, w: 0, h: 0 });
  // ---- Hängebrücken
  for (const { r: [x0, y0, x1, y1], along, sag } of CANYON_BRIDGES) {
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) { walkable[idx(map, x, y)] = 1; }
    map.decks.push({ x0: x0 + (along ? 0.5 : 0.05), y0: y0 + (along ? 0.05 : 0.5), x1: x1 + (along ? 0.5 : 0.95), y1: y1 + (along ? 0.95 : 0.5), h: CANYON_DECK, sag, along });
    S.push({ kind: 'ropebridge', x: x0, y: y0, w: x1 - x0 + 1, h: y1 - y0 + 1, z: CANYON_DECK, z2: sag });
  }
  const onBridge = (x: number, y: number, pad = 0): boolean => CANYON_BRIDGES.some(({ r }) => x >= r[0] - pad && x <= r[2] + 1 + pad && y >= r[1] - pad && y <= r[3] + 1 + pad);
  const put = (s: MapData['structures'][number], solid = true): void => {
    S.push(s);
    if (solid) for (let y = Math.floor(s.y); y < s.y + s.h; y++) for (let x = Math.floor(s.x); x < s.x + s.w; x++) walkable[idx(map, x, y)] = 0;
  };

  // ---- Seilkorb mit zwei Stationen, das Lager der Seilerin, Horst, Knochen und Felsbrücken in der Klamm
  const [ea, we] = CANYON_CABLE;
  put({ kind: 'cableway', x: ea[0], y: ea[1], w: we[0] - ea[0], h: 0 }, false);
  for (const [x, y, f] of [[ea[0], ea[1], 2], [we[0], we[1], 6]] as const) put({ kind: 'basketpost', x: x - 1.5 + (f === 2 ? 2 : -2), y: y - 1.5, w: 3, h: 3, face: f });
  put({ kind: 'ropecamp', x: 63, y: 29, w: 4, h: 3 });
  put({ kind: 'harpynest', x: HORST.x, y: HORST.y - 1.8, w: 0, h: 0 }, false);
  for (let y = 5; y <= 9; y++) for (let x = 34; x <= 38; x++) walkable[idx(map, x, y)] = 0;
  for (const [x, v] of [[42, 0], [30.5, 1]] as const) put({ kind: 'rockbridge', x, y: 55.4, w: 3, h: 10, variant: v }, false);
  for (const [x, y, v] of [[53, 62, 0], [39, 58, 1], [20, 62, 2], [33, 62, 3]] as const) put({ kind: 'bonepile', x, y, w: 1, h: 1, variant: v });
  put({ kind: 'canyonfall', x: 41, y: 17.6, w: 1.7, h: 0 }, false);
  // Windspiele aus Knochen: sie klappern, kurz bevor eine Böe kommt
  for (const [x, y] of [[56, 33], [43, 38], [30, 35], [14, 40], [33, 26], [34, 16], [59, 38], [8, 34]] as const) put({ kind: 'bonechime', x, y, w: 1, h: 1, variant: (x + y) % 2 });
  const sign = (x: number, y: number, label: string): void => put({ kind: 'signpost', x, y, w: 1, h: 1, face: 0, label });
  sign(65, 34, 'Klapperschlucht');
  sign(60, 40, 'Klamm: unten herum');
  sign(63, 25, 'Seilkorb');
  sign(37, 27, 'Horst! Lebensgefahr');
  sign(5, 33, 'Weg versperrt');

  // ---- Windschiefe Kiefern und Felsen auf den Tafeln
  const clear = (x: number, y: number): boolean => wayDist(x, y) > 1.9 && !onBridge(x, y, 1.6) && !S.some((s) => s.w > 0 && s.kind !== 'ropebridge' && s.kind !== 'rockbridge' && x > s.x - 1.5 && x < s.x + s.w + 1.5 && y > s.y - 1.5 && y < s.y + s.h + 2);
  for (let y = 2; y < H - 2; y++) for (let x = 2; x < W - 2; x++) {
    const i = idx(map, x, y), k = hash2(x, y, seed + 1410), px = x + 0.5, py = y + 0.5;
    if (!walkable[i] || !walkable[i - 1] || !walkable[i - W] || !clear(px, py) || distTo(px, py, KLAMM) < 3.5 || ell(px, py, HORST) < 1.3) continue;
    if (k > 0.955) plantTree(map, x, y, seed, 14, 0.8 + hash2(x, y, seed + 1411) * 0.55);
    else if (k > 0.925) { map.decorations.push({ x: px, y: py, kind: 'redrock', scale: 0.8 + hash2(x, y, seed + 1412) * 0.9, rot: k * 90 }); walkable[i] = 0; }
  }
  // Der Wind hat alle Kiefern in dieselbe Richtung gekämmt
  for (const t of map.trees) t.rot = (hash2(Math.floor(t.x), Math.floor(t.y), seed + 1415) - 0.5) * 0.9;
  for (let y = 1; y < H - 1; y++) for (let x = 1; x < W - 1; x++) {
    const i = idx(map, x, y), px = x + rng.range(0.15, 0.85), py = y + rng.range(0.15, 0.85), k = rng.next();
    if (!walkable[i] || onBridge(px, py, 0.3) || wayDist(px, py) < 1.2) continue;
    const g = ground[i];
    if (g === Ground.Steppe || g === Ground.Heath) { if (k < 0.3) map.decorations.push({ x: px, y: py, kind: k < 0.09 ? 'thyme' : 'featherhay', scale: rng.range(0.8, 1.5), rot: rng.range(0, 6.28) }); }
    else if (k < 0.13) map.decorations.push({ x: px, y: py, kind: k < 0.03 ? 'bone' : 'rubble', scale: rng.range(0.7, 1.4), rot: rng.range(0, 6.28) });
  }

  // ---- Rand: Felsen, nur im Osten und Westen offen
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const i = idx(map, x, y);
    if (Math.min(x, y, W - 1 - x, H - 1 - y) > 1 || ground[i] === Ground.Path) continue;
    if (walkable[i] && (x + y) % 2 === 0) map.decorations.push({ x: x + 0.5, y: y + 0.5, kind: 'redrock', scale: 1.1 + hash2(x, y, seed + 1413) * 0.8, rot: hash2(x, y, seed + 1414) * 6.28 });
    walkable[i] = 0;
  }
  // ---- Übergänge: im Osten ins Irrlichtmoor. Im Westen geht es einmal auf die Schwebenden Weiden;
  // bis dahin liegen dort umgestürzte Kiefern quer über dem Weg
  const [east0, east1] = edgeExit(map, 'e', 'irrlichtmoor', IRRLICHTMOOR_WEST);
  map.outside.zones.push({ x0: W, y0: east0, x1: W + 80, y1: east1 + 1, ground: Ground.Path }, { x0: -80, y0: 35, x1: 0, y1: 37, ground: Ground.Path });
  logLine(map, [2.6, 33.4], [3.1, 38.6], 1.2);
  logLine(map, [1.4, 34], [1.9, 38], 1);
  for (let y = 0; y < H; y++) for (let x = 0; x < 3; x++) walkable[idx(map, x, y)] = 0;

  // ---- Bewohner: am Hauptweg nur friedliche Echsen, alles andere im Norden, in der Klamm und am Horst
  map.monsters = true;
  const A = CANYON_AREAS;
  map.spawns = [
    { id: 'geroellechse', count: 5, area: A.east },
    { id: 'geroellechse', count: 4, area: A.mid },
    { id: 'geroellechse', count: 4, area: A.west },
    { id: 'kluftwaran', count: 4, area: A.north },
    { id: 'kluftwaran', count: 3, area: A.northWest },
    { id: 'klapperbein', count: 7, area: A.klamm },
    { id: 'knochenschuetze', count: 4, area: A.klamm },
    { id: 'klapperbein', count: 2, area: A.horst },
    { id: 'schluchtharpyie', count: 1, area: A.horst },
  ];
  // Seilerin Tilda an ihrem Lager, die Korbleute an den Stationen
  for (const [x, y, dir, shop] of [[64, 33, 0, 'tilda'], [61, 5, 1, 'kord'], [9, 5, 7, 'hilke']] as const) {
    map.npcs.push({ x, y, dir, shop });
    walkable[idx(map, x, y)] = 0;
  }
  map.view = { x0: 0, y0: 0, x1: W, y1: H };
  return map;
}
