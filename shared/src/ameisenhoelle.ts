// Ameisenhölle: drei Ebenen unter dem großen Hügel im Dünenmeer. Runde Kammern, verbunden durch
// gewundene Gänge, gegraben in Erde und Sandstein.
//
// Ebene 1 – Obere Gänge: Ankunft unter dem Lichtschacht, Kornkammer, Honigteich, Arbeiterhalle.
// Ebene 2 – Brutkammern: eine große Halle voller Eier, Larven und Puppen ringsum.
// Ebene 3 – Thronkammer: Wachhalle, zwei Seitenkammern und ganz oben der Saal der Königin.
//
// Kammern sind Ellipsen, Gänge Polylinien mit fester Breite; der Rand wird leicht ausgefranst. Alles
// andere ist Wand (Boden `Stone`); wie sie aussieht, baut der Client (client/src/nest.ts).

import { type P, distTo, smooth } from './fieldkit.js';
import { DUENENMEER_HILL, HOELLE1_HOLE, HOELLE1_TOP, HOELLE2_HOLE, HOELLE2_TOP, HOELLE3_TOP, type Arrival } from './links.js';
import { Ground, type MapData, type Structure } from './map.js';
import { fbm, hash2 } from './rng.js';

type Room = [x: number, y: number, rx: number, ry: number];
type Kind = Structure['kind'];
interface Plan {
  id: string;
  name: string;
  W: number;
  H: number;
  rooms: Room[];
  /** Gänge: Punkte und halbe Breite */
  tunnels: [P[], number][];
  /** Honigteiche */
  pools?: Room[];
  /** Einrichtung: Art, linke obere Zelle, Breite, Höhe (sperrt ihre Zellen) */
  things: [Kind, number, number, number, number][];
  /** Ankunft von oben; der Schacht liegt zwei Felder dahinter */
  top: Arrival;
  up: { x: number; y: number; to: string; at: Arrival };
  down?: { x: number; y: number; to: string; at: Arrival };
}

function build(p: Plan, seed: number): MapData {
  const { W, H } = p;
  const ground = new Uint8Array(W * H).fill(Ground.Stone);
  const walkable = new Uint8Array(W * H);
  const heights = new Float32Array((W + 1) * (H + 1));
  const ragged = (x: number, y: number): number => (fbm(x * 0.33, y * 0.33, seed, 2) - 0.5) * 1.5;
  const inRoom = (x: number, y: number, r: Room): number => (Math.hypot((x - r[0]) / r[2], (y - r[1]) / r[3]) - 1) * Math.min(r[2], r[3]);
  for (let y = 2; y < H - 2; y++) for (let x = 2; x < W - 2; x++) {
    const px = x + 0.5, py = y + 0.5, n = ragged(px, py);
    const open = p.rooms.some((r) => inRoom(px, py, r) + n * 0.8 < 0) || p.tunnels.some(([pts, half]) => distTo(px, py, pts) + n * 0.5 < half);
    if (!open) continue;
    const i = y * W + x;
    ground[i] = Ground.Nest;
    walkable[i] = 1;
  }
  const open = (x: number, y: number): boolean => ground[y * W + x] !== Ground.Stone;
  // einzelne Wandzapfen wegräumen, sonst bleibt man daran hängen
  for (let y = 2; y < H - 2; y++) for (let x = 2; x < W - 2; x++) {
    if (open(x, y) || [open(x - 1, y), open(x + 1, y), open(x, y - 1), open(x, y + 1)].filter(Boolean).length < 3) continue;
    ground[y * W + x] = Ground.Nest;
    walkable[y * W + x] = 1;
  }
  const pool = (x: number, y: number): number => Math.min(99, ...(p.pools ?? []).map((r) => Math.hypot((x - r[0]) / r[2], (y - r[1]) / r[3])));
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (pool(x + 0.5, y + 0.5) < 1 && open(x, y)) {
    ground[y * W + x] = Ground.Water;
    walkable[y * W + x] = 0;
  }
  for (let y = 0; y <= H; y++) for (let x = 0; x <= W; x++) heights[y * (W + 1) + x] = (fbm(x * 0.2, y * 0.2, seed + 1, 2) - 0.5) * 0.35 - (1 - smooth(0.7, 1.25, pool(x, y))) * 0.8;

  const structures: Structure[] = [];
  const things = [...p.things];
  for (const [kind, x, y, w, h] of things) {
    structures.push({ kind, x, y, w, h });
    for (let yy = y; yy < y + h; yy++) for (let xx = x; xx < x + w; xx++) walkable[yy * W + xx] = 0;
  }
  // Schacht nach oben und Loch nach unten: Zellen bleiben begehbar, darauf liegt der Übergang
  const exits: MapData['exits'] = [{ x0: p.up.x, y0: p.up.y, x1: p.up.x, y1: p.up.y, to: p.up.to, tx: p.up.at.x, ty: p.up.at.y, dir: p.up.at.dir }];
  structures.push({ kind: 'nestshaft', x: p.up.x, y: p.up.y, w: 1, h: 1 });
  const keep: [number, number, number][] = [[p.up.x, p.up.y, 1.5], [p.top.x, p.top.y, 1.5]];
  if (p.down) {
    const d = p.down;
    exits.push({ x0: d.x, y0: d.y, x1: d.x + 1, y1: d.y + 1, to: d.to, tx: d.at.x, ty: d.at.y, dir: d.at.dir });
    structures.push({ kind: 'nesthole', x: d.x, y: d.y, w: 2, h: 2 });
    keep.push([d.x + 0.5, d.y + 0.5, 2.2]);
  }
  for (const [x, y, r] of keep) for (let yy = Math.floor(y - r); yy <= y + r; yy++) for (let xx = Math.floor(x - r); xx <= x + r; xx++) if (Math.hypot(xx - x, yy - y) <= r) {
    ground[yy * W + xx] = Ground.Nest;
    walkable[yy * W + xx] = 1;
  }
  // Leuchtende Bernsteinpilze entlang der Wände, mit Abstand zueinander
  const glows: P[] = [];
  const order = [...Array(W * H).keys()].sort((a, b) => hash2(a % W, Math.floor(a / W), seed + 2) - hash2(b % W, Math.floor(b / W), seed + 2));
  for (const i of order) {
    const x = i % W, y = Math.floor(i / W);
    if (!walkable[i] || x < 3 || y < 3 || x > W - 4 || y > H - 4) continue;
    if (open(x, y - 1) || !open(x, y + 1)) continue; // nur unter einer Wand im Norden, gut sichtbar
    if (keep.some(([a, b, r]) => Math.hypot(x - a, y - b) < r + 1) || glows.some(([a, b]) => Math.hypot(x - a, y - b) < 6.5)) continue;
    // der Gang muss breit genug bleiben
    if (!walkable[i + W] || !walkable[i + 2 * W] || (!walkable[i - 1] && !walkable[i + 1])) continue;
    glows.push([x, y]);
    walkable[i] = 0;
    structures.push({ kind: 'nestglow', x, y, w: 1, h: 1, variant: Math.floor(hash2(x, y, seed + 3) * 3) });
  }
  // Was von der Ankunft aus nicht zu erreichen ist, wird gesperrt (dort soll nichts erscheinen)
  const seen = new Uint8Array(W * H);
  const todo = [p.top.y * W + p.top.x];
  seen[todo[0]] = 1;
  while (todo.length) {
    const i = todo.pop()!;
    for (const j of [i - 1, i + 1, i - W, i + W]) if (walkable[j] && !seen[j]) {
      seen[j] = 1;
      todo.push(j);
    }
  }
  for (let i = 0; i < W * H; i++) if (!seen[i]) walkable[i] = 0;

  return {
    id: p.id, name: p.name, width: W, height: H, heights, ground, walkable,
    trees: [], decorations: [], playerSpawn: { x: p.top.x, y: p.top.y }, dummySpawns: [], waterLevel: -0.36,
    structures, exits, npcs: [], monsters: true, outside: { ground: Ground.Stone, zones: [] },
    walled: true, indoor: true, nest: true,
  };
}

export function generateHoelle1(seed = 1907): MapData {
  const map = build({
    id: 'hoelle1', name: 'Obere Gänge', W: 60, H: 52,
    rooms: [[9.5, 9.5, 6, 5], [29, 12, 7.5, 5.5], [49, 11, 7.5, 6.5], [13, 29, 8, 6], [33, 30, 8.5, 6.5], [51, 29, 6, 6], [15, 44, 6.5, 4.5], [47, 44, 7.5, 5]],
    tunnels: [
      [[[9, 9], [18, 7], [29, 12]], 1.7], [[[29, 12], [39, 15], [49, 11]], 1.7], [[[9, 9], [7, 19], [13, 29]], 1.8], [[[29, 12], [27, 21], [33, 30]], 1.8],
      [[[13, 29], [23, 32], [33, 30]], 1.7], [[[33, 30], [43, 26], [51, 29]], 1.7], [[[49, 11], [55, 20], [51, 29]], 1.7], [[[13, 29], [10, 38], [15, 44]], 1.7],
      [[[15, 44], [31, 47], [47, 44]], 1.8], [[[51, 29], [54, 37], [47, 44]], 1.7], [[[33, 30], [31, 39], [31, 47]], 1.6],
    ],
    pools: [[34.5, 28.8, 3.4, 2.2]],
    things: [['seedstore', 46, 7, 3, 2], ['seedstore', 52, 9, 2, 2], ['seedstore', 51, 14, 2, 2], ['honeypot', 29, 27, 1, 1], ['honeypot', 39, 31, 1, 1], ['honeypot', 30, 33, 1, 1], ['seedstore', 9, 26, 2, 2], ['eggs', 12, 42, 2, 1]],
    top: HOELLE1_TOP, up: { x: 9, y: 6, to: 'duenenmeer', at: DUENENMEER_HILL }, down: { x: 50, y: 44, to: 'hoelle2', at: HOELLE2_TOP },
  }, seed + 1700);
  map.spawns = [
    { id: 'sandameise', count: 5, area: [38, 4, 57, 20] },
    { id: 'sandameise', count: 5, area: [4, 20, 24, 48] },
    { id: 'feuerameise', count: 4, area: [20, 5, 38, 24] },
    { id: 'feuerameise', count: 5, area: [22, 22, 58, 48] },
    { id: 'saeureameise', count: 3, area: [40, 20, 58, 48] },
    { id: 'saeureameise', count: 2, area: [24, 23, 42, 38] },
  ];
  return map;
}

export function generateHoelle2(seed = 1907): MapData {
  const map = build({
    id: 'hoelle2', name: 'Brutkammern', W: 64, H: 56,
    rooms: [[9.5, 47, 6, 5], [32, 29, 12, 8.5], [11, 28, 7.5, 7], [54, 29, 7, 8.5], [16, 10, 9, 5.5], [50, 10, 9, 5.5], [33, 48, 9, 4.5]],
    tunnels: [
      [[[9, 47], [20, 45], [33, 48]], 1.8], [[[9, 47], [6, 38], [11, 28]], 1.8], [[[33, 48], [36, 40], [32, 29]], 2], [[[11, 28], [21, 25], [32, 29]], 1.8],
      [[[32, 29], [44, 32], [54, 29]], 1.8], [[[11, 28], [9, 19], [16, 10]], 1.7], [[[16, 10], [33, 8], [50, 10]], 1.8], [[[54, 29], [57, 19], [50, 10]], 1.8],
      [[[32, 29], [30, 17], [33, 8]], 1.7], [[[33, 48], [48, 46], [54, 34]], 1.7],
    ],
    pools: [[15.5, 9.6, 3.2, 1.8]],
    things: [
      ['eggs', 24, 24, 3, 2], ['eggs', 37, 23, 3, 2], ['eggs', 23, 32, 2, 2], ['eggs', 39, 33, 3, 2], ['eggs', 31, 24, 2, 1], ['larvae', 6, 25, 2, 2], ['larvae', 13, 23, 2, 2], ['larvae', 7, 31, 2, 1],
      ['eggs', 55, 24, 3, 2], ['larvae', 50, 26, 2, 1], ['larvae', 56, 32, 2, 2], ['honeypot', 20, 11, 1, 1], ['honeypot', 10, 9, 1, 1], ['seedstore', 28, 46, 2, 2], ['larvae', 37, 49, 2, 1], ['eggs', 46, 7, 2, 1],
    ],
    top: HOELLE2_TOP, up: { x: 9, y: 50, to: 'hoelle1', at: HOELLE1_HOLE }, down: { x: 55, y: 9, to: 'hoelle3', at: HOELLE3_TOP },
  }, seed + 1800);
  map.spawns = [
    { id: 'brutpflegerin', count: 4, area: [20, 20, 45, 38] },
    { id: 'brutpflegerin', count: 2, area: [4, 20, 19, 36] },
    { id: 'brutpflegerin', count: 2, area: [46, 20, 61, 38] },
    { id: 'feuerameise', count: 4, area: [4, 38, 44, 53] },
    { id: 'saeureameise', count: 4, area: [6, 4, 40, 36] },
    { id: 'soldatenameise', count: 4, area: [18, 18, 61, 38] },
    { id: 'soldatenameise', count: 2, area: [40, 4, 60, 16] },
  ];
  return map;
}

export function generateHoelle3(seed = 1907): MapData {
  const map = build({
    id: 'hoelle3', name: 'Thronkammer', W: 58, H: 60,
    rooms: [[28.5, 53, 5.5, 4.5], [28.5, 40, 10, 6], [9.5, 33, 6.5, 7.5], [48, 33, 6.5, 7.5], [28.5, 15, 17, 11]],
    tunnels: [
      [[[28.5, 53], [26, 47], [28.5, 40]], 2], [[[28.5, 40], [30, 32], [28.5, 22]], 2.6], [[[28.5, 40], [18, 39], [9.5, 33]], 1.8], [[[28.5, 40], [39, 38], [48, 33]], 1.8],
      [[[9.5, 33], [8, 23], [15, 16]], 1.8], [[[48, 33], [50, 23], [42, 16]], 1.8],
    ],
    pools: [[16.5, 14, 2.4, 3], [40.5, 14, 2.4, 3]],
    things: [
      ['antthrone', 26, 5, 5, 3], ['eggs', 21, 6, 3, 2], ['eggs', 33, 6, 3, 2], ['honeypot', 24, 9, 1, 1], ['honeypot', 32, 9, 1, 1], ['honeypot', 20, 20, 1, 1], ['honeypot', 36, 20, 1, 1],
      ['larvae', 5, 30, 2, 2], ['eggs', 9, 27, 2, 1], ['seedstore', 51, 30, 2, 2], ['seedstore', 46, 27, 2, 2], ['larvae', 50, 37, 2, 1],
    ],
    top: HOELLE3_TOP, up: { x: 28, y: 55, to: 'hoelle2', at: HOELLE2_HOLE },
  }, seed + 1900);
  map.spawns = [
    { id: 'soldatenameise', count: 4, area: [17, 33, 41, 47] },
    { id: 'soldatenameise', count: 4, area: [13, 9, 44, 26] },
    { id: 'schwarmameise', count: 3, area: [3, 24, 17, 41] },
    { id: 'schwarmameise', count: 3, area: [41, 24, 55, 41] },
    { id: 'schwarmameise', count: 3, area: [13, 9, 44, 26] },
    { id: 'saeureameise', count: 3, area: [3, 24, 55, 41] },
    { id: 'ameisenkoenigin', count: 1, area: [20, 8, 37, 22] },
  ];
  return map;
}
