// Weltkarte: wo jede Karte im Raster der Welt liegt (Norden ist oben, y wächst nach Süden) und zu
// welcher Karte ein Innenraum gehört. Wege zwischen den Karten ergeben sich aus ihren Übergängen.

import { INTERIORS } from './interiors.js';
import type { MapData } from './map.js';
import { MONSTER_DEFS } from './monsters.js';

export interface AtlasPlace {
  id: string;
  x: number;
  y: number;
  /** Kurze Beschreibung für das Weltkarten-Fenster */
  text: string;
}

export const ATLAS: readonly AtlasPlace[] = [
  { id: 'kaeferwald', x: -1, y: -2, text: 'Uralter Wald voller Käferbauten. In den Sandgruben im Norden haust der Kugelkönig, im Osten rollt der Alte Wälzer seinen Ballen.' },
  { id: 'pilzwelt', x: -2, y: -1, text: 'Riesenpilze statt Bäumen, dazwischen leuchtet es blau. Tief im Westen thront der Myzelkönig.' },
  { id: 'moderbruch', x: -1, y: -1, text: 'Feuchter Wald mit Totholz und Pilzkreisen. Hier geht es hinunter in die Abwasserkanäle. Am Moderweiher treibt sich der Urglibber herum.' },
  { id: 'perseia', x: 0, y: -1, text: 'Die Hauptstadt mit Waffenladen und Kräuterstube. Drei Tore führen hinaus.' },
  { id: 'knorrhain', x: 1, y: -1, text: 'Alter Eichenwald der Holzwesen. An der Uralten Knorreiche wartet der Altknorr.' },
  { id: 'adlerstieg', x: 2, y: -1, text: 'Der Weg hinauf ins Gebirge, die ersten Adler kreisen. Die Borstenmutter zieht hier umher. Ein Lastenaufzug führt zum Windkamm.' },
  { id: 'windkamm', x: 3, y: -1, text: 'Windiger Grat hoch über dem Land, Jagdrevier der Adler.' },
  { id: 'moewenkap', x: 4, y: -1, text: 'Klippen über dem Meer, Horst des Sturmkönigs. Die Seilbahn fährt hinunter nach Brandungswacht.' },
  { id: 'lichtung', x: 0, y: 0, text: 'Hier beginnt jede Reise: Wiesen, Glibber und Marlas Obststand.' },
  { id: 'brandungswacht', x: 4, y: 0, text: 'Hafenstadt auf dem Meer und Sitz der Schwertkämpfergilde.' },
  { id: 'kanal1', x: -1, y: 0, text: 'Obere Ebene der Kanäle: Ratten, Fledermäuse und Kanalkäfer.' },
  { id: 'kanal2', x: -1, y: 1, text: 'Untere Ebene der Kanäle: Rattenkönig und Alte Nachtschwinge.' },
  { id: 'brandungslauf', x: 4, y: 1, text: 'Prüfung der Schwertkämpfer: Stege und Felsen in der Brandung.' },
];

/** Karte im Raster der Welt; ein Innenraum gehört zu der Stadt, in der er steht. */
export function atlasPlace(mapId: string): AtlasPlace | undefined {
  const own = ATLAS.find((p) => p.id === mapId);
  if (own) return own;
  if (!INTERIORS[mapId]) return undefined;
  return ATLAS.find((p) => p.id === (mapId === 'gildenhalle' ? 'brandungswacht' : 'perseia'));
}

/** Ist diese Art ein Boss (Zwischengegner)? */
export function isBoss(id: string): boolean {
  const d = MONSTER_DEFS[id];
  return !!d && (!!d.boss || !!d.phase || !!d.respawnAs);
}

/** Level-Spanne der gewöhnlichen Gegner einer Karte (ohne Bosse), sonst null */
export function levelRange(map: MapData): [number, number] | null {
  const lv = (map.spawns ?? []).filter((s) => !isBoss(s.id)).map((s) => MONSTER_DEFS[s.id].level);
  return lv.length ? [Math.min(...lv), Math.max(...lv)] : null;
}
