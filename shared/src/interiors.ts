// Innenräume betretbarer Gebäude: kleine eigene Karten mit Wänden, Tür, Theke, Händler und
// Einrichtung. Die Tür ist ein Kartenausgang zurück vor das Gebäude. Neue Gebäude bekommen einen
// Eintrag in INTERIORS und ein `interior` in ihrer Gebäudeliste, dann sind sie betretbar.

import { GILDENHALLE_ARRIVAL } from './links.js';
import { Ground, type MapData, type Structure, idx } from './map.js';
import { PERSEIA_BUILDINGS, PERSEIA_CROP, doorOf } from './perseia.js';

/** Größe eines Raums samt Wänden (Zellen) */
export const ROOM_W = 11;
export const ROOM_H = 9;
/** Tür in der Südwand und Ankunft gleich dahinter */
export const ROOM_DOOR = { x: 5, y: ROOM_H - 1 };
export const ROOM_ARRIVAL = { x: 5, y: ROOM_H - 2, dir: 4 };

export interface Furniture { kind: Structure['kind']; x: number; y: number; w?: number; h?: number; variant?: number; face?: number; block?: boolean }
export interface InteriorDef {
  /** Name der Karte (wie das Gebäude) */
  name: string;
  /** Laden der Händlerfigur hinter der Theke (oder eine andere Figur) */
  shop: string;
  /** Wo die Figur steht (sonst hinter der Theke) */
  npcAt?: { x: number; y: number };
  /** Weitere Figuren im Raum */
  others?: { x: number; y: number; dir: number; shop: string }[];
  /** Größe (sonst ROOM_W × ROOM_H); die Tür liegt mitten in der Südwand, außer `doorX` nennt die Spalte */
  size?: { w: number; h: number };
  doorX?: number;
  /** Eigene Wände statt des einfachen Raums; `variant` geht an den Baustein */
  shell?: { kind: Structure['kind']; variant?: number };
  /** Abweichender Boden in Teilen des Raums [x0, y0, x1, y1, Boden] */
  floors?: [number, number, number, number, Ground][];
  /** Wohin die Tür führt (sonst zurück vor den Laden in Perseia) */
  back?: { to: string; x: number; y: number; dir: number };
  /** Boden und Wände: 0 = Stein (Schmiede), 1 = Holz und Putz (Kräuterstube) */
  style: number;
  floor: Ground;
  furniture: Furniture[];
}

const COUNTER: Furniture = { kind: 'counter', x: 1, y: 3, w: 9, h: 1 };

export const INTERIORS: Record<string, InteriorDef> = {
  waffenladen: {
    name: 'Broms Waffenladen',
    shop: 'waffenladen',
    style: 0,
    floor: Ground.Stone,
    furniture: [
      COUNTER,
      // hinter der Theke: Waffengestelle an der Rückwand
      { kind: 'rack', x: 1, y: 1, w: 3, h: 1, variant: 0 },
      { kind: 'rack', x: 7, y: 1, w: 3, h: 1, variant: 1 },
      // Esse mit Glut und Amboss im Westen
      { kind: 'forge', x: 1, y: 5, w: 2, h: 2 },
      { kind: 'anvil', x: 3, y: 6, w: 1, h: 1 },
      // Rüstungsständer und Fass mit Speeren im Osten, Schilde an der Ostwand
      { kind: 'armorStand', x: 9, y: 5, w: 1, h: 1 },
      { kind: 'barrel', x: 9, y: 7, w: 1, h: 1, variant: 0 },
      { kind: 'shieldWall', x: 10, y: 4, w: 1, h: 3, block: false },
    ],
  },
  kraeuterstube: {
    name: 'Selmas Kräuterstube',
    shop: 'kraeuterstube',
    style: 1,
    floor: Ground.Wood,
    furniture: [
      COUNTER,
      // Regale mit Tränken an der Rückwand
      { kind: 'shelf', x: 1, y: 1, w: 4, h: 1, variant: 0 },
      { kind: 'shelf', x: 6, y: 1, w: 4, h: 1, variant: 1 },
      // Kessel mit grünem Sud, Arbeitstisch mit Mörser, Pflanzen an der Tür
      { kind: 'cauldron', x: 2, y: 6, w: 1, h: 1 },
      { kind: 'table', x: 8, y: 5, w: 2, h: 1 },
      { kind: 'plant', x: 1, y: 7, w: 1, h: 1, variant: 0 },
      { kind: 'plant', x: 9, y: 7, w: 1, h: 1, variant: 1 },
      // Kräuterbüschel an einem Balken über dem Laden (hängt nur, sperrt nichts)
      { kind: 'herbs', x: 1, y: 4.5, w: 9, h: 0, block: false },
    ],
  },
};

// Die Gildenhalle in Brandungswacht: hoch, steinern, mit Bannern, Waffen und dem Podest der
// Gildenmeisterin. Ankunft und Tür wie in links.ts / brandungswacht.ts.
INTERIORS.gildenhalle = {
  name: 'Gilde der Klingen',
  shop: 'varga',
  npcAt: { x: 9, y: 3 },
  size: { w: 19, h: 14 },
  back: { to: 'brandungswacht', x: 38, y: 23, dir: 0 },
  style: 0,
  floor: Ground.Stone,
  furniture: [
    // Podest hinten in der Mitte
    { kind: 'dais', x: 6, y: 1, w: 7, h: 3, block: false },
    // Waffengestelle und Schildwände an den Seiten
    { kind: 'rack', x: 1, y: 1, w: 3, h: 1, variant: 0 },
    { kind: 'rack', x: 15, y: 1, w: 3, h: 1, variant: 1 },
    { kind: 'shieldWall', x: 0.6, y: 5, w: 1, h: 3, block: false },
    { kind: 'shieldWall', x: 17.4, y: 5, w: 1, h: 3, block: false },
    // Rüstungsständer zu beiden Seiten des Gangs, Feuerschalen
    { kind: 'armorStand', x: 5, y: 6, w: 1, h: 1 },
    { kind: 'armorStand', x: 13, y: 6, w: 1, h: 1 },
    { kind: 'brazier', x: 5, y: 9, w: 1, h: 1 },
    { kind: 'brazier', x: 13, y: 9, w: 1, h: 1 },
    // Lange Tafel und Fässer
    { kind: 'table', x: 1, y: 10, w: 3, h: 1 },
    { kind: 'barrel', x: 16, y: 11, w: 1, h: 1, variant: 0 },
    { kind: 'barrel', x: 17, y: 10, w: 1, h: 1, variant: 1 },
    // Banner an der Rückwand
    { kind: 'banner', x: 4, y: 0.6, w: 1, h: 0, block: false, variant: 0 },
    { kind: 'banner', x: 14, y: 0.6, w: 1, h: 0, block: false, variant: 0 },
  ],
};

/**
 * Die Laternenkirche: links das Kirchenschiff mit Bankreihen, Almas Fenstern und der ewigen Laterne,
 * rechts hinter der Trennwand die Krankenstube, links vorn die Luke ins Gewölbe.
 */
INTERIORS.laternenkirche = {
  name: 'Laternenkirche',
  shop: 'isolde',
  npcAt: { x: 6, y: 4 },
  others: [{ x: 3, y: 5, dir: 7, shop: 'anselm' }, { x: 16, y: 7, dir: 6, shop: 'fenja' }],
  size: { w: 21, h: 16 },
  doorX: 7,
  style: 0,
  shell: { kind: 'nave', variant: 14 },
  floor: Ground.Stone,
  floors: [[14, 0, 20, 15, Ground.Wood]],
  furniture: [
    { kind: 'altar', x: 4, y: 1, w: 7, h: 3 },
    { kind: 'carpet', x: 6.6, y: 4, w: 1.8, h: 11, block: false },
    { kind: 'hatch', x: 1, y: 3, w: 2, h: 2 },
    { kind: 'votives', x: 12, y: 3, w: 2, h: 1 },
    ...[7, 9, 11, 13].flatMap((y): Furniture[] => [{ kind: 'pew', x: 2, y, w: 4, h: 1, variant: y % 4 === 3 ? 1 : 0 }, { kind: 'pew', x: 9, y, w: 4, h: 1, variant: y % 4 === 3 ? 2 : 0 }]),
    // Krankenstube: vier Betten an der Ostwand, Regal mit Tränken, Tisch, Kräuter
    { kind: 'partition', x: 14, y: 1, w: 1, h: 5, face: 0 },
    { kind: 'partition', x: 14, y: 9, w: 1, h: 6, face: 4 },
    { kind: 'shelf', x: 15, y: 1, w: 3, h: 1, variant: 2 },
    ...[3, 6, 9, 12].flatMap((y, k): Furniture[] => [{ kind: 'sickbed', x: 18, y, w: 2, h: 1, variant: k }, { kind: 'nightstand', x: 19, y: y + 1, variant: k % 2 }]),
    { kind: 'table', x: 15, y: 12, w: 2, h: 1 },
    { kind: 'plant', x: 15, y: 14, variant: 1 },
  ],
};

export const INTERIOR_IDS = Object.keys(INTERIORS);
void GILDENHALLE_ARRIVAL;

export function generateInterior(id: string): MapData {
  return buildInterior(id, INTERIORS[id]);
}

/** Baut einen Raum aus seiner Beschreibung */
export function buildInterior(id: string, def: InteriorDef): MapData {
  const W = def.size?.w ?? ROOM_W, H = def.size?.h ?? ROOM_H;
  const door = { x: def.doorX ?? Math.floor(W / 2), y: H - 1 };
  const ground = new Uint8Array(W * H).fill(def.floor);
  const walkable = new Uint8Array(W * H).fill(1);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    if (x === 0 || y === 0 || x === W - 1 || y === H - 1) {
      ground[y * W + x] = Ground.Stone;
      walkable[y * W + x] = 0;
    }
  }
  for (const [x0, y0, x1, y1, g] of def.floors ?? []) for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) ground[y * W + x] = g;
  walkable[door.y * W + door.x] = 1;
  ground[door.y * W + door.x] = def.floor;
  // Zurück vor die Tür: in Perseia aus der Gebäudeliste, sonst wie angegeben
  const bi = PERSEIA_BUILDINGS.findIndex((b) => b.interior === id);
  const out = def.back ? { to: def.back.to, outside: def.back } : { to: 'perseia', outside: doorOf(PERSEIA_BUILDINGS[bi], PERSEIA_CROP).outside };
  const map: MapData = {
    id,
    name: def.name,
    width: W,
    height: H,
    heights: new Float32Array((W + 1) * (H + 1)),
    ground,
    walkable,
    trees: [],
    decorations: [],
    playerSpawn: { x: door.x, y: door.y - 1 },
    dummySpawns: [],
    waterLevel: -5,
    structures: [{ kind: def.shell?.kind ?? 'room', x: 0, y: 0, w: W, h: H, variant: def.shell?.variant ?? def.style, face: door.x }],
    exits: [{ x0: door.x, y0: door.y, x1: door.x, y1: door.y, to: out.to, tx: out.outside.x, ty: out.outside.y, dir: out.outside.dir }],
    npcs: [{ x: def.npcAt?.x ?? 5, y: def.npcAt?.y ?? 2, dir: 0, shop: def.shop }, ...(def.others ?? [])],
    monsters: false,
    outside: { ground: Ground.Stone, zones: [] },
    walled: true,
    indoor: true,
  };
  for (const f of def.furniture) {
    const w = f.w ?? 1, h = f.h ?? 1;
    map.structures.push({ kind: f.kind, x: f.x, y: f.y, w, h, variant: f.variant, face: f.face });
    if (f.block === false) continue;
    for (let y = f.y; y < f.y + h; y++) for (let x = f.x; x < f.x + w; x++) walkable[idx(map, x, y)] = 0;
  }
  for (const n of map.npcs) walkable[idx(map, n.x, n.y)] = 0;
  return map;
}
