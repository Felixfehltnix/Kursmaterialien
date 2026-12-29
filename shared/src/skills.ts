// Fähigkeiten. Der Novice hat Erste Hilfe; die Klassen bringen ihre eigenen Fertigkeiten mit.
// Jede Klasse kann außerdem alles weiter benutzen, was sie als Novice gelernt hat.
// Werte, die mit der Stufe wachsen, stehen als Funktion der Stufe (1 bis maxLevel) da.

import type { Job } from './jobs.js';

/**
 * attack: Schlag auf ein Ziel · self: Wirkung auf sich selbst · area: Wirkung rund um die Figur ·
 * provoke: Wirkung auf einen Gegner ohne Schaden · passive: wirkt von selbst, nicht benutzbar ·
 * support: Wirkung auf sich oder andere Figuren · magic: Zauber auf einen Gegner ·
 * menu: fragt erst nach (Reiseziel)
 */
export type SkillKind = 'attack' | 'self' | 'area' | 'provoke' | 'passive' | 'support' | 'magic' | 'menu';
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
  /** Zauberzeit in ms (DEX verkürzt sie); wer dabei läuft oder getroffen wird, bricht ab */
  cast?: number;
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

// ---- Heiler (Mechanik nach dem klassischen Vorbild, eigene Namen)
/** Heilen: HP nach Base-Level, INT und Stufe */
export const healAmount = (baseLevel: number, int: number, lv: number, bonus = 0): number => Math.floor(Math.max(1, Math.floor((baseLevel + int) / 8)) * (4 + 8 * lv) * (1 + bonus));
/** Keulenkunde: ATK je Stufe mit Keule oder Stab */
export const CLUB_MASTERY_ATK = 3;
/** Beschwingen: AGI und Lauftempo · Bleierne Beine: so viel ausweichen und Tempo fehlt */
export const hasteAgi = (lv: number): number => 2 + lv;
export const HASTE_WALK = 1.25;
export const LEAD_WALK = 1.5;
export const LEAD_ATTACK = 1.25;
/** Gemeinsames Gebet: Anteil des Schadens, der abprallt */
export const prayerGuard = (lv: number): number => 0.015 * lv;
/** Stille Luft: hält so lange, Reichweite um die Mitte */
export const STILL_AIR_MS = 10_000;
export const STILL_AIR_RADIUS = 1;
/** Laternenschein: Umkreis und Dauer */
export const GLEAM_RADIUS = 2;
/** Lichttor: Ziele, mit jeder Stufe kommt eins dazu */
export const GATE_TARGETS: readonly { map: string; name: string }[] = [
  { map: 'perseia', name: 'Perseia' }, { map: 'brandungswacht', name: 'Brandungswacht' }, { map: 'moderbruch', name: 'Moderbruch' }, { map: 'glutsaum', name: 'Glutsaum' },
];
export const GATE_USES = 8;
/** Zauberzeit mit DEX und Meilenstein */
export const castMs = (base: number, dex: number, perk = 0): number => Math.max(0, Math.round(base * Math.max(0, 1 - dex / 150) * (1 - perk)));
const secs = (ms: number): string => (ms >= 60_000 ? `${(ms / 60_000).toFixed(1).replace('.0', '').replace('.', ',')} Min.` : `${ms / 1000} s`);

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
    description: 'Ein Feuerstoß aus der Klinge trifft alle Gegner direkt um dich (3×3 Felder) und stößt sie ein Feld zurück.',
    effect: (lv) => `${pct(1 + 0.1 * lv)} Schaden, +${10 * lv} % Treffer, 20 SP`,
    sp: 20, multiplier: (lv) => 1 + 0.1 * lv, hitBonus: (lv) => 10 * lv, knockback: 1,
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

  // ------------------------------------------------------------ Heiler
  heilen: {
    id: 'heilen', kind: 'support', job: 'Heiler', name: 'Heilen', icon: '✨',
    description: 'Warmes Laternenlicht schließt Wunden, bei dir oder bei anderen. Wächst mit Base-Level und INT. Untote verletzt es.',
    effect: (lv) => `${4 + 8 * lv} HP je 8 Punkte aus Base-Level + INT, ${10 + 3 * lv} SP`,
    sp: (lv) => 10 + 3 * lv, multiplier: 0, range: 9, afterDelay: 1000, maxLevel: 10, jobLevel: 1,
  },
  schutzsegen: {
    id: 'schutzsegen', kind: 'passive', job: 'Heiler', name: 'Schutzsegen', icon: '🛡️',
    description: 'Das Licht hält etwas von jedem Schlag ab.',
    effect: (lv) => `−${lv} Schaden je Gegnertreffer`,
    sp: 0, multiplier: 0, range: 0, afterDelay: 0, maxLevel: 10, jobLevel: 1,
  },
  keulenkunde: {
    id: 'keulenkunde', kind: 'passive', job: 'Heiler', name: 'Wehrhaft', icon: '🔨',
    description: 'Auch Heiler müssen sich wehren können: mehr Angriff mit Keulen und Stäben.',
    effect: (lv) => `+${lv * CLUB_MASTERY_ATK} ATK mit Keule oder Stab`,
    sp: 0, multiplier: 0, range: 0, afterDelay: 0, maxLevel: 10, jobLevel: 1, requires: { schutzsegen: 3 },
  },
  segen: {
    id: 'segen', kind: 'support', job: 'Heiler', name: 'Segen', icon: '🌟',
    description: 'Stärkt dich oder andere: mehr STR, INT und DEX.',
    effect: (lv) => `+${lv} STR, INT und DEX, ${secs((40 + 20 * lv) * 1000)}, ${24 + 4 * lv} SP`,
    sp: (lv) => 24 + 4 * lv, multiplier: 0, duration: (lv) => (40 + 20 * lv) * 1000, range: 9, afterDelay: 500, maxLevel: 10, jobLevel: 1, requires: { schutzsegen: 5 },
  },
  beschwingen: {
    id: 'beschwingen', kind: 'support', job: 'Heiler', name: 'Beschwingen', icon: '🪶',
    description: 'Macht dich oder andere leichtfüßig: mehr AGI und ein Viertel schneller auf den Beinen. Kostet dich 15 HP.',
    effect: (lv) => `+${hasteAgi(lv)} AGI, ${secs((40 + 20 * lv) * 1000)}, ${15 + 3 * lv} SP`,
    sp: (lv) => 15 + 3 * lv, multiplier: 0, duration: (lv) => (40 + 20 * lv) * 1000, range: 9, cast: 1000, afterDelay: 1000, maxLevel: 10, jobLevel: 1, requires: { heilen: 3 },
  },
  bleibeine: {
    id: 'bleibeine', kind: 'magic', job: 'Heiler', name: 'Bleierne Beine', icon: '⛓️',
    description: 'Macht einen Gegner schwerfällig: Er läuft und schlägt langsamer und weicht schlechter aus. Bosse schütteln es ab.',
    effect: (lv) => `${40 + 2 * lv} % Erfolg, −${hasteAgi(lv)} Ausweichen, ${secs((20 + 10 * lv) * 1000)}, ${13 + 2 * lv} SP`,
    sp: (lv) => 13 + 2 * lv, multiplier: 0, chance: (lv) => 40 + 2 * lv, duration: (lv) => (20 + 10 * lv) * 1000, range: 9, cast: 1000, afterDelay: 1000, maxLevel: 10, jobLevel: 1, requires: { beschwingen: 1 },
  },
  gebet: {
    id: 'gebet', kind: 'self', job: 'Heiler', name: 'Gemeinsames Gebet', icon: '🕯️',
    description: 'Ein Licht für alle: Du und deine Gruppe in der Nähe nehmt weniger Schaden.',
    effect: (lv) => `−${(prayerGuard(lv) * 100).toFixed(1).replace('.0', '').replace('.', ',')} % Schaden, ${secs(30_000 * lv)}, ${20 + 3 * lv} SP`,
    sp: (lv) => 20 + 3 * lv, multiplier: 0, duration: (lv) => 30_000 * lv, range: 9, cast: 500, afterDelay: 3500, maxLevel: 10, jobLevel: 1, requires: { schutzsegen: 3 },
  },
  laeutern: {
    id: 'laeutern', kind: 'support', job: 'Heiler', name: 'Läutern', icon: '💧',
    description: 'Nimmt Gift, Brand, Blutungen, Blindheit, Wurzeln und klebrige Seide von dir oder anderen.',
    sp: 15, multiplier: 0, range: 9, afterDelay: 500, maxLevel: 1, jobLevel: 1, requires: { heilen: 2 },
  },
  lichtstrahl: {
    id: 'lichtstrahl', kind: 'magic', job: 'Heiler', name: 'Lichtstrahl', icon: '🔆',
    description: 'Ein heller Strahl trifft einen Gegner aus der Ferne. Trifft immer, seine Stärke kommt aus INT. Mutter Isolde bringt ihn jedem neuen Heiler bei.',
    effect: () => '200 % Zauberkraft, 10 SP',
    sp: 10, multiplier: 2, range: 9, cast: 1200, afterDelay: 300, maxLevel: 1, jobLevel: 1,
  },
  laternenschein: {
    id: 'laternenschein', kind: 'self', job: 'Heiler', name: 'Laternenschein', icon: '🏮',
    description: 'Ein Licht kreist 10 Sekunden um dich. Es verrät Getarnte und Vergrabene im Umkreis von zwei Feldern und versengt sie.',
    effect: () => '145 % Zauberkraft gegen Aufgespürte, 10 SP',
    sp: 10, multiplier: 1.45, duration: 10_000, range: 2, afterDelay: 500, maxLevel: 1, jobLevel: 1,
  },
  heimweg: {
    id: 'heimweg', kind: 'menu', job: 'Heiler', name: 'Heimweg', icon: '🏠',
    description: 'Stufe 1 bringt dich an eine andere Stelle der Karte, Stufe 2 auf Wunsch auch heim in die Laternenkirche.',
    effect: (lv) => (lv === 1 ? 'Sprung an eine zufällige Stelle, 10 SP' : 'Sprung oder Heimkehr nach Perseia, 9 SP'),
    sp: (lv) => 11 - lv, multiplier: 0, range: 0, afterDelay: 500, maxLevel: 2, jobLevel: 1, requires: { laternenschein: 1 },
  },
  lichttor: {
    id: 'lichttor', kind: 'menu', job: 'Heiler', name: 'Lichttor', icon: '🌀',
    description: `Öffnet ein Tor in die Ferne, durch das bis zu ${GATE_USES} Figuren gehen können, auch du selbst.`,
    effect: (lv) => `nach ${GATE_TARGETS.slice(0, lv).map((g) => g.name).join(', ')}; ${10 + 5 * lv} s offen, ${38 - 3 * lv} SP`,
    sp: (lv) => 38 - 3 * lv, multiplier: 0, duration: (lv) => (10 + 5 * lv) * 1000, range: 0, cast: 1000, afterDelay: 1000, maxLevel: 4, jobLevel: 1, requires: { heimweg: 2 },
  },
  stilleluft: {
    id: 'stilleluft', kind: 'support', job: 'Heiler', name: 'Stille Luft', icon: '💨',
    description: 'Um dich oder eine andere Figur steht die Luft still: Auf 3×3 Feldern verpuffen 10 Sekunden lang alle Geschosse. Nahkämpfer hält das nicht auf.',
    sp: 10, multiplier: 0, duration: STILL_AIR_MS, range: 9, afterDelay: 300, maxLevel: 1, jobLevel: 1, requires: { lichttor: 4 },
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
