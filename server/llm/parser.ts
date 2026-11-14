// Robuster Parser für die (oft unsauberen) Antworten kleiner Modelle.

import { sanitizeName } from '../sim/names.js';
import type { ThoughtAnswer, ThoughtRequest } from '../sim/thoughts.js';

const CHOICE_KEYS = ['entscheidung', 'decision', 'choice', 'wahl', 'antwort'];
const THOUGHT_KEYS = ['gedanke', 'gedanken', 'thought', 'text', 'eintrag', 'tagebuch'];
const NAME_KEYS = ['name', 'titel', 'widmung'];

/** Sucht das erste ausgeglichene {...}-Objekt im Text. */
export function extractJsonObject(raw: string): string | null {
  const start = raw.indexOf('{');
  if (start < 0) return null;
  let depth = 0;
  let inString = false;
  let escaped = false;
  for (let i = start; i < raw.length; i++) {
    const c = raw[i];
    if (inString) {
      if (escaped) escaped = false;
      else if (c === '\\') escaped = true;
      else if (c === '"') inString = false;
      continue;
    }
    if (c === '"') inString = true;
    else if (c === '{') depth++;
    else if (c === '}' && --depth === 0) return raw.slice(start, i + 1);
  }
  // Abgeschnittene Antwort: Objekt schließen
  return inString ? raw.slice(start) + '"}' : raw.slice(start) + '}';
}

function tryParse(text: string): Record<string, unknown> | null {
  const attempts = [
    text,
    // Häufige Fehler kleiner Modelle reparieren
    text.replace(/,\s*([}\]])/g, '$1'),
    text.replace(/'/g, '"').replace(/,\s*([}\]])/g, '$1'),
    text.replace(/([{,]\s*)([A-Za-zäöüÄÖÜß_]+)\s*:/g, '$1"$2":'),
  ];
  for (const a of attempts) {
    try {
      const v = JSON.parse(a);
      if (v && typeof v === 'object' && !Array.isArray(v)) return v as Record<string, unknown>;
    } catch {
      // nächster Versuch
    }
  }
  return null;
}

/** Felder per regulärem Ausdruck herausziehen, wenn JSON gar nicht klappt. */
function regexFields(raw: string): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  const re = /["']?([A-Za-zäöüÄÖÜß_]+)["']?\s*[:=]\s*["“„']([^"”'\n]*)["”']?/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(raw)) !== null) out[m[1].toLowerCase()] = m[2];
  return out;
}

function pick(obj: Record<string, unknown>, keys: string[]): string | null {
  const lower: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(obj)) lower[k.toLowerCase()] = v;
  for (const k of keys) {
    const v = lower[k];
    if (typeof v === 'string' && v.trim()) return v.trim();
  }
  return null;
}

/** Bringt eine Entscheidung auf eine der erlaubten Optionen. */
export function matchChoice(value: string | null, choices: string[]): string | null {
  if (!value) return null;
  const v = value.toLowerCase().trim().replace(/[".!]/g, '');
  for (const c of choices) if (v === c.toLowerCase()) return c;
  for (const c of choices) if (v.includes(c.toLowerCase()) || c.toLowerCase().startsWith(v)) return c;
  // Nur erstes Wort vergleichen ("gesellschaft" -> "gesellschaft suchen")
  const first = v.split(/\s+/)[0];
  for (const c of choices) if (first.length >= 4 && c.toLowerCase().startsWith(first)) return c;
  return null;
}

/** Säubert einen Gedanken: Anführungszeichen weg, auf einen bis zwei Sätze kürzen. */
export function cleanThought(value: string | null): string | null {
  if (!value) return null;
  let t = value.replace(/\s+/g, ' ').replace(/^["„“'\s]+|["“”'\s]+$/g, '').trim();
  if (t.length > 180) {
    const cut = t.slice(0, 180);
    const end = Math.max(cut.lastIndexOf('.'), cut.lastIndexOf('!'), cut.lastIndexOf('?'));
    t = end > 40 ? cut.slice(0, end + 1) : cut.replace(/\s+\S*$/, '') + ' …';
  }
  return t.length >= 3 ? t : null;
}

/**
 * Wandelt eine Modellantwort in eine Antwort für die Simulation um.
 * Gibt null zurück, wenn die Antwort unbrauchbar ist (dann greift die Ersatzantwort).
 */
export function parseAnswer(raw: string, req: ThoughtRequest): ThoughtAnswer | null {
  const cleaned = raw.replace(/```(?:json)?/gi, '').trim();
  const block = extractJsonObject(cleaned);
  const obj = (block && tryParse(block)) || regexFields(cleaned);

  const thought = cleanThought(pick(obj, THOUGHT_KEYS));

  if (req.choices.length > 0) {
    const choice = matchChoice(pick(obj, CHOICE_KEYS), req.choices);
    if (!choice) return null;
    return { choice, thought: thought ?? req.fallback.thought, name: null };
  }

  if (req.wantsName) {
    const name = sanitizeName(pick(obj, NAME_KEYS), 24, req.kind !== 'statue');
    if (!name) return null;
    return { choice: null, name, thought: thought ?? req.fallback.thought };
  }

  // Tagebuch: notfalls den Rohtext als Gedanken nehmen, wenn er nicht nach JSON aussieht.
  const diary = thought ?? (cleaned.includes('{') ? null : cleanThought(cleaned));
  if (!diary) return null;
  return { choice: null, name: null, thought: diary };
}
