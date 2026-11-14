import type { ActionKind, Needs, Personality } from '../../shared/types.js';

export interface NeedContext {
  action: ActionKind;
  /** Arbeitet die Figur gerade am Ziel (statt zu laufen)? */
  working: boolean;
  child: boolean;
  /** Schläft in einer Hütte */
  inHut: boolean;
  /** In der Nähe einer Feuerstelle */
  nearFire: boolean;
  /** Wiederholt dieselbe Tätigkeit schon länger */
  monotony: number;
}

const clamp01 = (v: number): number => (v < 0 ? 0 : v > 1 ? 1 : v);

/** Grundraten pro Tick */
export const RATES = {
  hunger: 0.0016,
  energyAwake: 0.0011,
  energySleep: 0.006,
  energySleepHut: 0.009,
  loneliness: 0.0007,
  boredom: 0.0009,
  meaning: 0.00025,
} as const;

/**
 * Verändert die Bedürfnisse einer Figur für einen Tick.
 * Reine Funktion: gibt ein neues Objekt zurück.
 */
export function updateNeeds(needs: Needs, p: Personality, ctx: NeedContext): Needs {
  const n = { ...needs };
  const sleeping = ctx.action === 'sleep' && ctx.working;

  n.hunger += RATES.hunger * (ctx.child ? 0.8 : 1) * (sleeping ? 0.5 : 1);

  if (sleeping) {
    n.energy += ctx.inHut ? RATES.energySleepHut : RATES.energySleep;
  } else {
    n.energy -= RATES.energyAwake * (ctx.action === 'idle' ? 0.3 : 1);
  }

  // Einsamkeit wächst bei geselligen Figuren schneller.
  if (ctx.action === 'talk' && ctx.working) {
    n.loneliness -= ctx.nearFire ? 0.012 : 0.008;
  } else if (!sleeping) {
    n.loneliness += RATES.loneliness * (0.4 + p.sociability) * (ctx.nearFire ? 0.6 : 1);
  }

  // Langeweile wächst bei Neugierigen schneller, Monotonie verstärkt sie.
  if (!sleeping) {
    let boredomDelta = RATES.boredom * (0.4 + p.curiosity) * (1 + ctx.monotony);
    if (ctx.working) {
      if (ctx.action === 'explore') boredomDelta = -0.03;
      else if (ctx.action === 'talk') boredomDelta = -0.004;
      else if (ctx.action === 'build') boredomDelta = -0.003;
      else if (ctx.action === 'idle') boredomDelta *= 1.5 - p.melancholy;
    }
    n.boredom += boredomDelta;
  }

  // Sinn schwindet langsam, bei melancholischen Figuren schneller.
  n.meaning -= RATES.meaning * (0.5 + p.melancholy);
  if (ctx.working) {
    if (ctx.action === 'build') n.meaning += 0.0015;
    else if (ctx.action === 'talk') n.meaning += 0.0006;
    else if (ctx.action === 'explore') n.meaning += 0.0015;
    else if (ctx.action === 'idle') n.meaning += 0.0004 * p.melancholy;
  }

  n.hunger = clamp01(n.hunger);
  n.energy = clamp01(n.energy);
  n.loneliness = clamp01(n.loneliness);
  n.boredom = clamp01(n.boredom);
  n.meaning = clamp01(n.meaning);
  return n;
}

/** Gesundheitsänderung pro Tick abhängig von den Bedürfnissen. */
export function healthDelta(needs: Needs): number {
  let d = 0;
  if (needs.hunger >= 0.95) d -= 0.004;
  if (needs.energy <= 0.03) d -= 0.002;
  if (d === 0 && needs.hunger < 0.6 && needs.energy > 0.25) d = 0.001;
  return d;
}
