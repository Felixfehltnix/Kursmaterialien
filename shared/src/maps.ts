// Alle Karten der Welt nach Kennung. Server und Client erzeugen sie gleich aus dem Seed.

import { type MapData, generateForestClearing } from './map.js';
import { generatePerseia } from './perseia.js';

export const MAP_IDS = ['lichtung', 'perseia'] as const;
export type MapId = (typeof MAP_IDS)[number];

export function generateMap(id: string, seed = 1907): MapData {
  return id === 'perseia' ? generatePerseia(seed) : generateForestClearing(seed);
}
