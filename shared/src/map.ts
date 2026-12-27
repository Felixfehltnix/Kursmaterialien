// Karten: ein Raster aus Zellen (1 Zelle = 1 Welteinheit) mit Gelände, Höhe und Objekten.
// Karten werden aus einem Seed erzeugt und von Server und Client identisch berechnet.

import { GLUTSAUM_NORTH } from './links.js';
import { Rng, fbm, hash2 } from './rng.js';

export const Ground = {
  Grass: 0,
  Path: 1,
  Forest: 2, // Waldboden unter Bäumen (nicht begehbar, wenn ein Baum darauf steht)
  Water: 3,
  Meadow: 4, // Wiese mit Blumen
  Moss: 5,
  Cobble: 6, // Pflaster in Gassen
  Plaza: 7, // helles Pflaster auf Plätzen
  Stone: 8, // Mauerwerk, Fundamente
  Wood: 9, // Holzdielen (Innenräume, Stege)
  Leaves: 10, // Laub auf dem Waldboden
  Rock: 11, // Fels und Geröll im Gebirge
  Sand: 12, // Sand am Strand
  Heath: 13, // Bergwiese mit Heidekraut
  Mycel: 14, // von Pilzfäden durchzogene Erde (Pilzwelt)
  Dune: 15, // loser Dünensand mit Windrippeln
  Steppe: 16, // trockenes, gelbes Gras am Rand der Wüste
  Cracked: 17, // rissiger Lehm im ausgetrockneten Flussbett
  Nest: 18, // festgetretene Erde in der Ameisenhölle
  Bog: 19, // nasser, schwarzer Torf (Irrlichtmoor)
} as const;
export type Ground = (typeof Ground)[keyof typeof Ground];

export interface TreeObject {
  x: number;
  y: number;
  /** Größe 0.8–1.4 */
  scale: number;
  /** 0 = Laubbaum, 1 = Nadelbaum, 2 = Birke, 3 = Apfelbaum, 4 = Knorreiche, 5–7 = Riesenpilz (rot, blau leuchtend, braun), 8 = Palme, 9 = Säulenkaktus, 10 = Schirmakazie, 11 = toter Baum, 12 = Moorweide, 13 = Sumpfzypresse */
  variant: number;
  rot: number;
}

export interface Decoration {
  x: number;
  y: number;
  /** 'rock' | 'bush' | 'mushroom' | 'log' | 'stump' */
  kind: string;
  scale: number;
  rot: number;
}

export interface SpawnPoint {
  x: number;
  y: number;
}

/**
 * Bauwerk auf der Karte (Mauer, Turm, Haus, Laden, Baustelle …). x, y, w, h in Zellen; bei Türmen
 * und Brunnen ist (x, y) die Mitte und w der Durchmesser. `face` ist die Richtung der Vorderseite
 * (0 = Süden, 2 = Westen, 4 = Norden, 6 = Osten). Bauwerke außerhalb der Karte sind nur Kulisse.
 */
export interface Structure {
  kind: 'wall' | 'tower' | 'gate' | 'gateShut' | 'grate' | 'house' | 'shop' | 'site' | 'fountain' | 'stall' | 'bridge' | 'stairs' | 'terrace' | 'road' | 'culvert' | 'workbench' | 'stonecircle'
    // Wahrzeichen draußen (client/src/landmarks.ts)
    | 'bigtree' | 'woodpile' | 'signpost' | 'cave' | 'lift' | 'cablecar' | 'cable' | 'barrier' | 'ruin' | 'lighthouse' | 'bench' | 'flag'
    | 'quay' | 'hangbridge' | 'pier' | 'trialgate' | 'steps' | 'guild' | 'weaponrack' | 'crates' | 'ship' | 'boat' | 'windmill' | 'planter' | 'lantern'
    | 'dais' | 'brazier' | 'banner' | 'rocks' | 'cairn' | 'breaker'
    | 'burrow' | 'mossball' | 'pilzthron' | 'eyrie'
    // Wüste (client/src/desert.ts)
    | 'anthill' | 'ribs' | 'rockarch' | 'mesa'
    // Ameisenhölle (client/src/nest.ts)
    | 'nestglow' | 'eggs' | 'larvae' | 'seedstore' | 'honeypot' | 'nesthole' | 'nestshaft' | 'antthrone'
    | 'laundry' | 'netrack' | 'baskets' | 'flowerpot' | 'buoy' | 'searock' | 'blowhole'
    // Laternenkirche außen und innen (client/src/church.ts)
    | 'church' | 'nave' | 'partition' | 'carpet' | 'altar' | 'pew' | 'votives' | 'hatch' | 'sickbed' | 'nightstand'
    // Almas Weg (client/src/vault.ts)
    | 'draught' | 'pillar' | 'lampstand' | 'crypt' | 'mat' | 'supply' | 'nightlamp' | 'nightfog' | 'vaultdoor'
    // Sternfall, die Magierstadt (client/src/arcane.ts)
    | 'starshard' | 'observatory' | 'hathouse' | 'floatrock' | 'starlamp'
    // … und ihre Innenräume (client/src/arcanerooms.ts)
    | 'arcroom' | 'telescope' | 'bookcase' | 'mirror' | 'orrery' | 'cellar' | 'spiral' | 'desk' | 'runner' | 'still' | 'keg' | 'pubtable' | 'phials' | 'staffrack' | 'crystalcase' | 'carvebench' | 'staffwood'
    // Irrlichtmoor (client/src/moor.ts)
    | 'sinkpier' | 'moorhut' | 'moorlamp' | 'belltower' | 'sunkboat' | 'wisproute' | 'mist' | 'mudpool' | 'toadspawn'
    // Klapperschlucht (client/src/canyon.ts)
    | 'canyonshell' | 'ropebridge' | 'cableway' | 'basketpost' | 'ropecamp' | 'harpynest' | 'rockbridge' | 'bonepile' | 'canyonfall' | 'bonechime'
    // Innenräume: Wände und Einrichtung
    | 'room' | 'counter' | 'rack' | 'shelf' | 'forge' | 'anvil' | 'armorStand' | 'barrel' | 'shieldWall' | 'cauldron' | 'table' | 'plant' | 'herbs'
    // Abwasserkanäle (client/src/sewer.ts)
    | 'sewer' | 'sewerbridge' | 'sewerpipe' | 'sewertorch' | 'sewerjunk' | 'sewergrate' | 'sewerstairs' | 'ladder' | 'pump' | 'ratnest' | 'junkthrone' | 'roost' | 'coffin';
  x: number;
  y: number;
  w: number;
  h: number;
  face?: number;
  /** Farbe, Größe oder Art (je nach Bauwerk) */
  variant?: number;
  /** Ladenschild: 'weapon' | 'potion' */
  sign?: string;
  /** Aufschrift (z. B. auf dem Schild einer Baustelle oder über dem Tor) */
  label?: string;
  /** Feste Höhe des Fußpunkts (statt der Geländehöhe), z. B. für Seile und Stege */
  z?: number;
  /** Höhe am Endpunkt (Seile: Ende bei x + w, y + h) */
  z2?: number;
}

/** Übergang zu einer anderen Karte: Wer eine dieser Zellen betritt, wechselt dorthin. */
export interface MapExit {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
  to: string;
  /** Ankunft auf der anderen Karte (Zelle) und Blickrichtung */
  tx: number;
  ty: number;
  dir: number;
}

/** Händler oder andere Figur, die fest auf der Karte steht. */
export interface NpcSpot {
  x: number;
  y: number;
  dir: number;
  shop: string;
}

/** Umland außerhalb der Karte (nur Kulisse): Grundboden und Flächen mit anderem Boden. */
export interface Outside {
  ground: Ground;
  zones: { x0: number; y0: number; x1: number; y1: number; ground: Ground }[];
}

export interface MapData {
  id: string;
  name: string;
  width: number;
  height: number;
  /** Höhen an den Eckpunkten: (width+1) * (height+1) */
  heights: Float32Array;
  ground: Uint8Array;
  /** 1 = begehbar */
  walkable: Uint8Array;
  trees: TreeObject[];
  decorations: Decoration[];
  playerSpawn: SpawnPoint;
  dummySpawns: SpawnPoint[];
  waterLevel: number;
  /** Obststand mit Händlerin (falls die Karte einen hat) */
  shop?: ShopSpot;
  /** Bauwerke (Stadt) und Kulisse am Rand */
  structures: Structure[];
  exits: MapExit[];
  npcs: NpcSpot[];
  /** Gibt es hier Gegner? (in der Stadt nicht) */
  monsters: boolean;
  /** Welche Gegner hier wie oft leben (Kennung → Anzahl); sie kommen nach dem Umfallen wieder */
  spawns?: { id: string; count: number; area?: [number, number, number, number] }[];
  outside: Outside;
  /** Ummauert: Die Kamera zeigt nicht über den Kartenrand hinaus (Stadt) */
  walled?: boolean;
  /** Was die Kamera höchstens zeigt (Zellen); ohne Angabe die Karte selbst */
  view?: { x0: number; y0: number; x1: number; y1: number };
  /** Höhe des Umlands (Kulisse); im Gebirge liegt es tief unten */
  outsideHeight?: number;
  /** Meer: eine große Wasserfläche auf dieser Höhe reicht weit über die Karte hinaus (Küste, Hafen) */
  sea?: { level: number };
  /** Besondere Lichtstimmung draußen (pilz: violettes Dämmerlicht unter Riesenhüten, wueste: gleißende Sonne, moor: dichter Nebel über schwarzem Wasser, schlucht: roter Fels im warmen Nachmittagslicht) */
  mood?: 'pilz' | 'wueste' | 'moor' | 'schlucht';
  /** Innenraum: dunkler Hintergrund statt Himmel und Umland */
  indoor?: boolean;
  /** Abwasserkanal: gemauerte Tunnel statt Raum; Wände sind alle nicht begehbaren Zellen außer Wasser */
  sewer?: boolean;
  /** Gewölbe unter der Kirche: wie ein Kanal gemauert, aber heller Stein und warmes Licht */
  vault?: boolean;
  /** Ameisenbau: runde Erdgänge; Wände sind alle Zellen mit dem Boden `Stone` */
  nest?: boolean;
  /** Gemauerter Bach: Mittellinie (Punkte von West nach Ost) und halbe Wasserbreite */
  stream?: { pts: [number, number][]; half: number };
  /** Apfelbäume: lassen von Zeit zu Zeit Äpfel fallen (höchstens 5 liegen darunter) */
  appleTrees?: { x: number; y: number }[];
  /** Flächen mit eigener Laufhöhe über dem Gelände (Brückendecks über dem Bach) */
  decks?: { x0: number; y0: number; x1: number; y1: number; h: number; /** Hängebrücke: hängt in der Mitte so tief durch */ sag?: number; /** läuft in x-Richtung */ along?: boolean }[];
}

export function idx(map: { width: number }, x: number, y: number): number {
  return y * map.width + x;
}

export function inBounds(map: { width: number; height: number }, x: number, y: number): boolean {
  return x >= 0 && y >= 0 && x < map.width && y < map.height;
}

export function isWalkable(map: MapData, x: number, y: number): boolean {
  return inBounds(map, x, y) && map.walkable[idx(map, x, y)] === 1;
}

/** Höhe an einer beliebigen Stelle (bilinear zwischen den Eckpunkten). */
export function heightAt(map: MapData, x: number, y: number): number {
  // Auf einer Brücke läuft man auf den Planken, nicht im Bachbett darunter
  if (map.decks) for (const d of map.decks) if (x >= d.x0 && x <= d.x1 && y >= d.y0 && y <= d.y1) {
    if (!d.sag) return d.h;
    const t = d.along ? (x - d.x0) / (d.x1 - d.x0) : (y - d.y0) / (d.y1 - d.y0);
    return d.h - d.sag * 4 * t * (1 - t);
  }
  const w = map.width + 1;
  const cx = Math.max(0, Math.min(map.width - 0.001, x));
  const cy = Math.max(0, Math.min(map.height - 0.001, y));
  const x0 = Math.floor(cx);
  const y0 = Math.floor(cy);
  const tx = cx - x0;
  const ty = cy - y0;
  const h = (xx: number, yy: number): number => map.heights[yy * w + xx];
  const a = h(x0, y0);
  const b = h(x0 + 1, y0);
  const c = h(x0, y0 + 1);
  const d = h(x0 + 1, y0 + 1);
  return a + (b - a) * tx + (c - a) * ty + (a - b - c + d) * tx * ty;
}

/** Abstand eines Punkts zu einer Polylinie. */
function distToPolyline(px: number, py: number, pts: [number, number][]): number {
  let best = Infinity;
  for (let i = 0; i < pts.length - 1; i++) {
    const [ax, ay] = pts[i];
    const [bx, by] = pts[i + 1];
    const dx = bx - ax;
    const dy = by - ay;
    const t = Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / (dx * dx + dy * dy)));
    const qx = ax + dx * t - px;
    const qy = ay + dy * t - py;
    best = Math.min(best, Math.sqrt(qx * qx + qy * qy));
  }
  return best;
}

/**
 * Die erste Karte: ein Waldstück mit einem Weg von Süden nach Norden,
 * einer Lichtung mit Übungspuppen in der Mitte und einem kleinen Weiher.
 */
export function generateForestClearing(seed = 1907): MapData {
  const width = 72;
  const height = 72;
  const rng = new Rng(seed);
  const n = width * height;
  const ground = new Uint8Array(n);
  const walkable = new Uint8Array(n).fill(1);
  const heights = new Float32Array((width + 1) * (height + 1));

  const cx = width / 2;
  const cy = height / 2;
  const clearingR = 9;

  // Weg: geschwungene Linie von Süd nach Nord durch die Lichtung
  const path: [number, number][] = [];
  for (let i = 0; i <= 12; i++) {
    const y = height - 1 - (i / 12) * (height - 1);
    const wiggle = (fbm(i * 0.6, 3.3, seed + 5, 2) - 0.5) * 18;
    // In der Mitte führt der Weg durch die Lichtung
    path.push([cx + wiggle * (1 - Math.sin((i / 12) * Math.PI) * 0.9), y]);
  }
  // Abzweig nach Westen
  const branch: [number, number][] = [
    [cx - 3, cy + 2],
    [cx - 14, cy + 6],
    [cx - 24, cy + 4],
    [2, cy + 9],
  ];

  // Weiher im Nordosten
  const pond = { x: cx + 17, y: cy - 13, rx: 6.5, ry: 4.5 };
  const inPond = (x: number, y: number): number => ((x - pond.x) / pond.rx) ** 2 + ((y - pond.y) / pond.ry) ** 2;

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const i = y * width + x;
      const px = x + 0.5;
      const py = y + 0.5;
      const dPath = Math.min(distToPolyline(px, py, path), distToPolyline(px, py, branch));
      const dClear = Math.hypot(px - cx, py - cy);
      const p = inPond(px, py);
      let g: Ground = Ground.Grass;
      if (p < 1) g = Ground.Water;
      else if (dPath < 1.3 + (fbm(px * 0.3, py * 0.3, seed + 9, 2) - 0.5) * 0.8) g = Ground.Path;
      else if (dClear < clearingR) g = fbm(px * 0.2, py * 0.2, seed + 11, 2) > 0.55 ? Ground.Meadow : Ground.Grass;
      else {
        const forest = fbm(px * 0.09, py * 0.09, seed + 1, 3);
        const edge = Math.min(x, y, width - 1 - x, height - 1 - y);
        // am Nordrand geht der Wald in die Wiese vor der Stadt über
        if (y < 3 && x > 6 && x < width - 7) g = fbm(px * 0.15, py * 0.15, seed + 3, 2) > 0.55 ? Ground.Meadow : Ground.Grass;
        else if (edge < 3 || forest > 0.47 - Math.max(0, 6 - dPath) * 0.03) g = Ground.Forest;
        else g = fbm(px * 0.15, py * 0.15, seed + 3, 2) > 0.58 ? Ground.Meadow : fbm(px * 0.2, py * 0.2, seed + 4, 2) > 0.6 ? Ground.Moss : Ground.Grass;
      }
      ground[i] = g;
      if (g === Ground.Water) walkable[i] = 0;
    }
  }

  // Höhen: sanfte Hügel, Weg und Lichtung abgeflacht, Weiher als Mulde
  for (let y = 0; y <= height; y++) {
    for (let x = 0; x <= width; x++) {
      const hill = (fbm(x * 0.06, y * 0.06, seed + 20, 3) - 0.5) * 5;
      const dClear = Math.hypot(x - cx, y - cy);
      const flatten = Math.max(0, 1 - Math.max(0, dClear - clearingR + 2) / 8);
      const p = inPond(x, y);
      // zum Kartenrand hin eben, damit das Umland ohne Kante anschließt
      const border = Math.min(1, Math.min(x, y, width - x, height - y) / 5);
      let h = hill * (1 - flatten * 0.85) * border;
      if (p < 1.6) h = Math.min(h, -0.6 + Math.max(0, p - 1) * 1.5);
      heights[y * (width + 1) + x] = h;
    }
  }
  const map: MapData = {
    id: 'lichtung',
    name: 'Lichtung am Moosbach',
    width,
    height,
    heights,
    ground,
    walkable,
    trees: [],
    decorations: [],
    playerSpawn: { x: 0, y: 0 },
    dummySpawns: [],
    waterLevel: -0.35,
    structures: [],
    exits: [],
    npcs: [],
    monsters: true,
    outside: { ground: Ground.Forest, zones: [] },
  };

  // Start: auf dem Weg, ein gutes Stück südlich der Lichtung
  for (let y = height - 16; y > cy; y--) {
    const row = [...Array(width).keys()].filter((x) => ground[y * width + x] === Ground.Path);
    if (row.length) {
      map.playerSpawn = { x: row[Math.floor(row.length / 2)], y };
      break;
    }
  }

  // Übungspuppen im Halbkreis auf der Lichtung
  for (let k = 0; k < 5; k++) {
    const a = Math.PI * (0.15 + (k / 4) * 0.7);
    const x = Math.round(cx + Math.cos(a) * 5.5);
    const y = Math.round(cy - Math.sin(a) * 4.5);
    map.dummySpawns.push({ x, y });
  }

  // Bäume: dicht im Wald, vereinzelt auf Wiesen; nie auf Weg, Lichtung oder Puppen
  const reserved = new Set(map.dummySpawns.map((s) => idx(map, s.x, s.y)));
  // Abstand zum Weg: Bäume lassen einen Saum frei
  const nearPath = (x: number, y: number, r: number): boolean => {
    for (let dy = -r; dy <= r; dy++) {
      for (let dx = -r; dx <= r; dx++) {
        if (inBounds(map, x + dx, y + dy) && ground[idx(map, x + dx, y + dy)] === Ground.Path) return true;
      }
    }
    return false;
  };
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const i = y * width + x;
      const g = ground[i];
      if (g === Ground.Path || g === Ground.Water || reserved.has(i)) continue;
      const dClear = Math.hypot(x + 0.5 - cx, y + 0.5 - cy);
      if (dClear < clearingR + 1 || nearPath(x, y, 2)) continue;
      const chance = g === Ground.Forest ? 0.42 : g === Ground.Moss ? 0.06 : 0.02;
      if (hash2(x, y, seed) >= chance) continue;
      // Nie zwei Bäume direkt nebeneinander: so bleiben im Wald immer Gänge zum Durchlaufen
      if (!walkable[i - 1] || (y > 0 && !walkable[i - width])) continue;
      const conifer = fbm(x * 0.05, y * 0.05, seed + 30, 2) > 0.56;
      map.trees.push({
        x: x + 0.5 + (hash2(x, y, seed + 1) - 0.5) * 0.5,
        y: y + 0.5 + (hash2(x, y, seed + 2) - 0.5) * 0.5,
        scale: 0.8 + hash2(x, y, seed + 3) * 0.5,
        variant: conifer ? 1 : hash2(x, y, seed + 4) > 0.85 ? 2 : 0,
        rot: hash2(x, y, seed + 5) * Math.PI * 2,
      });
      walkable[i] = 0;
    }
  }

  // Dekoration: Steine, Büsche, Pilze, Baumstümpfe (Steine und Stämme blockieren)
  for (let k = 0; k < 260; k++) {
    const x = rng.int(2, width - 3);
    const y = rng.int(2, height - 3);
    const i = y * width + x;
    if (!walkable[i] || ground[i] === Ground.Path || reserved.has(i)) continue;
    if (Math.hypot(x + 0.5 - map.playerSpawn.x, y + 0.5 - map.playerSpawn.y) < 3) continue;
    const roll = rng.next();
    let kind = roll < 0.25 ? 'rock' : roll < 0.6 ? 'bush' : roll < 0.85 ? 'mushroom' : roll < 0.93 ? 'stump' : 'log';
    // Steine und Stümpfe sperren ihr Feld; neben einem anderen Hindernis wird stattdessen ein Busch daraus
    const blocks = kind === 'rock' || kind === 'stump' || kind === 'log';
    if (blocks && [i - 1, i + 1, i - width, i + width].some((j) => !walkable[j])) kind = 'bush';
    map.decorations.push({ x: x + 0.5, y: y + 0.5, kind, scale: rng.range(0.7, 1.3), rot: rng.range(0, Math.PI * 2) });
    if (kind === 'rock' || kind === 'stump' || kind === 'log') walkable[i] = 0;
  }
  map.shop = placeFruitStand(map);
  addCityView(map);
  placeAppleTrees(map);
  // Anfängergebiet: Level 1–3, dazu wenige stärkere Moosglibber und ein paar Kokons.
  // Die übrigen Gegner kommen später auf andere Karten.
  map.spawns = [
    { id: 'glibber', count: 8 },
    { id: 'stachelraupe', count: 7 },
    { id: 'moosglibber', count: 2 },
    { id: 'seidenkokon', count: 2 },
  ];
  return map;
}

/**
 * Nördlich der Lichtung liegt Perseia: Der Waldweg verlässt die Karte am Nordrand und führt über
 * eine Wiese zum Südtor. Von der Lichtung aus sieht man Wiese, Weg, Mauer und Tor als Kulisse.
 */
/** In der Kulisse steht die Stadtmauer direkt am Nordrand: Der Weg führt genau ins Südtor */
export const CITY_GAP = 64;
function addCityView(map: MapData): void {
  const xs = [...Array(map.width).keys()].filter((x) => map.ground[x] === Ground.Path);
  const x0 = Math.min(...xs), x1 = Math.max(...xs);
  // Ankunft in Perseia: im Torbogen (siehe PERSEIA_GATE), Blick in die Stadt
  map.exits.push({ x0, y0: 0, x1, y1: 0, to: 'perseia', tx: 27, ty: 59, dir: 4 });
  // Im Süden geht der Wald in den Glutsaum über; dort lebt nichts unter Level 20
  const south = [...Array(map.width).keys()].filter((x) => map.ground[(map.height - 1) * map.width + x] === Ground.Path && map.walkable[(map.height - 1) * map.width + x]);
  const s0 = Math.min(...south), s1 = Math.max(...south);
  map.exits.push({ x0: s0, y0: map.height - 1, x1: s1, y1: map.height - 1, to: 'glutsaum', tx: GLUTSAUM_NORTH.x, ty: GLUTSAUM_NORTH.y, dir: GLUTSAUM_NORTH.dir });
  map.outside.zones.push({ x0: s0, y0: map.height, x1: s1 + 1, y1: map.height + 4, ground: Ground.Path });
  const sign = { x: s1 + 2, y: map.height - 5 };
  map.decorations = map.decorations.filter((d) => Math.hypot(d.x - sign.x - 0.5, d.y - sign.y - 0.5) > 2.5);
  map.trees = map.trees.filter((t) => !(t.x >= sign.x - 1 && t.x <= sign.x + 5 && t.y >= sign.y - 1 && t.y <= sign.y + 5));
  map.structures.push({ kind: 'signpost', x: sign.x, y: sign.y, w: 1, h: 1, face: 0, label: 'Glutsaum · ab Lv 20' });
  map.walkable[idx(map, sign.x, sign.y)] = 0;
  // Wiese vor der Stadt, Weg zum Tor
  map.outside.zones.push({ x0: -60, y0: -80, x1: map.width + 60, y1: 0, ground: Ground.Grass });
  for (const s of cityWallsSouth()) map.structures.push({ ...s, y: s.y - CITY_GAP });
  // Die Kamera zeigt nicht über die Karte hinaus, im Norden aber noch die Stadtmauer
  map.view = { x0: 0, y0: -2.5, x1: map.width, y1: map.height };
  // Kulisse: Wald rund um die Lichtung (im Norden steht die Stadtmauer)
  for (let y = 0; y < map.height + 24; y++) for (let x = -24; x < map.width + 24; x++) {
    if (x >= 0 && x < map.width && y >= 0 && y < map.height) continue;
    if (y >= map.height && x >= s0 - 1 && x <= s1 + 1) continue;
    if (hash2(x + 300, y + 300, 77) >= 0.4) continue;
    map.trees.push({ x: x + 0.5, y: y + 0.5, scale: 0.8 + hash2(x, y, 78) * 0.5, variant: fbm(x * 0.05, y * 0.05, 1937, 2) > 0.56 ? 1 : 0, rot: hash2(x, y, 79) * 6.28 });
  }
}

/** Südliche Stadtmauer von Perseia mit Tor und Türmen (Perseia-Koordinaten). */
export function cityWallsSouth(): Structure[] {
  return [
    { kind: 'wall', x: 4, y: 62, w: 26, h: 2 },
    { kind: 'wall', x: 34, y: 62, w: 34, h: 2 },
    { kind: 'gate', x: 30, y: 62, w: 4, h: 2, face: 0, label: 'Perseia' },
    { kind: 'tower', x: 5, y: 63, w: 5.2, h: 5.2 },
    { kind: 'tower', x: 67, y: 63, w: 5.2, h: 5.2 },
    { kind: 'tower', x: 28.2, y: 63, w: 3.6, h: 3.6 },
    { kind: 'tower', x: 35.8, y: 63, w: 3.6, h: 3.6 },
  ];
}

/**
 * Apfelbäume rund um den Startpunkt: auf Wiese oder Gras (nicht auf dem Weg), mit freien Feldern
 * ringsum, damit die Äpfel daneben liegen können, und mit Abstand zueinander.
 */
export function placeAppleTrees(map: MapData, n = 3): void {
  const s = map.playerSpawn;
  const free = (x: number, y: number): boolean => inBounds(map, x, y) && map.walkable[idx(map, x, y)] === 1;
  const placed: { x: number; y: number }[] = [];
  for (let r = 4; r <= 12 && placed.length < n; r++) {
    for (let a = 0; a < 24 && placed.length < n; a++) {
      const ang = (a / 24) * Math.PI * 2 + r * 0.7;
      const x = Math.round(s.x + Math.cos(ang) * r), y = Math.round(s.y + Math.sin(ang) * r);
      if (!free(x, y)) continue;
      const g = map.ground[idx(map, x, y)];
      if (g !== Ground.Grass && g !== Ground.Meadow && g !== Ground.Moss) continue;
      let room = 0;
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) if ((dx || dy) && free(x + dx, y + dy) && map.ground[idx(map, x + dx, y + dy)] !== Ground.Path) room++;
      if (room < 7 || placed.some((p) => Math.hypot(p.x - x, p.y - y) < 5)) continue;
      placed.push({ x, y });
    }
  }
  for (const p of placed) {
    // Platz unter der Krone frei räumen (Büsche, Pilze, Steine)
    map.decorations = map.decorations.filter((d) => Math.hypot(d.x - p.x - 0.5, d.y - p.y - 0.5) > 1.6);
    map.trees.push({ x: p.x + 0.5, y: p.y + 0.5, scale: 1.05, variant: 3, rot: (p.x * 7 + p.y * 3) % 6.28 });
    map.walkable[idx(map, p.x, p.y)] = 0;
  }
  map.appleTrees = placed;
}

/** Ein Laden auf der Karte: Mitte der Theke (Zelle), Ausrichtung nach Süden. */
export interface ShopSpot {
  /** Zelle in der Mitte des Stands */
  x: number;
  y: number;
  /** Wo die Händlerin steht: vor der Ecke des Stands, auf der Seite zum Weg */
  npc: { x: number; y: number };
}

/**
 * Platz für den Obststand am oberen (nördlichen) Ende des Wegs: neben dem Weg, nach Süden
 * offen. Räumt Bäume und Deko weg, ebnet den Boden, tritt einen kleinen Platz aus Erde fest und
 * sperrt die Zellen unter Stand und Fass.
 */
export function placeFruitStand(map: MapData): ShopSpot {
  const row = 8;
  const pathX = [...Array(map.width).keys()].filter((x) => map.ground[idx(map, x, row)] === Ground.Path);
  const mid = pathX.length ? pathX[Math.floor(pathX.length / 2)] : Math.floor(map.width / 2);
  // Östlich des Wegs, falls dort Platz ist, sonst westlich
  const east = mid + 4 + 3 < map.width - 2;
  const sx = east ? mid + 4 : mid - 5;
  const spot: ShopSpot = { x: sx, y: row - 1, npc: { x: east ? sx - 2 : sx + 3, y: row } };
  const cx = spot.x + 0.5, cy = spot.y + 1;
  // Weggeräumte Bäume und Steine geben ihre Zelle wieder frei
  const free = (o: { x: number; y: number }, r: number): boolean => {
    if (Math.hypot(o.x - cx, o.y - cy) > r) return true;
    const i = idx(map, Math.floor(o.x), Math.floor(o.y));
    if (map.ground[i] !== Ground.Water) map.walkable[i] = 1;
    return false;
  };
  map.trees = map.trees.filter((t) => free(t, 3.6));
  map.decorations = map.decorations.filter((d) => free(d, 3.4));
  // Boden ebnen (Höhen an den Eckpunkten), damit der Stand nicht schief steht
  const W1 = map.width + 1;
  const near: number[] = [];
  for (let y = spot.y - 3; y <= spot.y + 4; y++)
    for (let x = spot.x - 4; x <= spot.x + 5; x++) if (x >= 0 && y >= 0 && x <= map.width && y <= map.height) near.push(y * W1 + x);
  const level = near.reduce((a, i) => a + map.heights[i], 0) / Math.max(1, near.length);
  for (const i of near) {
    const x = i % W1, y = Math.floor(i / W1);
    const d = Math.hypot(x - cx, y - cy);
    const k = Math.max(0, Math.min(1, (4.2 - d) / 1.6));
    map.heights[i] = map.heights[i] * (1 - k) + level * k;
  }
  // Festgetretener Platz vor dem Stand und hinüber zum Weg
  for (let y = spot.y - 1; y <= spot.y + 3; y++) {
    for (let x = Math.min(spot.x, mid) - 2; x <= Math.max(spot.x, mid) + 3; x++) {
      if (!inBounds(map, x, y)) continue;
      const toStand = Math.hypot(x + 0.5 - cx, (y + 0.5 - cy) * 1.3);
      const between = y >= spot.y + 1 && y <= spot.y + 2 && x >= Math.min(spot.x, mid) && x <= Math.max(spot.x, mid);
      if (toStand < 2.9 || between) {
        map.ground[idx(map, x, y)] = Ground.Path;
        map.walkable[idx(map, x, y)] = 1;
      }
    }
  }
  // Unter Stand und Fass kann niemand stehen
  for (let x = spot.x - 1; x <= spot.x + 2; x++) map.walkable[idx(map, x, spot.y)] = 0;
  map.walkable[idx(map, spot.npc.x, spot.npc.y)] = 0;
  return spot;
}
