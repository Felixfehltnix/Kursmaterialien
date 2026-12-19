// Fähigkeiten. Für den Anfang nur der Novice.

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
}

export const SKILLS: Record<string, SkillDef> = {
  heavyBlow: {
    id: 'heavyBlow',
    kind: 'attack',
    name: 'Wuchtschlag',
    icon: '💥',
    description: 'Ein weit ausgeholter Schlag mit 160 % Schaden.',
    sp: 6,
    multiplier: 1.6,
    range: 1,
    afterDelay: 900,
  },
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
  },
};
