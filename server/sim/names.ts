import { Rng } from './rng.js';

const START = ['A', 'Be', 'Da', 'E', 'Fi', 'Ga', 'Ha', 'I', 'Jo', 'Ka', 'Li', 'Ma', 'No', 'O', 'Pe', 'Ru', 'Sa', 'Ti', 'U', 'Ve', 'Wi', 'Ya', 'Ze'];
const MIDDLE = ['', '', 'la', 'ri', 'no', 'li', 'mi', 'ra', 'de', 'ko', 'se', 'ta'];
const END = ['n', 'na', 'ra', 'lo', 'ke', 'ris', 'm', 'nja', 'lf', 'ta', 'ro', 'li', 'mo', 'sa', 'th', 'win'];

/** Erzeugt einen kurzen Vornamen aus Silben. */
export function generateName(rng: Rng): string {
  for (let i = 0; i < 4; i++) {
    const n = rng.pick(START) + rng.pick(MIDDLE) + rng.pick(END);
    if (n.length >= 3 && n.length <= 9) return n;
  }
  return rng.pick(START) + rng.pick(END);
}

const PLACE_START = ['Birken', 'Fels', 'Moos', 'Bach', 'Eichen', 'Linden', 'Stein', 'Sonnen', 'Nebel', 'Weiden', 'Erlen', 'Hasel', 'Kiefern', 'Wolken', 'Ufer', 'Schilf'];
const PLACE_END = ['hain', 'au', 'dorf', 'heim', 'bruck', 'feld', 'tal', 'grund', 'ried', 'stede', 'winkel', 'furt'];

export function generateSettlementName(rng: Rng): string {
  return rng.pick(PLACE_START) + rng.pick(PLACE_END);
}

/** Bereinigt einen vom LLM gelieferten Namen. Gibt null zurück, wenn er unbrauchbar ist. */
export function sanitizeName(raw: unknown, maxLen = 20, capitalize = true): string | null {
  if (typeof raw !== 'string') return null;
  const cleaned = raw
    .replace(/[^\p{L}\- ]/gu, '')
    .trim()
    .replace(/\s+/g, ' ');
  if (cleaned.length < 2 || cleaned.length > maxLen) return null;
  return capitalize ? cleaned.charAt(0).toUpperCase() + cleaned.slice(1) : cleaned;
}
