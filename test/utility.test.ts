import { describe, expect, it } from 'vitest';
import type { ActionKind, Needs, Personality } from '../shared/types.js';
import { Rng } from '../server/sim/rng.js';
import { type Perception, rankActions, scoreActions } from '../server/sim/utility.js';

const neutral: Personality = { curiosity: 0.5, diligence: 0.5, sociability: 0.5, melancholy: 0.3 };
const calm: Needs = { hunger: 0.2, energy: 0.8, loneliness: 0.2, boredom: 0.2, meaning: 0.7 };
const per = (over: Partial<Perception> = {}): Perception => ({
  child: false,
  isNight: false,
  food: 0,
  sharedFood: false,
  talkPartnerNearby: false,
  canBuild: false,
  woodNeeded: 0,
  stoneNeeded: 0,
  woodFull: false,
  stoneFull: false,
  lastAction: 'idle',
  sameActionCount: 0,
  ...over,
});

function best(n: Needs, p: Personality, pc: Perception): ActionKind {
  const s = scoreActions(n, p, pc).sort((a, b) => b.score - a.score);
  return s[0].kind;
}

function score(kind: ActionKind, n: Needs, p: Personality, pc: Perception): number {
  return scoreActions(n, p, pc).find((a) => a.kind === kind)?.score ?? 0;
}

describe('scoreActions', () => {
  it('wählt Essen, wenn die Figur hungrig ist und Vorräte hat', () => {
    expect(best({ ...calm, hunger: 0.9 }, neutral, per({ food: 3 }))).toBe('eat');
  });

  it('beschafft Nahrung, wenn die Figur hungrig ist und nichts hat', () => {
    const b = best({ ...calm, hunger: 0.9 }, neutral, per({ food: 0 }));
    expect(['fish', 'forage']).toContain(b);
  });

  it('isst nicht ohne Vorräte', () => {
    expect(score('eat', { ...calm, hunger: 0.9 }, neutral, per({ food: 0 }))).toBe(0);
  });

  it('schläft nachts, wenn sie müde ist', () => {
    expect(best({ ...calm, energy: 0.2 }, neutral, per({ isNight: true }))).toBe('sleep');
  });

  it('bewertet Schlaf nachts höher als tagsüber', () => {
    const n = { ...calm, energy: 0.5 };
    expect(score('sleep', n, neutral, per({ isNight: true }))).toBeGreaterThan(score('sleep', n, neutral, per()));
  });

  it('redet bei Einsamkeit nur, wenn jemand in der Nähe ist', () => {
    const lonely = { ...calm, loneliness: 0.95 };
    const social = { ...neutral, sociability: 0.9 };
    expect(score('talk', lonely, social, per())).toBe(0);
    expect(best(lonely, social, per({ talkPartnerNearby: true }))).toBe('talk');
  });

  it('bevorzugt bei fleißigen Figuren Holzsammeln, wenn Holz fehlt', () => {
    const lazy = score('gatherWood', calm, { ...neutral, diligence: 0.1 }, per({ woodNeeded: 10 }));
    const busy = score('gatherWood', calm, { ...neutral, diligence: 0.9 }, per({ woodNeeded: 10 }));
    expect(busy).toBeGreaterThan(lazy);
  });

  it('sammelt kein Holz mehr, wenn die Tragegrenze erreicht ist', () => {
    expect(score('gatherWood', calm, neutral, per({ woodNeeded: 10, woodFull: true }))).toBe(0);
  });

  it('baut bevorzugt, wenn der Sinn fehlt', () => {
    const lost = score('build', { ...calm, meaning: 0.1 }, neutral, per({ canBuild: true }));
    const fine = score('build', { ...calm, meaning: 0.9 }, neutral, per({ canBuild: true }));
    expect(lost).toBeGreaterThan(fine);
  });

  it('lässt neugierige, gelangweilte Figuren erkunden', () => {
    const n = { ...calm, boredom: 0.9 };
    expect(best(n, { ...neutral, curiosity: 1 }, per())).toBe('explore');
  });

  it('erlaubt Kindern weder Bauen noch Holzsammeln', () => {
    const kinds = scoreActions(calm, neutral, per({ child: true, canBuild: true, woodNeeded: 5 })).map((a) => a.kind);
    expect(kinds).not.toContain('build');
    expect(kinds).not.toContain('gatherWood');
  });

  it('dämpft monotone Wiederholung', () => {
    const pc = { woodNeeded: 10 };
    const fresh = score('gatherWood', calm, neutral, per({ ...pc, lastAction: 'gatherWood', sameActionCount: 1 }));
    const tired = score('gatherWood', calm, neutral, per({ ...pc, lastAction: 'gatherWood', sameActionCount: 9 }));
    expect(tired).toBeLessThan(fresh);
  });
});

describe('rankActions', () => {
  it('ist sortiert und mit gleichem Seed reproduzierbar', () => {
    const a = rankActions(calm, neutral, per({ woodNeeded: 5 }), new Rng(5));
    const b = rankActions(calm, neutral, per({ woodNeeded: 5 }), new Rng(5));
    expect(a).toEqual(b);
    for (let i = 1; i < a.length; i++) expect(a[i - 1].score).toBeGreaterThanOrEqual(a[i].score);
  });

  it('variiert durch Zufall, behält aber klare Prioritäten', () => {
    const rng = new Rng(1);
    for (let i = 0; i < 50; i++) {
      const r = rankActions({ ...calm, hunger: 0.95 }, neutral, per({ food: 4 }), rng);
      expect(r[0].kind).toBe('eat');
    }
  });
});
