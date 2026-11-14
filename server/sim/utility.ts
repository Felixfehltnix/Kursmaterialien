import type { ActionKind, Needs, Personality } from '../../shared/types.js';
import { Rng } from './rng.js';

/** Was eine Figur über ihre Lage weiß, wenn sie eine Entscheidung trifft. */
export interface Perception {
  child: boolean;
  isNight: boolean;
  /** Essbares (roh und zubereitet) im eigenen Besitz */
  food: number;
  /** Essen im Lager der Siedlung erreichbar */
  sharedFood: boolean;
  /** Jemand Wachen in der Nähe */
  talkPartnerNearby: boolean;
  /** Projekt: Bauwerk/Werkzeug/Essen, für das Material fehlt bzw. bereitliegt */
  projectKind: 'structure' | 'tool' | 'food' | null;
  /** Einheiten Material, die für das Projekt noch fehlen */
  materialsMissing: number;
  /** Es gibt eine Baustelle zum Weiterbauen oder das Projekt ist bezahlbar */
  canBuild: boolean;
  canCraft: boolean;
  /** Tragegrenze für das gebrauchte Material erreicht */
  carryFull: boolean;
  /** Stärkster Groll gegen jemanden in der Nähe (0 = keiner, 1 = Todfeind) */
  enemyHate: number;
  /** Ein hungriger Freund in der Nähe (zum Teilen) */
  hungryFriendNearby: boolean;
  /** Jemand in der Nähe hat Essen (zum Wegnehmen) */
  stealTargetNearby: boolean;
  /** Glaube 0–1 und wie schwer es die Figur gerade hat 0–1 */
  faith: number;
  hardship: number;
  /** Absicht (vom LLM) */
  intent: ActionKind | null;
  lastAction: ActionKind;
  sameActionCount: number;
}

export interface ScoredAction {
  kind: ActionKind;
  score: number;
}

const CHILD_ACTIONS: ReadonlySet<ActionKind> = new Set([
  'wander',
  'explore',
  'forage',
  'fish',
  'eat',
  'sleep',
  'talk',
  'idle',
  'flee',
  'give',
  'pray',
]);
/** Wer weniger glaubt, betet nicht. */
const BELIEVER = 0.3;
/** Reflexe: Absichten überstimmen sie nicht. */
const INTENT_BONUS = 0.6;

/**
 * Bewertet alle Aktionen aus Bedürfnissen, Persönlichkeit und Absicht (ohne Zufall).
 * Werte liegen grob zwischen 0 und 2.
 */
export function scoreActions(n: Needs, p: Personality, per: Perception): ScoredAction[] {
  const s: Record<ActionKind, number> = {
    wander: 0,
    explore: 0,
    gather: 0,
    fish: 0,
    forage: 0,
    eat: 0,
    sleep: 0,
    talk: 0,
    idle: 0,
    think: 0,
    build: 0,
    craft: 0,
    fight: 0,
    flee: 0,
    steal: 0,
    give: 0,
    raid: 0,
    pray: 0,
  };
  const awake = per.isNight ? 0.5 : 1;
  const fit = Math.min(1, n.energy * 1.5) * (1 - n.hunger * 0.6);
  const lowFood = per.food < 2 ? 1 : per.food < 5 ? 0.4 : 0;

  // Reflex: essen bei Hunger
  if (per.food > 0 || per.sharedFood) s.eat = n.hunger > 0.3 ? Math.pow(n.hunger, 1.4) * 1.8 : 0;

  // Nahrung beschaffen
  s.fish = (n.hunger * 1.1 * lowFood + p.diligence * 0.2 * lowFood + 0.03) * awake;
  s.forage = (n.hunger * 1.0 * lowFood + 0.03) * awake;

  // Reflex: schlafen bei Müdigkeit, nachts eher
  if (n.energy < 0.9) {
    s.sleep = Math.pow(1 - n.energy, 2) * 1.6 + (per.isNight ? 0.45 * (1 - n.energy * 0.7) : -0.15);
  }

  // Projekt: Material sammeln, bauen, herstellen
  if (per.projectKind && per.materialsMissing > 0 && !per.carryFull) {
    s.gather = (0.2 + p.diligence * 0.5) * fit * awake;
  } else if (!per.carryFull) {
    s.gather = p.diligence * 0.1 * fit * awake;
  }
  if (per.canBuild) s.build = (0.4 + p.diligence * 0.5 + (1 - n.meaning) * 0.4) * fit * awake;
  if (per.canCraft) s.craft = (0.4 + p.diligence * 0.4 + (1 - n.meaning) * 0.3) * fit * awake;

  // Nachdenken: Neugier, Langeweile, fehlender Sinn
  s.think = (p.curiosity * 0.25 + n.boredom * 0.15 + (1 - n.meaning) * 0.15) * fit * awake;

  s.explore = (p.curiosity * 0.6 * (0.3 + n.boredom) + (1 - n.meaning) * 0.1) * fit * awake;
  s.wander = (0.08 + n.boredom * 0.12) * awake;
  if (per.talkPartnerNearby) s.talk = (n.loneliness * (0.4 + p.sociability) * 1.2 + p.sociability * 0.1) * awake;
  s.idle = 0.04 + p.melancholy * 0.22 + (1 - n.energy) * 0.15;

  // Soziales: Groll kann in Gewalt umschlagen, Hunger in Diebstahl, Zuneigung in Teilen
  if (per.enemyHate > 0.55) s.fight = p.temper * (per.enemyHate - 0.45) * 1.6 * fit * awake;
  if (per.stealTargetNearby && per.food === 0 && n.hunger > 0.6) {
    s.steal = (n.hunger - 0.5) * (0.4 + p.temper * 0.5) * (1 - p.diligence * 0.4) * 1.4 * awake;
  }
  if (per.hungryFriendNearby && per.food >= 3) s.give = p.sociability * 0.45 * awake;

  // Beten: nur wer glaubt, und vor allem in schweren Zeiten oder am Abend
  if (per.faith >= BELIEVER) s.pray = per.faith * (0.05 + per.hardship * 0.45) * (per.isNight ? 0.6 : 1);

  // Absicht: kräftiger Schub, solange sie machbar ist
  if (per.intent && !(per.child && !CHILD_ACTIONS.has(per.intent))) {
    const feasible =
      (per.intent !== 'build' || per.canBuild || per.materialsMissing > 0) &&
      (per.intent !== 'craft' || per.canCraft || per.materialsMissing > 0) &&
      (per.intent !== 'talk' || per.talkPartnerNearby) &&
      (per.intent !== 'eat' || per.food > 0 || per.sharedFood);
    if (feasible) {
      // Bauen/Herstellen ohne Material heißt erst einmal sammeln
      const target =
        (per.intent === 'build' && !per.canBuild) || (per.intent === 'craft' && !per.canCraft) ? 'gather' : per.intent;
      s[target] += INTENT_BONUS * awake;
    }
  }

  // Monotonie
  if (per.sameActionCount > 3 && per.lastAction !== 'eat' && per.lastAction !== 'sleep') {
    s[per.lastAction] *= Math.max(0.4, 1 - (per.sameActionCount - 3) * 0.08);
  }

  const result: ScoredAction[] = [];
  for (const kind of Object.keys(s) as ActionKind[]) {
    if (per.child && !CHILD_ACTIONS.has(kind)) continue;
    if (s[kind] > 0) result.push({ kind, score: s[kind] });
  }
  return result;
}

/** Sortiert die bewerteten Aktionen absteigend, mit etwas Zufall (±noise relativ). */
export function rankActions(n: Needs, p: Personality, per: Perception, rng: Rng, noise = 0.15): ScoredAction[] {
  const scored = scoreActions(n, p, per).map((a) => ({
    kind: a.kind,
    score: a.score * (1 + (rng.next() * 2 - 1) * noise),
  }));
  scored.sort((a, b) => b.score - a.score);
  return scored;
}
