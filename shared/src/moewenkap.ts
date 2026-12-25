// Das Möwenkap: das östliche Ende der Berge. Vom Windkamm kommt der Weg über eine Hochfläche, im
// Osten bricht die Klippe zum Meer ab, ganz vorn auf dem Kap steht ein Leuchtturm. Im Süden liegt die
// Bergstation der Seilbahn: Von hier schweben die Gondeln hinunter nach Brandungswacht.

import { type P, blockRect, blockSteep, distTo, edgeExit, ell, emptyField, plantTree, rim, smooth } from './fieldkit.js';
import { BRANDUNGSWACHT_CABLE, MOEWENKAP_WEST, WINDKAMM_EAST } from './links.js';
import { Ground, type MapData } from './map.js';
import { Rng, fbm, hash2 } from './rng.js';

const W = 72;
const H = 72;

const PATH: P[] = [[0, 30], [9, 30.4], [18, 33], [27, 38], [34, 44], [40, 50.5], [44, 56], [44.5, 59.5]];
/** Abzweig zum Leuchtturm auf dem Kap */
const CAPE_PATH: P[] = [[27, 38], [38, 32], [48, 27], [56, 23.5]];
/** Bergstation der Seilbahn (Grundfläche) */
export const STATION = { x: 42, y: 61, w: 5, h: 4 };
export const LIGHTHOUSE = { x: 60, y: 21, d: 2.6 };
/** Klippe: ab hier (x) fällt das Land zum Meer ab; die Linie biegt nach Süden etwas ein */
const cliffX = (y: number): number => 58 + 5 * Math.sin(y * 0.09) + (y > 50 ? (y - 50) * 0.15 : 0) + (y < 14 ? (14 - y) * 0.4 : 0);
/** Kap: die Spitze ragt um den Leuchtturm herum weiter ins Meer */
const CAPE = { x: 60, y: 22, rx: 7, ry: 5.5 };
export const SEA_LEVEL = -7;
/** Horst des Sturmkönigs: Nordende der Hochfläche */
export const EYRIE = { x: 44, y: 10 };
export const EYRIE_AREA: [number, number, number, number] = [34, 5, 54, 18];
/** Seilbahnwärter Ole an der Station */
export const OLE_SPOT = { x: 41, y: 59 };

export function generateMoewenkap(seed = 1907): MapData {
  const map = emptyField('moewenkap', 'Möwenkap', W, H, MOEWENKAP_WEST, Ground.Heath);
  const { ground: gr, walkable, heights } = map;
  const rng = new Rng(seed + 800);
  const onPath = (x: number, y: number): boolean => distTo(x, y, PATH) < 1.2 || distTo(x, y, CAPE_PATH) < 0.85;
  const land = (x: number, y: number): number => Math.max(cliffX(y) - x, 1 - ell(x, y, CAPE)) ;

  // ---- Höhen: Hochfläche, die zur Klippe hin abbricht; der Kap-Sporn etwas höher
  for (let y = 0; y <= H; y++) for (let x = 0; x <= W; x++) {
    let h = 0.6 + (fbm(x * 0.06, y * 0.06, seed + 801, 3) - 0.5) * 2.6 * Math.min(1, Math.min(x, y, H - y) / 6);
    // Klippe
    const inland = land(x, y);
    h = inland > 0 ? h : h + (SEA_LEVEL - 1.5 - h) * smooth(0, 2.5, -inland);
    if (ell(x, y, CAPE) < 1) h += 0.6 * (1 - ell(x, y, CAPE));
    const dp = Math.min(distTo(x, y, PATH), distTo(x, y, CAPE_PATH));
    if (dp < 3 && inland > 1) h = 0.6 + (h - 0.6) * (dp / 3);
    heights[y * (W + 1) + x] = h;
  }
  // Vorplatz und Station eben
  for (let y = STATION.y - 4; y <= H; y++) for (let x = STATION.x - 3; x <= STATION.x + STATION.w + 3; x++) heights[y * (W + 1) + x] = 0.6;

  // ---- Boden
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const px = x + 0.5, py = y + 0.5, i = y * W + x;
    let g: Ground;
    if (land(px, py) < 0) g = Ground.Rock;
    else if (onPath(px, py)) g = Ground.Path;
    else if (land(px, py) < 2.5) g = fbm(px * 0.4, py * 0.4, seed + 802, 2) > 0.45 ? Ground.Rock : Ground.Grass;
    else g = fbm(px * 0.15, py * 0.15, seed + 803, 2) > 0.64 ? Ground.Rock : fbm(px * 0.25, py * 0.25, seed + 804, 2) > 0.5 ? Ground.Grass : Ground.Heath;
    gr[i] = g;
    if (land(px, py) < 0.6) walkable[i] = 0;
  }
  blockSteep(map, 0.85, Ground.Rock);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (onPath(x + 0.5, y + 0.5) && land(x + 0.5, y + 0.5) > 0.6) walkable[y * W + x] = 1;

  const S = map.structures;
  // ---- Bergstation: Gondeln hinunter nach Brandungswacht (Süden)
  S.push({ kind: 'cablecar', x: STATION.x, y: STATION.y, w: STATION.w, h: STATION.h, face: 0, variant: 0, label: 'Seilbahn nach Brandungswacht' });
  for (let y = STATION.y; y < H; y++) for (let x = STATION.x; x < STATION.x + STATION.w; x++) {
    gr[y * W + x] = Ground.Wood;
    walkable[y * W + x] = 1;
  }
  map.exits.push({ x0: STATION.x + 1, y0: STATION.y + 1, x1: STATION.x + STATION.w - 2, y1: STATION.y + STATION.h - 2, to: 'brandungswacht', tx: BRANDUNGSWACHT_CABLE.x, ty: BRANDUNGSWACHT_CABLE.y, dir: BRANDUNGSWACHT_CABLE.dir });
  // Seil hinunter: von der Station nach Süden aus der Karte, weit hinab
  S.push({ kind: 'cable', x: STATION.x + STATION.w / 2, y: STATION.y + STATION.h / 2, w: 0, h: 60, z: 0.6 + 2.3, z2: SEA_LEVEL + 4 });
  map.npcs.push({ x: OLE_SPOT.x, y: OLE_SPOT.y, dir: 0, shop: 'ole' });
  walkable[OLE_SPOT.y * W + OLE_SPOT.x] = 0;
  S.push({ kind: 'signpost', x: 47, y: 57, w: 1, h: 1, face: 0, label: 'Seilbahn – Brandungswacht' });
  walkable[57 * W + 47] = 0;

  // ---- Horst des Sturmkönigs: Felsnadel mit riesigem Nest, ringsum Knochen und Zweige
  S.push({ kind: 'eyrie', x: EYRIE.x, y: EYRIE.y, w: 3.4, h: 3.4, label: 'Horst des Sturmkönigs' });
  for (let y = EYRIE.y - 2; y <= EYRIE.y + 1; y++) for (let x = EYRIE.x - 2; x <= EYRIE.x + 1; x++) if (Math.hypot(x + 0.5 - EYRIE.x, y + 0.5 - EYRIE.y) < 2) walkable[y * W + x] = 0;

  // ---- Leuchtturm auf dem Kap, daneben eine Bank mit Blick aufs Meer und eine Fahne
  S.push({ kind: 'lighthouse', x: LIGHTHOUSE.x, y: LIGHTHOUSE.y, w: LIGHTHOUSE.d, h: LIGHTHOUSE.d, label: 'Leuchtturm am Möwenkap' });
  for (let y = LIGHTHOUSE.y - 2; y <= LIGHTHOUSE.y + 1; y++) for (let x = LIGHTHOUSE.x - 2; x <= LIGHTHOUSE.x + 1; x++) if (Math.hypot(x + 0.5 - LIGHTHOUSE.x, y + 0.5 - LIGHTHOUSE.y) < 1.7) walkable[y * W + x] = 0;
  S.push({ kind: 'bench', x: 55, y: 26, w: 2, h: 0.6 });
  blockRect(map, 55, 26, 56, 26);
  S.push({ kind: 'flag', x: 52, y: 22, w: 1, h: 1, variant: 1 });
  walkable[22 * W + 52] = 0;

  // ---- Kiefern im Windschatten, Felsen, Heide, Möwennester an der Klippe
  for (let k = 0; k < 55; k++) {
    const x = rng.int(3, W - 4), y = rng.int(3, H - 4), i = y * W + x;
    if (!walkable[i] || distTo(x + 0.5, y + 0.5, PATH) < 2.6 || distTo(x + 0.5, y + 0.5, CAPE_PATH) < 2.2 || land(x, y) < 4 || Math.hypot(x - EYRIE.x, y - EYRIE.y) < 6) continue;
    if (x >= STATION.x - 4 && y >= STATION.y - 5) continue;
    if (x < 30 && rng.next() < 0.6) plantTree(map, x, y, seed + 810, 1, 0.7 + rng.next() * 0.35);
    else {
      map.decorations.push({ x: x + 0.5, y: y + 0.5, kind: 'boulder', scale: rng.range(0.7, 1.4), rot: rng.range(0, 6.28) });
      walkable[i] = 0;
    }
  }
  for (let k = 0; k < 280; k++) {
    const x = rng.int(2, W - 3), y = rng.int(2, H - 3), i = y * W + x;
    if (!walkable[i] || gr[i] === Ground.Path || gr[i] === Ground.Wood) continue;
    map.decorations.push({ x: x + 0.5 + rng.range(-0.3, 0.3), y: y + 0.5 + rng.range(-0.3, 0.3), kind: gr[i] === Ground.Rock ? 'rock' : 'heather', scale: rng.range(0.6, 1.2), rot: rng.range(0, 6.28) });
  }
  for (let y = 4; y < H - 4; y += 7) {
    const x = Math.floor(cliffX(y)) + 1;
    if (hash2(x, y, seed + 820) < 0.7) map.decorations.push({ x: x + 0.5, y: y + 0.5, kind: 'nest', scale: 1, rot: y });
  }
  rim(map, seed + 830, (x, y) => (x <= 1 && y >= 27 && y <= 33) || (y >= H - 2 && x >= STATION.x && x < STATION.x + STATION.w), () => 'rock');

  // ---- Übergang nach Westen zum Windkamm
  edgeExit(map, 'w', 'windkamm', WINDKAMM_EAST);
  map.outsideHeight = SEA_LEVEL - 1.5;
  map.sea = { level: SEA_LEVEL };
  map.outside = {
    ground: Ground.Sand,
    zones: [
      { x0: -80, y0: -60, x1: 0, y1: H + 60, ground: Ground.Heath },
      { x0: -4, y0: 28, x1: 0, y1: 32, ground: Ground.Path },
    ],
  };
  // Der Westen liegt auf Kammhöhe: dort fällt nichts ab
  for (let y = -30; y < H + 30; y++) for (let x = -30; x < 0; x++) {
    if (hash2(x + 300, y + 300, seed + 840) > 0.2 || (y >= 27 && y <= 33)) continue;
    map.trees.push({ x: x + 0.5, y: y + 0.5, scale: 0.7 + hash2(x, y, seed + 841) * 0.4, variant: 1, rot: hash2(x, y, seed + 842) * 6.28 });
  }
  map.view = { x0: 0, y0: 0, x1: W, y1: H };

  // ---- Gegner: Seeadler an den Klippen, der Sturmkönig am Horst im Norden
  map.spawns = [
    { id: 'seeadler', count: 7 },
    { id: 'felsadler', count: 3 },
    { id: 'daemmerfalter', count: 3 },
    { id: 'panzerkugler', count: 4 },
    { id: 'sturmkoenig', count: 1, area: EYRIE_AREA },
  ];
  return map;
}
