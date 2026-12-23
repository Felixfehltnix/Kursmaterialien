// Brandungswacht: die Stadt der Klingen, auf einer Insel vor der Küste. Im Westen fällt das Festland
// als Klippe ins Meer, oben dreht sich die Mühle; eine Hängebrücke führt hinüber in die Oberstadt.
// Mitten in der Stadt steht die Gilde der Klingen mit ihrem hohen Turm, der von überall zu sehen ist.
// Im Norden kommt die Seilbahn vom Möwenkap an, im Osten führt eine Treppe hinunter zum Hafen mit
// Stegen und Schiffen, im Süden ragt der Prüfungssteg hinaus in die Brandung.

import { blockRect } from './fieldkit.js';
import { BRANDUNGSLAUF_START, BRANDUNGSWACHT_CABLE, GILDENHALLE_ARRIVAL, MOEWENKAP_CABLE } from './links.js';
export { TRIAL_RETURN } from './links.js';
import { Ground, type MapData, type Structure, type TreeObject } from './map.js';
import { fbm, hash2 } from './rng.js';

const W = 72;
const H = 64;
/** Höhen: Meer, Meeresgrund, Hafenkai, Oberstadt, Festland */
export const SEA = -1.2;
const FLOOR = -3.4;
const HARBOR = 0.3;
const UPPER = 1.8;
const MAINLAND = 4.6;

type Zone = 'sea' | 'upper' | 'harbor' | 'main' | 'bridge' | 'pier';
type Rect = [number, number, number, number];
const inR = (x: number, y: number, r: Rect): boolean => x >= r[0] && x <= r[2] && y >= r[1] && y <= r[3];

/** Oberstadt (Insel) und ihr Nordzipfel mit der Talstation */
const ISLAND: Rect = [20, 7, 51, 50];
const NORTH_TIP: Rect = [34, 0, 46, 6];
const HARBOR_QUAY: Rect = [52, 11, 58, 48];
/** Hängebrücke vom Festland zur Oberstadt */
export const BRIDGE: Rect = [9, 29, 19, 31];
/** Stege im Hafen und der Prüfungssteg im Süden */
const PIERS: Rect[] = [[59, 19, 69, 20], [59, 39, 69, 40]];
export const TRIAL_PIER: Rect = [39, 51, 41, 57];
/** Treppe von der Oberstadt hinunter zum Hafen */
const HARBOR_STAIRS: Rect = [50, 29, 53, 31];

const mainlandEdge = (y: number): number => 8 + Math.round(1.2 * Math.sin(y * 0.31) + 0.8 * Math.sin(y * 0.83));

function zoneOf(x: number, y: number): Zone {
  if (x < 0 || y < 0 || x >= W || y >= H) return 'sea';
  if (x <= mainlandEdge(y)) return 'main';
  if (inR(x, y, BRIDGE)) return 'bridge';
  // Ecken der Insel abgerundet
  const corner = (cx: number, cy: number): boolean => Math.abs(x - cx) + Math.abs(y - cy) < 3;
  if ((inR(x, y, ISLAND) && !corner(ISLAND[0], ISLAND[1]) && !corner(ISLAND[0], ISLAND[3]) && !corner(ISLAND[2], ISLAND[3])) || inR(x, y, NORTH_TIP)) return 'upper';
  if (inR(x, y, HARBOR_QUAY) && !corner(HARBOR_QUAY[2], HARBOR_QUAY[1]) && !corner(HARBOR_QUAY[2], HARBOR_QUAY[3])) return 'harbor';
  if (PIERS.some((r) => inR(x, y, r)) || inR(x, y, TRIAL_PIER)) return 'pier';
  return 'sea';
}
const zoneH = (z: Zone): number => (z === 'main' ? MAINLAND : z === 'upper' ? UPPER : z === 'harbor' ? HARBOR : FLOOR);

// ---- Gassen und Plätze der Oberstadt
const STREETS: Rect[] = [
  [39, 0, 41, 10], // von der Seilbahn herunter
  [28, 9, 48, 11], // Platz nördlich der Gilde
  [28, 9, 29, 31], // westliche Gasse an der Gilde
  [47, 9, 48, 31], // östliche Gasse
  [20, 29, 52, 31], // Querstraße von der Brücke zur Hafentreppe
  [39, 29, 41, 50], // Hauptstraße nach Süden zum Prüfungssteg
  [21, 44, 51, 45], // südliche Gasse
];
const COURTYARD: Rect = [30, 24, 46, 28];
const MARKET: Rect = [23, 33, 36, 42];
export const FOUNTAIN = { x: 29.5, y: 37.5, r: 1.7 };

/** Die Gilde der Klingen: Halle, Turm, Tür (Kartenkoordinaten) */
export const GUILD = { x: 31, y: 13, w: 15, h: 10 };
export const GUILD_TOWER = { x: 42.5, y: 12.5, w: 4.2 };
export const GUILD_DOOR = { x: 38, y: 22 };
/** Talstation der Seilbahn */
export const STATION = { x: 38, y: 1, w: 5, h: 4 };
/** Ankunft vor der Gildenhalle (vom Innenraum kommend) */
export const GUILD_OUTSIDE = { x: 38, y: 23, dir: 0 };
/** Wo die Figuren der Stadt stehen */
export const SPOTS = {
  hauke: { x: 42, y: 50 },
  mira: { x: 43, y: 5 },
  fiete: { x: 58, y: 21 },
  lene: { x: 34, y: 35 },
  tamme: { x: 5, y: 17 },
  wache: { x: 36, y: 23 },
  okke: { x: 68, y: 19 },
  rieke: { x: 56, y: 40 },
  tilo: { x: 34, y: 26 },
  hinnerk: { x: 25, y: 37 },
  pia: { x: 36, y: 9 },
  jonte: { x: 31, y: 41 },
};

interface Bld { x: number; y: number; w: number; h: number; face: number; variant: number; label?: string; kind?: 'house' | 'shop'; sign?: string }
const HOUSES: Bld[] = [
  // Westseite (Tür zur westlichen Gasse)
  { x: 21, y: 10, w: 5, h: 5, face: 6, variant: 0 },
  { x: 21, y: 16, w: 5, h: 5, face: 6, variant: 2 },
  { x: 21, y: 22, w: 5, h: 5, face: 6, variant: 1 },
  // Ostseite, schmal zwischen Gasse und Hafenkante
  { x: 49, y: 13, w: 3, h: 4, face: 2, variant: 1 },
  { x: 49, y: 19, w: 3, h: 4, face: 2, variant: 0 },
  { x: 49, y: 24, w: 3, h: 4, face: 2, variant: 2 },
  // Am Markt und im Süden
  { x: 43, y: 33, w: 7, h: 6, face: 2, variant: 2, label: 'Taverne „Zur Gischt“' },
  { x: 43, y: 40, w: 4, h: 3, face: 2, variant: 0 },
  { x: 48, y: 40, w: 3, h: 3, face: 2, variant: 1 },
  { x: 22, y: 46, w: 5, h: 4, face: 4, variant: 1 },
  { x: 28, y: 46, w: 5, h: 4, face: 4, variant: 2 },
  { x: 33, y: 46, w: 5, h: 4, face: 4, variant: 0 },
  { x: 43, y: 46, w: 4, h: 4, face: 4, variant: 2 },
  { x: 47, y: 46, w: 4, h: 3, face: 4, variant: 1 },
];

export function generateBrandungswacht(seed = 1907): MapData {
  const n = W * H;
  const ground = new Uint8Array(n);
  const walkable = new Uint8Array(n);
  const heights = new Float32Array((W + 1) * (H + 1));
  const zones: Zone[] = [];
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) zones.push(zoneOf(x, y));
  const zone = (x: number, y: number): Zone => (x < 0 || y < 0 || x >= W || y >= H ? 'sea' : zones[y * W + x]);

  // ---- Höhen: jeder Eckpunkt nimmt die höchste angrenzende Fläche (Brücke und Stege tragen Decks)
  for (let y = 0; y <= H; y++) for (let x = 0; x <= W; x++) {
    let h = FLOOR;
    for (const [dx, dy] of [[-1, -1], [0, -1], [-1, 0], [0, 0]]) {
      const z = zone(x + dx, y + dy);
      if (z !== 'bridge' && z !== 'pier') h = Math.max(h, zoneH(z));
    }
    // Festland: etwas Hügel
    if (h === MAINLAND) h += (fbm(x * 0.12, y * 0.12, seed + 901, 2) - 0.5) * 0.9 * Math.max(0, Math.min(1, (mainlandEdge(y) - x) / 3));
    // Zwischen Oberstadt und Hafen liegt die Kante in der obersten Zellreihe (dort steht die Mauer)
    if (h === UPPER && [[-1, -1], [0, -1], [-1, 0], [0, 0]].some(([dx, dy]) => zone(x + dx, y + dy) === 'harbor')) h = HARBOR;
    // Meeresgrund wellig
    if (h === FLOOR) h += (fbm(x * 0.1, y * 0.1, seed + 902, 2) - 0.5) * 1.2;
    heights[y * (W + 1) + x] = h;
  }
  // Treppe zum Hafen: Gelände fällt gleichmäßig von der Oberstadt zum Kai
  for (let y = HARBOR_STAIRS[1]; y <= HARBOR_STAIRS[3] + 1; y++) for (let x = HARBOR_STAIRS[0]; x <= HARBOR_STAIRS[2] + 1; x++) {
    const t = (x - HARBOR_STAIRS[0]) / (HARBOR_STAIRS[2] + 1 - HARBOR_STAIRS[0]);
    heights[y * (W + 1) + x] = UPPER + (HARBOR - UPPER) * t;
  }

  // ---- Boden
  const street = (x: number, y: number): boolean => STREETS.some((r) => inR(x, y, r));
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const i = y * W + x, z = zones[i];
    let g: Ground;
    if (z === 'sea') g = Ground.Water;
    else if (z === 'bridge' || z === 'pier') g = Ground.Wood;
    else if (z === 'main') g = x >= mainlandEdge(y) - 1 ? Ground.Rock : fbm(x * 0.2, y * 0.2, seed + 903, 2) > 0.6 ? Ground.Rock : fbm(x * 0.3, y * 0.3, seed + 904, 2) > 0.5 ? Ground.Heath : Ground.Grass;
    else if (z === 'harbor') g = Ground.Stone;
    else if (inR(x, y, HARBOR_STAIRS)) g = Ground.Stone;
    else if (inR(x, y, COURTYARD) || inR(x, y, MARKET) || inR(x, y, NORTH_TIP)) g = Ground.Plaza;
    else if (street(x, y)) g = Ground.Cobble;
    else g = hash2(x, y, seed + 905) > 0.8 ? Ground.Grass : Ground.Cobble;
    ground[i] = g;
    walkable[i] = z === 'sea' ? 0 : 1;
  }
  // Oberste Zellreihe an der Hafenkante: dort steht die Mauer
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (zones[y * W + x] === 'upper' && zone(x + 1, y) === 'harbor') walkable[y * W + x] = 0;
  // Treppe ist begehbar (auch über die Kante zwischen Oberstadt und Hafen)
  for (let y = HARBOR_STAIRS[1]; y <= HARBOR_STAIRS[3]; y++) for (let x = HARBOR_STAIRS[0]; x <= HARBOR_STAIRS[2]; x++) walkable[y * W + x] = 1;

  const map: MapData = {
    id: 'brandungswacht',
    name: 'Brandungswacht',
    width: W,
    height: H,
    heights,
    ground,
    walkable,
    trees: [],
    decorations: [],
    playerSpawn: { x: BRANDUNGSWACHT_CABLE.x, y: BRANDUNGSWACHT_CABLE.y },
    dummySpawns: [],
    waterLevel: SEA,
    structures: [],
    exits: [],
    npcs: [],
    monsters: false,
    outside: { ground: Ground.Sand, zones: [{ x0: -80, y0: -80, x1: 0, y1: H + 80, ground: Ground.Rock }] },
    outsideHeight: FLOOR,
    sea: { level: SEA },
    decks: [],
  };
  const S = map.structures;
  const block = (x: number, y: number): void => {
    if (x >= 0 && y >= 0 && x < W && y < H) walkable[y * W + x] = 0;
  };

  // ---- Kaimauern und Klippen: an jeder Kante zu einer tieferen Fläche (Läufe zusammengefasst)
  const edgeRuns = (side: 'n' | 's' | 'w' | 'e'): void => {
    const dx = side === 'w' ? -1 : side === 'e' ? 1 : 0, dy = side === 'n' ? -1 : side === 's' ? 1 : 0;
    const horizontal = dy !== 0;
    const outer = horizontal ? H : W, inner = horizontal ? W : H;
    for (let a = 0; a < outer; a++) {
      let start = -1, top = 0, bottom = 0, rock = false;
      const flush = (end: number): void => {
        if (start < 0) return;
        const len = end - start;
        if (horizontal) S.push({ kind: 'quay', x: start, y: a + (dy > 0 ? 1 : 0), w: len, h: 0, face: dy > 0 ? 0 : 4, z: top, z2: bottom, variant: rock ? 1 : 0 });
        else S.push({ kind: 'quay', x: a + (dx > 0 ? 1 : 0), y: start, w: 0, h: len, face: dx > 0 ? 6 : 2, z: top, z2: bottom, variant: rock ? 1 : 0 });
        start = -1;
      };
      for (let b = 0; b <= inner; b++) {
        const x = horizontal ? b : a, y = horizontal ? a : b;
        const z = b < inner ? zone(x, y) : 'sea';
        const nz = b < inner ? zone(x + dx, y + dy) : 'sea';
        const here = z === 'bridge' || z === 'pier' || z === 'sea' ? null : zoneH(z);
        if (nz === 'bridge' || nz === 'pier') { flush(b); continue; }
        const there = nz === 'sea' ? FLOOR : zoneH(nz);
        const stairs = inR(x, y, HARBOR_STAIRS) || inR(x + dx, y + dy, HARBOR_STAIRS);
        const ok = here !== null && here > there + 0.3 && !stairs;
        if (ok && start >= 0 && (here !== top || there !== bottom)) flush(b);
        if (ok && start < 0) {
          start = b;
          top = here;
          bottom = there === FLOOR ? FLOOR : there;
          rock = z === 'main';
        }
        if (!ok) flush(b);
      }
    }
  };
  for (const s of ['n', 's', 'w', 'e'] as const) edgeRuns(s);

  // ---- Hängebrücke vom Festland zur Oberstadt: Decks hängen leicht durch
  const [bx0, by0, bx1, by1] = BRIDGE;
  const bridgeH = (x: number): number => {
    const t = (x - bx0) / (bx1 + 1 - bx0);
    return MAINLAND + (UPPER - MAINLAND) * t - Math.sin(t * Math.PI) * 0.45;
  };
  for (let x = bx0; x <= bx1; x++) map.decks!.push({ x0: x, y0: by0 - 0.4, x1: x + 1, y1: by1 + 1.4, h: bridgeH(x + 0.5) });
  S.push({ kind: 'hangbridge', x: bx0, y: by0, w: bx1 + 1 - bx0, h: by1 + 1 - by0, z: MAINLAND, z2: UPPER });

  // ---- Stege: Hafen auf Kaihöhe, der Prüfungssteg auf Höhe der Oberstadt
  for (const r of PIERS) {
    map.decks!.push({ x0: r[0], y0: r[1] - 0.2, x1: r[2] + 1, y1: r[3] + 1.2, h: HARBOR + 0.05 });
    S.push({ kind: 'pier', x: r[0], y: r[1], w: r[2] + 1 - r[0], h: r[3] + 1 - r[1], z: HARBOR + 0.05, z2: FLOOR });
  }
  map.decks!.push({ x0: TRIAL_PIER[0] - 0.2, x1: TRIAL_PIER[2] + 1.2, y0: TRIAL_PIER[1], y1: TRIAL_PIER[3] + 1, h: UPPER });
  S.push({ kind: 'pier', x: TRIAL_PIER[0], y: TRIAL_PIER[1], w: TRIAL_PIER[2] + 1 - TRIAL_PIER[0], h: TRIAL_PIER[3] + 1 - TRIAL_PIER[1], z: UPPER, z2: FLOOR, variant: 1 });
  // Tor am Ende des Prüfungsstegs: wer hindurchgeht, steht im Brandungslauf
  S.push({ kind: 'trialgate', x: TRIAL_PIER[0], y: TRIAL_PIER[3], w: 3, h: 1, z: UPPER, label: 'Brandungslauf' });
  map.exits.push({ x0: TRIAL_PIER[0], y0: TRIAL_PIER[3], x1: TRIAL_PIER[2], y1: TRIAL_PIER[3], to: 'brandungslauf', tx: BRANDUNGSLAUF_START.x, ty: BRANDUNGSLAUF_START.y, dir: BRANDUNGSLAUF_START.dir });

  // ---- Treppe zum Hafen mit Brüstung
  S.push({ kind: 'steps', x: HARBOR_STAIRS[0], y: HARBOR_STAIRS[1], w: HARBOR_STAIRS[2] + 1 - HARBOR_STAIRS[0], h: HARBOR_STAIRS[3] + 1 - HARBOR_STAIRS[1], face: 6, z: UPPER, z2: HARBOR });

  // ---- Talstation der Seilbahn; Seil nach Norden hinauf zum Möwenkap
  S.push({ kind: 'cablecar', x: STATION.x, y: STATION.y, w: STATION.w, h: STATION.h, face: 4, variant: 1, label: 'Seilbahn zum Möwenkap' });
  for (let y = STATION.y; y < STATION.y + STATION.h; y++) for (let x = STATION.x; x < STATION.x + STATION.w; x++) ground[y * W + x] = Ground.Wood;
  for (let y = 0; y < STATION.y; y++) for (let x = STATION.x; x < STATION.x + STATION.w; x++) walkable[y * W + x] = 0;
  map.exits.push({ x0: STATION.x + 1, y0: STATION.y + 1, x1: STATION.x + STATION.w - 2, y1: STATION.y + STATION.h - 2, to: 'moewenkap', tx: MOEWENKAP_CABLE.x, ty: MOEWENKAP_CABLE.y, dir: MOEWENKAP_CABLE.dir });
  S.push({ kind: 'cable', x: STATION.x + STATION.w / 2, y: STATION.y + STATION.h / 2, w: 0, h: -60, z: UPPER + 2.3, z2: 16 });

  // ---- Die Gilde der Klingen
  S.push({ kind: 'guild', x: GUILD.x, y: GUILD.y, w: GUILD.w, h: GUILD.h, face: 0, label: 'Gilde der Klingen' });
  blockRect(map, GUILD.x, GUILD.y, GUILD.x + GUILD.w - 1, GUILD.y + GUILD.h - 1);
  for (let y = Math.floor(GUILD_TOWER.y - 2.2); y <= GUILD_TOWER.y + 2.2; y++) for (let x = Math.floor(GUILD_TOWER.x - 2.2); x <= GUILD_TOWER.x + 2.2; x++) block(x, y);
  walkable[GUILD_DOOR.y * W + GUILD_DOOR.x] = 1;
  map.exits.push({ x0: GUILD_DOOR.x, y0: GUILD_DOOR.y, x1: GUILD_DOOR.x, y1: GUILD_DOOR.y, to: 'gildenhalle', tx: GILDENHALLE_ARRIVAL.x, ty: GILDENHALLE_ARRIVAL.y, dir: GILDENHALLE_ARRIVAL.dir });
  // Übungshof vor der Gilde: Puppen zum Üben, Fahnen
  map.dummySpawns.push({ x: 32, y: 26 }, { x: 35, y: 27 }, { x: 44, y: 26 });
  for (const [x, y, v] of [[30, 24, 0], [46, 24, 0], [30, 28, 1], [46, 28, 1]] as const) {
    S.push({ kind: 'flag', x, y, w: 2, h: 1, variant: v });
    block(x, y);
  }
  S.push({ kind: 'weaponrack', x: 42, y: 27, w: 2, h: 1 });
  blockRect(map, 42, 27, 43, 27);

  // ---- Häuser, Taverne
  for (const b of HOUSES) {
    S.push({ kind: b.kind ?? 'house', x: b.x, y: b.y, w: b.w, h: b.h, face: b.face, variant: b.variant, label: b.label, sign: b.sign });
    blockRect(map, b.x, b.y, b.x + b.w - 1, b.y + b.h - 1);
  }

  // ---- Markt mit Brunnen und Ständen
  S.push({ kind: 'fountain', x: FOUNTAIN.x, y: FOUNTAIN.y, w: FOUNTAIN.r * 2, h: FOUNTAIN.r * 2 });
  for (let y = Math.floor(FOUNTAIN.y - 2); y <= FOUNTAIN.y + 2; y++) for (let x = Math.floor(FOUNTAIN.x - 2); x <= FOUNTAIN.x + 2; x++) if (Math.hypot(x + 0.5 - FOUNTAIN.x, y + 0.5 - FOUNTAIN.y) < FOUNTAIN.r) block(x, y);
  for (const [x, y, v] of [[24, 34, 0], [24, 40, 2], [33, 34, 1], [33, 40, 3]] as const) {
    S.push({ kind: 'stall', x, y, w: 2, h: 1, face: y < 37 ? 0 : 4, variant: v });
    blockRect(map, x, y, x + 1, y);
  }

  // ---- Hafen: Kisten, Fässer, Poller, Schiffe an den Stegen, Boote
  for (const [x, y, w, h] of [[54, 13, 2, 1], [56, 24, 1, 2], [53, 36, 2, 2], [57, 45, 1, 1], [54, 42, 1, 1]] as const) {
    S.push({ kind: 'crates', x, y, w, h, z: HARBOR });
    blockRect(map, x, y, x + w - 1, y + h - 1);
  }
  S.push({ kind: 'ship', x: 59.6, y: 14.2, w: 12, h: 4.2, face: 6, z: SEA, label: 'Seeschwalbe' });
  S.push({ kind: 'ship', x: 60, y: 41.6, w: 10, h: 3.6, face: 6, z: SEA, variant: 1, label: 'Möwe', sign: 'north' });
  S.push({ kind: 'boat', x: 60, y: 24, w: 3, h: 1.4, face: 6, z: SEA });
  S.push({ kind: 'boat', x: 36, y: 53, w: 3, h: 1.4, face: 2, z: SEA });
  for (const [x, y] of [[58, 18], [58, 22], [58, 37], [58, 42]] as const) map.decorations.push({ x: x + 0.5, y: y + 0.5, kind: 'bollard', scale: 1, rot: 0 });

  // ---- Festland: Mühle oben auf der Klippe, Weg von der Brücke, Sperre nach Westen
  S.push({ kind: 'windmill', x: 4, y: 12.5, w: 3.2, h: 3.2, label: 'Klippenmühle' });
  for (let y = 10; y <= 15; y++) for (let x = 2; x <= 6; x++) if (Math.hypot(x + 0.5 - 4, y + 0.5 - 12.5) < 2) block(x, y);
  const trail: [number, number][] = [[9, 30], [6, 26], [5, 20], [5, 16.5]];
  const onTrail = (x: number, y: number): boolean => {
    for (let k = 0; k < trail.length - 1; k++) {
      const [ax, ay] = trail[k], [bx, by] = trail[k + 1];
      const dx = bx - ax, dy = by - ay;
      const t = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy)));
      if (Math.hypot(ax + dx * t - x, ay + dy * t - y) < 0.9) return true;
    }
    return false;
  };
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (zones[y * W + x] === 'main' && (onTrail(x + 0.5, y + 0.5) || (y >= 29 && y <= 31))) ground[y * W + x] = Ground.Path;
  S.push({ kind: 'barrier', x: 1, y: 29, w: 1, h: 3 });
  blockRect(map, 1, 29, 1, 31);
  S.push({ kind: 'signpost', x: 3, y: 32, w: 1, h: 1, face: 0, label: 'Küstenweg – verschüttet' });
  block(3, 32);
  // Festland: windschiefe Kiefern, Felsen, Heide
  const tree = (x: number, y: number, variant: number, scale: number): void => {
    const t: TreeObject = { x: x + 0.5, y: y + 0.5, scale, variant, rot: hash2(x, y, seed + 906) * 6.28 };
    map.trees.push(t);
    block(x, y);
  };
  for (let y = 1; y < H - 1; y++) for (let x = 0; x < mainlandEdge(y) - 1; x++) {
    const i = y * W + x;
    if (!walkable[i] || ground[i] === Ground.Path || (y >= 27 && y <= 33)) continue;
    const r = hash2(x, y, seed + 907);
    if (r < 0.1) tree(x, y, 1, 0.7 + hash2(x, y, seed + 908) * 0.3);
    else if (r < 0.16) {
      map.decorations.push({ x: x + 0.5, y: y + 0.5, kind: 'boulder', scale: 0.8 + r * 3, rot: r * 40 });
      block(x, y);
    } else if (r < 0.45) map.decorations.push({ x: x + 0.5, y: y + 0.5, kind: 'heather', scale: 0.8 + r, rot: r * 30 });
  }

  // ---- Stadt: Bäume in Kübeln, Bänke, Laternen
  for (const [x, y] of [[27, 25], [49, 30], [26, 43], [37, 43], [44, 31], [36, 31]] as const) {
    S.push({ kind: 'planter', x, y, w: 1, h: 1 });
    block(x, y);
  }
  for (const [x, y] of [[34, 7], [46, 7], [21, 31], [21, 28], [52, 26], [38, 49], [42, 49], [57, 30], [57, 34]] as const) {
    S.push({ kind: 'lantern', x, y, w: 1, h: 1 });
    block(x, y);
  }

  // ---- Figuren der Stadt
  const npc = (id: keyof typeof SPOTS, dir = 0): void => {
    const s = SPOTS[id];
    map.npcs.push({ x: s.x, y: s.y, dir, shop: id });
    block(s.x, s.y);
  };
  npc('hauke');
  npc('mira');
  npc('fiete', 6);
  npc('lene');
  npc('tamme');
  npc('wache');
  npc('okke', 2);
  npc('rieke', 6);
  npc('tilo', 6);
  npc('hinnerk');
  npc('pia');
  npc('jonte', 4);

  // ---- Leben in den Gassen: Wäscheleinen, Bänke, Blumen, Körbe, Netze
  const prop = (kind: Structure['kind'], x: number, y: number, w = 1, h = 1, solid = true, extra: Partial<Structure> = {}): void => {
    S.push({ kind, x, y, w, h, ...extra });
    if (solid) blockRect(map, Math.floor(x), Math.floor(y), Math.floor(x + w - 1), Math.floor(y + h - 1));
  };
  // Wäsche zwischen den Häusern und der Gilde, und über der Ostgasse
  for (const y of [11.5, 17.5]) prop('laundry', 26, y, 5, 0, false);
  for (const y of [15.5, 20.5]) prop('laundry', 46, y, 3, 0, false);
  prop('laundry', 27, 46.2, 0, 3, false);
  // Bänke und Blumen am Platz der Seilbahn und vor der Gilde
  prop('bench', 35, 6, 2, 1);
  prop('bench', 44, 6, 2, 1);
  for (const [x, y] of [[34, 1], [46, 1], [34, 4], [46, 4], [30, 9], [37, 9], [27, 23], [49, 28]] as const) prop('flowerpot', x, y);
  // Markt: Körbe mit Ware, eine Bank für Hinnerk
  prop('baskets', 26, 34, 1, 1);
  prop('baskets', 31, 34, 1, 1);
  prop('baskets', 26, 41, 1, 1);
  prop('bench', 23, 37, 2, 1);
  for (const [x, y] of [[35, 33], [35, 42], [23, 42]] as const) prop('flowerpot', x, y);
  // Hafen: Netzgestelle, Fässer
  prop('netrack', 55, 15, 3, 1);
  prop('netrack', 55, 33, 3, 1);
  prop('crates', 57, 28, 1, 1, true, { z: HARBOR });
  // Draußen im Meer: Klippen und Bojen
  for (const [x, y, r] of [[14, 10, 1.4], [16, 51, 1.6], [63, 8, 1.5], [68, 29, 1.2], [64, 55, 1.8], [30, 58, 1.4], [52, 59, 1.2], [13, 40, 1.0], [5, 60, 1.3]] as const) S.push({ kind: 'searock', x, y, w: r * 2, h: r * 2, z: SEA });
  for (const [x, y] of [[62, 31], [66, 36], [45, 59], [35, 60], [60, 12]] as const) S.push({ kind: 'buoy', x, y, w: 1, h: 1, z: SEA });

  // Die Seilbahn-Ankunft und der Weg zur Gilde bleiben frei
  walkable[BRANDUNGSWACHT_CABLE.y * W + BRANDUNGSWACHT_CABLE.x] = 1;
  map.view = { x0: 0, y0: 0, x1: W, y1: H };
  return map;
}
