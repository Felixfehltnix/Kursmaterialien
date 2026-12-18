// Werte und abgeleitete Kampfwerte. Eigene Formeln, angelehnt an das klassische Gefühl:
// sechs frei verteilbare Werte, jeder Punkt wird teurer, je höher der Wert ist.

export type StatKey = 'str' | 'agi' | 'vit' | 'int' | 'dex' | 'luk';
export const STAT_KEYS: readonly StatKey[] = ['str', 'agi', 'vit', 'int', 'dex', 'luk'];
export type Stats = Record<StatKey, number>;

export const STAT_MAX = 99;

export const STAT_LABELS: Record<StatKey, { short: string; name: string; hint: string }> = {
  str: { short: 'STR', name: 'Stärke', hint: 'Schaden im Nahkampf, Tragkraft' },
  agi: { short: 'AGI', name: 'Gewandtheit', hint: 'Angriffstempo, Ausweichen' },
  vit: { short: 'VIT', name: 'Ausdauer', hint: 'Lebenspunkte, Verteidigung, Regeneration' },
  int: { short: 'INT', name: 'Intelligenz', hint: 'Zauberkraft, Spirit, Magieabwehr' },
  dex: { short: 'DEX', name: 'Geschick', hint: 'Treffsicherheit, stabiler Schaden, Fernkampf' },
  luk: { short: 'LUK', name: 'Glück', hint: 'Kritische Treffer, ein bisschen von allem' },
};

/** Kosten, um einen Wert von `value` auf `value + 1` zu erhöhen. */
export function statCost(value: number): number {
  return 2 + Math.floor((value - 1) / 10);
}

export interface Derived {
  maxHp: number;
  maxSp: number;
  /** Angriff aus Werten plus Waffe */
  atk: number;
  def: number;
  hit: number;
  flee: number;
  /** Chance auf kritische Treffer in Prozent */
  crit: number;
  /** Zeit zwischen zwei Angriffen in ms */
  attackDelay: number;
  /** HP- und SP-Regeneration alle 4 s */
  hpRegen: number;
  spRegen: number;
}

export interface Combatant {
  baseLevel: number;
  stats: Stats;
  weaponAtk: number;
  armorDef: number;
}

export function derive(c: Combatant): Derived {
  const { str, agi, vit, int, dex, luk } = c.stats;
  const lvl = c.baseLevel;
  const maxHp = Math.floor((40 + lvl * 9) * (1 + vit / 100));
  const maxSp = Math.floor((10 + lvl * 2) * (1 + int / 100));
  return {
    maxHp,
    maxSp,
    atk: c.weaponAtk + str + Math.floor((str * str) / 100) + Math.floor(dex / 5) + Math.floor(luk / 4),
    def: c.armorDef + Math.floor(vit / 2),
    hit: lvl + dex + Math.floor(luk / 3),
    flee: lvl + agi + Math.floor(luk / 5),
    crit: Math.round((1 + luk * 0.3) * 10) / 10,
    attackDelay: Math.max(350, Math.round(1500 - agi * 9 - dex * 2)),
    hpRegen: Math.max(1, Math.floor(maxHp / 200 + vit / 5)),
    spRegen: Math.max(1, Math.floor(maxSp / 100 + int / 6)),
  };
}
