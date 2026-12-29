// Weltkarte: wo jede Karte im Raster der Welt liegt (Norden ist oben, y wächst nach Süden) und zu
// welcher Karte ein Innenraum gehört. Dungeons stehen nicht im Raster: Sie hängen an der Karte mit
// ihrem Eingang und haben einen eigenen Plan. Wege zwischen den Karten ergeben sich aus ihren Übergängen.

import { INTERIORS } from './interiors.js';
import type { MapData } from './map.js';
import { MONSTER_DEFS } from './monsters.js';

/** Gelände eines Felds, bestimmt seine Farbe auf der Weltkarte */
export type Terrain = 'wald' | 'wiese' | 'stadt' | 'kueste' | 'berg' | 'pilz' | 'wueste' | 'moor' | 'schlucht';

export interface AtlasPlace {
  id: string;
  kind: Terrain;
  x: number;
  y: number;
  /** Kurze Beschreibung für das Weltkarten-Fenster */
  text: string;
}

export const ATLAS: readonly AtlasPlace[] = [
  { id: 'kaeferwald', kind: 'wald', x: -1, y: -2, text: 'Uralter Wald voller Käferbauten. In den Sandgruben im Norden haust der Kugelkönig, im Osten rollt der Alte Wälzer seinen Ballen.' },
  { id: 'irrlichtmoor', kind: 'moor', x: -2, y: -2, text: 'Schwarzes Wasser, Stege und Nebel. Blaue Lichter zeigen den sicheren Weg, grüne locken ins Verderben. Morsche Bohlen kürzen ab, aber wer darauf stehen bleibt, geht baden. Im Schlammloch haust der Alte Schlammschlucker.' },
  { id: 'klapperschlucht', kind: 'schlucht', x: -3, y: -2, text: 'Drei Felstafeln, dazwischen der Abgrund. Klappern auf den Hängebrücken die Knochenspiele, kommt gleich eine Böe: stehen bleiben! Im Norden fährt ein Seilkorb, unten in der Klamm hausen Klapperbeine, und auf dem Horst wartet die Schluchtharpyie.' },
  { id: 'pilzwelt', kind: 'pilz', x: -2, y: -1, text: 'Riesenpilze statt Bäumen, dazwischen leuchtet es blau. Tief im Westen thront der Myzelkönig.' },
  { id: 'moderbruch', kind: 'wald', x: -1, y: -1, text: 'Feuchter Wald mit Totholz und Pilzkreisen. Hier geht es hinunter in die Abwasserkanäle. Am Moderweiher treibt sich der Urglibber herum.' },
  { id: 'perseia', kind: 'stadt', x: 0, y: -1, text: 'Die Hauptstadt mit Waffenladen, Kräuterstube und der Laternenkirche, dem Haus der Heiler. Drei Tore führen hinaus.' },
  { id: 'knorrhain', kind: 'wald', x: 1, y: -1, text: 'Alter Eichenwald der Holzwesen. An der Uralten Knorreiche wartet der Altknorr.' },
  { id: 'adlerstieg', kind: 'berg', x: 2, y: -1, text: 'Der Weg hinauf ins Gebirge, die ersten Adler kreisen. Die Borstenmutter zieht hier umher. Ein Lastenaufzug führt zum Windkamm.' },
  { id: 'windkamm', kind: 'berg', x: 3, y: -1, text: 'Windiger Grat hoch über dem Land, Jagdrevier der Adler.' },
  { id: 'moewenkap', kind: 'kueste', x: 4, y: -1, text: 'Klippen über dem Meer, Horst des Sturmkönigs. Die Seilbahn fährt hinunter nach Brandungswacht.' },
  { id: 'lichtung', kind: 'wiese', x: 0, y: 0, text: 'Hier beginnt jede Reise: Wiesen, Glibber und Marlas Obststand.' },
  { id: 'glutsaum', kind: 'wueste', x: 0, y: 1, text: 'Der Wald verdorrt, das Gras wird gelb, dann beginnt der Sand. Dünenschakale streifen umher, die ersten Ameisen schleppen Körner. Nichts für Anfänger.' },
  { id: 'duenenmeer', kind: 'wueste', x: 0, y: 2, text: 'Endlose Dünen, eine Oase und das Gerippe eines Riesen. In den Wolfsfelsen herrscht Fahlmähne, im Süden ragt der Hügel der Ameisenhölle auf.' },
  { id: 'brandungswacht', kind: 'stadt', x: 4, y: 0, text: 'Hafenstadt auf dem Meer und Sitz der Schwertkämpfergilde.' },
];

export interface Dungeon {
  id: string;
  name: string;
  /** Karte im Raster, auf der der Eingang liegt */
  entrance: string;
  /** Wo man hineinkommt */
  way: string;
  /** Ebenen von oben nach unten */
  floors: readonly { id: string; label: string; text: string }[];
}

export const DUNGEONS: readonly Dungeon[] = [
  {
    id: 'kanaele', name: 'Abwasserkanäle', entrance: 'moderbruch', way: 'Eingang: offenes Gitter am Kanalauslass im Moderbruch.',
    floors: [
      { id: 'kanal1', label: 'Ebene 1', text: 'Obere Ebene der Kanäle: Ratten, Fledermäuse und Kanalkäfer. Eine Treppe führt tiefer.' },
      { id: 'kanal2', label: 'Ebene 2', text: 'Untere Ebene der Kanäle: Hier hausen der Rattenkönig und die Alte Nachtschwinge.' },
    ],
  },
  {
    id: 'ameisenhoelle', name: 'Ameisenhölle', entrance: 'duenenmeer', way: 'Eingang: das Loch im großen Ameisenhügel im Süden des Dünenmeers.',
    floors: [
      { id: 'hoelle1', label: 'Ebene 1', text: 'Obere Gänge mit Kornkammer und Honigteich. Arbeiterinnen, Feuer- und Säureameisen.' },
      { id: 'hoelle2', label: 'Ebene 2', text: 'Brutkammern voller Eier und Larven. Pflegerinnen heilen, Soldatinnen wachen.' },
      { id: 'hoelle3', label: 'Ebene 3', text: 'Thronkammer der Ameisenkönigin, umschwärmt von ihrer Garde.' },
    ],
  },
  {
    id: 'pruefung', name: 'Brandungslauf', entrance: 'brandungswacht', way: 'Eingang: Prüfungssteg in Brandungswacht.',
    floors: [{ id: 'brandungslauf', label: 'Prüfung', text: 'Prüfung der Schwertkämpfer: Stege und Felsen in der Brandung.' }],
  },
  {
    id: 'almasweg', name: 'Almas Weg', entrance: 'perseia', way: 'Eingang: die Luke in der Laternenkirche in Perseia.',
    floors: [
      { id: 'gewoelbe', label: 'Die Flamme', text: 'Prüfung der Heiler, erster Teil: ein Licht durch zugige Gänge tragen.' },
      { id: 'krankenlager', label: 'Krankenlager', text: 'Zweiter Teil: Wer ruft am dringendsten, und was fehlt ihm?' },
      { id: 'nebelnacht', label: 'Nebelnacht', text: 'Letzter Teil: drei Laternen bis zum Morgen am Leben halten.' },
    ],
  },
];

/** Dungeon, zu dem diese Karte als Ebene gehört */
export function dungeonOf(mapId: string): Dungeon | undefined {
  return DUNGEONS.find((d) => d.floors.some((f) => f.id === mapId));
}

/** Karte im Raster der Welt; ein Innenraum gehört zu seiner Stadt, ein Dungeon zur Karte mit dem Eingang. */
export function atlasPlace(mapId: string): AtlasPlace | undefined {
  const own = ATLAS.find((p) => p.id === mapId);
  if (own) return own;
  const dungeon = dungeonOf(mapId);
  if (dungeon) return ATLAS.find((p) => p.id === dungeon.entrance);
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
