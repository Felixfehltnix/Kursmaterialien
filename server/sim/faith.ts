// Glaube und Gebete: Wer an die Schöpfer der Welt glaubt, betet in schweren
// Zeiten und äußert dabei Wünsche. Diese Wünsche sind Ideen für uns – die
// Schöpfer – und werden gesammelt. Wer nicht glaubt, betet nie.
//
// Beten hat keine übernatürliche Wirkung. Es tröstet die Betenden (Sinn,
// weniger Einsamkeit), und Glaube verbreitet sich – oder schwindet – im Gespräch.

import type { WishTopic, WishView } from '../../shared/types.js';
import { WISH_TOPICS } from '../../shared/types.js';
import { Agent, addMemory } from './agent.js';
import { DAY_TICKS } from './config.js';
import type { WishSpec } from './thoughts.js';
import type { World } from './world.js';

/** Ab hier gilt eine Figur als gläubig genug, um zu beten. */
export const BELIEVER = 0.3;
/** Höchstzahl gespeicherter, verschiedener Wünsche */
export const MAX_WISHES = 300;

export interface Wish extends WishView {
  /** Schlüssel zum Zusammenfassen gleicher Wünsche */
  key: string;
}

const clamp01 = (v: number): number => (v < 0 ? 0 : v > 1 ? 1 : v);

/** Glaube erster Siedler: viele zweifeln, manche sind fromm (zweigipflig). */
export function randomFaith(w: World): number {
  return w.rng.chance(0.35) ? w.rng.range(0, 0.25) : w.rng.range(0.3, 1);
}

/** Kinder übernehmen den Glauben ihrer Eltern – manche lehnen sich dagegen auf. */
export function inheritFaith(w: World, a: number, b: number): number {
  const parents = (a + b) / 2;
  if (w.rng.chance(0.15)) return clamp01(1 - parents + w.rng.gauss() * 0.1);
  return clamp01(parents + w.rng.gauss() * 0.22);
}

/** Wie schwer hat es die Figur gerade? 0–1 */
export function hardship(a: Agent): number {
  let fear = 0;
  for (const v of Object.values(a.relations)) fear = Math.max(fear, -v);
  return Math.max(a.needs.hunger, 1 - a.needs.meaning, a.needs.loneliness * 0.8, fear * 0.9, 1 - a.health);
}

/** Abschluss eines Gebets: Trost, und vielleicht ein Wunsch an die Schöpfer. */
export function finishPrayer(w: World, a: Agent, atShrine: boolean): void {
  const comfort = (0.06 + a.faith * 0.06) * (atShrine ? 1.5 : 1);
  a.needs.meaning = Math.min(1, a.needs.meaning + comfort);
  a.needs.loneliness = Math.max(0, a.needs.loneliness - comfort * 0.5);
  // Wer in großer Not betet und nichts geschieht, beginnt zu zweifeln
  const h = hardship(a);
  a.faith = clamp01(a.faith + 0.01 * (1 - h) - 0.03 * h * h);
  w.showBubble(a, '🙏');
  if (a.pendingThought === null && w.tick >= a.wishCooldown) {
    a.wishCooldown = w.tick + DAY_TICKS;
    requestWish(w, a);
  }
}

export function requestWish(w: World, a: Agent): void {
  const fb = fallbackWish(w, a);
  w.requestThought(
    'wish',
    a,
    'Die Figur betet zu den unbekannten Mächten, die diese Welt erschaffen haben. ' +
      'Was wünscht sie sich von ihnen? Der Wunsch soll eine Idee sein, die die Schöpfer in die Welt einbauen könnten ' +
      '(zum Beispiel neue Tiere, Pflanzen, Wetter, Materialien oder Fähigkeiten).',
    [],
    { choice: null, thought: `🙏${fb.emojis}`, idea: null, traits: null, wish: fb },
    { priority: 1 },
  );
}

/** Nimmt einen geäußerten Wunsch auf (gleiche Wünsche werden gezählt). */
export function recordWish(w: World, a: Agent, spec: WishSpec): Wish {
  const text = spec.text.trim().replace(/\s+/g, ' ').slice(0, 160);
  const topic: WishTopic = WISH_TOPICS.includes(spec.topic) ? spec.topic : 'sonstiges';
  const key = `${topic}|${text.toLowerCase().replace(/[^\p{L}\p{N} ]/gu, '')}`;
  let wish = w.wishes.find((x) => x.key === key);
  if (wish) {
    wish.count++;
    wish.lastDay = w.day;
    wish.by = [a.name, ...wish.by.filter((n) => n !== a.name)].slice(0, 5);
  } else {
    wish = {
      id: w.nextIds.wish++,
      key,
      emojis: spec.emojis,
      text,
      topic,
      count: 1,
      firstDay: w.day,
      lastDay: w.day,
      by: [a.name],
    };
    w.wishes.push(wish);
    if (w.wishes.length > MAX_WISHES) {
      // Seltene, alte Wünsche zuerst vergessen
      w.wishes.sort((x, y) => y.count - x.count || y.lastDay - x.lastDay);
      w.wishes.length = MAX_WISHES;
    }
  }
  a.thought = `🙏${spec.emojis}`;
  w.showBubble(a, `🙏${spec.emojis}`);
  addMemory(a, `🙏${spec.emojis}`, `Betete um: ${text}`);
  w.log(`🙏 ${a.name}: ${spec.emojis} ${text}`);
  return wish;
}

/** Glaube färbt im Gespräch ab – in beide Richtungen. */
export function shareBelief(a: Agent, listener: Agent): void {
  const pull = 0.05 * (0.5 + a.personality.sociability);
  listener.faith = clamp01(listener.faith + (a.faith - listener.faith) * pull);
}

// ---------------------------------------------------------------------------
// Regelbasierte Wünsche (Ersatz ohne LLM)
// ---------------------------------------------------------------------------

const TEMPLATES: Record<string, [string, string, WishTopic][]> = {
  hunger: [
    ['🐟🐟🐟', 'Mehr Fische im Wasser, die schneller nachwachsen', 'nahrung'],
    ['🦌', 'Tiere, die man jagen oder halten kann', 'tiere'],
    ['🌾🍞', 'Eine Pflanze, aus der man Brot machen kann', 'nahrung'],
    ['🍎🌳', 'Bäume, die Früchte tragen', 'nahrung'],
  ],
  cold: [
    ['☀️🌙', 'Wärmere Nächte', 'wetter'],
    ['🔥🪨', 'Ein Stein, der lange brennt', 'material'],
    ['🐑', 'Tiere mit Wolle für warme Kleidung', 'tiere'],
  ],
  lonely: [
    ['📯🤝', 'Eine Möglichkeit, Gefährten aus der Ferne zu rufen', 'fähigkeit'],
    ['🐕', 'Ein Tier, das bei einem bleibt', 'tiere'],
    ['🎉', 'Feste, bei denen alle zusammenkommen', 'gemeinschaft'],
  ],
  fear: [
    ['🕊️', 'Ein Ritual, das Streit beendet', 'frieden'],
    ['🧱🛡️', 'Ein Material, aus dem man feste Mauern baut', 'material'],
    ['⚖️', 'Regeln, an die sich alle halten', 'gemeinschaft'],
  ],
  meaning: [
    ['✨🌌', 'Sterne, die man am Himmel deuten kann', 'sinn'],
    ['🎨', 'Farben, mit denen man malen kann', 'schönheit'],
    ['📜', 'Eine Art, Erinnerungen festzuhalten', 'fähigkeit'],
  ],
  boredom: [
    ['🎶', 'Musik und Instrumente', 'fähigkeit'],
    ['🎲', 'Spiele, um die Zeit zu vertreiben', 'fähigkeit'],
    ['⛵', 'Boote, um das Meer zu erkunden', 'fähigkeit'],
  ],
  calm: [
    ['🌧️🫐', 'Regen, damit die Beeren besser wachsen', 'wetter'],
    ['🌸', 'Blumen, die nach Hause duften', 'schönheit'],
    ['🦋', 'Mehr Leben in den Wiesen', 'tiere'],
  ],
};

export function fallbackWish(w: World, a: Agent): WishSpec {
  const n = a.needs;
  let fear = 0;
  for (const v of Object.values(a.relations)) fear = Math.max(fear, -v);
  const options: [string, number][] = [
    ['hunger', n.hunger],
    ['cold', (a.homeId === null ? 0.5 : 0.1) + (w.isNight ? 0.3 : 0)],
    ['lonely', n.loneliness],
    ['fear', fear],
    ['meaning', 1 - n.meaning],
    ['boredom', n.boredom],
    ['calm', 0.25],
  ];
  options.sort((x, y) => y[1] - x[1]);
  const pool = TEMPLATES[options[0][0]];
  const [emojis, text, topic] = w.rng.pick(pool);
  return { emojis, text, topic };
}

/** Wünsche für die Anzeige: häufige und neue zuerst. */
export function wishViews(w: World, limit = 100): WishView[] {
  return [...w.wishes]
    .sort((x, y) => y.count - x.count || y.lastDay - x.lastDay)
    .slice(0, limit)
    .map(({ key: _key, ...view }) => ({ ...view, by: [...view.by] }));
}
