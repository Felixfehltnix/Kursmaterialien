// Datenmodell für Anfragen an den Gedanken-Worker (LLM).
// Die Simulation erzeugt jede Anfrage samt regelbasierter Ersatzantwort;
// der Server reicht sie an das LLM weiter oder beantwortet sie sofort mit der Ersatzantwort.

import type { Personality } from '../../shared/types.js';
import type { IdeaSpec } from './physics.js';

/**
 * intent – was die Figur als Nächstes vorhat (Auswahl aus machbaren Optionen)
 * idea   – eine spontane Idee, etwas Neues zu erschaffen (frei)
 * traits – Eigenschaften einer neuen Figur (Geburt oder Ankunft)
 * love   – Gefühle gestehen oder abwarten
 * reaction – Antwort auf erlittenes Unrecht (verzeihen, rächen, meiden, Freunde holen)
 */
export type ThoughtKind = 'intent' | 'idea' | 'traits' | 'love' | 'reaction';

export interface ThoughtPersona {
  ageYears: number;
  traits: string;
  needs: string;
  /** Freunde und Feinde, in einem Satz */
  social: string;
  memories: string[];
}

export interface ThoughtRequest {
  id: number;
  kind: ThoughtKind;
  agentId: number | null;
  /** Höher = wichtiger */
  priority: number;
  persona: ThoughtPersona | null;
  /** Beschreibung der Lage (für das LLM, auf Deutsch) */
  situation: string;
  /** Feste Liste möglicher Entscheidungen (intent, love) */
  choices: string[];
  /** Regelbasierte Ersatzantwort */
  fallback: ThoughtAnswer;
  /** Zusätzliche Daten, die die Simulation beim Anwenden braucht */
  data: Record<string, number | string>;
}

export interface ThoughtAnswer {
  choice: string | null;
  /** Gedanke als Emoji-Folge */
  thought: string;
  idea: IdeaSpec | null;
  traits: Personality | null;
}

export interface ThoughtResult extends ThoughtAnswer {
  requestId: number;
  source: 'llm' | 'fallback';
}
