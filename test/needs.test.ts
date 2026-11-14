import { describe, expect, it } from 'vitest';
import type { Needs, Personality } from '../shared/types.js';
import { healthDelta, updateNeeds, type NeedContext } from '../server/sim/needs.js';

const neutral: Personality = { curiosity: 0.5, diligence: 0.5, sociability: 0.5, melancholy: 0.5, temper: 0.5 };
const needs: Needs = { hunger: 0.3, energy: 0.6, loneliness: 0.4, boredom: 0.4, meaning: 0.6 };
const ctx = (over: Partial<NeedContext> = {}): NeedContext => ({
  action: 'wander',
  working: false,
  child: false,
  isNight: false,
  shelter: 0,
  warmth: 0,
  monotony: 0,
  ...over,
});

describe('updateNeeds', () => {
  it('lässt Hunger steigen und Energie sinken, wenn man wach ist', () => {
    const n = updateNeeds(needs, neutral, ctx());
    expect(n.hunger).toBeGreaterThan(needs.hunger);
    expect(n.energy).toBeLessThan(needs.energy);
  });

  it('verändert das Eingabeobjekt nicht', () => {
    const copy = { ...needs };
    updateNeeds(needs, neutral, ctx());
    expect(needs).toEqual(copy);
  });

  it('stellt im Schlaf Energie wieder her, in der Hütte schneller', () => {
    const outside = updateNeeds(needs, neutral, ctx({ action: 'sleep', working: true }));
    const hut = updateNeeds(needs, neutral, ctx({ action: 'sleep', working: true, shelter: 1 }));
    expect(outside.energy).toBeGreaterThan(needs.energy);
    expect(hut.energy).toBeGreaterThan(outside.energy);
  });

  it('senkt Einsamkeit beim Reden, am Feuer stärker', () => {
    const talk = updateNeeds(needs, neutral, ctx({ action: 'talk', working: true }));
    const fire = updateNeeds(needs, neutral, ctx({ action: 'talk', working: true, warmth: 1 }));
    expect(talk.loneliness).toBeLessThan(needs.loneliness);
    expect(fire.loneliness).toBeLessThan(talk.loneliness);
  });

  it('macht gesellige Figuren schneller einsam', () => {
    const shy = updateNeeds(needs, { ...neutral, sociability: 0 }, ctx());
    const social = updateNeeds(needs, { ...neutral, sociability: 1 }, ctx());
    expect(social.loneliness).toBeGreaterThan(shy.loneliness);
  });

  it('macht neugierige Figuren schneller gelangweilt, Erkunden hilft', () => {
    const dull = updateNeeds(needs, { ...neutral, curiosity: 0 }, ctx());
    const curious = updateNeeds(needs, { ...neutral, curiosity: 1 }, ctx());
    expect(curious.boredom).toBeGreaterThan(dull.boredom);
    const explore = updateNeeds(needs, neutral, ctx({ action: 'explore', working: true }));
    expect(explore.boredom).toBeLessThan(needs.boredom);
  });

  it('lässt Sinn bei melancholischen Figuren schneller schwinden, Bauen stiftet Sinn', () => {
    const calm = updateNeeds(needs, { ...neutral, melancholy: 0 }, ctx());
    const sad = updateNeeds(needs, { ...neutral, melancholy: 1 }, ctx());
    expect(sad.meaning).toBeLessThan(calm.meaning);
    const build = updateNeeds(needs, neutral, ctx({ action: 'build', working: true }));
    expect(build.meaning).toBeGreaterThan(needs.meaning);
  });

  it('kostet nachts mehr Kraft, Wärme hilft', () => {
    const day = updateNeeds(needs, neutral, ctx());
    const cold = updateNeeds(needs, neutral, ctx({ isNight: true }));
    const warm = updateNeeds(needs, neutral, ctx({ isNight: true, warmth: 1 }));
    expect(cold.energy).toBeLessThan(day.energy);
    expect(warm.energy).toBeGreaterThan(cold.energy);
  });

  it('verstärkt Langeweile bei Monotonie', () => {
    const fresh = updateNeeds(needs, neutral, ctx({ monotony: 0 }));
    const dull = updateNeeds(needs, neutral, ctx({ monotony: 1 }));
    expect(dull.boredom).toBeGreaterThan(fresh.boredom);
  });

  it('hält alle Werte zwischen 0 und 1', () => {
    let n: Needs = { hunger: 0.999, energy: 0.001, loneliness: 1, boredom: 0, meaning: 0 };
    for (let i = 0; i < 100; i++) n = updateNeeds(n, neutral, ctx());
    for (const v of Object.values(n)) {
      expect(v).toBeGreaterThanOrEqual(0);
      expect(v).toBeLessThanOrEqual(1);
    }
  });
});

describe('healthDelta', () => {
  it('schadet bei Hunger und Erschöpfung', () => {
    expect(healthDelta({ ...needs, hunger: 1 })).toBeLessThan(0);
    expect(healthDelta({ ...needs, energy: 0 })).toBeLessThan(0);
  });

  it('heilt, wenn es der Figur gut geht', () => {
    expect(healthDelta({ ...needs, hunger: 0.2, energy: 0.8 })).toBeGreaterThan(0);
  });
});
