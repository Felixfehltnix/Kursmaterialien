// Klassen (Jobs). Der Novice wechselt später über eine Prüfung in eine erste Klasse;
// bis dahin kann man den Job nur über die Entwickler-Optionen umstellen.

import type { Outfit } from './look.js';

export const JOBS = ['Novice', 'Schwertkämpfer'] as const;
export type Job = (typeof JOBS)[number];

/** Gewand, das eine Figur mit diesem Job trägt */
export const JOB_OUTFIT: Record<Job, Outfit> = { Novice: 'novice', Schwertkämpfer: 'schwert' };

export function isJob(v: unknown): v is Job {
  return JOBS.includes(v as Job);
}
