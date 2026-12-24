// Beute: Jeder Gegner hat seine eigene, kleine Droptabelle. So muss man gezielt den richtigen
// Gegner suchen, um an einen bestimmten Gegenstand zu kommen.
// Chancen in Zehntausendsteln (10 000 = sicher, 100 = 1 %, 1 = 0,01 %), jeder Eintrag wird
// einzeln ausgewürfelt – ein Gegner kann also nichts, einen oder mehrere Gegenstände fallen lassen.

import { ITEMS } from './items.js';

export interface DropEntry {
  itemId: string;
  /** Chance in Zehntausendsteln */
  chance: number;
  /** Menge, falls mehr als eins (z. B. bei Material) */
  min?: number;
  max?: number;
  /** Ausrüstung: kommt mit so vielen Sockeln statt der üblichen */
  sockets?: number;
}

export const DROP_TABLES: Record<string, DropEntry[]> = {
  // Übungspuppe – vorläufig, bis es echte Gegner gibt. Der Holzschild wandert später zum
  // Strohwicht (siehe docs/gegner.md); bis dahin muss man ihn den Puppen abringen.
  uebungspuppe: [
    { itemId: 'apfel', chance: 4000 },
    { itemId: 'holzschild', chance: 500 },
  ],
};

/** Würfelt eine Droptabelle aus. `rand` liefert Zahlen in [0, 1). */
export function rollDrops(table: readonly DropEntry[], rand: () => number): { itemId: string; count: number; sockets?: number }[] {
  const out: { itemId: string; count: number; sockets?: number }[] = [];
  for (const d of table) {
    if (!ITEMS[d.itemId]) continue;
    if (rand() * 10_000 < d.chance) {
      const min = d.min ?? 1, max = d.max ?? min;
      out.push({ itemId: d.itemId, count: min + Math.floor(rand() * (max - min + 1)), ...(d.sockets !== undefined ? { sockets: d.sockets } : {}) });
    }
  }
  return out;
}

/** Chance als lesbarer Prozentwert, z. B. 500 → „5 %“, 25 → „0,25 %“. */
export function formatChance(chance: number): string {
  return `${(chance / 100).toLocaleString('de-DE', { maximumFractionDigits: 2 })} %`;
}
