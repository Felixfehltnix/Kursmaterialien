import type { ActionKind, Needs, Personality } from '../../shared/types.js';
import { Rng } from './rng.js';

/** Was eine Figur über ihre Lage weiß, wenn sie eine Entscheidung trifft. */
export interface Perception {
  child: boolean;
  isNight: boolean;
  /** Essbares im eigenen Inventar */
  food: number;
  /** Essen im Lager der Siedlung erreichbar */
  sharedFood: boolean;
  /** Jemand Wachen in Sprechweite */
  talkPartnerNearby: boolean;
  /** Ein Bauvorhaben ist bezahlbar oder es gibt eine Baustelle zum Weiterbauen */
  canBuild: boolean;
  /** Fehlende Menge Holz/Stein für das nächste Bauvorhaben */
  woodNeeded: number;
  stoneNeeded: number;
  /** Tragegrenze erreicht */
  woodFull: boolean;
  stoneFull: boolean;
  /** Letzte Aktion und wie oft sie wiederholt wurde */
  lastAction: ActionKind;
  sameActionCount: number;
}

export interface ScoredAction {
  kind: ActionKind;
  score: number;
}

const CHILD_ACTIONS: ReadonlySet<ActionKind> = new Set(['wander', 'explore', 'forage', 'fish', 'eat', 'sleep', 'talk', 'idle']);

/**
 * Bewertet alle Aktionen aus Bedürfnissen und Persönlichkeit (ohne Zufall).
 * Werte liegen grob zwischen 0 und 2.
 */
export function scoreActions(n: Needs, p: Personality, per: Perception): ScoredAction[] {
  const s: Record<ActionKind, number> = {
    wander: 0,
    explore: 0,
    gatherWood: 0,
    gatherStone: 0,
    fish: 0,
    forage: 0,
    eat: 0,
    sleep: 0,
    talk: 0,
    idle: 0,
    build: 0,
  };
  const awake = per.isNight ? 0.5 : 1;
  const fit = Math.min(1, n.energy * 1.5) * (1 - n.hunger * 0.6);
  const lowFood = per.food < 2 ? 1 : per.food < 5 ? 0.4 : 0;

  // Essen: nur mit Vorrat, stark ansteigend mit Hunger.
  if (per.food > 0 || per.sharedFood) s.eat = n.hunger > 0.3 ? Math.pow(n.hunger, 1.4) * 1.8 : 0;

  // Nahrung beschaffen: Hunger ohne Vorrat, oder Fleiß legt Vorräte an.
  s.fish = (n.hunger * 1.1 * lowFood + p.diligence * 0.25 * lowFood + 0.03) * awake;
  s.forage = (n.hunger * 1.0 * lowFood + 0.03) * awake;

  // Schlafen: Müdigkeit, nachts deutlich attraktiver.
  if (n.energy < 0.9) {
    s.sleep = Math.pow(1 - n.energy, 2) * 1.6 + (per.isNight ? 0.45 * (1 - n.energy * 0.7) : -0.15);
  }

  // Arbeiten am Fortschritt.
  if (per.woodNeeded > 0 && !per.woodFull) s.gatherWood = (0.15 + p.diligence * 0.55) * fit * awake;
  else if (!per.woodFull) s.gatherWood = p.diligence * 0.12 * fit * awake;
  if (per.stoneNeeded > 0 && !per.stoneFull) s.gatherStone = (0.1 + p.diligence * 0.5) * fit * awake;
  if (per.canBuild) s.build = (0.35 + p.diligence * 0.5 + (1 - n.meaning) * 0.5) * fit * awake;

  // Erkunden gegen Langeweile, besonders für Neugierige.
  s.explore = (p.curiosity * 0.6 * (0.3 + n.boredom) + (1 - n.meaning) * 0.15) * fit * awake;
  s.wander = (0.08 + n.boredom * 0.12) * awake;

  // Reden gegen Einsamkeit.
  if (per.talkPartnerNearby) s.talk = (n.loneliness * (0.4 + p.sociability) * 1.2 + p.sociability * 0.1) * awake;

  // Nichts tun: melancholisch oder müde.
  s.idle = 0.04 + p.melancholy * 0.22 + (1 - n.energy) * 0.15;

  // Monotonie: wer dasselbe lange macht, hat irgendwann genug davon.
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

/**
 * Bewertet die Aktionen und sortiert sie absteigend. Etwas Zufall
 * (±`noise` relativ) sorgt dafür, dass Figuren nicht vorhersehbar handeln.
 */
export function rankActions(n: Needs, p: Personality, per: Perception, rng: Rng, noise = 0.15): ScoredAction[] {
  const scored = scoreActions(n, p, per).map((a) => ({
    kind: a.kind,
    score: a.score * (1 + (rng.next() * 2 - 1) * noise),
  }));
  scored.sort((a, b) => b.score - a.score);
  return scored;
}
