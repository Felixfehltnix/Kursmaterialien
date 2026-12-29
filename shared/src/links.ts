// Ankunftspunkte zwischen den Karten (Zelle und Blickrichtung). Liegen hier gesammelt, damit sich
// die Karten gegenseitig finden, ohne sich gegenseitig zu importieren.

export interface Arrival {
  x: number;
  y: number;
  /** Blickrichtung (0 = Süden, 2 = Westen, 4 = Norden, 6 = Osten) */
  dir: number;
}

/** Perseia, im Osttor (vom Knorrhain kommend) */
export const PERSEIA_EAST_ARRIVAL: Arrival = { x: 62, y: 27, dir: 2 };
/** Knorrhain: am Westrand (von Perseia) und am Ostrand (vom Adlerstieg) */
export const KNORRHAIN_WEST: Arrival = { x: 1, y: 27, dir: 6 };
export const KNORRHAIN_EAST: Arrival = { x: 70, y: 34, dir: 2 };
/** Adlerstieg: am Westrand (vom Knorrhain) und unten am Lastenaufzug (vom Windkamm) */
export const ADLERSTIEG_WEST: Arrival = { x: 1, y: 34, dir: 6 };
export const ADLERSTIEG_LIFT: Arrival = { x: 57, y: 38, dir: 2 };
/** Windkamm: oben am Lastenaufzug (vom Adlerstieg) und am Ostrand (vom Möwenkap) */
export const WINDKAMM_LIFT: Arrival = { x: 6, y: 40, dir: 6 };
export const WINDKAMM_EAST: Arrival = { x: 70, y: 30, dir: 2 };
/** Möwenkap: am Westrand (vom Windkamm) und an der Bergstation der Seilbahn (aus Brandungswacht) */
export const MOEWENKAP_WEST: Arrival = { x: 1, y: 30, dir: 6 };
export const MOEWENKAP_CABLE: Arrival = { x: 44, y: 60, dir: 4 };
/** Brandungswacht: an der Talstation der Seilbahn (vom Möwenkap) */
export const BRANDUNGSWACHT_CABLE: Arrival = { x: 40, y: 6, dir: 0 };
/** Gildenhalle: gleich hinter der Tür */
export const GILDENHALLE_ARRIVAL: Arrival = { x: 9, y: 12, dir: 4 };
/** Brandungswacht: am Prüfungssteg (vom Brandungslauf zurück) */
export const TRIAL_RETURN: Arrival = { x: 40, y: 50, dir: 4 };
/** Brandungslauf: am Start auf dem ersten Steg */
export const BRANDUNGSLAUF_START: Arrival = { x: 3, y: 20, dir: 6 };

/** Moderbruch: am Nordrand (vom Käferwald) und am Westrand (von der Pilzwelt) */
export const MODERBRUCH_NORTH: Arrival = { x: 26, y: 1, dir: 0 };
export const MODERBRUCH_WEST: Arrival = { x: 1, y: 20, dir: 6 };
/** Käferwald: am Südrand; Pilzwelt: am Ostrand (beide vom Moderbruch) */
export const KAEFERWALD_SOUTH: Arrival = { x: 36, y: 70, dir: 4 };
export const PILZWELT_EAST: Arrival = { x: 70, y: 34, dir: 2 };

/** Käferwald: am Westrand (vom Irrlichtmoor); Irrlichtmoor: am Ostrand (vom Käferwald) */
export const KAEFERWALD_WEST: Arrival = { x: 1, y: 34, dir: 6 };
export const IRRLICHTMOOR_EAST: Arrival = { x: 70, y: 36, dir: 2 };

/** Irrlichtmoor: am Westrand (von der Klapperschlucht); Klapperschlucht: am Ostrand (vom Moor) */
export const IRRLICHTMOOR_WEST: Arrival = { x: 1, y: 38, dir: 6 };
export const KLAPPERSCHLUCHT_EAST: Arrival = { x: 70, y: 36, dir: 2 };

/** Kanäle, Ebene 1: unten an der Leiter (aus dem Kanaleingang im Moderbruch) */
export const KANAL1_ARRIVAL: Arrival = { x: 5, y: 4, dir: 0 };

/** Lichtung: am Südrand (vom Glutsaum) */
export const LICHTUNG_SOUTH: Arrival = { x: 38, y: 70, dir: 4 };
/** Glutsaum: am Nordrand (von der Lichtung) und am Südrand (vom Dünenmeer) */
export const GLUTSAUM_NORTH: Arrival = { x: 38, y: 1, dir: 0 };
export const GLUTSAUM_SOUTH: Arrival = { x: 33, y: 70, dir: 4 };
/** Dünenmeer: am Nordrand (vom Glutsaum) und vor dem großen Ameisenhügel (aus der Ameisenhölle) */
export const DUENENMEER_NORTH: Arrival = { x: 33, y: 1, dir: 0 };
export const DUENENMEER_HILL: Arrival = { x: 35, y: 58, dir: 0 };
/** Ameisenhölle: Ankunft von oben und (Ebene 1 und 2) am Loch zur nächsten Ebene */
export const HOELLE1_TOP: Arrival = { x: 9, y: 9, dir: 0 };
export const HOELLE1_HOLE: Arrival = { x: 48, y: 44, dir: 2 };
export const HOELLE2_TOP: Arrival = { x: 9, y: 47, dir: 4 };
export const HOELLE2_HOLE: Arrival = { x: 52, y: 10, dir: 2 };
export const HOELLE3_TOP: Arrival = { x: 28, y: 52, dir: 4 };

/** Almas Weg: neben der Luke in der Laternenkirche (zurück) und am Anfang jedes Teils */
export const WEG_RETURN: Arrival = { x: 3, y: 6, dir: 4 };
export const GEWOELBE_START: Arrival = { x: 4, y: 8, dir: 6 };
export const KRANKENLAGER_START: Arrival = { x: 12, y: 14, dir: 4 };
export const NEBELNACHT_START: Arrival = { x: 13, y: 17, dir: 4 };
