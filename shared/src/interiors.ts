// Innenräume betretbarer Gebäude: kleine eigene Karten mit Wänden, Tür, Theke, Händler und
// Einrichtung. Die Tür ist ein Kartenausgang zurück vor das Gebäude. Neue Gebäude bekommen einen
// Eintrag in INTERIORS und ein `interior` in ihrer Gebäudeliste, dann sind sie betretbar.

import { Ground, type MapData, type Structure, idx } from './map.js';
import { PERSEIA_BUILDINGS, PERSEIA_CROP, doorOf } from './perseia.js';

/** Größe eines Raums samt Wänden (Zellen) */
export const ROOM_W = 11;
export const ROOM_H = 9;
/** Tür in der Südwand und Ankunft gleich dahinter */
export const ROOM_DOOR = { x: 5, y: ROOM_H - 1 };
export const ROOM_ARRIVAL = { x: 5, y: ROOM_H - 2, dir: 4 };

interface Furniture { kind: Structure['kind']; x: number; y: number; w?: number; h?: number; variant?: number; face?: number; block?: boolean }
interface InteriorDef {
  /** Name der Karte (wie das Gebäude) */
  name: string;
  /** Laden der Händlerfigur hinter der Theke */
  shop: string;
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

export const INTERIOR_IDS = Object.keys(INTERIORS);

export function generateInterior(id: string): MapData {
  const def = INTERIORS[id];
  const W = ROOM_W, H = ROOM_H;
  const ground = new Uint8Array(W * H).fill(def.floor);
  const walkable = new Uint8Array(W * H).fill(1);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    if (x === 0 || y === 0 || x === W - 1 || y === H - 1) {
      ground[y * W + x] = Ground.Stone;
      walkable[y * W + x] = 0;
    }
  }
  walkable[ROOM_DOOR.y * W + ROOM_DOOR.x] = 1;
  ground[ROOM_DOOR.y * W + ROOM_DOOR.x] = def.floor;
  // Zurück vor die Ladentür in Perseia
  const bi = PERSEIA_BUILDINGS.findIndex((b) => b.interior === id);
  const out = doorOf(PERSEIA_BUILDINGS[bi], PERSEIA_CROP);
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
    playerSpawn: { x: ROOM_ARRIVAL.x, y: ROOM_ARRIVAL.y },
    dummySpawns: [],
    waterLevel: -5,
    structures: [{ kind: 'room', x: 0, y: 0, w: W, h: H, variant: def.style, face: ROOM_DOOR.x }],
    exits: [{ x0: ROOM_DOOR.x, y0: ROOM_DOOR.y, x1: ROOM_DOOR.x, y1: ROOM_DOOR.y, to: 'perseia', tx: out.outside.x, ty: out.outside.y, dir: out.outside.dir }],
    npcs: [{ x: 5, y: 2, dir: 0, shop: def.shop }],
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
