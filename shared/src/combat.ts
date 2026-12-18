// Kampfformeln (rein, testbar). Zufall wird von außen übergeben.

import type { Derived } from './stats.js';

export interface AttackResult {
  damage: number;
  crit: boolean;
  miss: boolean;
}

export interface Defender {
  def: number;
  flee: number;
}

/** Trefferchance in Prozent: hängt vom Unterschied zwischen Treffsicherheit und Ausweichen ab. */
export function hitChance(hit: number, flee: number): number {
  return Math.max(5, Math.min(95, 80 + hit - flee));
}

/**
 * Ein körperlicher Angriff. `rand` liefert Zufallszahlen in [0, 1).
 * Kritische Treffer treffen immer, ignorieren die Verteidigung und richten 40 % mehr Schaden an.
 */
export function physicalAttack(a: Derived, d: Defender, rand: () => number, multiplier = 1): AttackResult {
  const crit = rand() * 100 < a.crit;
  if (!crit && rand() * 100 >= hitChance(a.hit, d.flee)) return { damage: 0, crit: false, miss: true };
  const variance = 0.9 + rand() * 0.2;
  let damage = a.atk * variance * multiplier;
  if (crit) damage *= 1.4;
  else damage -= d.def;
  return { damage: Math.max(1, Math.round(damage)), crit, miss: false };
}
