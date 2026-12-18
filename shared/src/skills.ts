// Fähigkeiten. Für den Anfang nur der Novice.

export interface SkillDef {
  id: string;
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
}

export const SKILLS: Record<string, SkillDef> = {
  heavyBlow: {
    id: 'heavyBlow',
    name: 'Wuchtschlag',
    icon: '💥',
    description: 'Ein weit ausgeholter Schlag mit 160 % Schaden.',
    sp: 6,
    multiplier: 1.6,
    range: 1,
    afterDelay: 900,
  },
};
