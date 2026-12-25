// Erfahrung und Stufen. Base-Level (bis 99) und Job-Level (Novice bis 10, Klassen bis 50)
// steigen getrennt. Die Kurven sind eigene, sanft ansteigende Formeln.

export const MAX_BASE_LEVEL = 99;
export const MAX_JOB_LEVEL: Record<string, number> = { Novice: 10, Schwertkämpfer: 50, Heiler: 50 };

/** Erfahrung, die von einem Base-Level zum nächsten nötig ist. */
export function baseExpToNext(level: number): number {
  if (level >= MAX_BASE_LEVEL) return 0;
  return Math.round(9 * Math.pow(level, 1.9) + 6 * level);
}

/** Erfahrung, die von einem Job-Level zum nächsten nötig ist (0 = Höchststufe erreicht). */
export function jobExpToNext(job: string, level: number): number {
  if (level >= (MAX_JOB_LEVEL[job] ?? 50)) return 0;
  return Math.round(7 * Math.pow(level, 1.75) + 5 * level);
}

/** Statuspunkte für das Erreichen eines Base-Levels. */
export function statPointsForLevel(level: number): number {
  return 3 + Math.floor(level / 5);
}
