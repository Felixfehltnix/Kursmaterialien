// Konten und Figuren: Regeln und Daten, die Client und Server teilen.
// Jedes Konto hat bis zu fünf Figuren. Gespeichert wird auf dem Server; der Client sieht nur Übersichten.

import type { EquipSlot, InvItem } from './items.js';
import type { Look } from './look.js';
import type { Stats } from './stats.js';

/** So viele Figuren passen auf ein Konto. */
export const MAX_CHARACTERS = 5;

/** Kontoname: 3–20 Zeichen aus Buchstaben, Ziffern, _ und -; Groß- und Kleinschreibung zählt nicht. */
export function sanitizeAccountName(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const name = raw.trim();
  return /^[A-Za-z0-9_-]{3,20}$/.test(name) ? name : null;
}

/** Passwort: 6–100 Zeichen. */
export function validPassword(raw: unknown): raw is string {
  return typeof raw === 'string' && raw.length >= 6 && raw.length <= 100;
}

/** Was die Figurenauswahl von einer Figur zeigt. */
export interface CharacterSummary {
  id: string;
  /** Platz 0–4 in der Auswahl */
  slot: number;
  name: string;
  look: Look;
  job: string;
  baseLevel: number;
  jobLevel: number;
}

/** Gespeicherter Fortschritt einer Figur (Position wird nicht gespeichert: man startet am Startpunkt). */
export interface CharacterProgress {
  /** Klasse; fehlt sie (ältere Spielstände), ist die Figur Novice */
  job?: string;
  baseLevel: number;
  jobLevel: number;
  baseExp: number;
  jobExp: number;
  skillPoints: number;
  /** Gelernte Fertigkeiten (Kennung → Stufe) */
  skills?: Record<string, number>;
  stats: Stats;
  statPoints: number;
  inventory: InvItem[];
  equipment: Partial<Record<EquipSlot, InvItem>>;
  gambila: number;
  /** Wo die Figur zuletzt stand (Karte und Feld); fehlt es, beginnt sie am Start */
  place?: { map: string; x: number; y: number; dir: number };
  /** HP und SP beim letzten Speichern; fehlen sie, ist die Figur voll aufgeladen */
  hp?: number;
  sp?: number;
  /** Stand der Aufgaben (Kennung → Schritt), z. B. die Schwertkämpferprüfung */
  quests?: Record<string, number>;
}
