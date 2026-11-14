// Zentrale Stellschrauben der Simulation.

export const MAP_SIZE = 128;

/** Ticks pro Spieltag. Bei 1 s pro Tick dauert ein Tag 4 Minuten. */
export const DAY_TICKS = 240;
/** Tage pro Jahr. Ein Jahr dauert damit ca. 24 Minuten Echtzeit. */
export const YEAR_DAYS = 6;
export const YEAR_TICKS = DAY_TICKS * YEAR_DAYS;

export const ADULT_AGE = 16;
export const MIN_PARENT_AGE = 18;
export const MAX_PARENT_AGE = 45;
/** Ab diesem Alter steigt die Sterbewahrscheinlichkeit. */
export const OLD_AGE = 55;
export const MAX_AGE = 85;

export const MAX_POPULATION = 60;
export const INITIAL_SETTLERS = 8;
export const MEMORY_SIZE = 8;
export const CHRONICLE_KEEP = 200;

/** Maximaler Rohstoffwert pro Feld. */
export const MAX_RESOURCE = 6;

/** Maximal untersuchte Knoten pro A*-Suche (schützt die CPU). */
export const PATH_MAX_NODES = 4000;

export const SETTLEMENT_RADIUS = 8;
export const SETTLEMENT_MIN_BUILDINGS = 3;

export const PARTNER_THRESHOLD = 0.65;
