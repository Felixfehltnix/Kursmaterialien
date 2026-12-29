// Werte und abgeleitete Kampfwerte. Eigene Formeln, angelehnt an das klassische Gefühl:
// sechs frei verteilbare Werte, jeder Punkt wird teurer, je höher der Wert ist.

import type { WeaponKind } from './look.js';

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

/**
 * Grundtempo je Waffenart in ASPD-Einheiten (Pause = Einheiten × 20 ms, wie im klassischen Vorbild).
 * Leichte Waffen sind flink, schwere Zweihänder träge. AGI und DEX verkürzen die Pause anteilig.
 */
export const WEAPON_DELAY: Record<WeaponKind, number> = {
  none: 50, dagger: 55, sword: 65, club: 65, staff: 65, knorrstab: 65, zahndolch: 55, fahlzahn: 63, zepter: 65, schilfstab: 65, zackenklinge: 65, sturmklinge: 85, windstab: 62, mace: 70, bow: 75, axe: 80, greatsword: 85, bigclub: 95,
};

export interface Derived {
  maxHp: number;
  maxSp: number;
  /** Angriff gesamt (Anzeige) = Status-ATK + Waffen-ATK */
  atk: number;
  /** Angriff aus den Werten: STR + (STR/10)² + DEX/5 + LUK/5 */
  statusAtk: number;
  /** Waffenschaden: gewürfelt zwischen minWeaponAtk und weaponAtk */
  weaponAtk: number;
  /** DEX hebt den unteren Wurf der Waffe an (ab DEX ≥ Waffen-ATK immer voller Schaden) */
  minWeaponAtk: number;
  /** Rüstungs-DEF in Prozent: so viel Schaden wird abgezogen */
  def: number;
  /** Verteidigung aus VIT (Anzeigewert; im Kampf wird gewürfelt) */
  softDef: number;
  hit: number;
  flee: number;
  /** Glücklich ausgewichen: Chance in Prozent, wirkt auch gegen sichere Treffer */
  lucky: number;
  /** Chance auf kritische Treffer in Prozent */
  crit: number;
  /** Angriffstempo im klassischen Maß (höher = schneller); keine feste Obergrenze */
  aspd: number;
  /** Zeit zwischen zwei Angriffen in ms */
  attackDelay: number;
  /** HP- und SP-Regeneration alle 4 s */
  hpRegen: number;
  spRegen: number;
  /** Zauberkraft: Zauber würfeln dazwischen */
  matkMin: number;
  matk: number;
}

export interface Combatant {
  baseLevel: number;
  stats: Stats;
  weaponAtk: number;
  armorDef: number;
  /** Waffenart in der rechten Hand (bestimmt das Grundtempo) */
  weapon?: WeaponKind;
  /** Tempo-Boni (z. B. später aus Kernen oder Tränken), als Anteil: 0,1 = 10 % kürzere Pause */
  speedBonus?: number;
  /** Werte-Boni aus der Ausrüstung (zählen für alles, aber nicht für die Kosten beim Erhöhen) */
  bonus?: Partial<Stats>;
  /** Feste Max-HP aus der Ausrüstung, nach VIT dazugerechnet */
  maxHpBonus?: number;
  maxSpBonus?: number;
  /** Fester Angriff aus Waffenkunde (Schwertkunde u. ä.) */
  masteryAtk?: number;
  /** Klasse: Faktor auf die HP und SP, die Level und Werte geben (Standard 1) */
  hpFactor?: number;
  spFactor?: number;
  /** Anteile auf Angriff und HP-Erholung (Job-Meilensteine), 0,03 = 3 % */
  atkPct?: number;
  regenPct?: number;
  /** Anteil auf die SP-Erholung */
  spRegenPct?: number;
  /** Feste Zuschläge aus Kernen */
  atkBonus?: number;
  hitBonus?: number;
  fleeBonus?: number;
  critBonus?: number;
}

/** Werte nach dem klassischen Vorbild. Die einzige feste Grenze ist 99 je Wert. */
export function derive(c: Combatant): Derived {
  const b = c.bonus ?? {};
  const str = c.stats.str + (b.str ?? 0), agi = c.stats.agi + (b.agi ?? 0), vit = c.stats.vit + (b.vit ?? 0);
  const int = c.stats.int + (b.int ?? 0), dex = c.stats.dex + (b.dex ?? 0), luk = c.stats.luk + (b.luk ?? 0);
  const lvl = c.baseLevel;
  const maxHp = Math.floor((40 + lvl * 9) * (1 + vit / 100) * (c.hpFactor ?? 1)) + (c.maxHpBonus ?? 0);
  const maxSp = Math.floor((10 + lvl * 2) * (1 + int / 100) * (c.spFactor ?? 1)) + (c.maxSpBonus ?? 0);
  const flatAtk = str + Math.floor(str / 10) ** 2 + Math.floor(dex / 5) + Math.floor(luk / 5) + (c.masteryAtk ?? 0) + (c.atkBonus ?? 0);
  // der Prozent-Bonus zählt auch für die Waffe, steckt aber im festen Teil
  const statusAtk = flatAtk + Math.ceil((flatAtk + c.weaponAtk) * (c.atkPct ?? 0));
  // Pause zwischen Schlägen: Grundtempo der Waffe, AGI kürzt stark, DEX ein wenig
  const base = WEAPON_DELAY[c.weapon ?? 'none'];
  const units = base * (1 - agi / 250 - dex / 1000) * (1 - (c.speedBonus ?? 0));
  const attackDelay = Math.max(1, Math.round(units * 20));
  return {
    maxHp,
    maxSp,
    atk: statusAtk + c.weaponAtk,
    statusAtk,
    weaponAtk: c.weaponAtk,
    minWeaponAtk: Math.min(c.weaponAtk, dex),
    def: c.armorDef,
    softDef: Math.floor(vit / 2),
    hit: lvl + dex + (c.hitBonus ?? 0),
    flee: lvl + agi + (c.fleeBonus ?? 0),
    lucky: 1 + Math.floor(luk / 10),
    crit: Math.round((1 + luk * 0.3 + (c.critBonus ?? 0)) * 10) / 10,
    aspd: Math.round((200 - units) * 10) / 10,
    attackDelay,
    hpRegen: Math.max(1, Math.floor((maxHp / 200 + vit / 5) * (1 + (c.regenPct ?? 0)))),
    spRegen: Math.max(1, Math.floor((maxSp / 100 + int / 6) * (1 + (c.spRegenPct ?? 0)))),
    // Zauberkraft nach dem Vorbild: INT, je 7 bzw. 5 INT ein wachsender Zuschlag
    matkMin: int + Math.floor(int / 7) ** 2,
    matk: int + Math.floor(int / 5) ** 2,
  };
}
