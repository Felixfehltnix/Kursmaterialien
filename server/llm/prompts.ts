// Kurze, feste Prompts – kleine Modelle brauchen klare Vorgaben und Beispiele.

import type { ThoughtRequest } from '../sim/thoughts.js';
import type { ChatMessage } from './client.js';

const SYSTEM =
  'Du bist die innere Stimme einer Figur in einer kleinen, friedlichen Welt. ' +
  'Antworte immer auf Deutsch und ausschließlich mit einem einzigen JSON-Objekt, ohne weiteren Text. ' +
  'Gedanken sind ein kurzer Satz in Ich-Form, höchstens 20 Wörter.';

export function buildMessages(req: ThoughtRequest): ChatMessage[] {
  const lines: string[] = [];
  if (req.persona) {
    const p = req.persona;
    lines.push(`Figur: ${p.name}, ${p.ageYears} Jahre, ${p.traits}. Befinden: ${p.needs}.`);
    if (p.memories.length) lines.push(`Erinnerungen: ${p.memories.join(' ')}`);
  }
  lines.push(`Lage: ${req.situation}`);

  if (req.choices.length > 0) {
    lines.push(`Mögliche Entscheidungen: ${req.choices.map((c) => `"${c}"`).join(', ')}.`);
    lines.push('Wähle genau eine davon.');
    lines.push(`Antwortformat: {"entscheidung": "${req.choices[0]}", "gedanke": "…"}`);
  } else if (req.wantsName) {
    const hint =
      req.kind === 'nameSettlement'
        ? 'Der Name soll wie ein kleines Dorf klingen, ein Wort.'
        : req.kind === 'nameChild'
          ? 'Ein kurzer, schöner Vorname, ein Wort.'
          : 'Wem oder was ist die Statue gewidmet? Nenne es in wenigen Wörtern.';
    lines.push(hint);
    lines.push('Antwortformat: {"name": "…", "gedanke": "…"}');
  } else {
    lines.push('Schreibe einen kurzen Tagebucheintrag.');
    lines.push('Antwortformat: {"gedanke": "…"}');
  }

  return [
    { role: 'system', content: SYSTEM },
    { role: 'user', content: lines.join('\n') },
  ];
}
