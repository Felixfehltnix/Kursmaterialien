// Die Abwasserkanäle unter Perseia, zwei Ebenen. Der Weg hinein führt durch den gemauerten
// Kanaleingang am Bach im Moderbruch.
//
// Ebene 1 – Obere Kanäle: gemauerte Tunnel mit Rinnen in der Mitte und Gehwegen links und
// rechts, Gitterstege über das Wasser, ein Pumpenraum mit Becken, ein Rattennest und hinten im
// Südosten die Treppe hinunter.
// Ebene 2 – Alte Zisterne: eine große Halle voller Wasser, durch die Stege zwischen Säulen
// führen; ringsum Seitengänge, eine überflutete Gruft, ein Fledermausschlafplatz und im Norden
// die Kammer des Rattenkönigs.
//
// Die Karte entsteht aus Rechtecken: Wand (Mauerwerk), Gehweg und Wasser. Was davon wie aussieht,
// baut der Client (client/src/sewer.ts) aus der Karte selbst und aus den Bauwerken.

import { KANAL1_ARRIVAL } from './links.js';
import { CULVERT } from './moderbruch.js';
import { Ground, type MapData, type Structure, idx } from './map.js';

/** Zellenarten beim Bauen */
const WALL = 0, WALK = 1, WATER = 2;

/** Ankunft: unten an der Leiter (aus dem Moderbruch), auf Ebene 1 an der Treppe (von unten) und auf Ebene 2 (von oben) */
export const KANAL1_LADDER = KANAL1_ARRIVAL;
export const KANAL1_STAIRS = { x: 53, y: 39, dir: 4 };
export const KANAL2_STAIRS = { x: 5, y: 46, dir: 6 };
/** Vor dem Kanaleingang im Moderbruch (dorthin führt die Leiter hinauf) */
export const MODERBRUCH_CULVERT_ARRIVAL = { x: CULVERT.x + 1, y: CULVERT.y + CULVERT.h, dir: 0 };

/** Gebiete für die Gegner (x0, y0, x1, y1) */
export const KANAL_AREAS = {
  k1TunnelA: [2, 9, 57, 15] as [number, number, number, number],
  k1TunnelB: [2, 29, 57, 35] as [number, number, number, number],
  k1Middle: [8, 15, 50, 29] as [number, number, number, number],
  k1Nest: [12, 18, 22, 26] as [number, number, number, number],
  k1Pump: [38, 18, 46, 26] as [number, number, number, number],
  k2Hall: [14, 14, 49, 40] as [number, number, number, number],
  k2Crypt: [3, 14, 11, 26] as [number, number, number, number],
  k2Roost: [46, 3, 53, 9] as [number, number, number, number],
  k2East: [50, 10, 52, 36] as [number, number, number, number],
  k2Lair: [22, 2, 41, 10] as [number, number, number, number],
};

class Plan {
  readonly t: Uint8Array;
  readonly structures: Structure[] = [];
  /** Stege über Wasser (begehbar, Wasser darunter) */
  readonly bridges: { x0: number; y0: number; x1: number; y1: number }[] = [];
  constructor(readonly W: number, readonly H: number) {
    this.t = new Uint8Array(W * H);
  }
  rect(x0: number, y0: number, x1: number, y1: number, v: number): void {
    for (let y = Math.max(1, y0); y <= Math.min(this.H - 2, y1); y++) for (let x = Math.max(1, x0); x <= Math.min(this.W - 2, x1); x++) this.t[y * this.W + x] = v;
  }
  /** Tunnel von West nach Ost mit Rinne: oben 2 Gehweg, 3 Wasser, unten 2 Gehweg (y bis y + 6) */
  channelEW(y: number, x0: number, x1: number): void {
    this.rect(x0, y, x1, y + 6, WALK);
    this.rect(x0, y + 2, x1, y + 4, WATER);
  }
  /** Tunnel von Nord nach Süd mit Rinne (x bis x + 6) */
  channelNS(x: number, y0: number, y1: number): void {
    this.rect(x, y0, x + 6, y1, WALK);
    this.rect(x + 2, y0, x + 4, y1, WATER);
  }
  /** Steg über das Wasser */
  bridge(x0: number, y0: number, x1: number, y1: number): void {
    this.rect(x0, y0, x1, y1, WALK);
    this.bridges.push({ x0, y0, x1, y1 });
  }
  at(x: number, y: number): number {
    return x < 0 || y < 0 || x >= this.W || y >= this.H ? WALL : this.t[y * this.W + x];
  }
}

/** Aus dem Plan die Karte machen: Höhen, Boden, Begehbarkeit; Wasser liegt tiefer. */
function finish(p: Plan, id: string, name: string, extra: Partial<MapData>): MapData {
  const { W, H } = p;
  const ground = new Uint8Array(W * H);
  const walkable = new Uint8Array(W * H);
  const isBridge = (x: number, y: number): boolean => p.bridges.some((b) => x >= b.x0 && x <= b.x1 && y >= b.y0 && y <= b.y1);
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const v = p.at(x, y), i = y * W + x;
      if (v === WALK) {
        ground[i] = isBridge(x, y) ? Ground.Wood : Ground.Cobble;
        walkable[i] = 1;
      } else if (v === WATER) ground[i] = Ground.Water;
      else ground[i] = Ground.Stone;
    }
  }
  // Höhen an den Eckpunkten: Ecken, an denen nur Wasser (oder Steg über Wasser) liegt, sind tief
  const heights = new Float32Array((W + 1) * (H + 1));
  const wet = (x: number, y: number): boolean => p.at(x, y) === WATER || isBridge(x, y);
  for (let y = 0; y <= H; y++) {
    for (let x = 0; x <= W; x++) {
      const around = [wet(x - 1, y - 1), wet(x, y - 1), wet(x - 1, y), wet(x, y)];
      heights[y * (W + 1) + x] = around.every(Boolean) ? -1.0 : 0;
    }
  }
  const decks = p.bridges.map((b) => ({ x0: b.x0, y0: b.y0, x1: b.x1 + 1, y1: b.y1 + 1, h: 0.06 }));
  return {
    id,
    name,
    width: W,
    height: H,
    heights,
    ground,
    walkable,
    trees: [],
    decorations: [],
    playerSpawn: { x: 5, y: 5 },
    dummySpawns: [],
    waterLevel: -0.42,
    structures: [{ kind: 'sewer', x: 0, y: 0, w: W, h: H }, ...p.bridges.map((b) => ({ kind: 'sewerbridge' as const, x: b.x0, y: b.y0, w: b.x1 - b.x0 + 1, h: b.y1 - b.y0 + 1 })), ...p.structures],
    exits: [],
    npcs: [],
    monsters: true,
    outside: { ground: Ground.Stone, zones: [] },
    walled: true,
    indoor: true,
    sewer: true,
    decks,
    ...extra,
  };
}

/** Dinge an die Wand: findet zu einer Gehwegzelle die angrenzende Wand und gibt deren Richtung zurück (face zur Zelle hin). */
function wallSide(p: Plan, x: number, y: number): number | null {
  if (p.at(x, y - 1) === WALL) return 0;
  if (p.at(x + 1, y) === WALL) return 2;
  if (p.at(x, y + 1) === WALL) return 4;
  if (p.at(x - 1, y) === WALL) return 6;
  return null;
}

/** Fackeln, Rohre und Gerümpel an passenden Stellen entlang der Wände */
function dress(p: Plan, seed: number, opts: { torches: number; pipes: number; junk: number; grates: number }): void {
  let s = seed >>> 0;
  const rnd = (): number => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
  const walls: [number, number, number][] = [];
  const nearWater: [number, number, number][] = [];
  for (let y = 1; y < p.H - 1; y++) {
    for (let x = 1; x < p.W - 1; x++) {
      if (p.at(x, y) !== WALK || p.bridges.some((b) => x >= b.x0 && x <= b.x1 && y >= b.y0 && y <= b.y1)) continue;
      const f = wallSide(p, x, y);
      if (f === null) continue;
      walls.push([x, y, f]);
      // Rohre: an der Tunnelwand gegenüber einer Rinne (zwei Zellen weiter liegt Wasser)
      const d = [[0, 1], [-1, 0], [0, -1], [1, 0]][f / 2];
      if (p.at(x + d[0] * 2, y + d[1] * 2) === WATER || p.at(x + d[0] * 3, y + d[1] * 3) === WATER) nearWater.push([x, y, f]);
    }
  }
  const used = new Set<string>();
  const far = (x: number, y: number, r: number): boolean => {
    for (const k of used) {
      const [ux, uy] = k.split(',').map(Number);
      if (Math.abs(ux - x) < r && Math.abs(uy - y) < r) return false;
    }
    return true;
  };
  const place = (list: [number, number, number][], n: number, r: number, make: (x: number, y: number, f: number, i: number) => Structure): void => {
    for (let i = 0, tries = 0; i < n && tries < n * 60; tries++) {
      const [x, y, f] = list[Math.floor(rnd() * list.length)];
      if (!far(x, y, r)) continue;
      used.add(`${x},${y}`);
      p.structures.push(make(x, y, f, i++));
    }
  };
  const upright = (l: [number, number, number][]): [number, number, number][] => l.filter((w) => w[2] !== 4);
  place(upright(nearWater), opts.pipes, 7, (x, y, f, i) => ({ kind: 'sewerpipe', x, y, w: 1, h: 1, face: f, variant: i % 3 }));
  place(upright(walls), opts.torches, 8, (x, y, f) => ({ kind: 'sewertorch', x, y, w: 1, h: 1, face: f }));
  place(walls, opts.junk, 5, (x, y, f, i) => ({ kind: 'sewerjunk', x, y, w: 1, h: 1, face: f, variant: i % 4 }));
  // Bodengitter mitten auf breiten Gehwegen
  const floor: [number, number, number][] = [];
  for (let y = 2; y < p.H - 2; y++) for (let x = 2; x < p.W - 2; x++) if (p.at(x, y) === WALK && p.at(x + 1, y) === WALK && p.at(x, y + 1) === WALK && p.at(x - 1, y) === WALK && p.at(x, y - 1) === WALK) floor.push([x, y, 0]);
  place(floor, opts.grates, 6, (x, y) => ({ kind: 'sewergrate', x, y, w: 1, h: 1 }));
}

// ---------------------------------------------------------------- Ebene 1

export function generateKanal1(seed = 1907): MapData {
  const p = new Plan(60, 45);
  // Leiterraum im Nordwesten, darunter der erste Tunnel
  p.rect(2, 2, 9, 7, WALK);
  p.rect(4, 8, 6, 8, WALK);
  p.channelEW(9, 2, 57);
  p.channelEW(29, 2, 57);
  // Hauptrinne von Nord nach Süd verbindet beide Tunnel
  p.channelNS(27, 9, 35);
  p.rect(27, 11, 33, 13, WATER);
  p.rect(27, 31, 33, 33, WATER);
  p.rect(29, 11, 31, 33, WATER);
  // trockene Gänge im Westen und Osten
  p.rect(8, 16, 10, 28, WALK);
  p.rect(48, 16, 50, 28, WALK);
  // Rattennest im Westen, Pumpenraum mit Becken im Osten
  p.rect(12, 18, 22, 26, WALK);
  p.rect(11, 21, 11, 23, WALK);
  p.rect(23, 21, 26, 23, WALK);
  p.rect(38, 18, 46, 26, WALK);
  p.rect(41, 21, 43, 23, WATER);
  p.rect(34, 21, 37, 23, WALK);
  p.rect(47, 21, 47, 23, WALK);
  // Lager im Südwesten, Treppenraum im Südosten
  p.rect(2, 37, 8, 42, WALK);
  p.rect(4, 36, 6, 36, WALK);
  p.rect(50, 37, 57, 42, WALK);
  p.rect(52, 36, 54, 36, WALK);
  // Stege: über die Tunnel und dort, wo die Hauptrinne die Gehwege kreuzt
  for (const x of [13, 22, 40, 51]) p.bridge(x, 11, x + 1, 13);
  for (const x of [11, 21, 41, 52]) p.bridge(x, 31, x + 1, 33);
  p.bridge(29, 14, 31, 15);
  p.bridge(29, 29, 31, 30);
  p.bridge(29, 9, 31, 10);
  p.bridge(29, 34, 31, 35);
  p.bridge(29, 19, 31, 20);
  p.bridge(29, 24, 31, 25);
  // Leiter hinauf, Treppe hinunter, Pumpe, Nest, Kisten
  p.structures.push({ kind: 'ladder', x: 5, y: 1, w: 1, h: 1, face: 0 });
  p.structures.push({ kind: 'sewerstairs', x: 55, y: 42, w: 2, h: 1, face: 4 });
  p.structures.push({ kind: 'pump', x: 44, y: 19, w: 2, h: 1 });
  p.structures.push({ kind: 'ratnest', x: 16, y: 21, w: 3, h: 2 });
  p.structures.push({ kind: 'crates', x: 3, y: 38, w: 2, h: 1 });
  p.structures.push({ kind: 'barrel', x: 7, y: 41, w: 1, h: 1, variant: 1 });
  p.structures.push({ kind: 'barrel', x: 2, y: 41, w: 1, h: 1, variant: 0 });
  dress(p, seed + 101, { torches: 16, pipes: 10, junk: 14, grates: 6 });
  const map = finish(p, 'kanal1', 'Obere Kanäle', {});
  map.playerSpawn = { x: KANAL1_LADDER.x, y: KANAL1_LADDER.y };
  // die Leiter: oberste Zelle im Leiterraum führt zurück in den Moderbruch
  map.exits.push({ x0: 5, y0: 2, x1: 5, y1: 2, to: 'moderbruch', tx: MODERBRUCH_CULVERT_ARRIVAL.x, ty: MODERBRUCH_CULVERT_ARRIVAL.y, dir: MODERBRUCH_CULVERT_ARRIVAL.dir });
  map.exits.push({ x0: 55, y0: 42, x1: 56, y1: 42, to: 'kanal2', tx: KANAL2_STAIRS.x, ty: KANAL2_STAIRS.y, dir: KANAL2_STAIRS.dir });
  block(map, p, ['pump', 'ratnest', 'crates', 'barrel']);
  const a = KANAL_AREAS;
  map.spawns = [
    { id: 'kanalratte', count: 5, area: a.k1Nest },
    { id: 'kanalratte', count: 4, area: a.k1TunnelA },
    { id: 'kanalratte', count: 3, area: a.k1TunnelB },
    { id: 'rattenlaeufer', count: 4, area: a.k1Middle },
    { id: 'flederling', count: 4, area: a.k1TunnelB },
    { id: 'flederling', count: 2, area: a.k1TunnelA },
    { id: 'schlammwaelzer', count: 3, area: a.k1TunnelA },
    { id: 'schlammwaelzer', count: 2, area: a.k1TunnelB },
    { id: 'rohrkugler', count: 3, area: a.k1Pump },
  ];
  return map;
}

// ---------------------------------------------------------------- Ebene 2

export function generateKanal2(seed = 1907): MapData {
  const p = new Plan(56, 52);
  // Treppenraum im Südwesten und Gang zur Halle
  p.rect(2, 43, 9, 49, WALK);
  p.rect(10, 45, 20, 47, WALK);
  p.rect(18, 41, 20, 44, WALK);
  // Große Zisterne: alles Wasser, ringsum ein Gehweg, ein Kreuz aus Stegen, Säulen im Wasser
  p.rect(14, 14, 49, 40, WATER);
  p.rect(14, 14, 49, 15, WALK);
  p.rect(14, 39, 49, 40, WALK);
  p.rect(14, 14, 15, 40, WALK);
  p.rect(48, 14, 49, 40, WALK);
  p.bridge(31, 16, 32, 38);
  p.bridge(16, 27, 47, 28);
  for (let y = 18; y <= 36; y += 6) for (let x = 19; x <= 45; x += 6) if (Math.abs(x + 0.5 - 31.5) > 2 && Math.abs(y + 0.5 - 27.5) > 2) p.rect(x, y, x + 1, y + 1, WALL);
  // überflutete Gruft im Westen
  p.rect(3, 14, 11, 26, WALK);
  p.rect(5, 17, 9, 23, WATER);
  p.bridge(7, 17, 7, 23);
  p.rect(12, 19, 13, 21, WALK);
  // Gang im Osten mit Schlafplatz der Fledermäuse oben
  p.rect(50, 10, 52, 36, WALK);
  p.rect(50, 20, 50, 21, WALK);
  p.rect(46, 3, 53, 9, WALK);
  // Kammer des Rattenkönigs im Norden
  p.rect(22, 2, 41, 10, WALK);
  p.rect(30, 11, 33, 13, WALK);
  p.structures.push({ kind: 'sewerstairs', x: 2, y: 45, w: 1, h: 2, face: 6 });
  p.structures.push({ kind: 'junkthrone', x: 30, y: 3, w: 4, h: 2 });
  p.structures.push({ kind: 'ratnest', x: 24, y: 7, w: 3, h: 2 });
  p.structures.push({ kind: 'ratnest', x: 37, y: 6, w: 3, h: 2 });
  p.structures.push({ kind: 'roost', x: 46, y: 3, w: 8, h: 1 });
  p.structures.push({ kind: 'coffin', x: 4, y: 15, w: 1, h: 2 });
  p.structures.push({ kind: 'coffin', x: 10, y: 15, w: 1, h: 2 });
  p.structures.push({ kind: 'coffin', x: 4, y: 24, w: 1, h: 2 });
  dress(p, seed + 202, { torches: 14, pipes: 8, junk: 16, grates: 4 });
  const map = finish(p, 'kanal2', 'Alte Zisterne', {});
  map.playerSpawn = { x: KANAL2_STAIRS.x, y: KANAL2_STAIRS.y };
  map.exits.push({ x0: 2, y0: 45, x1: 2, y1: 46, to: 'kanal1', tx: KANAL1_STAIRS.x, ty: KANAL1_STAIRS.y, dir: KANAL1_STAIRS.dir });
  block(map, p, ['junkthrone', 'ratnest', 'coffin']);
  const a = KANAL_AREAS;
  map.spawns = [
    { id: 'pestratte', count: 6, area: a.k2Hall },
    { id: 'pestratte', count: 2, area: a.k2Lair },
    { id: 'kreischer', count: 3, area: a.k2East },
    { id: 'kreischer', count: 2, area: a.k2Crypt },
    { id: 'saugflatterer', count: 4, area: a.k2Roost },
    { id: 'flederling', count: 3, area: a.k2Crypt },
    { id: 'rohrkugler', count: 3, area: a.k2Hall },
    { id: 'rattenkoenig', count: 1, area: a.k2Lair },
    { id: 'nachtschwinge', count: 1, area: a.k2Roost },
  ];
  return map;
}

/** Diese Bauwerke kann man nicht betreten */
function block(map: MapData, p: Plan, kinds: string[]): void {
  for (const s of p.structures) {
    if (!kinds.includes(s.kind)) continue;
    for (let y = s.y; y < s.y + s.h; y++) for (let x = s.x; x < s.x + s.w; x++) map.walkable[idx(map, x, y)] = 0;
  }
}
