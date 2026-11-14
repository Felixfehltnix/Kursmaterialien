// Robuster Parser für die (oft unsauberen) Antworten kleiner Modelle.

import type { InventionKind, Material, MaterialMap, Personality, Purpose, WishTopic } from '../../shared/types.js';
import { PURPOSE_EMOJI, WISH_TOPICS } from '../../shared/types.js';
import type { IdeaSpec } from '../sim/physics.js';
import type { ThoughtAnswer, ThoughtRequest, WishSpec } from '../sim/thoughts.js';

const CHOICE_KEYS = ['wahl', 'entscheidung', 'absicht', 'decision', 'choice', 'antwort'];
const THOUGHT_KEYS = ['gedanke', 'gedanken', 'thought', 'emoji', 'emojis'];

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
  // Abgeschnittene Antwort: offene Strings und Objekte schließen
  let tail = raw.slice(start);
  if (inString) tail += '"';
  return tail + '}'.repeat(Math.max(1, depth));
}

function tryParse(text: string): Record<string, unknown> | null {
  const attempts = [
    text,
    text.replace(/,\s*([}\]])/g, '$1'),
    text.replace(/'/g, '"').replace(/,\s*([}\]])/g, '$1'),
    text.replace(/([{,]\s*)([A-Za-zäöüÄÖÜß_]+)\s*:/g, '$1"$2":').replace(/,\s*([}\]])/g, '$1'),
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

function lowerKeys(obj: Record<string, unknown>): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(obj)) out[k.toLowerCase()] = v;
  return out;
}

function pickString(obj: Record<string, unknown>, keys: string[]): string | null {
  for (const k of keys) {
    const v = obj[k];
    if (typeof v === 'string' && v.trim()) return v.trim();
  }
  return null;
}

/** Bringt eine Entscheidung auf eine der erlaubten Optionen. */
export function matchChoice(value: string | null, choices: string[]): string | null {
  if (!value) return null;
  const v = value.toLowerCase().trim().replace(/[".!]/g, '');
  for (const c of choices) if (v === c.toLowerCase()) return c;
  for (const c of choices) if (v.includes(c.toLowerCase()) || (v.length >= 4 && c.toLowerCase().startsWith(v))) return c;
  const first = v.split(/\s+/)[0];
  for (const c of choices) if (first.length >= 4 && c.toLowerCase().includes(first)) return c;
  return null;
}

const EMOJI_RE = /\p{Extended_Pictographic}(?:️)?(?:‍\p{Extended_Pictographic}(?:️)?)*/gu;

/** Behält nur Emojis (die Figuren haben keine Sprache), höchstens `max` Stück. */
export function onlyEmojis(value: string | null, max = 5): string | null {
  if (!value) return null;
  const found = value.match(EMOJI_RE);
  if (!found || found.length === 0) return null;
  return found.slice(0, max).join('');
}

const MATERIAL_WORDS: [RegExp, Material][] = [
  [/^(holz|äste|ast|stock|stöcke|zweig|wood|stamm|baum)/, 'wood'],
  [/^(stein|steine|fels|kiesel|stone|rock)/, 'stone'],
  [/^(faser|fasern|gras|schilf|ranke|ranken|fiber|seil|blätter|blatt|halm)/, 'fiber'],
  [/^(fisch|fische|fish)/, 'fish'],
  [/^(beere|beeren|berries|berry|frucht|früchte)/, 'berries'],
];
const KIND_WORDS: [RegExp, InventionKind][] = [
  [/^(bauwerk|gebäude|bau|structure|haus|hütte)/, 'structure'],
  [/^(werkzeug|tool|gerät|gegenstand)/, 'tool'],
  [/^(essen|speise|nahrung|food|gericht|mahlzeit)/, 'food'],
];
const PURPOSE_WORDS: [RegExp, Purpose][] = [
  [/^(verteidigung|schutzwall|wall|mauer|palisade|zaun|schild|rüstung|abwehr|defense)/, 'defense'],
  [/^(waffe|kampf|speer|keule|jagd|weapon|krieg)/, 'weapon'],
  [/^(schutz|unterschlupf|shelter|kleidung|dach)/, 'shelter'],
  [/^(wärme|waerme|feuer|warmth|heat)/, 'warmth'],
  [/^(lager|vorrat|storage|aufbewahr)/, 'storage'],
  [/^(fisch|angel|fishing)/, 'fishing'],
  [/^(sammeln|ernte|gathering|schneiden|hacken)/, 'gathering'],
  [/^(tragen|transport|carrying|korb)/, 'carrying'],
  [/^(gemeinschaft|treff|community|versammlung)/, 'community'],
  [/^(schönheit|schoenheit|schmuck|kunst|beauty|deko)/, 'beauty'],
  [/^(nahrung|essen|food|kochen|garten|beet)/, 'food'],
];

function matchWord<T>(value: unknown, table: [RegExp, T][]): T | null {
  if (typeof value !== 'string') return null;
  const v = value.toLowerCase().trim();
  for (const [re, out] of table) if (re.test(v)) return out;
  return null;
}

/** Liest eine Idee. Unbekannte Materialien werden verworfen; die Physik bewertet später. */
export function parseIdea(obj: Record<string, unknown>): IdeaSpec | null {
  const kind = matchWord(obj.art ?? obj.kind ?? obj.typ, KIND_WORDS);
  const purpose = matchWord(obj.zweck ?? obj.purpose ?? obj.ziel, PURPOSE_WORDS);
  if (!kind || !purpose) return null;
  const rawMats = obj.materialien ?? obj.material ?? obj.materials;
  const materials: MaterialMap = {};
  if (rawMats && typeof rawMats === 'object' && !Array.isArray(rawMats)) {
    for (const [k, v] of Object.entries(rawMats as Record<string, unknown>)) {
      const m = matchWord(k, MATERIAL_WORDS);
      const n = typeof v === 'number' ? v : Number(v);
      if (m && Number.isFinite(n) && n > 0) materials[m] = (materials[m] ?? 0) + Math.min(20, Math.round(n));
    }
  } else if (Array.isArray(rawMats)) {
    // ["holz", "stein"] -> je 3 Einheiten
    for (const k of rawMats) {
      const m = matchWord(k, MATERIAL_WORDS);
      if (m) materials[m] = (materials[m] ?? 0) + 3;
    }
  }
  if (Object.keys(materials).length === 0) return null;
  const emoji = onlyEmojis(typeof obj.emoji === 'string' ? obj.emoji : null, 1) ?? PURPOSE_EMOJI[purpose];
  return { emoji, kind, purpose, materials };
}

function num(v: unknown): number | null {
  const n = typeof v === 'number' ? v : typeof v === 'string' ? Number(v.replace(',', '.')) : NaN;
  if (!Number.isFinite(n)) return null;
  // 0–10 oder 0–100 auf 0–1 bringen
  const scaled = n > 10 ? n / 100 : n > 1 ? n / 10 : n;
  return Math.max(0, Math.min(1, scaled));
}

export function parseTraits(obj: Record<string, unknown>, fallbackTemper = 0.4): Personality | null {
  const curiosity = num(obj.neugier ?? obj.curiosity);
  const diligence = num(obj['fleiß'] ?? obj.fleiss ?? obj.diligence);
  const sociability = num(obj.geselligkeit ?? obj.sociability);
  const melancholy = num(obj.melancholie ?? obj.melancholy);
  const temper = num(obj.reizbarkeit ?? obj.temper ?? obj.jähzorn ?? obj.aggression);
  if (curiosity === null || diligence === null || sociability === null || melancholy === null) return null;
  return { curiosity, diligence, sociability, melancholy, temper: temper ?? fallbackTemper };
}

/** Liest einen Wunsch an die Schöpfer. */
export function parseWish(obj: Record<string, unknown>, fallbackEmojis: string): WishSpec | null {
  const raw = obj.wunsch ?? obj.wish ?? obj.idee ?? obj.text;
  if (typeof raw !== 'string') return null;
  const text = raw.replace(/\s+/g, ' ').replace(/^["„“'\s]+|["“”'\s]+$/g, '').trim();
  if (text.length < 4) return null;
  const rawTopic = obj.thema ?? obj.topic;
  const topicRaw = typeof rawTopic === 'string' ? rawTopic.toLowerCase().trim() : '';
  const topic: WishTopic =
    WISH_TOPICS.find((t) => topicRaw.startsWith(t.slice(0, 4))) ??
    (topicRaw.startsWith('faehig') ? 'fähigkeit' : topicRaw.startsWith('schoen') ? 'schönheit' : 'sonstiges');
  const rawEmoji = obj.emojis ?? obj.emoji;
  const emojis = onlyEmojis(typeof rawEmoji === 'string' ? rawEmoji : null, 3) ?? fallbackEmojis;
  return { text: text.slice(0, 160), emojis, topic };
}

/**
 * Wandelt eine Modellantwort in eine Antwort für die Simulation um.
 * Gibt null zurück, wenn sie unbrauchbar ist (dann greift die Ersatzantwort).
 */
export function parseAnswer(raw: string, req: ThoughtRequest): ThoughtAnswer | null {
  const cleaned = raw.replace(/```(?:json)?/gi, '').trim();
  const block = extractJsonObject(cleaned);
  const parsed = (block && tryParse(block)) || regexFields(cleaned);
  const obj = lowerKeys(parsed);
  const thought = onlyEmojis(pickString(obj, THOUGHT_KEYS)) ?? req.fallback.thought;

  switch (req.kind) {
    case 'intent':
    case 'love':
    case 'reaction': {
      const choice = matchChoice(pickString(obj, CHOICE_KEYS), req.choices);
      if (!choice) return null;
      return { choice, thought, idea: null, traits: null };
    }
    case 'idea': {
      const idea = parseIdea(obj);
      if (!idea) return null;
      return { choice: null, thought: onlyEmojis(pickString(obj, ['gedanke', 'gedanken', 'thought'])) ?? `💡${idea.emoji}`, idea, traits: null };
    }
    case 'traits': {
      const traits = parseTraits(obj, req.fallback.traits?.temper ?? 0.4);
      if (!traits) return null;
      return { choice: null, thought, idea: null, traits, faith: num(obj.glaube ?? obj.faith) };
    }
    case 'wish': {
      const wish = parseWish(obj, req.fallback.wish?.emojis ?? '✨');
      if (!wish) return null;
      return { choice: null, thought: `🙏${wish.emojis}`, idea: null, traits: null, wish };
    }
  }
}
