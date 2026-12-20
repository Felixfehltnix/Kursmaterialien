// Kampfformeln (rein, testbar). Zufall wird von außen übergeben.

export interface AttackResult {
  damage: number;
  crit: boolean;
  miss: boolean;
}

/** Was ein Angreifer mitbringt (Figuren: aus derive, Gegner: aus ihrer ATK-Spanne). */
export interface Attacker {
  statusAtk: number;
  weaponAtk: number;
  minWeaponAtk: number;
  hit: number;
  crit: number;
}

export interface Defender {
  /** Rüstungs-DEF in Prozent */
  def: number;
  flee: number;
  /** VIT des Verteidigers: gibt eine kleine, gewürfelte Abzugs-Verteidigung */
  vit?: number;
  /** Glücklich ausweichen in Prozent (LUK) */
  lucky?: number;
}

/** Trefferchance in Prozent wie im Vorbild: 80 + HIT − FLEE, mindestens 5, höchstens 95. */
export function hitChance(hit: number, flee: number): number {
  return Math.max(5, Math.min(95, 80 + hit - flee));
}

/** Verteidigung aus VIT, gewürfelt: VIT/2 plus etwas zwischen VIT·0,3 und VIT²/150. */
export function vitDefense(vit: number, rand: () => number): number {
  const lo = Math.floor(vit * 0.3), hi = Math.max(lo, Math.floor((vit * vit) / 150) - 1);
  return Math.floor(vit * 0.5) + lo + Math.floor(rand() * (hi - lo + 1));
}

/**
 * Ein körperlicher Angriff nach klassischem Muster. `rand` liefert Zufallszahlen in [0, 1).
 * Kritische Treffer treffen immer, würfeln die Waffe voll aus und ignorieren jede Verteidigung.
 * Sonst: Waffenwurf zwischen DEX-Untergrenze und Waffen-ATK, Rüstung zieht Prozent ab, VIT einen Rest.
 */
export function physicalAttack(a: Attacker, d: Defender, rand: () => number, multiplier = 1): AttackResult {
  if (d.lucky && rand() * 100 < d.lucky) return { damage: 0, crit: false, miss: true };
  const crit = rand() * 100 < a.crit;
  if (!crit && rand() * 100 >= hitChance(a.hit, d.flee)) return { damage: 0, crit: false, miss: true };
  const lo = Math.min(a.minWeaponAtk, a.weaponAtk);
  const weapon = crit ? a.weaponAtk : lo + Math.floor(rand() * (a.weaponAtk - lo + 1));
  let damage = (a.statusAtk + weapon) * multiplier;
  if (!crit) {
    damage = (damage * (100 - Math.min(100, d.def))) / 100;
    if (d.vit) damage -= vitDefense(d.vit, rand);
  }
  return { damage: Math.max(1, Math.round(damage)), crit, miss: false };
}
