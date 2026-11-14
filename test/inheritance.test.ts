import { describe, expect, it } from 'vitest';
import type { Personality } from '../shared/types.js';
import { inheritPersonality, personalityHue } from '../server/sim/agent.js';
import { Rng } from '../server/sim/rng.js';

const keys: (keyof Personality)[] = ['curiosity', 'diligence', 'sociability', 'melancholy', 'temper'];

describe('inheritPersonality', () => {
  const mum: Personality = { curiosity: 0.9, diligence: 0.2, sociability: 0.8, melancholy: 0.1, temper: 0.2 };
  const dad: Personality = { curiosity: 0.7, diligence: 0.4, sociability: 0.6, melancholy: 0.3, temper: 0.6 };

  it('liegt ohne Mutation zwischen den Eltern', () => {
    const rng = new Rng(3);
    for (let i = 0; i < 200; i++) {
      const c = inheritPersonality(rng, mum, dad, 0);
      for (const k of keys) {
        expect(c[k]).toBeGreaterThanOrEqual(Math.min(mum[k], dad[k]) - 1e-9);
        expect(c[k]).toBeLessThanOrEqual(Math.max(mum[k], dad[k]) + 1e-9);
      }
    }
  });

  it('weicht mit Mutation nur leicht ab und bleibt in [0, 1]', () => {
    const rng = new Rng(4);
    for (let i = 0; i < 500; i++) {
      const c = inheritPersonality(rng, mum, dad);
      for (const k of keys) {
        expect(c[k]).toBeGreaterThanOrEqual(0);
        expect(c[k]).toBeLessThanOrEqual(1);
        expect(c[k]).toBeGreaterThan(Math.min(mum[k], dad[k]) - 0.35);
        expect(c[k]).toBeLessThan(Math.max(mum[k], dad[k]) + 0.35);
      }
    }
  });

  it('ähnelt im Mittel dem Durchschnitt der Eltern', () => {
    const rng = new Rng(5);
    const sum = { curiosity: 0, diligence: 0, sociability: 0, melancholy: 0, temper: 0 };
    const n = 2000;
    for (let i = 0; i < n; i++) {
      const c = inheritPersonality(rng, mum, dad);
      for (const k of keys) sum[k] += c[k];
    }
    for (const k of keys) expect(sum[k] / n).toBeCloseTo((mum[k] + dad[k]) / 2, 1);
  });

  it('ist mit gleichem Seed reproduzierbar', () => {
    expect(inheritPersonality(new Rng(9), mum, dad)).toEqual(inheritPersonality(new Rng(9), mum, dad));
  });

  it('gibt ähnlichen Persönlichkeiten ähnliche Farben', () => {
    const h1 = personalityHue(mum);
    const h2 = personalityHue({ ...mum, curiosity: mum.curiosity - 0.01 });
    expect(Math.abs(h1 - h2)).toBeLessThan(5);
  });
});
