// Alle Karten der Welt nach Kennung. Server und Client erzeugen sie gleich aus dem Seed.

import { type MapData, generateForestClearing } from './map.js';
import { generateAdlerstieg } from './adlerstieg.js';
import { generateHoelle1, generateHoelle2, generateHoelle3 } from './ameisenhoelle.js';
import { WEG_MAPS, generateGewoelbe, generateKrankenlager, generateNebelnacht } from './almasweg.js';
import { generateBrandungslauf } from './brandungslauf.js';
import { generateBrandungswacht } from './brandungswacht.js';
import { generateDuenenmeer } from './duenenmeer.js';
import { generateGlutsaum } from './glutsaum.js';
import { INTERIORS, generateInterior } from './interiors.js';
import { generateIrrlichtmoor } from './irrlichtmoor.js';
import { generateKaeferwald } from './kaeferwald.js';
import { generateKanal1, generateKanal2 } from './kanal.js';
import { generateKlapperschlucht } from './klapperschlucht.js';
import { generateKnorrhain } from './knorrhain.js';
import { generateModerbruch } from './moderbruch.js';
import { generateMoewenkap } from './moewenkap.js';
import { generatePerseia } from './perseia.js';
import { generatePilzwelt } from './pilzwelt.js';
import { generateWindkamm } from './windkamm.js';

/** Alle Karten: draußen und die Innenräume betretbarer Gebäude */
export const MAP_IDS: readonly string[] = ['lichtung', 'perseia', 'moderbruch', 'kaeferwald', 'irrlichtmoor', 'klapperschlucht', 'pilzwelt', 'knorrhain', 'adlerstieg', 'windkamm', 'moewenkap', 'brandungswacht', 'brandungslauf', 'kanal1', 'kanal2', 'glutsaum', 'duenenmeer', 'hoelle1', 'hoelle2', 'hoelle3', ...WEG_MAPS, ...Object.keys(INTERIORS)];

export function generateMap(id: string, seed = 1907): MapData {
  if (INTERIORS[id]) return generateInterior(id);
  if (id === 'moderbruch') return generateModerbruch(seed);
  if (id === 'kaeferwald') return generateKaeferwald(seed);
  if (id === 'irrlichtmoor') return generateIrrlichtmoor();
  if (id === 'klapperschlucht') return generateKlapperschlucht();
  if (id === 'pilzwelt') return generatePilzwelt(seed);
  if (id === 'knorrhain') return generateKnorrhain(seed);
  if (id === 'adlerstieg') return generateAdlerstieg(seed);
  if (id === 'windkamm') return generateWindkamm(seed);
  if (id === 'moewenkap') return generateMoewenkap(seed);
  if (id === 'brandungswacht') return generateBrandungswacht(seed);
  if (id === 'brandungslauf') return generateBrandungslauf();
  if (id === 'kanal1') return generateKanal1(seed);
  if (id === 'kanal2') return generateKanal2(seed);
  if (id === 'glutsaum') return generateGlutsaum(seed);
  if (id === 'duenenmeer') return generateDuenenmeer(seed);
  if (id === 'hoelle1') return generateHoelle1(seed);
  if (id === 'hoelle2') return generateHoelle2(seed);
  if (id === 'hoelle3') return generateHoelle3(seed);
  if (id === 'gewoelbe') return generateGewoelbe();
  if (id === 'krankenlager') return generateKrankenlager();
  if (id === 'nebelnacht') return generateNebelnacht();
  return id === 'perseia' ? generatePerseia(seed) : generateForestClearing(seed);
}
