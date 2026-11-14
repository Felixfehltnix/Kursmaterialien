// Datenmodell für Anfragen an den Gedanken-Worker.
// Die Simulation erzeugt Anfragen samt regelbasierter Ersatzantwort;
// der Server reicht sie an das LLM weiter (oder beantwortet sie sofort mit der Ersatzantwort).

export type ThoughtKind = 'love' | 'crisis' | 'statue' | 'nameChild' | 'nameSettlement' | 'diary';

export interface ThoughtPersona {
  name: string;
  ageYears: number;
  traits: string;
  needs: string;
  memories: string[];
}

export interface ThoughtRequest {
  id: number;
  kind: ThoughtKind;
  agentId: number | null;
  /** Höher = wichtiger */
  priority: number;
  persona: ThoughtPersona | null;
  /** Beschreibung der Lage in einem oder zwei Sätzen */
  situation: string;
  /** Feste Liste möglicher Entscheidungen (leer, wenn nur ein Name/Gedanke gefragt ist) */
  choices: string[];
  /** Wird ein Name erwartet? */
  wantsName: boolean;
  /** Regelbasierte Ersatzantwort */
  fallback: ThoughtAnswer;
  /** Zusätzliche Daten, die die Simulation beim Anwenden braucht */
  data: Record<string, number | string>;
}

export interface ThoughtAnswer {
  choice: string | null;
  thought: string;
  name: string | null;
}

export interface ThoughtResult extends ThoughtAnswer {
  requestId: number;
  source: 'llm' | 'fallback';
}
