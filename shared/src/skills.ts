// Fähigkeiten. Der Novice hat Erste Hilfe; die Klassen bringen ihre eigenen Fertigkeiten mit.
// Jede Klasse kann außerdem alles weiter benutzen, was sie als Novice gelernt hat.
// Werte, die mit der Stufe wachsen, stehen als Funktion der Stufe (1 bis maxLevel) da.

import type { Job } from './jobs.js';

/**
 * attack: Schlag auf ein Ziel · self: Wirkung auf sich selbst · area: Wirkung rund um die Figur ·
 * provoke: Wirkung auf einen Gegner ohne Schaden · passive: wirkt von selbst, nicht benutzbar
 */
export type SkillKind = 'attack' | 'self' | 'area' | 'provoke' | 'passive';
type ByLevel = number | ((lv: number) => number);

export interface SkillDef {
  id: string;
  kind: SkillKind;
  name: string;
  icon: string;
  /** Kurzbeschreibung ohne Zahlen */
  description: string;
  /** Wirkung auf einer Stufe, für das Skillbuch */
  effect?: (lv: number) => string;
  /** Klasse, zu der die Fertigkeit gehört */
  job: Job;
  /** SP-Kosten */
  sp: ByLevel;
  /** Schadensfaktor gegenüber einem normalen Schlag */
  multiplier: ByLevel;
  /** Zusätzliche Trefferchance in Prozentpunkten */
  hitBonus?: ByLevel;
  /** Reichweite in Zellen (bei Flächen: Radius um die Figur) */
  range: number;
  /** Wartezeit danach in ms */
  afterDelay: number;
  /** Erst danach wieder benutzbar (ms) */
  cooldown?: number;
  /** Dauer einer Wirkung (ms) */
  duration?: ByLevel;
  /** Erfolgschance in Prozent */
  chance?: ByLevel;
  /** Fläche: so viele Felder stößt es Gegner zurück */
  knockback?: number;
  /** Heilung bei Fähigkeiten auf sich selbst: fester Teil und Anteil der maximalen HP */
  heal?: { flat: number; ofMax: number };
  /** Wie oft man Punkte hineinstecken kann */
  maxLevel: number;
  /** Ab welchem Job-Level man sie lernen kann */
  jobLevel: number;
  /** Andere Fertigkeiten, die vorher auf dieser Stufe gelernt sein müssen */
  requires?: Record<string, number>;
}

/** Wert einer Fertigkeit auf einer Stufe (mindestens Stufe 1). */
export function atLevel(v: ByLevel | undefined, lv: number, fallback = 0): number {
  if (v === undefined) return fallback;
  return typeof v === 'number' ? v : v(Math.max(1, lv));
}

const pct = (x: number): string => `${Math.round(x * 100)} %`;

/** Herausfordern: so viel stärker greift der Gegner an, so viel schwächer verteidigt er sich */
export const provokeAtk = (lv: number): number => (2 + 3 * lv) / 100;
export const provokeDef = (lv: number): number => (5 + 5 * lv) / 100;
export const PROVOKE_MS = 30_000;
/** Standhaft: so viele Gegnertreffer hält es aus */
export const ENDURE_HITS = 7;
/** Schwert- und Zweihandkunde: ATK je Stufe */
export const MASTERY_ATK = 4;

export const SKILLS: Record<string, SkillDef> = {
  // Die eigene Fertigkeit des Novice: hält ihn ohne Tränke im Wald am Leben
  firstAid: {
    id: 'firstAid', kind: 'self', job: 'Novice', name: 'Erste Hilfe', icon: '🩹',
    description: 'Verbindet kleine Wunden: heilt 5 HP und 4 % der maximalen HP.',
    sp: 3, multiplier: 0, range: 0, afterDelay: 1000, heal: { flat: 5, ofMax: 0.04 }, maxLevel: 1, jobLevel: 3,
  },

  // ------------------------------------------------------------ Schwertkämpfer
  schwertkunde: {
    id: 'schwertkunde', kind: 'passive', job: 'Schwertkämpfer', name: 'Schwertkunde', icon: '🗡️',
    description: 'Geübt mit kurzen Klingen: mehr Angriff mit Dolch und Einhandschwert.',
    effect: (lv) => `+${lv * MASTERY_ATK} ATK mit Dolch und Einhandschwert`,
    sp: 0, multiplier: 0, range: 0, afterDelay: 0, maxLevel: 10, jobLevel: 1,
  },
  zweihandkunde: {
    id: 'zweihandkunde', kind: 'passive', job: 'Schwertkämpfer', name: 'Zweihandkunde', icon: '⚔️',
    description: 'Geübt mit dem großen Schwert: mehr Angriff mit Zweihandschwertern.',
    effect: (lv) => `+${lv * MASTERY_ATK} ATK mit Zweihandschwert`,
    sp: 0, multiplier: 0, range: 0, afterDelay: 0, maxLevel: 10, jobLevel: 1, requires: { schwertkunde: 1 },
  },
  wuchtschlag: {
    id: 'wuchtschlag', kind: 'attack', job: 'Schwertkämpfer', name: 'Wuchtschlag', icon: '💥',
    description: 'Ein schwerer Hieb mit ganzer Kraft auf einen Gegner, der auch sicherer trifft.',
    effect: (lv) => `${pct(1 + 0.3 * lv)} Schaden, +${5 * lv} % Treffer, ${lv <= 5 ? 8 : 15} SP`,
    sp: (lv) => (lv <= 5 ? 8 : 15), multiplier: (lv) => 1 + 0.3 * lv, hitBonus: (lv) => 5 * lv,
    range: 1, afterDelay: 0, maxLevel: 10, jobLevel: 1,
  },
  herausfordern: {
    id: 'herausfordern', kind: 'provoke', job: 'Schwertkämpfer', name: 'Herausfordern', icon: '😤',
    description: 'Reizt einen Gegner bis aufs Blut: er greift dich an, auch wenn er sonst friedlich ist, schlägt härter zu und deckt sich schlechter. 30 Sekunden. Bosse lassen sich nicht reizen.',
    effect: (lv) => `${50 + 3 * lv} % Erfolg, Gegner +${Math.round(provokeAtk(lv) * 100)} % ATK, −${Math.round(provokeDef(lv) * 100)} % DEF, ${3 + lv} SP`,
    sp: (lv) => 3 + lv, multiplier: 0, chance: (lv) => 50 + 3 * lv, duration: PROVOKE_MS,
    range: 9, afterDelay: 600, maxLevel: 10, jobLevel: 1,
  },
  flammenstoss: {
    id: 'flammenstoss', kind: 'area', job: 'Schwertkämpfer', name: 'Flammenstoß', icon: '🔥',
    description: 'Ein Feuerstoß aus der Klinge trifft alle Gegner direkt um dich (3×3 Felder) und stößt sie zwei Felder zurück.',
    effect: (lv) => `${pct(1 + 0.2 * lv)} Schaden, +${10 * lv} % Treffer, 15 SP`,
    sp: 15, multiplier: (lv) => 1 + 0.2 * lv, hitBonus: (lv) => 10 * lv, knockback: 2,
    range: 1, afterDelay: 2000, maxLevel: 10, jobLevel: 1, requires: { wuchtschlag: 5 },
  },
  standhaft: {
    id: 'standhaft', kind: 'self', job: 'Schwertkämpfer', name: 'Standhaft', icon: '🛡️',
    description: `Beißt die Zähne zusammen: Treffer halten dich nicht mehr an, und nichts verlangsamt dich, hält dich fest oder stößt dich weg. Endet nach ${ENDURE_HITS} Gegnertreffern. Danach 10 Sekunden Pause.`,
    effect: (lv) => `${7 + 3 * lv} Sekunden, 10 SP`,
    sp: 10, multiplier: 0, duration: (lv) => (7 + 3 * lv) * 1000, cooldown: 10_000,
    range: 0, afterDelay: 0, maxLevel: 10, jobLevel: 1, requires: { herausfordern: 5 },
  },
  zaeheerholung: {
    id: 'zaeheerholung', kind: 'passive', job: 'Schwertkämpfer', name: 'Zähe Erholung', icon: '❤️‍🩹',
    description: 'Erholt sich im Stehen schneller, und Heilmittel wirken stärker.',
    effect: (lv) => `im Stehen +${5 * lv} HP und ${(lv * 0.2).toFixed(1).replace('.', ',')} % der max. HP je 10 s, Heilgegenstände +${10 * lv} %`,
    sp: 0, multiplier: 0, range: 0, afterDelay: 0, maxLevel: 10, jobLevel: 1,
  },
};

/** Gelernte Fertigkeiten einer Figur: Kennung → Stufe */
export type SkillLevels = Record<string, number>;

/** Gehört die Fertigkeit zu dieser Klasse (oder zum Novice, den jede Klasse einmal war)? */
export function skillForJob(s: SkillDef, job: string): boolean {
  return s.job === 'Novice' || s.job === job;
}

/** Fertigkeiten, die eine Klasse im Skillbuch sieht, in fester Reihenfolge */
export function skillsOf(job: string): SkillDef[] {
  return Object.values(SKILLS).filter((s) => skillForJob(s, job));
}

/** Kann die Figur jetzt einen Punkt in diese Fertigkeit stecken? (sonst der Grund) */
export function learnCheck(id: string, skills: SkillLevels, jobLevel: number, points: number, job = 'Novice'): true | string {
  const s = SKILLS[id];
  if (!s) return 'Diese Fertigkeit gibt es nicht.';
  if (!skillForJob(s, job)) return `${s.name} lernt nur ein ${s.job}.`;
  if ((skills[id] ?? 0) >= s.maxLevel) return `${s.name} ist schon voll gelernt.`;
  // Novice-Fertigkeiten bleiben nach dem Jobwechsel lernbar; ihr Job-Level zählt nur für den Novice
  if (s.job === job && jobLevel < s.jobLevel) return `${s.name} kann man ab Job-Level ${s.jobLevel} lernen.`;
  for (const [req, lv] of Object.entries(s.requires ?? {})) {
    if ((skills[req] ?? 0) < lv) return `Erst ${SKILLS[req].name} auf Stufe ${lv} lernen.`;
  }
  if (points < 1) return 'Keine Skillpunkte übrig.';
  return true;
}
