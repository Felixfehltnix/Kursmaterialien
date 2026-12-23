// Klassen (Jobs). Der Novice wechselt über eine Prüfung in eine erste Klasse (Schwertkämpfer:
// Brandungslauf in Brandungswacht); zum Testen geht es auch über die Entwickler-Optionen.

import type { Outfit } from './look.js';
import type { StatKey } from './stats.js';

export const JOBS = ['Novice', 'Schwertkämpfer'] as const;
export type Job = (typeof JOBS)[number];

/** Gewand, das eine Figur mit diesem Job trägt */
export const JOB_OUTFIT: Record<Job, Outfit> = { Novice: 'novice', Schwertkämpfer: 'schwert' };

export function isJob(v: unknown): v is Job {
  return JOBS.includes(v as Job);
}

/**
 * Job-Boni: mit diesen Job-Leveln steigt ein Wert um 1 (nur nach dem echten Jobwechsel, nicht für
 * Novizen). Schwertkämpfer werden vor allem stärker und zäher.
 */
export const JOB_BONUS: Partial<Record<Job, [number, StatKey][]>> = {
  Schwertkämpfer: [
    [2, 'str'], [6, 'vit'], [10, 'dex'], [14, 'str'], [18, 'agi'], [22, 'vit'], [26, 'str'],
    [30, 'luk'], [33, 'dex'], [36, 'str'], [40, 'vit'], [43, 'agi'], [46, 'str'], [50, 'vit'],
  ],
};

/** Summe der Job-Boni bis zu diesem Job-Level */
export function jobBonus(job: string, jobLevel: number): Partial<Record<StatKey, number>> {
  const out: Partial<Record<StatKey, number>> = {};
  for (const [lv, k] of JOB_BONUS[job as Job] ?? []) if (jobLevel >= lv) out[k] = (out[k] ?? 0) + 1;
  return out;
}

/** Aufgabe: Prüfung zum Schwertkämpfer (1 angemeldet, 2 Lauf geschafft, 3 Schwertkämpfer) */
export const QUEST_SCHWERT = 'schwertpruefung';
/** Ab diesem Job-Level nimmt eine Gilde Novizen zur Prüfung an */
export const GUILD_JOB_LEVEL = 10;
