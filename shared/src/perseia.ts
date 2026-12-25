// Perseia, die Hauptstadt nördlich der Lichtung: ummauert, mit Südtor, Torgasse, Marktplatz mit
// Brunnen, dem Moosbach quer durch die Stadt und den ersten Läden. Vieles ist noch Baustelle.
// Wie alle Karten wird sie aus dem Seed erzeugt und von Server und Client gleich berechnet.

import { KNORRHAIN_WEST } from './links.js';
import { MODERBRUCH_ENTRY } from './moderbruch.js';
import { Ground, type MapData, type Structure, type TreeObject, cityWallsSouth, idx, inBounds } from './map.js';
import { hash2 } from './rng.js';

// Entworfen wird auf einem Raster von 72 × 72 Feldern; danach wird die Karte auf die Stadtmauer
// zugeschnitten (CROP), damit die Mauer der Kartenrand ist. Alles außerhalb bleibt Kulisse.
const W = 72;
const H = 72;
/** Ausschnitt der fertigen Karte im Entwurfsraster: genau die Mauer samt Türmen */
export const PERSEIA_CROP = { x: 4, y: 3, w: 64, h: 61 };
/** Ankunft in einem Innenraum (muss zu ROOM_ARRIVAL in interiors.ts passen) */
const ROOM_ARRIVAL_X = 5, ROOM_ARRIVAL_Y = 7;
/** Halbe Breite des Wassers zwischen den Kaimauern (Mitte bis Mauer) */
export const STREAM_HALF = 1.35;
/** Torbogen des Südtors in Kartenkoordinaten (nach dem Zuschnitt) */
export const PERSEIA_GATE = { x0: 26, y0: 59, x1: 29, y1: 60 };
/** Westtor (Kartenkoordinaten): Zeilen des Durchgangs; die linke Spalte führt in den Moderbruch */
export const PERSEIA_WEST_GATE = { x0: 0, y0: 26, x1: 1, y1: 29 };
/** Ankunft im Westtor, vom Moderbruch kommend */
export const PERSEIA_WEST_ARRIVAL = { x: 1, y: 27, dir: 6 };
/** Westtor im Entwurfsraster (vor dem Zuschnitt) */
const WEST_GATE: [number, number, number, number] = [4, 29, 5, 32];
/** Osttor im Entwurfsraster (vor dem Zuschnitt); führt in den Knorrhain */
const EAST_GATE: [number, number, number, number] = [66, 29, 67, 32];
/** Osttor (Kartenkoordinaten): die rechte Spalte führt in den Knorrhain */
export const PERSEIA_EAST_GATE = { x0: 62, y0: 26, x1: 63, y1: 29 };

/** Mittellinie des Moosbachs (y abhängig von x, Zellmitten) */
export const bachY = (x: number): number => 50 + 2.4 * Math.sin(x * 0.17 + 0.6);

type Rect = [number, number, number, number]; // x0, y0, x1, y1 (Zellen, einschließlich)
const inR = (x: number, y: number, r: Rect): boolean => x >= r[0] && x <= r[2] && y >= r[1] && y <= r[3];

// Gassen und Plätze (Zellen)
const STREETS: Rect[] = [
  [30, 36, 33, 63], // Torgasse bis durchs Tor
  [6, 29, 17, 32], // zum Westtor
  [46, 29, 65, 32], // zum Osttor
  [6, 42, 53, 43], // Mittelgasse
  [14, 33, 15, 61],
  [51, 33, 52, 61],
  [8, 16, 19, 18], // Vorplatz der Laternenkirche, hinüber zum Markt
  [16, 19, 17, 28], // vom Vorplatz am Lagerhaus vorbei zur Gasse am Westtor
];
const PLAZA: Rect = [18, 18, 45, 35];
const PARK: Rect = [54, 34, 64, 59];
/** Terrasse des Ratshofs (oben eben, Höhe TERRACE_H), Treppe in der Mitte der Vorderkante */
const TERRACE: Rect = [21, 5, 42, 16];
const TERRACE_H = 1.0;
const STAIRS: Rect = [29, 17, 34, 17];

/** Gebäude im Entwurfsraster; `interior` macht es betretbar (Kennung des Innenraums) */
export interface Bld { x: number; y: number; w: number; h: number; kind: 'house' | 'shop' | 'site' | 'church'; face: number; sign?: string; variant?: number; interior?: string; /** Ankunft im Innenraum, wenn er nicht die übliche Ladengröße hat */ arrival?: { x: number; y: number } }

/**
 * Tür eines Gebäudes in Kartenkoordinaten (nach dem Zuschnitt): die Türzelle am Rand des Gebäudes
 * (Mitte der Vorderseite) und die Zelle davor, auf der man beim Herauskommen steht.
 */
export function doorOf(b: Bld, crop: { x: number; y: number }): { door: { x: number; y: number }; outside: { x: number; y: number; dir: number } } {
  const x = b.x - crop.x, y = b.y - crop.y, mx = x + Math.floor(b.w / 2), my = y + Math.floor(b.h / 2);
  switch (b.face) {
    case 2: return { door: { x, y: my }, outside: { x: x - 1, y: my, dir: 2 } };
    case 4: return { door: { x: mx, y }, outside: { x: mx, y: y - 1, dir: 4 } };
    case 6: return { door: { x: x + b.w - 1, y: my }, outside: { x: x + b.w, y: my, dir: 6 } };
    default: return { door: { x: mx, y: y + b.h - 1 }, outside: { x: mx, y: y + b.h, dir: 0 } };
  }
}
export const PERSEIA_BUILDINGS: Bld[] = [
  { x: 23, y: 37, w: 6, h: 5, kind: 'shop', face: 6, sign: 'weapon', interior: 'waffenladen' },
  { x: 35, y: 37, w: 6, h: 5, kind: 'shop', face: 2, sign: 'potion', interior: 'kraeuterstube' },
  { x: 22, y: 6, w: 20, h: 10, kind: 'site', face: 0, variant: 2 }, // Ratshof
  { x: 47, y: 20, w: 9, h: 8, kind: 'site', face: 2, variant: 1 }, // Gasthaus
  { x: 7, y: 20, w: 9, h: 8, kind: 'site', face: 6, variant: 1 }, // Lagerhaus
  { x: 23, y: 54, w: 6, h: 5, kind: 'site', face: 6, variant: 0 }, // Rüstungen
  { x: 35, y: 54, w: 6, h: 5, kind: 'site', face: 2, variant: 0 }, // Friseur
  { x: 48, y: 6, w: 13, h: 10, kind: 'site', face: 0, variant: 1 }, // Übungshof
  { x: 7, y: 6, w: 13, h: 10, kind: 'church', face: 0, interior: 'laternenkirche', arrival: { x: 7, y: 14 } },
  { x: 7, y: 36, w: 5, h: 5, kind: 'house', face: 0, variant: 0 },
  { x: 17, y: 36, w: 4, h: 4, kind: 'house', face: 0, variant: 1 },
  { x: 7, y: 55, w: 5, h: 4, kind: 'house', face: 4, variant: 2 },
  { x: 17, y: 55, w: 4, h: 4, kind: 'house', face: 4, variant: 0 },
  { x: 43, y: 37, w: 5, h: 4, kind: 'house', face: 0, variant: 2 },
  { x: 43, y: 55, w: 5, h: 4, kind: 'house', face: 4, variant: 1 },
  { x: 59, y: 20, w: 5, h: 6, kind: 'house', face: 2, variant: 0 },
  { x: 8, y: 45, w: 4, h: 3, kind: 'house', face: 4, variant: 1 },
  { x: 17, y: 45, w: 4, h: 3, kind: 'house', face: 4, variant: 2 },
  { x: 43, y: 45, w: 5, h: 3, kind: 'house', face: 4, variant: 0 },
];
/** Namen der Baustellen und Läden für Schilder und Vorschau (gleiche Reihenfolge wie oben) */
export const PERSEIA_NAMES = ['Waffenladen', 'Kräuterstube', 'Ratshof', 'Gasthaus', 'Lagerhaus', 'Rüstungen', 'Friseur', 'Übungshof', 'Laternenkirche'];

const STALLS: [number, number, number][] = [[20, 20, 0], [24, 20, 1], [38, 20, 2], [42, 20, 0], [20, 33, 3], [42, 33, 1]];
export const FOUNTAIN = { x: 32, y: 27, r: 2.6 };

export function generatePerseia(seed = 1907): MapData {
  const n = W * H;
  const ground = new Uint8Array(n);
  const walkable = new Uint8Array(n).fill(1);
  const heights = new Float32Array((W + 1) * (H + 1));
  const map: MapData = {
    id: 'perseia',
    name: 'Perseia',
    width: W,
    height: H,
    heights,
    ground,
    walkable,
    trees: [],
    decorations: [],
    playerSpawn: { x: 31, y: 58 },
    dummySpawns: [],
    // Kanal: Wasser fast bis an die Abdeckung der Kaimauern
    waterLevel: -0.15,
    structures: [],
    exits: [],
    // Händler stehen in ihren Läden (Innenräume)
    npcs: [],
    monsters: false,
    outside: {
      ground: Ground.Grass,
      zones: [
        { x0: -60, y0: H, x1: W + 60, y1: H + 80, ground: Ground.Grass },
        { x0: 30, y0: H, x1: 34, y1: H + 12, ground: Ground.Path },
      ],
    },
  };
  const block = (x: number, y: number): void => {
    if (inBounds(map, x, y)) walkable[idx(map, x, y)] = 0;
  };
  const blockRect = (x0: number, y0: number, x1: number, y1: number): void => {
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) block(x, y);
  };

  const water = (x: number, y: number): boolean => Math.abs(y + 0.5 - bachY(x + 0.5)) < 1.5;
  const street = (x: number, y: number): boolean => STREETS.some((r) => inR(x, y, r));
  const insideWall = (x: number, y: number): boolean => x >= 6 && x <= 65 && y >= 5 && y <= 61;
  const wallRing = (x: number, y: number): boolean => x >= 4 && x <= 67 && y >= 3 && y <= 63 && !insideWall(x, y);

  // ---- Boden
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const i = y * W + x;
      let g: Ground;
      if (water(x, y)) g = street(x, y) ? Ground.Cobble : Ground.Water;
      else if (wallRing(x, y)) g = inR(x, y, [30, 62, 33, 63]) || inR(x, y, WEST_GATE) || inR(x, y, EAST_GATE) ? Ground.Cobble : Ground.Stone;
      else if (!insideWall(x, y)) g = inR(x, y, [30, 64, 33, H - 1]) ? Ground.Path : hash2(x, y, seed + 3) > 0.7 ? Ground.Meadow : Ground.Grass;
      else if (inR(x, y, TERRACE) || inR(x, y, STAIRS)) g = Ground.Plaza;
      else if (inR(x, y, PLAZA)) g = Ground.Plaza;
      else if (street(x, y)) g = Ground.Cobble;
      else if (inR(x, y, PARK)) g = Ground.Meadow;
      else g = Ground.Grass;
      ground[i] = g;
      if (g === Ground.Water) walkable[i] = 0;
    }
  }

  // ---- Höhen: eben; Bachbett vertieft, Ratshof auf einer Terrasse
  for (let y = 0; y <= H; y++) {
    for (let x = 0; x <= W; x++) {
      let h = 0;
      // Bachbett: weich nach der Mittellinie vertieft (die Kaimauern stehen bei STREAM_HALF), auch
      // unter den Brücken, damit das Wasser durchfließt; dort läuft man auf dem Brückendeck
      // (Abstand senkrecht zur Bachlinie; flach bis zur Mitte, dann weich zur Mauer hin, damit
      // außerhalb der Kaimauern nichts einsinkt)
      const slope = 0.408 * Math.cos(x * 0.17 + 0.6);
      const dp = Math.abs(y - bachY(x)) / Math.sqrt(1 + slope * slope);
      if (dp < 1.45) h = dp < 0.5 ? -0.9 : (-0.9 * (1.45 - dp)) / 0.95;
      if (x >= TERRACE[0] && x <= TERRACE[2] + 1 && y >= TERRACE[1] && y <= TERRACE[3] + 1) h = TERRACE_H;
      heights[y * (W + 1) + x] = h;
    }
  }
  // Rand der Terrasse ist steil: dort kann man nicht gehen (außer auf der Treppe)
  for (let y = TERRACE[1] - 1; y <= TERRACE[3] + 1; y++) {
    block(TERRACE[0] - 1, y);
    block(TERRACE[2] + 1, y);
  }
  for (let x = TERRACE[0] - 1; x <= TERRACE[2] + 1; x++) if (!inR(x, TERRACE[3] + 1, STAIRS)) block(x, TERRACE[3] + 1);
  // Die Stützmauern stehen auf den steilen Randzellen links, rechts und vorn
  map.structures.push({ kind: 'terrace', x: TERRACE[0] - 1, y: TERRACE[1], w: TERRACE[2] - TERRACE[0] + 3, h: TERRACE[3] - TERRACE[1] + 2, variant: TERRACE_H });
  map.structures.push({ kind: 'stairs', x: STAIRS[0], y: STAIRS[1], w: STAIRS[2] - STAIRS[0] + 1, h: 1, face: 0, variant: TERRACE_H });

  // ---- Mauer, Türme und Tore
  const S = map.structures;
  S.push(...cityWallsSouth());
  S.push({ kind: 'wall', x: 4, y: 3, w: 64, h: 2 });
  for (const [x, y] of [[5, 4], [67, 4]] as const) S.push({ kind: 'tower', x, y, w: 5.2, h: 5.2 });
  // West- und Ostmauer, unterbrochen von Tor und Bachgitter
  for (const wx of [4, 66]) {
    // Westtor zum Moderbruch, Osttor zum Knorrhain
    const west = wx === 4;
    const gaps: [number, number, Structure][] = [[29, 32, { kind: 'gate', x: wx, y: 29, w: 2, h: 4, face: west ? 2 : 6, label: 'Perseia' }]];
    const rows = [...Array(H).keys()].filter((y) => water(wx, y) || water(wx + 1, y));
    if (rows.length) gaps.push([rows[0], rows[rows.length - 1], { kind: 'grate', x: wx, y: rows[0], w: 2, h: rows.length, face: wx === 4 ? 2 : 6 }]);
    gaps.sort((a, b) => a[0] - b[0]);
    let y = 5;
    for (const [g0, g1, s] of gaps) {
      if (g0 > y) S.push({ kind: 'wall', x: wx, y, w: 2, h: g0 - y });
      S.push(s);
      y = g1 + 1;
    }
    S.push({ kind: 'wall', x: wx, y, w: 2, h: 62 - y });
    for (const ty of [27.4, 33.6]) S.push({ kind: 'tower', x: wx + 1, y: ty, w: 3.4, h: 3.4 });
  }
  for (let y = 3; y <= 63; y++) for (let x = 4; x <= 67; x++) if (wallRing(x, y) && !inR(x, y, [30, 62, 33, 63]) && !inR(x, y, WEST_GATE) && !inR(x, y, EAST_GATE)) block(x, y);
  for (const s of S) if (s.kind === 'tower') {
    const r = s.w / 2;
    for (let y = Math.floor(s.y - r); y <= s.y + r; y++) for (let x = Math.floor(s.x - r); x <= s.x + r; x++) if (Math.hypot(x + 0.5 - s.x, y + 0.5 - s.y) < r + 0.2) block(x, y);
  }

  // ---- Brücken, wo Gassen den Bach kreuzen
  for (const r of STREETS) {
    const cells: [number, number][] = [];
    for (let y = r[1]; y <= r[3]; y++) for (let x = r[0]; x <= r[2]; x++) if (water(x, y) && insideWall(x, y)) cells.push([x, y]);
    if (!cells.length) continue;
    const xs = cells.map((c) => c[0]), ys = cells.map((c) => c[1]);
    const vertical = r[3] - r[1] > r[2] - r[0];
    S.push({ kind: 'bridge', x: Math.min(...xs), y: Math.min(...ys), w: Math.max(...xs) - Math.min(...xs) + 1, h: Math.max(...ys) - Math.min(...ys) + 1, face: vertical ? 0 : 6 });
  }

  // ---- Gebäude, Baustellen, Marktstände, Brunnen
  for (const [k, b] of PERSEIA_BUILDINGS.entries()) {
    S.push({ kind: b.kind, x: b.x, y: b.y, w: b.w, h: b.h, face: b.face, sign: b.sign, variant: b.variant, label: PERSEIA_NAMES[k] });
    blockRect(b.x, b.y, b.x + b.w - 1, b.y + b.h - 1);
  }
  // Kirchplatz: Laternen am Weg, Bäumchen und eine Bank. Hinter der Kirche ist kein Durchgang.
  for (const [x, y] of [[8, 18], [11, 19], [15, 19], [18, 21], [18, 26]]) {
    S.push({ kind: 'lantern', x, y, w: 1, h: 1 });
    block(x, y);
  }
  for (const [x, y] of [[8, 16], [18, 16]]) {
    S.push({ kind: 'planter', x, y, w: 1, h: 1 });
    block(x, y);
  }
  S.push({ kind: 'bench', x: 12, y: 19.1, w: 2, h: 0.5 });
  blockRect(12, 19, 13, 19);
  blockRect(6, 5, 19, 5);
  blockRect(6, 5, 6, 15);
  for (const [x, y, v] of STALLS) {
    S.push({ kind: 'stall', x, y, w: 2, h: 1, face: y < 27 ? 0 : 4, variant: v });
    blockRect(x, y, x + 1, y);
  }
  S.push({ kind: 'fountain', x: FOUNTAIN.x, y: FOUNTAIN.y, w: FOUNTAIN.r * 2, h: FOUNTAIN.r * 2 });
  for (let y = FOUNTAIN.y - 3; y <= FOUNTAIN.y + 3; y++) for (let x = FOUNTAIN.x - 3; x <= FOUNTAIN.x + 3; x++) if (Math.hypot(x + 0.5 - FOUNTAIN.x, y + 0.5 - FOUNTAIN.y) < FOUNTAIN.r) block(x, y);
  for (const s of map.npcs) block(s.x, s.y);

  // ---- Bäume: Uferpark, am Markt, vor der Mauer, im Wald südlich der Stadt
  const tree = (x: number, y: number, scale: number, variant = 0): void => {
    const t: TreeObject = { x, y, scale, variant, rot: hash2(Math.floor(x * 7), Math.floor(y * 7), seed + 5) * Math.PI * 2 };
    map.trees.push(t);
    block(Math.floor(x), Math.floor(y));
  };
  for (let y = PARK[1]; y <= PARK[3]; y += 3) for (let x = PARK[0] + 1; x <= PARK[2]; x += 3) {
    const h = hash2(x, y, seed + 31);
    const tx = x + 0.5 + (hash2(x, y, seed + 32) - 0.5) * 1.4, ty = y + 0.5 + (hash2(x, y, seed + 33) - 0.5) * 1.4;
    if (h < 0.78 && !water(Math.floor(tx), Math.floor(ty)) && Math.abs(ty - bachY(tx)) > 2.2) tree(tx, ty, 0.85 + h * 0.4, h > 0.62 ? 2 : 0);
  }
  for (const [x, y] of [[19.5, 24.5], [44.5, 24.5], [19.5, 29.5], [44.5, 29.5], [26.5, 46.5], [38.5, 46.5]]) tree(x, y, 0.9);
  for (let x = 0; x < W; x++) for (let y = 0; y < H; y++) {
    if (insideWall(x, y) || wallRing(x, y) || inR(x, y, [28, 62, 35, H - 1]) || inR(x, y, [66, 28, W - 1, 33]) || water(x, y)) continue;
    // vor der Mauer locker, an den Kartenrändern dichter
    const edge = Math.min(x, y, W - 1 - x);
    const chance = edge < 2 ? 0.5 : y > 64 ? 0.12 : 0.05;
    if (hash2(x, y, seed + 40) < chance) tree(x + 0.5 + (hash2(x, y, seed + 41) - 0.5) * 0.5, y + 0.5 + (hash2(x, y, seed + 42) - 0.5) * 0.5, 0.8 + hash2(x, y, seed + 43) * 0.5, hash2(x, y, seed + 44) > 0.7 ? 1 : 0);
  }
  // Kulisse: Wald südlich der Stadt (außerhalb der Karte), Weg bleibt frei
  for (let y = H; y < H + 26; y++) for (let x = -20; x < W + 20; x++) {
    if (x >= 29 && x <= 35) continue;
    if (hash2(x + 200, y, seed + 50) < 0.38) map.trees.push({ x: x + 0.5, y: y + 0.5, scale: 0.8 + hash2(x, y, seed + 51) * 0.5, variant: hash2(x, y, seed + 52) > 0.55 ? 1 : 0, rot: hash2(x, y, seed + 53) * 6.28 });
  }
  // Büsche im Park und an den Häusern
  for (let k = 0; k < 40; k++) {
    const x = Math.floor(hash2(k, 1, seed + 60) * W), y = Math.floor(hash2(k, 2, seed + 60) * H);
    const g = ground[y * W + x];
    if (!walkable[y * W + x] || (g !== Ground.Grass && g !== Ground.Meadow) || !insideWall(x, y)) continue;
    map.decorations.push({ x: x + 0.5, y: y + 0.5, kind: 'bush', scale: 0.7 + hash2(k, 3, seed) * 0.4, rot: hash2(k, 4, seed) * 6.28 });
  }
  const out = crop(map);
  // Türzellen sind begehbar (das Gebäude selbst nicht)
  for (const b of PERSEIA_BUILDINGS) if (b.interior) {
    const d = doorOf(b, PERSEIA_CROP);
    out.walkable[d.door.y * out.width + d.door.x] = 1;
  }
  return out;
}

/**
 * Schneidet die Karte auf die Mauer zu und verschiebt alles in die neuen Koordinaten. Bäume und
 * Bauwerke außerhalb bleiben als Kulisse erhalten. Wer den Torbogen betritt, ist wieder auf der
 * Lichtung vor dem Tor; wer von dort kommt, steht im Torbogen.
 */
function crop(m: MapData): MapData {
  const { x: ox, y: oy, w, h } = PERSEIA_CROP;
  const ground = new Uint8Array(w * h), walkable = new Uint8Array(w * h);
  const heights = new Float32Array((w + 1) * (h + 1));
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    ground[y * w + x] = m.ground[(y + oy) * m.width + x + ox];
    walkable[y * w + x] = m.walkable[(y + oy) * m.width + x + ox];
  }
  for (let y = 0; y <= h; y++) for (let x = 0; x <= w; x++) heights[y * (w + 1) + x] = m.heights[(y + oy) * (m.width + 1) + x + ox];
  const shift = <T extends { x: number; y: number }>(o: T): T => ({ ...o, x: o.x - ox, y: o.y - oy });
  // Der Bach fließt unter der Mauer hindurch weiter ins Umland
  const water = (x: number): number[] => [...Array(m.height).keys()].filter((y) => m.ground[y * m.width + x] === Ground.Water).map((y) => y - oy);
  const wl = water(ox), wr = water(ox + w - 1);
  const g = PERSEIA_GATE;
  return {
    ...m,
    width: w,
    height: h,
    ground,
    walkable,
    heights,
    trees: m.trees.map(shift),
    decorations: m.decorations.map(shift),
    structures: m.structures.map(shift),
    npcs: m.npcs.map(shift),
    playerSpawn: shift(m.playerSpawn),
    exits: [
      { x0: g.x0, y0: g.y0, x1: g.x1, y1: g.y1, to: 'lichtung', tx: 31, ty: 1, dir: 0 },
      // Westtor: hinaus in den Moderbruch, Ankunft auf dem Weg vor dem Tor
      { x0: 0, y0: PERSEIA_WEST_GATE.y0, x1: 0, y1: PERSEIA_WEST_GATE.y1, to: 'moderbruch', tx: MODERBRUCH_ENTRY.x, ty: MODERBRUCH_ENTRY.y, dir: 2 },
      // Osttor: hinaus in den Knorrhain
      { x0: w - 1, y0: PERSEIA_EAST_GATE.y0, x1: w - 1, y1: PERSEIA_EAST_GATE.y1, to: 'knorrhain', tx: KNORRHAIN_WEST.x, ty: KNORRHAIN_WEST.y, dir: KNORRHAIN_WEST.dir },
      // Ladentüren: hinein in den Innenraum, Ankunft gleich hinter der Tür
      ...PERSEIA_BUILDINGS.filter((b) => b.interior).map((b) => {
        const d = doorOf(b, PERSEIA_CROP);
        return { x0: d.door.x, y0: d.door.y, x1: d.door.x, y1: d.door.y, to: b.interior!, tx: b.arrival?.x ?? ROOM_ARRIVAL_X, ty: b.arrival?.y ?? ROOM_ARRIVAL_Y, dir: 4 };
      }),
    ],
    walled: true,
    decks: m.structures.filter((s) => s.kind === 'bridge').map((s) => ({ x0: s.x - ox, y0: s.y - oy - 0.4, x1: s.x - ox + s.w, y1: s.y - oy + s.h + 0.4, h: 0.06 })),
    // Mittellinie des Moosbachs in Kartenkoordinaten, für Kaimauern und Wasser
    stream: { half: STREAM_HALF, pts: [...Array(Math.round((w + 16) / 0.5) + 1).keys()].map((i): [number, number] => { const x = -8 + i * 0.5; return [x, bachY(x + ox) - oy]; }) },
    outside: {
      ground: Ground.Grass,
      zones: [
        { x0: g.x0, y0: h, x1: g.x1 + 1, y1: h + 10, ground: Ground.Path },
        { x0: w, y0: PERSEIA_EAST_GATE.y0, x1: w + 12, y1: PERSEIA_EAST_GATE.y1 + 1, ground: Ground.Path },
        ...(wl.length ? [{ x0: -60, y0: Math.min(...wl), x1: 0, y1: Math.max(...wl) + 1, ground: Ground.Water }] : []),
        ...(wr.length ? [{ x0: w, y0: Math.min(...wr), x1: w + 60, y1: Math.max(...wr) + 1, ground: Ground.Water }] : []),
      ],
    },
  };
}
