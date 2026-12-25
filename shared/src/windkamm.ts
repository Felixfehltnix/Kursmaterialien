// Der Windkamm: ein langer Bergrücken über dem Adlerstieg. Oben kommt der Lastenaufzug an, der Weg
// folgt dem Grat nach Osten zum Möwenkap. Nach Norden und Süden fällt der Kamm steil ab. Unterwegs:
// die Windkammhütte mit der Wirtin Greta, ein kleiner Bergsee und die Ruine der Alten Warte.
// Kaum Bäume, nur windschiefe Kiefern, dafür Felsen, Heidekraut und Steinmänner.

import { type P, blockRect, blockSteep, distTo, edgeExit, ell, emptyField, plantTree, rim, smooth } from './fieldkit.js';
import { ADLERSTIEG_LIFT, MOEWENKAP_WEST, WINDKAMM_LIFT } from './links.js';
import { Ground, type MapData } from './map.js';
import { Rng, fbm, hash2 } from './rng.js';

const W = 72;
const H = 72;

const PATH: P[] = [[1, 40], [9, 40], [17, 37.5], [26, 35.5], [35, 37], [43, 33.5], [52, 30.5], [61, 29.8], [72, 30]];
const HUT_PATH: P[] = [[27, 35.5], [27.5, 30.5]];
const RUIN_PATH: P[] = [[40, 35], [45, 39.5], [47, 41.5]];
/** Mittellinie des Grats */
const ridgeY = (x: number): number => 36 + 5 * Math.sin(x * 0.075 - 0.4);
/** Oberkante des Aufzugs (Plattform am Westrand) */
export const LIFT_TOP = { x: 1, y: 39, w: 3, h: 3 };
const TARN = { x: 15, y: 46.5, rx: 4.2, ry: 2.6 };
export const HUT = { x: 25, y: 26, w: 5, h: 4 };
export const GRETA_SPOT = { x: 28, y: 31 };
const RUIN = { x: 49, y: 44, d: 4.4 };

export function generateWindkamm(seed = 1907): MapData {
  const map = emptyField('windkamm', 'Windkamm', W, H, WINDKAMM_LIFT, Ground.Heath);
  const { ground: gr, walkable, heights } = map;
  const rng = new Rng(seed + 700);
  const onPath = (x: number, y: number): boolean => distTo(x, y, PATH) < 1.15 || distTo(x, y, HUT_PATH) < 0.8 || distTo(x, y, RUIN_PATH) < 0.8;

  // ---- Höhen: breiter Rücken, nach Norden und Süden steil hinab
  for (let y = 0; y <= H; y++) for (let x = 0; x <= W; x++) {
    const d = Math.abs(y - ridgeY(x));
    let h = 1.0 - smooth(9, 15, d) * 1.2 - smooth(13, 22, d) * 6 + (fbm(x * 0.07, y * 0.07, seed + 701, 3) - 0.5) * 2.2 * (1 - smooth(10, 16, d));
    const dp = Math.min(distTo(x, y, PATH), distTo(x, y, HUT_PATH), distTo(x, y, RUIN_PATH));
    if (dp < 3) h = 0.8 + (h - 0.8) * (dp / 3);
    const t = ell(x, y, TARN);
    if (t < 1.6) h = Math.min(h, -0.5 + Math.max(0, t - 1) * 1.6);
    heights[y * (W + 1) + x] = h;
  }
  for (let y = LIFT_TOP.y - 1; y <= LIFT_TOP.y + LIFT_TOP.h + 1; y++) for (let x = 0; x <= LIFT_TOP.x + LIFT_TOP.w + 1; x++) heights[y * (W + 1) + x] = 0.8;
  map.waterLevel = -0.25;

  // ---- Boden: Bergwiese, Fels auf Kuppen und an den Hängen
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const px = x + 0.5, py = y + 0.5, i = y * W + x;
    let g: Ground;
    if (ell(px, py, TARN) < 1) g = Ground.Water;
    else if (onPath(px, py)) g = Ground.Path;
    else if (Math.abs(py - ridgeY(px)) > 12) g = Ground.Rock;
    else g = fbm(px * 0.15, py * 0.15, seed + 702, 2) > 0.6 ? Ground.Rock : fbm(px * 0.3, py * 0.3, seed + 703, 2) > 0.58 ? Ground.Grass : Ground.Heath;
    gr[i] = g;
    if (g === Ground.Water) walkable[i] = 0;
  }
  blockSteep(map, 0.85, Ground.Rock);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (onPath(x + 0.5, y + 0.5)) walkable[y * W + x] = 1;

  const S = map.structures;
  // ---- Oberstation des Aufzugs: Plattform an der Kante, wer sie betritt, fährt hinunter
  S.push({ kind: 'lift', x: LIFT_TOP.x, y: LIFT_TOP.y, w: LIFT_TOP.w, h: LIFT_TOP.h, variant: 1, label: 'Lastenaufzug zum Adlerstieg' });
  for (let y = LIFT_TOP.y; y < LIFT_TOP.y + LIFT_TOP.h; y++) for (let x = 0; x < LIFT_TOP.x + LIFT_TOP.w; x++) {
    gr[y * W + x] = Ground.Wood;
    walkable[y * W + x] = 1;
  }
  map.exits.push({ x0: 0, y0: LIFT_TOP.y, x1: LIFT_TOP.x, y1: LIFT_TOP.y + LIFT_TOP.h - 1, to: 'adlerstieg', tx: ADLERSTIEG_LIFT.x, ty: ADLERSTIEG_LIFT.y, dir: ADLERSTIEG_LIFT.dir });
  S.push({ kind: 'signpost', x: 8, y: 38, w: 1, h: 1, face: 0, label: 'Möwenkap ⟶' });
  walkable[38 * W + 8] = 0;

  // ---- Windkammhütte mit Wirtin Greta, davor eine Bank
  S.push({ kind: 'house', x: HUT.x, y: HUT.y, w: HUT.w, h: HUT.h, face: 0, variant: 1, label: 'Windkammhütte' });
  blockRect(map, HUT.x, HUT.y, HUT.x + HUT.w - 1, HUT.y + HUT.h - 1);
  S.push({ kind: 'bench', x: 24.5, y: 31, w: 2, h: 0.6 });
  blockRect(map, 24, 31, 25, 31);
  S.push({ kind: 'woodpile', x: 30, y: 27, w: 1, h: 3 });
  blockRect(map, 30, 27, 30, 29);
  map.npcs.push({ x: GRETA_SPOT.x, y: GRETA_SPOT.y, dir: 0, shop: 'greta' });
  walkable[GRETA_SPOT.y * W + GRETA_SPOT.x] = 0;

  // ---- Ruine der Alten Warte
  S.push({ kind: 'ruin', x: RUIN.x, y: RUIN.y, w: RUIN.d, h: RUIN.d, label: 'Alte Warte' });
  for (let k = 0; k < 10; k++) {
    const a = (k / 10) * Math.PI * 2;
    walkable[Math.floor(RUIN.y + Math.sin(a) * RUIN.d / 2) * W + Math.floor(RUIN.x + Math.cos(a) * RUIN.d / 2)] = 0;
  }

  // ---- Windschiefe Kiefern, Felsen, Heidekraut, Steinmänner
  for (let k = 0; k < 60; k++) {
    const x = rng.int(4, W - 4), y = rng.int(4, H - 4), i = y * W + x;
    if (!walkable[i] || onPath(x + 0.5, y + 0.5) || distTo(x + 0.5, y + 0.5, PATH) < 2.5 || gr[i] === Ground.Water || ell(x + 0.5, y + 0.5, TARN) < 2) continue;
    if (x >= HUT.x - 2 && x <= HUT.x + HUT.w + 2 && y >= HUT.y - 2 && y <= GRETA_SPOT.y + 2) continue;
    if (Math.hypot(x - RUIN.x, y - RUIN.y) < RUIN.d) continue;
    if (rng.next() < 0.45) plantTree(map, x, y, seed + 710, 1, 0.65 + rng.next() * 0.35);
    else {
      map.decorations.push({ x: x + 0.5, y: y + 0.5, kind: 'boulder', scale: rng.range(0.7, 1.5), rot: rng.range(0, 6.28) });
      walkable[i] = 0;
    }
  }
  for (let k = 0; k < 300; k++) {
    const x = rng.int(2, W - 3), y = rng.int(2, H - 3), i = y * W + x;
    if (!walkable[i] || gr[i] === Ground.Path || gr[i] === Ground.Wood || gr[i] === Ground.Water) continue;
    map.decorations.push({ x: x + 0.5 + rng.range(-0.3, 0.3), y: y + 0.5 + rng.range(-0.3, 0.3), kind: gr[i] === Ground.Rock ? 'rock' : 'heather', scale: rng.range(0.6, 1.2), rot: rng.range(0, 6.28) });
  }
  // Felsbrocken auf den Hängen (Kulisse)
  for (let k = 0; k < 120; k++) {
    const x = rng.int(0, W - 1), y = rng.int(0, H - 1), i = y * W + x;
    if (walkable[i] || Math.abs(y - ridgeY(x)) < 10) continue;
    map.decorations.push({ x: x + 0.5, y: y + 0.5, kind: 'boulder', scale: rng.range(0.9, 1.8), rot: rng.range(0, 6.28) });
  }
  for (const [x, y] of [[13, 38.5], [22, 34], [33, 38.5], [40.5, 32.5], [50, 29], [60, 28]] as const) map.decorations.push({ x, y, kind: 'cairn', scale: 1, rot: x });
  for (const [x, y] of [[30.5, 18.5], [57.5, 52.5], [10.5, 26.5]] as const) map.decorations.push({ x, y, kind: 'nest', scale: 1.1, rot: x });
  rim(map, seed + 720, (x, y) => (x <= 3 && y >= LIFT_TOP.y && y < LIFT_TOP.y + LIFT_TOP.h) || (x >= W - 2 && y >= 27 && y <= 33), () => 'rock');

  // ---- Übergang nach Osten zum Möwenkap
  edgeExit(map, 'e', 'moewenkap', MOEWENKAP_WEST);
  map.outsideHeight = -6;
  map.outside = { ground: Ground.Heath, zones: [{ x0: W, y0: 27, x1: W + 3, y1: 33, ground: Ground.Path }] };
  // Kulisse: tief unten Wald, darüber nichts
  for (let y = -30; y < H + 30; y++) for (let x = -30; x < W + 30; x++) {
    if (x >= 0 && y >= 0 && x < W && y < H) continue;
    if (hash2(x + 900, y + 900, seed + 730) > 0.3) continue;
    map.trees.push({ x: x + 0.5, y: y + 0.5, scale: 0.8 + hash2(x, y, seed + 731) * 0.4, variant: hash2(x, y, seed + 732) > 0.4 ? 1 : 4, rot: hash2(x, y, seed + 733) * 6.28 });
  }
  map.view = { x0: 0, y0: 4, x1: W, y1: H - 4 };

  // ---- Gegner: Jagdrevier der Felsadler, am Ostende die ersten Seeadler
  map.spawns = [
    { id: 'felsadler', count: 5 },
    { id: 'jungadler', count: 3 },
    { id: 'seeadler', count: 1, area: [48, 22, 68, 40] },
    { id: 'daemmerfalter', count: 2 },
    { id: 'rostraupe', count: 2 },
    { id: 'panzerkugler', count: 3 },
  ];
  return map;
}
