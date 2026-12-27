// Die betretbaren Häuser in Sternfall: Sternwarte (hier beginnt die Prüfung der Magier),
// Trankstube und Stabmacherei. Aufbau wie die Räume in interiors.ts.

import { type Furniture, type InteriorDef, buildInterior } from './interiors.js';
import { Ground, type MapData } from './map.js';
import { STERNFALL_DOORS } from './sternfall.js';

const back = (id: string): InteriorDef['back'] => ({ to: 'sternfall', ...STERNFALL_DOORS[id].out });

export const STERNFALL_ROOMS: Record<string, InteriorDef> = {
  sternwarte: {
    name: 'Sternwarte',
    shop: 'orsina',
    npcAt: { x: 11, y: 8 },
    others: [{ x: 5, y: 7, dir: 7, shop: 'quint' }, { x: 17, y: 13, dir: 1, shop: 'jorin' }],
    size: { w: 23, h: 17 },
    back: back('sternwarte'),
    style: 0,
    shell: { kind: 'arcroom', variant: 0 },
    floor: Ground.Stone,
    furniture: [
      { kind: 'telescope', x: 10, y: 3, w: 3, h: 4 },
      { kind: 'runner', x: 10.5, y: 9, w: 2, h: 7, block: false },
      // Bücher an der Nordwand, dazwischen bleiben die Fenster frei
      { kind: 'bookcase', x: 1, y: 1, w: 3, h: 1, variant: 0 },
      { kind: 'bookcase', x: 6, y: 1, w: 2, h: 1, variant: 1 },
      { kind: 'bookcase', x: 15, y: 1, w: 2, h: 1, variant: 2 },
      // Treppe in den Keller (erster Teil der Prüfung), Wendeltreppe zur Kuppel
      { kind: 'cellar', x: 1, y: 4, w: 3, h: 4 },
      { kind: 'spiral', x: 19, y: 1, w: 3, h: 3 },
      // Drehspiegel und Kristalle für den Lichtweg
      { kind: 'mirror', x: 7, y: 6, variant: 1 },
      { kind: 'mirror', x: 15, y: 6, variant: 7 },
      { kind: 'mirror', x: 7, y: 11, variant: 3 },
      { kind: 'mirror', x: 15, y: 11, variant: 5 },
      // Planetenwerk und Schreibtische der Schüler
      { kind: 'orrery', x: 2, y: 11, w: 3, h: 3 },
      { kind: 'desk', x: 18, y: 6, w: 3, h: 1, variant: 0 },
      { kind: 'desk', x: 18, y: 9, w: 3, h: 1, variant: 2 },
      { kind: 'desk', x: 18, y: 13, w: 3, h: 1, variant: 1 },
    ],
  },
  trankstube: {
    name: 'Tildas Trankstube',
    shop: 'tilda',
    npcAt: { x: 4, y: 2 },
    others: [{ x: 10, y: 6, dir: 2, shop: 'gast' }],
    size: { w: 13, h: 10 },
    back: back('trankstube'),
    style: 1,
    shell: { kind: 'arcroom', variant: 1 },
    floor: Ground.Wood,
    furniture: [
      { kind: 'counter', x: 1, y: 3, w: 7, h: 1 },
      { kind: 'phials', x: 1, y: 3, w: 7, h: 1, block: false },
      { kind: 'shelf', x: 1, y: 1, w: 3, h: 1, variant: 0 },
      { kind: 'shelf', x: 5, y: 1, w: 3, h: 1, variant: 3 },
      { kind: 'still', x: 9, y: 1, w: 3, h: 2 },
      { kind: 'keg', x: 11, y: 4, w: 1, h: 1, variant: 0 },
      { kind: 'pubtable', x: 2, y: 5, w: 2, h: 2, variant: 0 },
      { kind: 'pubtable', x: 8, y: 6, w: 2, h: 2, variant: 1 },
      { kind: 'plant', x: 1, y: 8, variant: 0 },
      { kind: 'plant', x: 11, y: 8, variant: 1 },
    ],
  },
  stabmacherei: {
    name: 'Ferrins Stabmacherei',
    shop: 'ferrin',
    npcAt: { x: 6, y: 2 },
    size: { w: 13, h: 10 },
    back: back('stabmacherei'),
    style: 1,
    shell: { kind: 'arcroom', variant: 2 },
    floor: Ground.Wood,
    furniture: [
      { kind: 'staffrack', x: 1, y: 1, w: 4, h: 1, variant: 0 },
      { kind: 'staffrack', x: 8, y: 1, w: 4, h: 1, variant: 3 },
      { kind: 'counter', x: 4, y: 3, w: 6, h: 1 },
      { kind: 'crystalcase', x: 10, y: 5, w: 2, h: 1, variant: 0 },
      { kind: 'crystalcase', x: 10, y: 7, w: 2, h: 1, variant: 1 },
      { kind: 'carvebench', x: 1, y: 5, w: 3, h: 1 },
      { kind: 'staffwood', x: 1, y: 7, w: 1, h: 2 },
    ] satisfies Furniture[],
  },
};

export const generateSternfallRoom = (id: string): MapData => buildInterior(id, STERNFALL_ROOMS[id]);
