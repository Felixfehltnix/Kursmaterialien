// Der Moderbruch: feuchter Wald westlich von Perseia. Vom Westtor der Stadt führt ein Weg hinein,
// der Moosbach kommt unter der Stadtmauer hervor und fließt nach Westen. In der Mitte liegt die
// Totholzlichtung mit den Kuller- und Kugelkäfern, im Westen der Pilzgrund, im Süden der Weiher.
// Im Norden geht es in den Käferwald, im Westen in die Pilzwelt; der Weg nach Süden ist versperrt.
// Wie alle Karten aus dem Seed erzeugt, auf Server und Client gleich.

import { Ground, type MapData, type Structure, idx, inBounds, placeAppleTrees } from './map.js';
import { edgeExit } from './fieldkit.js';
import { KAEFERWALD_SOUTH, KANAL1_ARRIVAL, PILZWELT_EAST } from './links.js';
import { PERSEIA_WEST_ARRIVAL, generatePerseia } from './perseia.js';
import { Rng, fbm, hash2 } from './rng.js';

const W = 72;
const H = 72;

/** Ankunft im Moderbruch, von Perseias Westtor kommend: auf dem Weg vor dem Tor, Blick nach Westen */
export const MODERBRUCH_ENTRY = { x: 69, y: 27 };
/** Wo der Hutmacher Kuno steht */
export const HUTMAKER_SPOT = { x: 62, y: 10 };

type P = [number, number];
const PATH: P[] = [[72, 27.5], [63, 28], [54, 29.5], [46, 25], [36, 20.5], [24, 19], [12, 21], [0, 20]];
const SOUTH: P[] = [[47, 26], [44, 36], [41, 47], [38, 58], [35, 72]];
const NORTH: P[] = [[26, 19.2], [25, 12], [27, 5], [26, 0]];
/** Trampelpfad zum Hutmacher in der Nordostecke */
const TRAIL: P[] = [[60, 28.2], [61.5, 21], [62.5, 15], [62.5, 12.2]];
/** Pfad und Lichtung des Moosaltars in der Nordwestecke */
const ALTAR_TRAIL: P[] = [[12, 20.6], [11, 16], [10.5, 13.6]];
export const ALTAR = { x: 10.5, y: 9, r: 3.2 };
const ALTAR_GLADE = { x: 10.5, y: 9.2, rx: 6, ry: 5.2 };
/** Lichtung des Hutmachers */
const HUTMAKER = { x: 62.5, y: 9.5, rx: 6.5, ry: 5 };
const BACH: P[] = [[72, 49], [64, 49.5], [55, 51], [46, 48.5], [36, 48], [27, 47.5], [20, 47], [13, 50], [6, 57], [0, 61]];
const POND = { x: 20, y: 46, rx: 6.5, ry: 4.2 };
const DEADWOOD = { x: 32, y: 33, rx: 11, ry: 7.5 };
const PILZGRUND = { x: 11, y: 33, rx: 7, ry: 6 };
const EAST = { x: 62, y: 36, rx: 10, ry: 13 };
const RING = { x: 52, y: 58, r: 3 };
/** Kanaleingang am Nordufer des Bachs */
export const CULVERT = { x: 60, y: 46, w: 3, h: 2 };
/** Uralter Stamm quer über die Totholzlichtung */
const OLD_LOG: [P, P] = [[26, 30], [39, 36]];
/** Umgestürzter Baum, der den Weg nach Süden sperrt */
const BLOCKS: P[] = [[35.5, 69]];

/** Gebiete der Gegner (Zellen, x0, y0, x1, y1) */
export const MODERBRUCH_AREAS = {
  east: [52, 24, 70, 46] as [number, number, number, number],
  deadwood: [21, 26, 43, 40] as [number, number, number, number],
  pond: [11, 39, 30, 54] as [number, number, number, number],
  pilzgrund: [4, 27, 18, 39] as [number, number, number, number],
  pilzkreis: [48, 54, 57, 62] as [number, number, number, number],
};

const dist = (x: number, y: number, pts: P[]): number => {
  let best = Infinity;
  for (let i = 0; i < pts.length - 1; i++) {
    const [ax, ay] = pts[i], [bx, by] = pts[i + 1];
    const dx = bx - ax, dy = by - ay;
    const t = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy)));
    best = Math.min(best, Math.hypot(ax + dx * t - x, ay + dy * t - y));
  }
  return best;
};
const ell = (x: number, y: number, e: { x: number; y: number; rx: number; ry: number }): number => ((x - e.x) / e.rx) ** 2 + ((y - e.y) / e.ry) ** 2;

export function generateModerbruch(seed = 1907): MapData {
  const n = W * H;
  const ground = new Uint8Array(n);
  const walkable = new Uint8Array(n).fill(1);
  const heights = new Float32Array((W + 1) * (H + 1));
  const rng = new Rng(seed + 300);
  const isPath = (x: number, y: number): boolean => dist(x, y, PATH) < 1.15 || dist(x, y, SOUTH) < 1.0 || dist(x, y, NORTH) < 1.0 || dist(x, y, TRAIL) < 0.75 || dist(x, y, ALTAR_TRAIL) < 0.75;
  const isWater = (x: number, y: number): boolean => ell(x, y, POND) < 1 || dist(x, y, BACH) < 1.2;

  // ---- Boden
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const px = x + 0.5, py = y + 0.5, i = y * W + x;
    let g: Ground;
    const path = isPath(px, py), water = isWater(px, py);
    if (water && path) g = Ground.Wood; // Steg über den Bach
    else if (water) g = Ground.Water;
    else if (path) g = Ground.Path;
    else if (ell(px, py, POND) < 1.9 || dist(px, py, BACH) < 2.4) g = Ground.Moss; // Schlamm und Moos am Wasser
    else if (ell(px, py, DEADWOOD) < 1 || ell(px, py, PILZGRUND) < 1) g = fbm(px * 0.3, py * 0.3, seed + 81, 2) > 0.5 ? Ground.Moss : Ground.Grass;
    else if (ell(px, py, ALTAR_GLADE) < 1) g = fbm(px * 0.3, py * 0.3, seed + 85, 2) > 0.45 ? Ground.Moss : Ground.Grass;
    else if (ell(px, py, HUTMAKER) < 1) g = fbm(px * 0.3, py * 0.3, seed + 84, 2) > 0.6 ? Ground.Meadow : Ground.Grass;
    else if (ell(px, py, EAST) < 1) g = fbm(px * 0.2, py * 0.2, seed + 82, 2) > 0.55 ? Ground.Meadow : Ground.Grass;
    else g = fbm(px * 0.12, py * 0.12, seed + 83, 2) > 0.55 ? Ground.Moss : Ground.Forest;
    ground[i] = g;
    if (g === Ground.Water) walkable[i] = 0;
  }

  // ---- Höhen: sanfte Mulden, Bachbett und Weiher vertieft, Ränder eben
  for (let y = 0; y <= H; y++) for (let x = 0; x <= W; x++) {
    const border = Math.min(1, Math.min(x, y, W - x, H - y) / 5);
    let h = (fbm(x * 0.07, y * 0.07, seed + 90, 3) - 0.5) * 3.2 * border;
    // nur Bach und Weiher liegen unter dem Wasserspiegel, sonst stünden Mulden im Wald unter Wasser
    h = Math.max(h, -0.22);
    const dp = Math.min(dist(x, y, PATH), dist(x, y, SOUTH), dist(x, y, NORTH));
    if (dp < 4) h *= 0.3 + (dp / 4) * 0.7;
    const db = dist(x, y, BACH);
    if (db < 1.6) h = Math.min(h, db < 0.6 ? -0.8 : (-0.8 * (1.6 - db)) / 1.0);
    const p = ell(x, y, POND);
    if (p < 1.6) h = Math.min(h, -0.7 + Math.max(0, p - 1) * 1.2);
    // Steg: auf Weghöhe
    if (db < 1.8 && dist(x, y, SOUTH) < 1.6) h = 0.05;
    heights[y * (W + 1) + x] = h;
  }

  const map: MapData = {
    id: 'moderbruch',
    name: 'Moderbruch',
    width: W,
    height: H,
    heights,
    ground,
    walkable,
    trees: [],
    decorations: [],
    playerSpawn: { x: MODERBRUCH_ENTRY.x, y: MODERBRUCH_ENTRY.y },
    dummySpawns: [],
    waterLevel: -0.35,
    structures: [],
    exits: [],
    npcs: [],
    monsters: true,
    outside: { ground: Ground.Forest, zones: [] },
  };
  const block = (x: number, y: number): void => {
    if (inBounds(map, x, y)) walkable[idx(map, x, y)] = 0;
  };
  const free = (x: number, y: number): boolean => inBounds(map, x, y) && walkable[idx(map, x, y)] === 1;

  // ---- Bauwerke: Köhlerhütte und Kanalauslass
  const hut: Structure = { kind: 'house', x: 53, y: 38.5, w: 4, h: 3, face: 0, variant: 2, label: 'Verlassene Köhlerhütte' };
  map.structures.push(hut);
  for (let y = Math.floor(hut.y); y < hut.y + hut.h; y++) for (let x = hut.x; x < hut.x + hut.w; x++) block(x, y);
  // Kanaleingang: gemauerter Tunnel mit Gitter im Hügel am Nordufer des Bachs (später der Weg in die Unterstadt)
  map.structures.push({ kind: 'culvert', x: CULVERT.x, y: CULVERT.y, w: CULVERT.w, h: CULVERT.h, face: 0, label: 'Kanaleingang' });
  for (let y = CULVERT.y; y < CULVERT.y + CULVERT.h; y++) for (let x = CULVERT.x; x < CULVERT.x + CULVERT.w; x++) block(x, y);
  // Das Gitter steht offen: die mittlere Zelle unten in der Öffnung führt hinunter in die Kanäle
  walkable[idx(map, CULVERT.x + 1, CULVERT.y + CULVERT.h - 1)] = 1;
  map.exits.push({ x0: CULVERT.x + 1, y0: CULVERT.y + CULVERT.h - 1, x1: CULVERT.x + 1, y1: CULVERT.y + CULVERT.h - 1, to: 'kanal1', tx: KANAL1_ARRIVAL.x, ty: KANAL1_ARRIVAL.y, dir: KANAL1_ARRIVAL.dir });

  // Hutmacher Kuno: kleine Werkstatt-Hütte, davor die Werkbank, er selbst steht davor
  const shop: Structure = { kind: 'house', x: 61, y: 5, w: 4, h: 3, face: 0, variant: 1 };
  map.structures.push(shop, { kind: 'workbench', x: 57.5, y: 9.2, w: 2, h: 0.8 });
  for (let y = shop.y; y < shop.y + shop.h; y++) for (let x = shop.x; x < shop.x + shop.w; x++) block(x, y);
  for (let x = 57; x <= 60; x++) block(x, 9);
  map.npcs.push({ x: HUTMAKER_SPOT.x, y: HUTMAKER_SPOT.y, dir: 0, shop: 'hutmacher' });
  block(HUTMAKER_SPOT.x, HUTMAKER_SPOT.y);

  // Moosaltar: Steinkreis mit Altarstein (später Ort der Prüfungen zum Jobwechsel)
  map.structures.push({ kind: 'stonecircle', x: ALTAR.x, y: ALTAR.y, w: ALTAR.r * 2, h: ALTAR.r * 2, label: 'Moosaltar' });
  for (let i = 0; i < 7; i++) {
    const a = (i / 7) * Math.PI * 2 + 0.3;
    block(Math.floor(ALTAR.x + Math.cos(a) * ALTAR.r), Math.floor(ALTAR.y + Math.sin(a) * ALTAR.r));
  }
  block(Math.floor(ALTAR.x), Math.floor(ALTAR.y));

  // ---- Totholz: der uralte Stamm, umgestürzte Bäume und Stümpfe; Sperren auf den Wegen
  const logLine = (a: P, b: P, scale: number): void => {
    const len = Math.hypot(b[0] - a[0], b[1] - a[1]), rot = Math.atan2(b[1] - a[1], b[0] - a[0]);
    const steps = Math.ceil(len / 1.6);
    for (let k = 0; k <= steps; k++) {
      const x = a[0] + ((b[0] - a[0]) * k) / steps, y = a[1] + ((b[1] - a[1]) * k) / steps;
      map.decorations.push({ x, y, kind: 'log', scale, rot: -rot });
      block(Math.floor(x), Math.floor(y));
    }
  };
  logLine(OLD_LOG[0], OLD_LOG[1], 1.5);
  for (const [x, y, x2, y2] of [[24, 37, 28, 39], [37, 28, 41, 27], [8, 30, 12, 32], [13, 37, 16, 35], [29, 27, 31, 30]] as const) logLine([x, y], [x2, y2], 1.0);
  for (const [x, y] of [[27, 34], [36, 31], [41, 37], [22, 31], [10, 35], [14, 29], [33, 38], [24, 28]] as const) {
    map.decorations.push({ x: x + 0.5, y: y + 0.5, kind: 'stump', scale: 1.1, rot: hash2(x, y, seed) * 6.28 });
    block(x, y);
  }
  // Sperren: ein umgestürzter Baum quer über den Weg, daneben dichtes Gebüsch
  for (const [bx, by] of BLOCKS) {
    const horiz = by < 10 || by > 60;
    const a: P = horiz ? [bx - 2.5, by] : [bx, by - 2.5], b: P = horiz ? [bx + 2.5, by] : [bx, by + 2.5];
    logLine(a, b, 1.3);
    for (let k = -3; k <= 3; k++) {
      const x = Math.floor(horiz ? bx + k : bx), y = Math.floor(horiz ? by : by + k);
      block(x, y);
      if (Math.abs(k) === 3) map.decorations.push({ x: x + 0.5, y: y + 0.5, kind: 'bush', scale: 1.2, rot: 0 });
    }
  }

  // Wegweiser zu den Nachbarkarten
  for (const [x, y, label] of [[28, 6, 'Käferwald'], [6, 23, 'Pilzwelt']] as const) {
    map.structures.push({ kind: 'signpost', x, y, w: 1, h: 1, face: 0, label });
    block(x, y);
  }

  // ---- Pilze: der Pilzkreis und viele Pilze im Pilzgrund (blockieren nicht)
  for (let k = 0; k < 11; k++) {
    const a = (k / 11) * Math.PI * 2;
    map.decorations.push({ x: RING.x + Math.cos(a) * RING.r, y: RING.y + Math.sin(a) * RING.r * 0.8, kind: 'mushroom', scale: 1.1 + (k % 3) * 0.15, rot: a });
  }
  for (let k = 0; k < 40; k++) {
    const x = PILZGRUND.x + (rng.next() - 0.5) * PILZGRUND.rx * 2, y = PILZGRUND.y + (rng.next() - 0.5) * PILZGRUND.ry * 2;
    if (ell(x, y, PILZGRUND) < 1 && free(Math.floor(x), Math.floor(y))) map.decorations.push({ x, y, kind: 'mushroom', scale: rng.range(0.8, 1.5), rot: rng.range(0, 6.28) });
  }

  // ---- Bäume: dicht im Wald, locker am Tor, keine auf Wegen, Lichtungen und am Wasser
  const nearPath = (x: number, y: number): boolean => dist(x + 0.5, y + 0.5, TRAIL) < 1.8 || dist(x + 0.5, y + 0.5, ALTAR_TRAIL) < 1.8 || dist(x + 0.5, y + 0.5, PATH) < 3 || dist(x + 0.5, y + 0.5, SOUTH) < 2.6 || dist(x + 0.5, y + 0.5, NORTH) < 2.6;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const i = y * W + x, g = ground[i], px = x + 0.5, py = y + 0.5;
    if (!walkable[i] || g === Ground.Path || g === Ground.Wood || g === Ground.Water || nearPath(x, y)) continue;
    if (ell(px, py, DEADWOOD) < 1.15 || ell(px, py, PILZGRUND) < 1.1 || ell(px, py, POND) < 2.2 || Math.hypot(px - RING.x, py - RING.y) < RING.r + 1.5) continue;
    if (x >= 51 && x <= 58 && y >= 36 && y <= 43) continue; // um die Hütte
    if (ell(px, py, HUTMAKER) < 1.2 || ell(px, py, ALTAR_GLADE) < 1.2) continue; // Lichtungen von Hutmacher und Moosaltar
    if (x >= CULVERT.x - 2 && x <= CULVERT.x + CULVERT.w + 1 && y >= CULVERT.y - 3 && y <= CULVERT.y + CULVERT.h) continue; // vor dem Kanaleingang
    const meadow = ell(px, py, EAST) < 1;
    const chance = meadow ? 0.05 : g === Ground.Forest ? 0.42 : 0.2;
    if (hash2(x, y, seed + 400) >= chance) continue;
    // nie zwei Bäume direkt nebeneinander: Gänge zum Durchlaufen
    if (!walkable[i - 1] || (y > 0 && !walkable[i - W])) continue;
    const conifer = fbm(x * 0.05, y * 0.05, seed + 401, 2) > 0.6;
    map.trees.push({
      x: px + (hash2(x, y, seed + 402) - 0.5) * 0.5,
      y: py + (hash2(x, y, seed + 403) - 0.5) * 0.5,
      scale: 0.85 + hash2(x, y, seed + 404) * 0.55,
      variant: conifer ? 1 : hash2(x, y, seed + 405) > 0.88 ? 2 : 0,
      rot: hash2(x, y, seed + 406) * 6.28,
    });
    walkable[i] = 0;
  }
  // Dichter Waldsaum rundum: nur die Wege zu den Nachbarkarten führen hinaus
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const edge = Math.min(x, y, H - 1 - y, W - 1 - x);
    // im Osten bleibt der Weg zum Tor frei, dort steht die Stadtmauer
    if (edge > 1 || (x >= W - 2 && y >= 24 && y <= 31) || (x <= 1 && y >= 17 && y <= 23) || (y <= 1 && x >= 23 && x <= 29)) continue;
    const i = y * W + x;
    if (walkable[i] && ground[i] !== Ground.Path && ground[i] !== Ground.Water && (x + y) % 2 === 0) {
      map.trees.push({ x: x + 0.5, y: y + 0.5, scale: 0.9 + hash2(x, y, seed + 407) * 0.4, variant: hash2(x, y, seed + 408) > 0.6 ? 1 : 0, rot: hash2(x, y, seed + 409) * 6.28 });
    }
    walkable[i] = 0;
  }
  // Büsche und Steine verstreut (Steine sperren, nie neben einem anderen Hindernis)
  for (let k = 0; k < 160; k++) {
    const x = rng.int(2, W - 3), y = rng.int(2, H - 3), i = y * W + x;
    if (!walkable[i] || ground[i] === Ground.Path || ground[i] === Ground.Wood) continue;
    let kind = rng.next() < 0.3 ? 'rock' : 'bush';
    if (kind === 'rock' && [i - 1, i + 1, i - W, i + W].some((j) => !walkable[j])) kind = 'bush';
    map.decorations.push({ x: x + 0.5, y: y + 0.5, kind, scale: rng.range(0.7, 1.3), rot: rng.range(0, 6.28) });
    if (kind === 'rock') walkable[i] = 0;
  }

  // ---- Übergang zu Perseia: Weg am Ostrand führt ins Westtor
  const pathRows = [...Array(H).keys()].filter((y) => ground[y * W + W - 1] === Ground.Path);
  map.exits.push({ x0: W - 1, y0: Math.min(...pathRows), x1: W - 1, y1: Math.max(...pathRows), to: 'perseia', tx: PERSEIA_WEST_ARRIVAL.x, ty: PERSEIA_WEST_ARRIVAL.y, dir: PERSEIA_WEST_ARRIVAL.dir });
  // Kulisse: Perseias Westmauer mit offenem Tor direkt hinter dem Ostrand (Perseia-Koordinaten + W)
  for (const s of generatePerseia(seed).structures) if (s.x < 3 && (s.kind === 'wall' || s.kind === 'gate' || s.kind === 'grate' || s.kind === 'tower')) map.structures.push({ ...s, x: s.x + W });
  map.outside.zones.push({ x0: W, y0: -60, x1: W + 80, y1: H + 60, ground: Ground.Grass });
  map.outside.zones.push({ x0: W, y0: Math.min(...pathRows), x1: W + 2, y1: Math.max(...pathRows) + 1, ground: Ground.Path });
  // Übergänge nach Norden in den Käferwald und nach Westen in die Pilzwelt
  const [n0, n1] = edgeExit(map, 'n', 'kaeferwald', KAEFERWALD_SOUTH);
  const [w0, w1] = edgeExit(map, 'w', 'pilzwelt', PILZWELT_EAST);
  map.outside.zones.push({ x0: n0, y0: -3, x1: n1 + 1, y1: 0, ground: Ground.Path }, { x0: -3, y0: w0, x1: 0, y1: w1 + 1, ground: Ground.Path });
  // Der Bach fließt unter der Mauer hindurch weiter (Osten) und verlässt die Karte im Westen
  const rowsAt = (x: number): number[] => [...Array(H).keys()].filter((y) => ground[y * W + x] === Ground.Water);
  const re = rowsAt(W - 1), rw = rowsAt(0);
  if (re.length) map.outside.zones.push({ x0: W, y0: Math.min(...re), x1: W + 80, y1: Math.max(...re) + 1, ground: Ground.Water });
  if (rw.length) map.outside.zones.push({ x0: -60, y0: Math.min(...rw), x1: 0, y1: Math.max(...rw) + 1, ground: Ground.Water });
  // Die Kamera zeigt im Osten noch die Mauer
  map.view = { x0: 0, y0: 0, x1: W + 2.5, y1: H };
  // Kulisse: Wald rund um die Karte (im Osten steht die Stadt)
  for (let y = -24; y < H + 24; y++) for (let x = -24; x < W; x++) {
    if (x >= 0 && y >= 0 && y < H) continue;
    if (hash2(x + 500, y + 500, 77) >= 0.4 || (y < 0 && x >= n0 - 1 && x <= n1 + 1) || (x < 0 && y >= w0 - 1 && y <= w1 + 1)) continue;
    map.trees.push({ x: x + 0.5, y: y + 0.5, scale: 0.8 + hash2(x, y, 78) * 0.5, variant: x < -2 && hash2(x, y, 80) < 0.35 ? 5 + Math.floor(hash2(x, y, 81) * 3) : fbm(x * 0.05, y * 0.05, 1937, 2) > 0.56 ? 1 : 0, rot: hash2(x, y, 79) * 6.28 });
  }

  // Apfelbäume auf der Wiese am Tor
  placeAppleTrees(map);

  // ---- Gegner: über die ganze Karte verteilt; jede Art zieht umher und hält sich am liebsten dort
  // auf, wo sie sich wohlfühlt (Käfer und Pilze im Wald, Moosglibber am Wasser, Glibber und Raupen
  // auf der Wiese)
  map.spawns = [
    { id: 'glibber', count: 4 },
    { id: 'stachelraupe', count: 4 },
    { id: 'kullerkaefer', count: 5 },
    { id: 'kugelkaefer', count: 4 },
    { id: 'moosglibber', count: 3 },
    { id: 'sporling', count: 4 },
    { id: 'hutling', count: 3 },
    { id: 'urglibber', count: 1, area: MODERBRUCH_AREAS.pond },
  ];
  return map;
}
