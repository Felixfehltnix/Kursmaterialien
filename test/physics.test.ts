import { describe, expect, it } from 'vitest';
import { evaluateIdea, foodValue, normalizeMaterials, type IdeaSpec } from '../server/sim/physics.js';

const idea = (over: Partial<IdeaSpec>): IdeaSpec => ({ emoji: '⛺', kind: 'structure', purpose: 'shelter', materials: {}, ...over });

describe('evaluateIdea – die Physik entscheidet', () => {
  it('ein Unterstand aus Holz und Stein funktioniert, mehr Material ist stabiler', () => {
    const small = evaluateIdea(idea({ materials: { wood: 4, stone: 1 } }));
    const big = evaluateIdea(idea({ materials: { wood: 8, stone: 4, fiber: 2 } }));
    expect(small.strength).toBeGreaterThan(0);
    expect(big.strength).toBeGreaterThan(small.strength);
  });

  it('ein Unterstand aus Beeren stürzt ein', () => {
    expect(evaluateIdea(idea({ materials: { berries: 10 } })).strength).toBe(0);
  });

  it('Feuer braucht Brennbares', () => {
    expect(evaluateIdea(idea({ purpose: 'warmth', materials: { stone: 10 } })).strength).toBe(0);
    expect(evaluateIdea(idea({ purpose: 'warmth', materials: { wood: 5 } })).strength).toBeGreaterThan(0.5);
  });

  it('ein Werkzeug zum Sammeln braucht Schneide und Griff', () => {
    expect(evaluateIdea(idea({ kind: 'tool', purpose: 'gathering', materials: { wood: 2 } })).strength).toBe(0);
    expect(evaluateIdea(idea({ kind: 'tool', purpose: 'gathering', materials: { stone: 1 } })).strength).toBe(0);
    expect(evaluateIdea(idea({ kind: 'tool', purpose: 'gathering', materials: { stone: 1, wood: 1 } })).strength).toBeGreaterThan(0);
  });

  it('Werkzeuge müssen tragbar sein', () => {
    expect(evaluateIdea(idea({ kind: 'tool', purpose: 'gathering', materials: { stone: 10, wood: 2 } })).strength).toBe(0);
  });

  it('Netze aus Fasern fangen Fische, Steinhaufen nicht', () => {
    expect(evaluateIdea(idea({ kind: 'tool', purpose: 'fishing', materials: { fiber: 4 } })).strength).toBeGreaterThan(0);
    expect(evaluateIdea(idea({ kind: 'tool', purpose: 'fishing', materials: { stone: 3 } })).strength).toBe(0);
  });

  it('Essen muss essbar sein, Vielfalt macht nahrhafter', () => {
    expect(evaluateIdea(idea({ kind: 'food', purpose: 'food', materials: { wood: 3 } })).strength).toBe(0);
    const fish = evaluateIdea(idea({ kind: 'food', purpose: 'food', materials: { fish: 1 } })).strength;
    const mixed = evaluateIdea(idea({ kind: 'food', purpose: 'food', materials: { fish: 1, berries: 1 } })).strength;
    expect(fish).toBeGreaterThan(0);
    expect(mixed).toBeGreaterThan(fish);
    expect(foodValue(fish, true)).toBeGreaterThan(foodValue(fish, false));
  });

  it('lehnt Zwecke ab, die zur Art nicht passen', () => {
    expect(evaluateIdea(idea({ kind: 'food', purpose: 'shelter', materials: { fish: 3 } })).strength).toBe(0);
    expect(evaluateIdea(idea({ kind: 'tool', purpose: 'storage', materials: { wood: 3 } })).strength).toBe(0);
  });

  it('Bauwerke brauchen eine Mindestmenge', () => {
    expect(evaluateIdea(idea({ purpose: 'community', materials: { wood: 2 } })).strength).toBe(0);
  });

  it('mehr Material bedeutet mehr Arbeit', () => {
    const a = evaluateIdea(idea({ materials: { wood: 4 } }));
    const b = evaluateIdea(idea({ materials: { wood: 12 } }));
    expect(b.workTicks).toBeGreaterThan(a.workTicks);
  });
});

describe('Waffen und Verteidigung', () => {
  it('ein Speer braucht Spitze und Griff', () => {
    expect(evaluateIdea(idea({ kind: 'tool', purpose: 'weapon', materials: { wood: 2 } })).strength).toBe(0);
    expect(evaluateIdea(idea({ kind: 'tool', purpose: 'weapon', materials: { wood: 1, stone: 1 } })).strength).toBeGreaterThan(0);
  });

  it('ein Schild muss stabil und gebunden sein, eine Palisade braucht viel Stabiles', () => {
    expect(evaluateIdea(idea({ kind: 'tool', purpose: 'defense', materials: { wood: 2, fiber: 2 } })).strength).toBeGreaterThan(0);
    expect(evaluateIdea(idea({ kind: 'tool', purpose: 'defense', materials: { berries: 3 } })).strength).toBe(0);
    expect(evaluateIdea(idea({ purpose: 'defense', materials: { wood: 4 } })).strength).toBe(0);
    expect(evaluateIdea(idea({ purpose: 'defense', materials: { wood: 12, stone: 4 } })).strength).toBeGreaterThan(0);
  });
});

describe('normalizeMaterials', () => {
  it('rundet, begrenzt und verwirft Unsinn', () => {
    expect(normalizeMaterials({ wood: 2.6, stone: -1, fiber: 99, fish: NaN })).toEqual({ wood: 3, fiber: 30 });
  });
});
