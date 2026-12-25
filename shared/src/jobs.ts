// Klassen (Jobs). Der Novice wechselt über eine Prüfung in eine erste Klasse (Schwertkämpfer:
// Brandungslauf in Brandungswacht, Heiler: Almas Weg unter der Laternenkirche); zum Testen geht es auch über die Entwickler-Optionen.

import type { Outfit } from './look.js';
import { STAT_LABELS, type StatKey } from './stats.js';

export const JOBS = ['Novice', 'Schwertkämpfer', 'Heiler'] as const;
export type Job = (typeof JOBS)[number];

/** Gewand, das eine Figur mit diesem Job trägt */
export const JOB_OUTFIT: Record<Job, Outfit> = { Novice: 'novice', Schwertkämpfer: 'schwert', Heiler: 'heiler' };

export function isJob(v: unknown): v is Job {
  return JOBS.includes(v as Job);
}

/**
 * Job-Boni: mit diesen Job-Leveln steigt ein Wert um 1 (nur nach dem echten Jobwechsel, nicht für
 * Novizen). Schwertkämpfer werden vor allem stärker und zäher, Heiler klüger und geschickter.
 */
export const JOB_BONUS: Partial<Record<Job, [number, StatKey][]>> = {
  Schwertkämpfer: [
    [2, 'str'], [6, 'vit'], [10, 'dex'], [14, 'str'], [18, 'agi'], [22, 'vit'], [26, 'str'],
    [30, 'luk'], [33, 'dex'], [36, 'str'], [40, 'vit'], [43, 'agi'], [46, 'str'], [50, 'vit'],
  ],
  Heiler: [
    [2, 'int'], [6, 'vit'], [10, 'luk'], [14, 'dex'], [18, 'int'], [22, 'agi'], [26, 'vit'],
    [30, 'str'], [33, 'int'], [36, 'dex'], [40, 'luk'], [43, 'vit'], [46, 'dex'], [50, 'int'],
  ],
};

/** Summe der Job-Boni bis zu diesem Job-Level */
export function jobBonus(job: string, jobLevel: number): Partial<Record<StatKey, number>> {
  const out: Partial<Record<StatKey, number>> = {};
  for (const [lv, k] of JOB_BONUS[job as Job] ?? []) if (jobLevel >= lv) out[k] = (out[k] ?? 0) + 1;
  return out;
}

/**
 * Wie viel HP und SP eine Klasse je Base-Level mitbringt (Faktor auf die Grundwerte). Kämpfer sind
 * zäher, Heiler bekommen dafür deutlich mehr SP.
 */
export const JOB_GROWTH: Record<Job, { hp: number; sp: number }> = {
  Novice: { hp: 1, sp: 1 },
  Schwertkämpfer: { hp: 1.3, sp: 1 },
  Heiler: { hp: 1.1, sp: 1.7 },
};

/** Anteile (0,05 = 5 %) aus den Meilensteinen */
export interface JobPerks {
  atk: number;
  hp: number;
  regen: number;
  aspd: number;
  /** Max-SP und SP-Erholung */
  sp: number;
  spRegen: number;
  /** Heilkraft und kürzere Zauberzeit */
  heal: number;
  cast: number;
}

/** Meilensteine: alle zehn Job-Level etwas Spürbares, auch sie erst mit der echten Klasse. */
export const JOB_MILESTONES: Partial<Record<Job, { level: number; label: string; perks: Partial<JobPerks> }[]>> = {
  Schwertkämpfer: [
    { level: 10, label: '+3 % Angriff', perks: { atk: 0.03 } },
    { level: 20, label: '+5 % Max-HP', perks: { hp: 0.05 } },
    { level: 30, label: '+50 % HP-Erholung', perks: { regen: 0.5 } },
    { level: 40, label: '+3 % Angriffstempo', perks: { aspd: 0.03 } },
    { level: 50, label: '+5 % Angriff und Max-HP', perks: { atk: 0.05, hp: 0.05 } },
  ],
  Heiler: [
    { level: 10, label: '+5 % Heilkraft', perks: { heal: 0.05 } },
    { level: 20, label: '+5 % Max-SP', perks: { sp: 0.05 } },
    { level: 30, label: '+50 % SP-Erholung', perks: { spRegen: 0.5 } },
    { level: 40, label: '10 % schneller zaubern', perks: { cast: 0.1 } },
    { level: 50, label: '+10 % Heilkraft, +5 % Max-SP', perks: { heal: 0.1, sp: 0.05 } },
  ],
};

/** Summe aller erreichten Meilensteine */
export function jobPerks(job: string, jobLevel: number): JobPerks {
  const out: JobPerks = { atk: 0, hp: 0, regen: 0, aspd: 0, sp: 0, spRegen: 0, heal: 0, cast: 0 };
  for (const m of JOB_MILESTONES[job as Job] ?? []) if (jobLevel >= m.level) for (const [k, v] of Object.entries(m.perks) as [keyof JobPerks, number][]) out[k] += v;
  return out;
}

/** Was genau dieses Job-Level bringt, zum Anzeigen („+1 STR“); leer, wenn nichts dazukommt */
export function jobGain(job: string, jobLevel: number): string[] {
  return [
    ...(JOB_BONUS[job as Job] ?? []).filter(([lv]) => lv === jobLevel).map(([, k]) => `+1 ${STAT_LABELS[k].short}`),
    ...(JOB_MILESTONES[job as Job] ?? []).filter((m) => m.level === jobLevel).map((m) => m.label),
  ];
}

/** Der nächste Job-Bonus nach diesem Level, oder null */
export function nextJobGain(job: string, jobLevel: number): { level: number; gains: string[] } | null {
  const levels = [...(JOB_BONUS[job as Job] ?? []).map(([lv]) => lv), ...(JOB_MILESTONES[job as Job] ?? []).map((m) => m.level)].filter((lv) => lv > jobLevel);
  if (!levels.length) return null;
  const level = Math.min(...levels);
  return { level, gains: jobGain(job, level) };
}

/** Aufgabe: Prüfung zum Schwertkämpfer (1 angemeldet, 2 Lauf geschafft, 3 Schwertkämpfer) */
export const QUEST_SCHWERT = 'schwertpruefung';
/**
 * Aufgabe: Almas Weg, die Prüfung zum Heiler (1 angemeldet, 2 Flamme getragen, 3 Kranke versorgt,
 * 4 Nacht durchgestanden, 5 Heiler)
 */
export const QUEST_HEILER = 'almasweg';
/** Ab diesem Job-Level nimmt eine Gilde Novizen zur Prüfung an */
export const GUILD_JOB_LEVEL = 10;
