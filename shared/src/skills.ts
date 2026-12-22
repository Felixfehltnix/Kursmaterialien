// Fähigkeiten. Für den Anfang nur der Novice: Er kann nur schlagen und sich verbinden;
// Angriffsfertigkeiten bekommen erst die Klassen.

export interface SkillDef {
  id: string;
  /** Angriff auf ein Ziel oder Wirkung auf sich selbst */
  kind: 'attack' | 'self';
  name: string;
  icon: string;
  description: string;
  /** SP-Kosten */
  sp: number;
  /** Schadensfaktor gegenüber einem normalen Schlag */
  multiplier: number;
  /** Reichweite in Zellen */
  range: number;
  /** Wartezeit danach in ms */
  afterDelay: number;
  /** Heilung bei Fähigkeiten auf sich selbst: fester Teil und Anteil der maximalen HP */
  heal?: { flat: number; ofMax: number };
  /** Wie oft man Punkte hineinstecken kann */
  maxLevel: number;
  /** Ab welchem Job-Level man sie lernen kann */
  jobLevel: number;
}

export const SKILLS: Record<string, SkillDef> = {
  // Die eigene Fertigkeit des Novice: hält ihn ohne Tränke im Wald am Leben
  firstAid: {
    id: 'firstAid',
    kind: 'self',
    name: 'Erste Hilfe',
    icon: '🩹',
    description: 'Verbindet kleine Wunden: heilt 5 HP und 4 % der maximalen HP.',
    sp: 3,
    multiplier: 0,
    range: 0,
    afterDelay: 1000,
    heal: { flat: 5, ofMax: 0.04 },
    maxLevel: 1,
    jobLevel: 3,
  },
};

/** Gelernte Fertigkeiten einer Figur: Kennung → Stufe */
export type SkillLevels = Record<string, number>;

/** Kann die Figur jetzt einen Punkt in diese Fertigkeit stecken? (sonst der Grund) */
export function learnCheck(id: string, skills: SkillLevels, jobLevel: number, points: number): true | string {
  const s = SKILLS[id];
  if (!s) return 'Diese Fertigkeit gibt es nicht.';
  if ((skills[id] ?? 0) >= s.maxLevel) return `${s.name} ist schon voll gelernt.`;
  if (jobLevel < s.jobLevel) return `${s.name} kann man ab Job-Level ${s.jobLevel} lernen.`;
  if (points < 1) return 'Keine Skillpunkte übrig.';
  return true;
}
