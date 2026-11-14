// Kurze, feste Prompts – kleine Modelle brauchen klare Vorgaben und Beispiele.
// Die Figuren haben keine Sprache: Gedanken werden ausschließlich als Emojis erbeten.

import type { ThoughtRequest } from '../sim/thoughts.js';
import type { ChatMessage } from './client.js';

const SYSTEM =
  'Du bist das Innenleben einer Figur in einer Welt, in der es noch keine Sprache gibt. ' +
  'Die Figur denkt nur in Emojis. Antworte ausschließlich mit einem einzigen JSON-Objekt, ohne weiteren Text.';

export function buildMessages(req: ThoughtRequest): ChatMessage[] {
  const lines: string[] = [];
  // Bei neuen Figuren sollen die (vorläufig gewürfelten) Eigenschaften das Modell nicht beeinflussen
  if (req.persona && req.kind !== 'traits') {
    const p = req.persona;
    lines.push(`Figur: ${p.ageYears} Jahre, ${p.traits}. Befinden: ${p.needs}.`);
    if (p.social) lines.push(`Beziehungen: ${p.social}`);
    if (p.memories.length) lines.push(`Erinnerungen: ${p.memories.join(' ')}`);
  }
  lines.push(`Lage: ${req.situation}`);

  switch (req.kind) {
    case 'intent':
    case 'love':
    case 'reaction':
      lines.push(`Möglichkeiten: ${req.choices.map((c) => `"${c}"`).join(', ')}.`);
      lines.push('Wähle genau eine davon. Der Gedanke besteht nur aus 1 bis 4 Emojis.');
      lines.push(`Antwortformat: {"wahl": "${req.choices[0]}", "gedanke": "🤔"}`);
      break;
    case 'idea':
      lines.push(
        'Die Figur hat plötzlich eine Idee, etwas Neues zu erschaffen. Erfinde frei etwas Nützliches oder Schönes.',
      );
      lines.push('Materialien: holz, stein, faser, fisch, beeren (Anzahl jeweils 1 bis 20).');
      lines.push('Art: bauwerk, werkzeug oder essen.');
      lines.push('Zweck: schutz, wärme, lager, fischen, sammeln, tragen, gemeinschaft, schönheit, nahrung, waffe oder verteidigung.');
      lines.push(
        'Antwortformat: {"emoji": "⛺", "art": "bauwerk", "zweck": "schutz", "materialien": {"holz": 6, "faser": 3}, "gedanke": "💡⛺"}',
      );
      break;
    case 'wish':
      lines.push('Der Wunsch: ein kurzer deutscher Satz als Idee für die Schöpfer, dazu 1 bis 3 Emojis und ein Thema.');
      lines.push('Themen: nahrung, tiere, wetter, material, fähigkeit, gemeinschaft, frieden, schönheit, sinn, sonstiges.');
      lines.push('Antwortformat: {"wunsch": "Tiere, die man jagen kann", "emojis": "🦌", "thema": "tiere"}');
      break;
    case 'traits':
      lines.push('Gib fünf Eigenschaften und den Glauben an höhere Mächte als Zahlen zwischen 0 und 1 an. Der Gedanke besteht nur aus Emojis.');
      lines.push(
        'Antwortformat: {"neugier": 0.5, "fleiß": 0.5, "geselligkeit": 0.5, "melancholie": 0.3, "reizbarkeit": 0.4, "glaube": 0.6, "gedanke": "👶"}',
      );
      break;
  }

  return [
    { role: 'system', content: SYSTEM },
    { role: 'user', content: lines.join('\n') },
  ];
}
