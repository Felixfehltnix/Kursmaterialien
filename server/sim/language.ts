// Entstehende Sprache ("Naming Game").
//
// Figuren starten ohne Wörter und zeigen nur Emojis. Wer über etwas reden will
// und kein Wort dafür hat, erfindet manchmal eines aus seinen Lautvorlieben.
// Der Zuhörer übernimmt es; erfolgreiche Wörter werden stärker, Konkurrenten
// verschwinden. So entsteht ein gemeinsamer Wortschatz – getrennte Gruppen
// entwickeln eigene Dialekte.

import { Rng } from './rng.js';

export interface Concept {
  id: string;
  emoji: string;
}

/** Grundbegriffe, über die man ohne Erfindungen reden kann. */
export const BASE_CONCEPTS: readonly Concept[] = [
  { id: 'food', emoji: '🍖' },
  { id: 'fish', emoji: '🐟' },
  { id: 'berries', emoji: '🫐' },
  { id: 'wood', emoji: '🪵' },
  { id: 'stone', emoji: '🪨' },
  { id: 'fiber', emoji: '🌾' },
  { id: 'water', emoji: '💧' },
  { id: 'sleep', emoji: '😴' },
  { id: 'love', emoji: '❤️' },
  { id: 'friend', emoji: '🤝' },
  { id: 'child', emoji: '👶' },
  { id: 'home', emoji: '🏠' },
  { id: 'night', emoji: '🌙' },
  { id: 'sun', emoji: '☀️' },
  { id: 'come', emoji: '👋' },
  { id: 'good', emoji: '😊' },
  { id: 'bad', emoji: '😞' },
  { id: 'far', emoji: '🧭' },
  { id: 'idea', emoji: '💡' },
];

const BASE_BY_ID = new Map(BASE_CONCEPTS.map((c) => [c.id, c]));

export function conceptEmoji(id: string, inventionEmoji?: (invId: number) => string | undefined): string {
  if (id.startsWith('inv:')) return inventionEmoji?.(Number(id.slice(4))) ?? '❔';
  return BASE_BY_ID.get(id)?.emoji ?? '❔';
}

export interface WordEntry {
  w: string;
  s: number;
}

/** Wortschatz: Begriff -> bekannte Wörter mit Stärke (höchstens 3 pro Begriff) */
export type Lexicon = Record<string, WordEntry[]>;

/** Lautvorlieben einer Figur, werden mit leichter Abweichung vererbt. */
export interface Phonology {
  c: string[];
  v: string[];
}

const ALL_C = ['b', 'd', 'f', 'g', 'h', 'k', 'l', 'm', 'n', 'p', 'r', 's', 't', 'v', 'w', 'z'];
const ALL_V = ['a', 'e', 'i', 'o', 'u'];

export function randomPhonology(rng: Rng): Phonology {
  const c = new Set<string>();
  while (c.size < 6) c.add(rng.pick(ALL_C));
  const v = new Set<string>();
  while (v.size < 3) v.add(rng.pick(ALL_V));
  return { c: [...c], v: [...v] };
}

/** Kinder übernehmen eine Mischung der Laute ihrer Eltern, selten kommt ein neuer hinzu. */
export function inheritPhonology(rng: Rng, a: Phonology, b: Phonology): Phonology {
  const mix = (x: string[], y: string[], all: string[], size: number): string[] => {
    const pool = [...new Set([...x, ...y])];
    const out = new Set<string>();
    while (out.size < Math.min(size, pool.length)) out.add(rng.pick(pool));
    if (rng.chance(0.15)) out.add(rng.pick(all));
    return [...out];
  };
  return { c: mix(a.c, b.c, ALL_C, 6), v: mix(a.v, b.v, ALL_V, 3) };
}

export function makeWord(rng: Rng, p: Phonology, syllables = rng.int(1, 2)): string {
  let w = '';
  for (let i = 0; i < syllables; i++) w += rng.pick(p.c) + rng.pick(p.v);
  // Manchmal ein Endlaut
  if (rng.chance(0.25)) w += rng.pick(p.c.filter((c) => 'mnlrs'.includes(c)).concat(['n']));
  return w;
}

export function makeName(rng: Rng, p: Phonology): string {
  const w = makeWord(rng, p, rng.int(2, 3));
  return w.charAt(0).toUpperCase() + w.slice(1);
}

/** Stärkstes Wort für einen Begriff oder null. */
export function bestWord(lex: Lexicon, concept: string): string | null {
  const list = lex[concept];
  if (!list || list.length === 0) return null;
  let best = list[0];
  for (const e of list) if (e.s > best.s) best = e;
  return best.w;
}

function strengthen(lex: Lexicon, concept: string, word: string, amount: number): void {
  const list = (lex[concept] ??= []);
  const e = list.find((x) => x.w === word);
  if (e) e.s = Math.min(1, e.s + amount);
  else {
    list.push({ w: word, s: Math.min(1, amount) });
    if (list.length > 3) {
      list.sort((a, b) => b.s - a.s);
      list.length = 3;
    }
  }
}

/** Erfolg: dieses Wort gewinnt, Konkurrenten werden schwächer (laterale Hemmung). */
function settle(lex: Lexicon, concept: string, word: string): void {
  const list = (lex[concept] ??= []);
  for (const e of list) e.s = e.w === word ? Math.min(1, e.s + 0.2) : e.s - 0.25;
  if (!list.some((e) => e.w === word)) list.push({ w: word, s: 0.5 });
  lex[concept] = list.filter((e) => e.s > 0);
}

export interface SpeakResult {
  /** Darstellung, z. B. "buta🐟 kel😋" */
  text: string;
  /** Wurde mindestens ein Wort erfolgreich verstanden? */
  understood: boolean;
  /** Anteil der Begriffe, die beide mit demselben Wort benennen */
  shared: number;
}

/**
 * Eine Äußerung über einen oder mehrere Begriffe.
 * Verändert die Wortschätze von Sprecher und Zuhörer.
 */
export function speak(
  rng: Rng,
  speaker: { lexicon: Lexicon; phonology: Phonology; personality: { curiosity: number } },
  listener: { lexicon: Lexicon },
  concepts: string[],
  emojiOf: (concept: string) => string,
): SpeakResult {
  const parts: string[] = [];
  let understood = false;
  let shared = 0;
  for (const concept of concepts) {
    const emoji = emojiOf(concept);
    let word = bestWord(speaker.lexicon, concept);
    if (!word && rng.chance(0.25 + speaker.personality.curiosity * 0.35)) {
      word = makeWord(rng, speaker.phonology);
      strengthen(speaker.lexicon, concept, word, 0.3);
    }
    if (!word) {
      // Ohne Wort: nur zeigen (Emoji)
      parts.push(emoji);
      continue;
    }
    const listenerWords = listener.lexicon[concept] ?? [];
    if (listenerWords.some((e) => e.w === word)) {
      settle(speaker.lexicon, concept, word);
      settle(listener.lexicon, concept, word);
      understood = true;
      shared++;
    } else {
      // Zuhörer lernt das Wort (zeigt mit dem Finger -> Bedeutung über das Emoji)
      strengthen(listener.lexicon, concept, word, 0.3);
      const own = speaker.lexicon[concept]?.find((e) => e.w === word);
      if (own) own.s = Math.max(0.05, own.s - 0.05);
    }
    parts.push(word + emoji);
  }
  return { text: parts.join(' '), understood, shared: concepts.length ? shared / concepts.length : 0 };
}

/** Wie viele Begriffe zwei Figuren mit demselben stärksten Wort benennen. */
export function sharedWords(a: Lexicon, b: Lexicon): number {
  let n = 0;
  for (const concept of Object.keys(a)) {
    const wa = bestWord(a, concept);
    if (wa && wa === bestWord(b, concept)) n++;
  }
  return n;
}

/** Wortschatz eines Kindes: übernimmt die stärksten Wörter der Eltern. */
export function inheritLexicon(a: Lexicon, b: Lexicon): Lexicon {
  const out: Lexicon = {};
  for (const src of [a, b]) {
    for (const [concept, list] of Object.entries(src)) {
      for (const e of list) if (e.s >= 0.4) strengthen(out, concept, e.w, e.s * 0.6);
    }
  }
  return out;
}

/** Entfernt Begriffe, die es nicht mehr gibt (z. B. vergessene Erfindungen). */
export function pruneLexicon(lex: Lexicon, keep: (concept: string) => boolean): void {
  for (const k of Object.keys(lex)) if (!keep(k)) delete lex[k];
}
