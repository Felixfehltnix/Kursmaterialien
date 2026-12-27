// Sternfall, die Stadt der Magier: Sie liegt in dem Krater, den ein gefallener Stern geschlagen hat.
// In der Mitte schwebt sein Splitter über dem Kratersee, ringsum läuft die Promenade, dahinter stehen
// die Häuser mit ihren krummen Spitzdächern. Im Norden die Sternwarte, im Osten schneidet der Weg
// zum Käferwald durch den Kraterrand. Der Krater liegt tiefer als das Land ringsum.

import { type P, blockRect, distTo, emptyField, plantTree, rim } from './fieldkit.js';
import { Ground, type MapData, idx } from './map.js';
import { fbm, hash2 } from './rng.js';

const W = 76;
const H = 72;
export const CRATER = { x: 38, y: 37 };
/** Halbmesser: Insel, See, Promenade, Fuß und Kamm des Kraterrands */
const ISLET = 3.6, LAKE = 9, WALK = 13.2, FOOT = 25, CREST = 30;
/** Höhe des Kraterbodens (das Land ringsum liegt auf 0) */
const FLOOR = -3.2;
const EAST: P[] = [[CRATER.x + 11, 37], [56, 37], [64, 36], [76, 37]];

/** Türen und Plätze, an denen später Figuren stehen */
export const STERNFALL_SPOTS = {
  gate: { x: 38, y: 21 },
  shard: { x: 38, y: 41 },
  east: { x: 74, y: 37 },
};

/** Häuser rund um die Promenade: Winkel (0 = Osten, 90 = Süden), Abstand, Durchmesser, Dachfarbe */
const HOUSES: { a: number; r: number; w: number; variant: number; sign?: string; interior?: string }[] = [
  { a: 24, r: 18.5, w: 5, variant: 0, sign: 'staff', interior: 'stabmacherei' },
  { a: 47, r: 18.8, w: 4.4, variant: 1 },
  { a: 70, r: 18.4, w: 5, variant: 2 },
  { a: 110, r: 18.4, w: 5, variant: 0, sign: 'potion', interior: 'trankstube' },
  { a: 133, r: 19, w: 4.4, variant: 2 },
  { a: 156, r: 18.4, w: 4.6, variant: 1 },
  { a: 180, r: 19, w: 6, variant: 0 },
  { a: 205, r: 18.6, w: 4.4, variant: 2 },
  { a: 336, r: 18.6, w: 4.6, variant: 1 },
];

/** Haustür: Zelle gleich vor der Tür, dazu der Platz davor und die Blickrichtung nach draußen */
export const STERNFALL_DOORS: Record<string, { x: number; y: number; out: { x: number; y: number; dir: number } }> = {
  sternwarte: { x: 38, y: 21, out: { x: 38, y: 23, dir: 0 } },
};
for (const b of HOUSES) {
  if (!b.interior) continue;
  const a = (b.a * Math.PI) / 180, cx = CRATER.x + Math.cos(a) * b.r, cy = CRATER.y + Math.sin(a) * b.r;
  const face = (Math.round(Math.atan2(cx - CRATER.x, CRATER.y - cy) / (Math.PI / 4)) + 8) % 8, t = Math.PI / 2 + (face * Math.PI) / 4;
  const at = (d: number): { x: number; y: number } => ({ x: Math.floor(cx + Math.cos(t) * d), y: Math.floor(cy + Math.sin(t) * d) });
  STERNFALL_DOORS[b.interior] = { ...at(b.w / 2 + 0.3), out: { ...at(b.w / 2 + 2.2), dir: face } };
}
/** Ankunft im Haus: gleich hinter der Tür (Größen wie in sternfallhaeuser.ts) */
const ROOMS: Record<string, [number, number]> = { sternwarte: [23, 17], trankstube: [13, 10], stabmacherei: [13, 10] };
const entryOf = (id: string): { tx: number; ty: number; dir: number } => ({ tx: Math.floor(ROOMS[id][0] / 2), ty: ROOMS[id][1] - 2, dir: 4 });

const smooth = (t: number): number => { const k = Math.max(0, Math.min(1, t)); return k * k * (3 - 2 * k); };

export function generateSternfall(seed = 1907): MapData {
  const map = emptyField('sternfall', 'Sternfall', W, H, STERNFALL_SPOTS.east, Ground.Grass);
  const { ground, walkable, heights } = map;
  map.monsters = false;
  map.waterLevel = FLOOR - 0.45;
  const rad = (x: number, y: number): number => Math.hypot(x - CRATER.x, y - CRATER.y);
  const causeway = (x: number, y: number): boolean => Math.abs(x - CRATER.x) < 1.6 && y > CRATER.y && y < CRATER.y + LAKE + 2;

  // ---- Höhen: See, flacher Kraterboden, Wand, Kamm, dann hinunter auf das Land ringsum
  for (let y = 0; y <= H; y++) for (let x = 0; x <= W; x++) {
    const r = rad(x, y), wob = (fbm(x * 0.13, y * 0.13, seed + 951, 2) - 0.5) * 3;
    let h = FLOOR;
    if (r > ISLET && !causeway(x, y)) h -= 1.9 * smooth((r - ISLET) / 1.4) * smooth((LAKE + 0.6 - r) / 1.6);
    const crest = 2.2 + wob * 0.5;
    if (r > FOOT) h = FLOOR + (crest - FLOOR) * smooth((r - FOOT + wob * 0.4) / (CREST - FOOT));
    if (r > CREST) h = crest * (1 - smooth((r - CREST) / 5));
    // Am Kartenrand genau auf Landeshöhe
    h *= r > CREST ? smooth(Math.min(x, y, W - x, H - y) / 2.5) : 1;
    // Der Weg nach Osten schneidet durch den Kraterrand
    const d = distTo(x, y, EAST);
    if (x > 52 && r > FOOT - 4) {
      const wayH = FLOOR * (1 - smooth((x - 58) / 14));
      h += (wayH - h) * (1 - smooth((d - 2) / 3.2));
    }
    heights[y * (W + 1) + x] = h;
  }

  // ---- Boden
  const spoke = (x: number, y: number): boolean =>
    (Math.abs(x - CRATER.x) < 2 && y < CRATER.y && y > 21) || (Math.abs(y - CRATER.y) < 1.5 && x < CRATER.x && x > 22) || (Math.abs(x - CRATER.x) < 1.6 && y > CRATER.y && y < 60);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const px = x + 0.5, py = y + 0.5, r = rad(px, py), i = idx(map, x, y);
    const ragged = (fbm(px * 0.3, py * 0.3, seed + 952, 2) - 0.5) * 2;
    let g: Ground;
    if (r < ISLET - 0.4 || causeway(px, py)) g = Ground.Plaza;
    else if (r < LAKE) g = Ground.Water;
    else if (r < WALK) g = Ground.Plaza;
    else if (distTo(px, py, EAST) < 1.7) g = r < FOOT - 2 ? Ground.Cobble : Ground.Path;
    else if (r < FOOT - 2 && spoke(px, py)) g = Ground.Cobble;
    else if (r < FOOT - 1.5 + ragged) g = fbm(px * 0.22, py * 0.22, seed + 953, 2) > 0.52 ? Ground.Meadow : Ground.Grass;
    else if (r < CREST + ragged) g = Ground.Rock;
    else g = fbm(px * 0.2, py * 0.2, seed + 954, 2) > 0.55 ? Ground.Moss : Ground.Heath;
    ground[i] = g;
    if (g === Ground.Water) walkable[i] = 0;
    // Kraterwand: nur der Weg führt hinauf
    if (r > FOOT - 0.6 && distTo(px, py, EAST) > 2) walkable[i] = 0;
  }

  const S = map.structures;
  // ---- Der Splitter über der Insel
  S.push({ kind: 'starshard', x: CRATER.x - 1.5, y: CRATER.y - 1.5, w: 3, h: 3 });
  blockRect(map, CRATER.x - 2, CRATER.y - 2, CRATER.x + 1, CRATER.y + 1);

  // ---- Sternwarte im Norden
  S.push({ kind: 'observatory', x: 28, y: 13, w: 20, h: 8 });
  blockRect(map, 28, 13, 47, 19);

  // ---- Häuser
  for (const b of HOUSES) {
    const a = (b.a * Math.PI) / 180, cx = CRATER.x + Math.cos(a) * b.r, cy = CRATER.y + Math.sin(a) * b.r;
    // Tür zur Mitte, in Achteln gerundet (0 = Süden, 2 = Westen, 4 = Norden, 6 = Osten)
    const face = (Math.round(Math.atan2(cx - CRATER.x, CRATER.y - cy) / (Math.PI / 4)) + 8) % 8;
    S.push({ kind: 'hathouse', x: cx - b.w / 2, y: cy - b.w / 2, w: b.w, h: b.w, face, variant: b.variant, sign: b.sign });
    for (let y = Math.floor(cy - b.w / 2); y <= cy + b.w / 2; y++) for (let x = Math.floor(cx - b.w / 2); x <= cx + b.w / 2; x++) if (Math.hypot(x + 0.5 - cx, y + 0.5 - cy) < b.w / 2 + 0.3) walkable[idx(map, x, y)] = 0;
  }

  // ---- Türen: Sternwarte und Läden sind betretbar
  const door = (x: number, y: number, to: string): void => {
    walkable[idx(map, x, y)] = 1;
    map.exits.push({ x0: x, y0: y, x1: x, y1: y, to, ...entryOf(to) });
  };
  for (const [id, d] of Object.entries(STERNFALL_DOORS)) door(d.x, d.y, id);

  // ---- Schwebende Felsen: einer trägt ein Häuschen
  S.push({ kind: 'floatrock', x: 26.5, y: 27.5, w: 5, h: 5, z: 3.2, variant: 1 });
  S.push({ kind: 'floatrock', x: 45, y: 28, w: 2.6, h: 2.6, z: 2.6 });
  S.push({ kind: 'floatrock', x: 48.5, y: 25.5, w: 1.7, h: 1.7, z: 4.4 });
  S.push({ kind: 'floatrock', x: 29, y: 44.5, w: 2, h: 2, z: 1.8 });
  S.push({ kind: 'floatrock', x: 45.5, y: 39.5, w: 1.5, h: 1.5, z: 2.4 });

  // ---- Laternen mit schwebenden Kristallen, Bänke zum See hin
  for (let k = 0; k < 12; k++) {
    const a = ((k * 30 + 15) * Math.PI) / 180, x = Math.floor(CRATER.x + Math.cos(a) * (WALK + 0.2)), y = Math.floor(CRATER.y + Math.sin(a) * (WALK + 0.2));
    S.push({ kind: 'starlamp', x, y, w: 1, h: 1 });
    walkable[idx(map, x, y)] = 0;
  }
  for (const [x, y, w, h] of [[32, 25, 2, 1], [42, 25, 2, 1], [32, 49, 2, 1], [42, 49, 2, 1]]) {
    S.push({ kind: 'bench', x, y, w, h });
    blockRect(map, x, y, x + w - 1, y + h - 1);
  }

  // ---- Bäume: Birken zwischen den Häusern, Nadelbäume auf dem Kamm, Findlinge an der Wand
  for (let y = 2; y < H - 2; y++) for (let x = 2; x < W - 2; x++) {
    const i = idx(map, x, y), r = rad(x + 0.5, y + 0.5), k = hash2(x, y, seed + 955);
    if (distTo(x + 0.5, y + 0.5, EAST) < 3) continue;
    if (r > FOOT && r < CREST - 0.5) {
      if (k > 0.86) map.decorations.push({ x: x + 0.5, y: y + 0.5, kind: 'boulder', scale: 0.7 + hash2(x, y, seed + 956) * 0.9, rot: k * 40 });
    } else if (r >= CREST - 0.5) {
      if (k > 0.72 && (x + y) % 2 === 0) plantTree(map, x, y, seed, hash2(x, y, seed + 957) > 0.25 ? 1 : 0);
    } else if (r > 20.8 && walkable[i] && ground[i] !== Ground.Cobble && k > 0.86 && !(Math.abs(x - 38) < 13 && y < 24)) plantTree(map, x, y, seed, 2, 0.8 + k * 0.3);
  }
  rim(map, seed, (x, y) => distTo(x + 0.5, y + 0.5, EAST) < 2.4, () => 1);
  return map;
}
