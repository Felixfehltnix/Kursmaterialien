// Alle Karten der Welt nach Kennung. Server und Client erzeugen sie gleich aus dem Seed.

import { type MapData, generateForestClearing } from './map.js';
import { generateAdlerstieg } from './adlerstieg.js';
import { generateBrandungslauf } from './brandungslauf.js';
import { generateBrandungswacht } from './brandungswacht.js';
import { INTERIORS, generateInterior } from './interiors.js';
import { generateKaeferwald } from './kaeferwald.js';
import { generateKanal1, generateKanal2 } from './kanal.js';
import { generateKnorrhain } from './knorrhain.js';
import { generateModerbruch } from './moderbruch.js';
import { generateMoewenkap } from './moewenkap.js';
import { generatePerseia } from './perseia.js';
import { generatePilzwelt } from './pilzwelt.js';
import { generateWindkamm } from './windkamm.js';

/** Alle Karten: draußen und die Innenräume betretbarer Gebäude */
export const MAP_IDS: readonly string[] = ['lichtung', 'perseia', 'moderbruch', 'kaeferwald', 'pilzwelt', 'knorrhain', 'adlerstieg', 'windkamm', 'moewenkap', 'brandungswacht', 'brandungslauf', 'kanal1', 'kanal2', ...Object.keys(INTERIORS)];

export function generateMap(id: string, seed = 1907): MapData {
  if (INTERIORS[id]) return generateInterior(id);
  if (id === 'moderbruch') return generateModerbruch(seed);
  if (id === 'kaeferwald') return generateKaeferwald(seed);
  if (id === 'pilzwelt') return generatePilzwelt(seed);
  if (id === 'knorrhain') return generateKnorrhain(seed);
  if (id === 'adlerstieg') return generateAdlerstieg(seed);
  if (id === 'windkamm') return generateWindkamm(seed);
  if (id === 'moewenkap') return generateMoewenkap(seed);
  if (id === 'brandungswacht') return generateBrandungswacht(seed);
  if (id === 'brandungslauf') return generateBrandungslauf();
  if (id === 'kanal1') return generateKanal1(seed);
  if (id === 'kanal2') return generateKanal2(seed);
  return id === 'perseia' ? generatePerseia(seed) : generateForestClearing(seed);
}
