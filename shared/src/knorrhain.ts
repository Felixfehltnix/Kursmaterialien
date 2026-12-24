// Der Knorrhain: alter Laubwald östlich von Perseia. Knorrige Eichen, der Boden voller Laub, hier
// und da Farn. Der Waldweg führt vom Osttor der Stadt quer hindurch nach Osten zum Adlerstieg.
// Im Norden das Lager der Holzfäller, im Süden die Lichtung mit der Uralten Knorreiche (später der
// Ort des Altknorr), im Südosten ein Laubtümpel. Hier leben die Holzwesen.

import { type P, backdropTrees, blockRect, distTo, edgeExit, ell, emptyField, logLine, rim, rolling, scatterTrees } from './fieldkit.js';
import { ADLERSTIEG_WEST, KNORRHAIN_WEST, PERSEIA_EAST_ARRIVAL } from './links.js';
import { Ground, type MapData } from './map.js';
import { PERSEIA_CROP, bachY, generatePerseia } from './perseia.js';
import { Rng, fbm, hash2 } from './rng.js';

const W = 72;
const H = 72;

const PATH: P[] = [[0, 27.6], [8, 27.8], [17, 30.5], [27, 35], [37, 36.5], [47, 34.5], [57, 33.5], [66, 34], [72, 34]];
/** Abzweig zur Uralten Knorreiche */
const GLADE_PATH: P[] = [[36.5, 36.5], [37, 42], [36.5, 46]];
/** Trampelpfad zum Holzfällerlager */
const CAMP_PATH: P[] = [[18.5, 30.5], [20, 23], [21.5, 17.5]];
const GLADE = { x: 36.5, y: 53, rx: 9.5, ry: 7.5 };
const CAMP = { x: 21.5, y: 13.5, rx: 9, ry: 6.5 };
const POND = { x: 58, y: 54, rx: 5, ry: 3.4 };
/** Der Moosbach kommt unter Perseias Ostmauer hervor und mündet in den Laubtümpel */
const BACH_Y0 = bachY(PERSEIA_CROP.x + PERSEIA_CROP.w + 0.5) - PERSEIA_CROP.y;
const BACH: P[] = [[0, BACH_Y0], [10, BACH_Y0 + 0.6], [20, 44.5], [28, 43], [36.8, 43.4], [45, 46], [51, 49.5], [55, 52.5]];
/** Die Uralte Knorreiche (Mitte und Durchmesser des Stamms) */
export const OLD_OAK = { x: 36.5, y: 54.5, d: 2.4 };
/** Holzfäller Jorn, vor seiner Hütte */
export const JORN_SPOT = { x: 24, y: 12 };

export const KNORRHAIN_AREAS = {
  glade: [28, 46, 46, 61] as [number, number, number, number],
  pond: [50, 48, 66, 60] as [number, number, number, number],
  camp: [13, 8, 30, 19] as [number, number, number, number],
};

export function generateKnorrhain(seed = 1907): MapData {
  const map = emptyField('knorrhain', 'Knorrhain', W, H, KNORRHAIN_WEST, Ground.Leaves);
  const { ground, walkable, heights } = map;
  const rng = new Rng(seed + 500);
  const onPath = (x: number, y: number): boolean => distTo(x, y, PATH) < 1.25 || distTo(x, y, GLADE_PATH) < 0.85 || distTo(x, y, CAMP_PATH) < 0.8;

  // ---- Boden: Laub überall, darunter dunkler Waldboden, Gras auf den Lichtungen, Moos am Tümpel
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const px = x + 0.5, py = y + 0.5, i = y * W + x;
    let g: Ground;
    const water = ell(px, py, POND) < 1 || distTo(px, py, BACH) < 1.1;
    if (water && onPath(px, py)) g = Ground.Wood; // Steg über den Bach
    else if (water) g = Ground.Water;
    else if (onPath(px, py)) g = Ground.Path;
    else if (ell(px, py, POND) < 2.2 || distTo(px, py, BACH) < 2.2) g = Ground.Moss;
    else if (ell(px, py, GLADE) < 1) g = fbm(px * 0.25, py * 0.25, seed + 501, 2) > 0.6 ? Ground.Leaves : fbm(px * 0.3, py * 0.3, seed + 502, 2) > 0.5 ? Ground.Meadow : Ground.Grass;
    else if (ell(px, py, CAMP) < 1) g = fbm(px * 0.3, py * 0.3, seed + 503, 2) > 0.55 ? Ground.Leaves : Ground.Grass;
    else g = fbm(px * 0.11, py * 0.11, seed + 504, 2) > 0.62 ? Ground.Forest : Ground.Leaves;
    ground[i] = g;
    if (g === Ground.Water) walkable[i] = 0;
  }

  // ---- Höhen: wellig, Wege und Lichtungen flacher, Tümpel als Mulde
  for (let y = 0; y <= H; y++) for (let x = 0; x <= W; x++) {
    let h = Math.max(-0.2, rolling(x, y, W, H, seed + 505, 3.6));
    const dp = Math.min(distTo(x, y, PATH), distTo(x, y, GLADE_PATH), distTo(x, y, CAMP_PATH));
    if (dp < 4) h *= 0.3 + (dp / 4) * 0.7;
    for (const e of [GLADE, CAMP]) if (ell(x, y, e) < 1.3) h *= 0.35 + Math.max(0, ell(x, y, e) - 0.3);
    const p = ell(x, y, POND);
    if (p < 1.6) h = Math.min(h, -0.7 + Math.max(0, p - 1) * 1.2);
    const db = distTo(x, y, BACH);
    if (db < 1.6) h = Math.min(h, db < 0.6 ? -0.8 : (-0.8 * (1.6 - db)) / 1.0);
    // Steg: auf Weghöhe
    if (db < 1.8 && distTo(x, y, GLADE_PATH) < 1.6) h = 0.05;
    heights[y * (W + 1) + x] = h;
  }

  const S = map.structures;
  // ---- Die Uralte Knorreiche auf ihrer Lichtung
  S.push({ kind: 'bigtree', x: OLD_OAK.x, y: OLD_OAK.y, w: OLD_OAK.d, h: OLD_OAK.d, label: 'Die Uralte Knorreiche' });
  for (let y = Math.floor(OLD_OAK.y - 1.8); y <= OLD_OAK.y + 1.8; y++) for (let x = Math.floor(OLD_OAK.x - 1.8); x <= OLD_OAK.x + 1.8; x++) if (Math.hypot(x + 0.5 - OLD_OAK.x, y + 0.5 - OLD_OAK.y) < 2) walkable[y * W + x] = 0;

  // ---- Holzfällerlager: Hütte, Holzstapel, Hackklotz, viele Stümpfe
  const hut = { x: 17, y: 8, w: 5, h: 3 };
  S.push({ kind: 'house', x: hut.x, y: hut.y, w: hut.w, h: hut.h, face: 0, variant: 1, label: 'Holzfällerhütte' });
  blockRect(map, hut.x, hut.y, hut.x + hut.w - 1, hut.y + hut.h - 1);
  for (const [x, y, w, h] of [[25, 9, 3, 1], [26, 15, 1, 3], [14, 14, 3, 1]] as const) {
    S.push({ kind: 'woodpile', x, y, w, h });
    blockRect(map, x, y, x + w - 1, y + h - 1);
  }
  S.push({ kind: 'signpost', x: 19, y: 29, w: 1, h: 1, face: 0, label: 'Holzfällerlager' });
  walkable[29 * W + 19] = 0;
  for (const [x, y] of [[16, 17], [19, 18], [28, 13], [23, 17], [13, 11], [29, 10], [18, 15], [27, 18]] as const) {
    map.decorations.push({ x: x + 0.5, y: y + 0.5, kind: 'stump', scale: 1.15, rot: hash2(x, y, seed) * 6.28 });
    walkable[y * W + x] = 0;
  }
  map.npcs.push({ x: JORN_SPOT.x, y: JORN_SPOT.y, dir: 0, shop: 'jorn' });
  walkable[JORN_SPOT.y * W + JORN_SPOT.x] = 0;

  // ---- Wegweiser an der Kreuzung zur Knorreiche
  S.push({ kind: 'signpost', x: 38, y: 38, w: 1, h: 1, face: 0, label: 'Zur Uralten Knorreiche' });
  walkable[38 * W + 38] = 0;
  S.push({ kind: 'signpost', x: 64, y: 31, w: 1, h: 1, face: 0, label: 'Adlerstieg' });
  walkable[31 * W + 64] = 0;

  // ---- Umgestürzte Stämme quer im Wald
  for (const [a, b] of [[[8, 44], [13, 47]], [[47, 18], [52, 16]], [[60, 44], [64, 41]], [[28, 22], [31, 25]], [[10, 60], [15, 59]], [[50, 64], [54, 66]]] as [P, P][]) logLine(map, a, b, 1.1);

  // ---- Bäume: vor allem Knorreichen, dazwischen Laubbäume und Birken; Lichtungen und Wege frei
  const nearWay = (x: number, y: number): boolean => Math.min(distTo(x + 0.5, y + 0.5, PATH), distTo(x + 0.5, y + 0.5, GLADE_PATH), distTo(x + 0.5, y + 0.5, CAMP_PATH)) < 2.6;
  scatterTrees(
    map,
    seed,
    (x, y, g) => {
      if (nearWay(x, y) || ell(x + 0.5, y + 0.5, GLADE) < 1.15 || ell(x + 0.5, y + 0.5, CAMP) < 1.15 || ell(x + 0.5, y + 0.5, POND) < 2.4 || distTo(x + 0.5, y + 0.5, BACH) < 2) return 0;
      if (x < 6 && y > 20 && y < 36) return 0.05; // vor dem Stadttor licht
      return g === Ground.Forest ? 0.48 : 0.36;
    },
    (x, y) => {
      const k = hash2(x, y, seed + 520);
      return k < 0.62 ? 4 : k < 0.84 ? 0 : 2;
    },
  );
  rim(map, seed, (x, y) => (x <= 1 && y >= 24 && y <= 31) || (x >= W - 2 && y >= 30 && y <= 38), (x, y) => (hash2(x, y, seed + 521) > 0.4 ? 4 : 0));

  // ---- Farn, Laubhaufen, Büsche und Pilze
  for (let k = 0; k < 220; k++) {
    const x = rng.int(2, W - 3), y = rng.int(2, H - 3), i = y * W + x;
    if (!walkable[i] || ground[i] === Ground.Path || ground[i] === Ground.Water) continue;
    const r = rng.next();
    const kind = r < 0.45 ? 'fern' : r < 0.72 ? 'leafpile' : r < 0.92 ? 'bush' : 'mushroom';
    map.decorations.push({ x: x + 0.5 + rng.range(-0.3, 0.3), y: y + 0.5 + rng.range(-0.3, 0.3), kind, scale: rng.range(0.75, 1.3), rot: rng.range(0, 6.28) });
  }
  for (let k = 0; k < 40; k++) {
    const x = rng.int(2, W - 3), y = rng.int(2, H - 3), i = y * W + x;
    if (!walkable[i] || ground[i] === Ground.Path || [i - 1, i + 1, i - W, i + W].some((j) => !walkable[j])) continue;
    map.decorations.push({ x: x + 0.5, y: y + 0.5, kind: 'rock', scale: rng.range(0.8, 1.4), rot: rng.range(0, 6.28) });
    walkable[i] = 0;
  }

  // ---- Übergänge: Westrand zu Perseias Osttor, Ostrand zum Adlerstieg
  edgeExit(map, 'w', 'perseia', PERSEIA_EAST_ARRIVAL);
  edgeExit(map, 'e', 'adlerstieg', ADLERSTIEG_WEST);
  // Kulisse: Perseias Ostmauer mit offenem Tor gleich hinter dem Westrand (Perseia ist 64 breit)
  for (const s of generatePerseia(seed).structures) if (s.x >= 61 && (s.kind === 'wall' || s.kind === 'gate' || s.kind === 'grate' || s.kind === 'tower')) S.push({ ...s, x: s.x - 64 });
  map.outside = {
    ground: Ground.Leaves,
    zones: [
      { x0: -80, y0: -60, x1: 0, y1: H + 60, ground: Ground.Grass },
      { x0: -3, y0: 26, x1: 0, y1: 30, ground: Ground.Path },
      { x0: W, y0: 32, x1: W + 4, y1: 36, ground: Ground.Path },
      { x0: -80, y0: Math.round(BACH_Y0 - 1), x1: 0, y1: Math.round(BACH_Y0 + 1), ground: Ground.Water },
    ],
  };
  map.view = { x0: -2.5, y0: 0, x1: W, y1: H };
  backdropTrees(map, seed + 530, 0.42, (x, y) => (hash2(x, y, seed + 531) > 0.45 ? 4 : 0), (x) => x < 0);

  // ---- Gegner: die Holzwesen. Zweiglinge und Eichlinge überall im Wald, Rindenwichte im Dickicht,
  // Moosknorze am Laubtümpel, der Altknorr an der Uralten Knorreiche; dazu ein paar Falter
  // am Waldrand und Bachglibber am Tümpel
  map.spawns = [
    { id: 'zweigling', count: 10 },
    { id: 'eichling', count: 7 },
    { id: 'rindenwicht', count: 5 },
    { id: 'moosknorz', count: 3, area: KNORRHAIN_AREAS.pond },
    { id: 'altknorr', count: 1, area: KNORRHAIN_AREAS.glade },
    { id: 'daemmerfalter', count: 2 },
    { id: 'bachglibber', count: 2, area: KNORRHAIN_AREAS.pond },
  ];
  return map;
}
