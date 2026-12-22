// Alle Karten der Welt nach Kennung. Server und Client erzeugen sie gleich aus dem Seed.

import { type MapData, generateForestClearing } from './map.js';
import { INTERIORS, generateInterior } from './interiors.js';
import { generateModerbruch } from './moderbruch.js';
import { generatePerseia } from './perseia.js';

/** Alle Karten: draußen und die Innenräume betretbarer Gebäude */
export const MAP_IDS: readonly string[] = ['lichtung', 'perseia', 'moderbruch', ...Object.keys(INTERIORS)];

export function generateMap(id: string, seed = 1907): MapData {
  if (INTERIORS[id]) return generateInterior(id);
  if (id === 'moderbruch') return generateModerbruch(seed);
  return id === 'perseia' ? generatePerseia(seed) : generateForestClearing(seed);
}
