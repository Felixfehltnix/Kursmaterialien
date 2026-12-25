// Der Adlerstieg: Übergang vom Knorrhain ins Hochland. Von Westen kommt der Waldweg, dann steigt das
// Gelände an; der Wald lichtet sich zu Bergwiesen mit Heidekraut und Felsen. Im Norden ragt eine
// Felswand auf, darin der vernagelte Eingang zum Adlerhorst (Bergdungeon, später). Im Osten endet
// der Stieg an einer hohen Klippe; ein Lastenaufzug bringt Reisende hinauf auf den Windkamm.
// Hier kreisen die ersten Adler, dazwischen Raupen, Falter und Käfer; im Süden zieht die Borstenmutter umher.

import { type P, backdropTrees, blockRect, blockSteep, distTo, edgeExit, emptyField, plantTree, rim, rolling, scatterTrees, smooth } from './fieldkit.js';
import { ADLERSTIEG_WEST, KNORRHAIN_EAST, WINDKAMM_LIFT } from './links.js';
import { Ground, type MapData } from './map.js';
import { Rng, fbm, hash2 } from './rng.js';

const W = 72;
const H = 72;

/** Der Stieg in Kehren den Hang hinauf bis zum Aufzug */
const PATH: P[] = [[0, 34], [9, 34.4], [18, 37], [26, 41.5], [33, 44], [39, 42.5], [43, 37.5], [47, 33.5], [52, 34.5], [56.5, 37.5]];
/** Abzweig zum Adlerhorst in der Nordwand */
const CAVE_PATH: P[] = [[43.5, 37], [41, 29], [37.5, 21], [34.5, 14], [33.5, 10.5]];
/** Lastenaufzug: Plattform am Fuß der Klippe (Zellen) */
export const LIFT = { x: 58, y: 36, w: 3, h: 3 };
/** Eingang zum Adlerhorst */
export const AERIE = { x: 31.5, y: 7.5, w: 4, h: 2 };
/** Kante der Ostklippe: ab hier steigt die Wand steil an */
const CLIFF_X = 61.5;
/** Fuß der Nordwand */
const NORTH_Y = 9.5;

/** Höhe des Geländes an einem Eckpunkt (ohne Wege) */
function ground(x: number, y: number, seed: number): number {
  // von West nach Ost sanft hinauf, dazu Hügel
  let h = smooth(8, 56, x) * 2.6 + rolling(x, y, W, H, seed + 601, 2.4);
  // Ostklippe und Nordwand
  h += smooth(CLIFF_X, CLIFF_X + 3, x) * 6.5;
  h += smooth(NORTH_Y, NORTH_Y - 4, y) * 5.5 * smooth(12, 22, x);
  return h;
}

export function generateAdlerstieg(seed = 1907): MapData {
  const map = emptyField('adlerstieg', 'Adlerstieg', W, H, ADLERSTIEG_WEST, Ground.Heath);
  const { ground: gr, walkable, heights } = map;
  const rng = new Rng(seed + 600);
  const onPath = (x: number, y: number): boolean => distTo(x, y, PATH) < 1.2 || distTo(x, y, CAVE_PATH) < 0.9;

  // ---- Höhen: Wege folgen dem Gelände, aber geglättet (keine Stufen)
  for (let y = 0; y <= H; y++) for (let x = 0; x <= W; x++) {
    let h = ground(x, y, seed);
    const dp = Math.min(distTo(x, y, PATH), distTo(x, y, CAVE_PATH));
    if (dp < 3) {
      // auf dem Weg: nur der große Anstieg, keine Hügel
      const flat = smooth(8, 56, x) * 2.6 + smooth(NORTH_Y + 1, NORTH_Y - 2, y) * 1.2;
      h = flat + (h - flat) * (dp / 3);
    }
    heights[y * (W + 1) + x] = h;
  }
  // Plattform des Aufzugs eben
  for (let y = LIFT.y - 1; y <= LIFT.y + LIFT.h + 1; y++) for (let x = LIFT.x - 2; x <= LIFT.x + LIFT.w; x++) heights[y * (W + 1) + x] = heights[38 * (W + 1) + 56];

  // ---- Boden: im Westen Laub und Waldboden, nach Osten Bergwiese, Felsen auf Kuppen
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const px = x + 0.5, py = y + 0.5, i = y * W + x;
    const forest = smooth(26, 10, px) + (fbm(px * 0.1, py * 0.1, seed + 602, 2) - 0.5) * 0.6;
    let g: Ground;
    if (onPath(px, py)) g = Ground.Path;
    else if (forest > 0.55) g = fbm(px * 0.2, py * 0.2, seed + 603, 2) > 0.5 ? Ground.Leaves : Ground.Forest;
    else if (forest > 0.35) g = Ground.Grass;
    else g = fbm(px * 0.16, py * 0.16, seed + 604, 2) > 0.62 ? Ground.Rock : fbm(px * 0.3, py * 0.3, seed + 605, 2) > 0.55 ? Ground.Grass : Ground.Heath;
    gr[i] = g;
  }
  blockSteep(map, 0.9, Ground.Rock);
  // Wege bleiben begehbar (sind flach genug), Aufzug und Vorplatz auch
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (onPath(x + 0.5, y + 0.5)) walkable[y * W + x] = 1;

  const S = map.structures;
  // ---- Lastenaufzug an der Klippe; oben die Winde auf der Kante
  const liftTop = heights[36 * (W + 1) + 66];
  S.push({ kind: 'lift', x: LIFT.x, y: LIFT.y, w: LIFT.w, h: LIFT.h, z2: liftTop, label: 'Lastenaufzug zum Windkamm' });
  for (let y = LIFT.y; y < LIFT.y + LIFT.h; y++) for (let x = LIFT.x; x < LIFT.x + LIFT.w; x++) {
    gr[y * W + x] = Ground.Wood;
    walkable[y * W + x] = 1;
  }
  // Vorplatz frei
  for (let y = LIFT.y - 1; y <= LIFT.y + LIFT.h; y++) for (let x = LIFT.x - 2; x < LIFT.x; x++) walkable[y * W + x] = 1;
  map.exits.push({ x0: LIFT.x + 1, y0: LIFT.y, x1: LIFT.x + LIFT.w - 1, y1: LIFT.y + LIFT.h - 1, to: 'windkamm', tx: WINDKAMM_LIFT.x, ty: WINDKAMM_LIFT.y, dir: WINDKAMM_LIFT.dir });
  S.push({ kind: 'signpost', x: 54, y: 39, w: 1, h: 1, face: 0, label: 'Aufzug zum Windkamm' });
  walkable[39 * W + 54] = 0;

  // ---- Adlerhorst: vernagelter Höhleneingang in der Nordwand, davor eine Absperrung
  S.push({ kind: 'cave', x: AERIE.x, y: AERIE.y, w: AERIE.w, h: AERIE.h, face: 0, variant: 1, label: 'Adlerhorst' });
  blockRect(map, AERIE.x - 1, AERIE.y - 1, AERIE.x + AERIE.w, AERIE.y + AERIE.h - 1);
  S.push({ kind: 'barrier', x: 32, y: 10, w: 3, h: 1 });
  blockRect(map, 32, 10, 34, 10);
  S.push({ kind: 'signpost', x: 36, y: 11, w: 1, h: 1, face: 0, label: 'Adlerhorst – gesperrt: Steinschlag!' });
  walkable[11 * W + 36] = 0;

  // ---- Bäume: dichter Wald im Westen, nach Osten nur noch vereinzelte Kiefern
  const nearWay = (x: number, y: number): boolean => Math.min(distTo(x + 0.5, y + 0.5, PATH), distTo(x + 0.5, y + 0.5, CAVE_PATH)) < 2.4;
  scatterTrees(
    map,
    seed + 610,
    (x, y, g) => {
      if (nearWay(x, y) || (x >= LIFT.x - 4 && y >= LIFT.y - 3 && y <= LIFT.y + LIFT.h + 3)) return 0;
      if (g === Ground.Rock) return 0;
      return g === Ground.Forest || g === Ground.Leaves ? 0.42 : g === Ground.Grass ? 0.12 : 0.05;
    },
    (x, y) => {
      const k = hash2(x, y, seed + 611);
      if (x > 26) return 1;
      return k < 0.45 ? 4 : k < 0.75 ? 1 : 0;
    },
  );
  // Windschiefe Kiefern auf der Kante über der Nordwand (Kulisse auf den Felsen)
  for (let x = 16; x < 60; x += 3) {
    const y = 2 + Math.floor(hash2(x, 1, seed + 612) * 4);
    if (hash2(x, 2, seed + 613) < 0.6) plantTree(map, x, y, seed + 614, 1, 0.8 + hash2(x, 3, seed) * 0.3);
  }
  rim(map, seed + 615, (x, y) => x <= 1 && y >= 31 && y <= 37, (x, y) => (x < 24 ? (hash2(x, y, seed + 616) > 0.5 ? 4 : 1) : 'rock'));

  // ---- Felsbrocken, Heidekraut, Steinmänner am Weg und Adlernester auf den Felsen
  for (let k = 0; k < 70; k++) {
    const x = rng.int(20, W - 3), y = rng.int(2, H - 3), i = y * W + x;
    if (!walkable[i] || onPath(x + 0.5, y + 0.5) || [i - 1, i + 1, i - W, i + W].some((j) => !walkable[j])) continue;
    map.decorations.push({ x: x + 0.5, y: y + 0.5, kind: 'boulder', scale: rng.range(0.7, 1.4), rot: rng.range(0, 6.28) });
    walkable[i] = 0;
  }
  for (let k = 0; k < 260; k++) {
    const x = rng.int(14, W - 3), y = rng.int(2, H - 3), i = y * W + x;
    if (!walkable[i] || gr[i] === Ground.Path || gr[i] === Ground.Wood) continue;
    const kind = gr[i] === Ground.Heath ? 'heather' : gr[i] === Ground.Leaves || gr[i] === Ground.Forest ? 'fern' : rng.next() < 0.5 ? 'heather' : 'bush';
    map.decorations.push({ x: x + 0.5 + rng.range(-0.3, 0.3), y: y + 0.5 + rng.range(-0.3, 0.3), kind, scale: rng.range(0.7, 1.3), rot: rng.range(0, 6.28) });
  }
  for (const [x, y] of [[22, 38], [35, 45.5], [45, 35.5], [49.5, 32], [40, 25], [36, 17]] as const) map.decorations.push({ x, y, kind: 'cairn', scale: 1, rot: x });
  // Nester: oben auf der Nordwand und an der Klippe (nicht erreichbar)
  for (const [x, y] of [[20.5, 4.5], [44.5, 3.5], [56.5, 5.5], [64.5, 20.5], [66.5, 52.5], [27.5, 5.5]] as const) map.decorations.push({ x, y, kind: 'nest', scale: 1.1, rot: x * 0.7 });

  // ---- Übergang nach Westen in den Knorrhain
  edgeExit(map, 'w', 'knorrhain', KNORRHAIN_EAST);
  map.outside = {
    ground: Ground.Heath,
    zones: [
      { x0: -80, y0: -60, x1: 0, y1: H + 60, ground: Ground.Leaves },
      { x0: -4, y0: 32, x1: 0, y1: 36, ground: Ground.Path },
      { x0: W, y0: -60, x1: W + 80, y1: H + 60, ground: Ground.Rock },
    ],
  };
  backdropTrees(map, seed + 620, 0.4, (x, y) => (x < 0 ? (hash2(x, y, seed + 621) > 0.5 ? 4 : 0) : 1), (x, y) => x >= W || (x >= 0 && y >= 0) || (x < 0 && y >= 31 && y <= 37));

  // ---- Gegner: Jungadler und erste Felsadler auf den Bergwiesen, unten die Raupen mit ihrer Mutter
  map.spawns = [
    { id: 'jungadler', count: 5, area: [28, 12, 60, 62] },
    { id: 'felsadler', count: 2, area: [38, 12, 60, 62] },
    { id: 'distelraupe', count: 3 },
    { id: 'rostraupe', count: 3 },
    { id: 'daemmerfalter', count: 2 },
    { id: 'kugelkaefer', count: 2 },
    { id: 'panzerkugler', count: 2, area: [30, 14, 56, 34] },
    { id: 'borstenmutter', count: 1, area: [10, 48, 40, 66] },
  ];
  return map;
}
