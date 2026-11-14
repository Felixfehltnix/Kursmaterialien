import { describe, expect, it } from 'vitest';
import type { ActionKind, Needs, Personality } from '../shared/types.js';
import { Rng } from '../server/sim/rng.js';
import { type Perception, rankActions, scoreActions } from '../server/sim/utility.js';

const neutral: Personality = { curiosity: 0.5, diligence: 0.5, sociability: 0.5, melancholy: 0.3, temper: 0.5 };
const calm: Needs = { hunger: 0.2, energy: 0.8, loneliness: 0.2, boredom: 0.2, meaning: 0.7 };
const per = (over: Partial<Perception> = {}): Perception => ({
  child: false,
  isNight: false,
  food: 0,
  sharedFood: false,
  talkPartnerNearby: false,
  projectKind: null,
  materialsMissing: 0,
  canBuild: false,
  canCraft: false,
  carryFull: false,
  enemyHate: 0,
  hungryFriendNearby: false,
  stealTargetNearby: false,
  faith: 0,
  hardship: 0,
  intent: null,
  lastAction: 'idle',
  sameActionCount: 0,
  ...over,
});

function best(n: Needs, p: Personality, pc: Perception): ActionKind {
  return scoreActions(n, p, pc).sort((a, b) => b.score - a.score)[0].kind;
}

function score(kind: ActionKind, n: Needs, p: Personality, pc: Perception): number {
  return scoreActions(n, p, pc).find((a) => a.kind === kind)?.score ?? 0;
}

describe('scoreActions', () => {
  it('isst, wenn die Figur hungrig ist und Vorräte hat', () => {
    expect(best({ ...calm, hunger: 0.9 }, neutral, per({ food: 3 }))).toBe('eat');
  });

  it('beschafft Nahrung, wenn sie hungrig ist und nichts hat', () => {
    expect(['fish', 'forage']).toContain(best({ ...calm, hunger: 0.9 }, neutral, per()));
  });

  it('isst nicht ohne Vorräte', () => {
    expect(score('eat', { ...calm, hunger: 0.9 }, neutral, per())).toBe(0);
  });

  it('schläft nachts, wenn sie müde ist', () => {
    expect(best({ ...calm, energy: 0.2 }, neutral, per({ isNight: true }))).toBe('sleep');
  });

  it('redet bei Einsamkeit nur, wenn jemand in der Nähe ist', () => {
    const lonely = { ...calm, loneliness: 0.95 };
    const social = { ...neutral, sociability: 0.9 };
    expect(score('talk', lonely, social, per())).toBe(0);
    expect(best(lonely, social, per({ talkPartnerNearby: true }))).toBe('talk');
  });

  it('sammelt für ein Projekt, fleißige Figuren lieber', () => {
    const pc = per({ projectKind: 'structure', materialsMissing: 8 });
    expect(score('gather', calm, { ...neutral, diligence: 0.9 }, pc)).toBeGreaterThan(score('gather', calm, { ...neutral, diligence: 0.1 }, pc));
    expect(score('gather', calm, neutral, pc)).toBeGreaterThan(score('gather', calm, neutral, per()));
  });

  it('sammelt nicht, wenn die Tragegrenze erreicht ist', () => {
    expect(score('gather', calm, neutral, per({ projectKind: 'tool', materialsMissing: 3, carryFull: true }))).toBe(0);
  });

  it('baut und stellt her nur, wenn es möglich ist', () => {
    expect(score('build', calm, neutral, per())).toBe(0);
    expect(score('craft', calm, neutral, per())).toBe(0);
    expect(score('build', calm, neutral, per({ canBuild: true }))).toBeGreaterThan(0);
    expect(score('craft', calm, neutral, per({ canCraft: true }))).toBeGreaterThan(0);
  });

  it('denkt nach, wenn sie neugierig und gelangweilt ist', () => {
    const bored = { ...calm, boredom: 0.9, meaning: 0.3 };
    expect(score('think', bored, { ...neutral, curiosity: 1 }, per())).toBeGreaterThan(score('think', calm, { ...neutral, curiosity: 0 }, per()));
  });

  it('folgt der Absicht vom LLM', () => {
    expect(best(calm, neutral, per({ intent: 'explore' }))).toBe('explore');
    expect(best(calm, neutral, per({ intent: 'think' }))).toBe('think');
  });

  it('sammelt erst Material, wenn die Absicht Bauen ist, aber noch etwas fehlt', () => {
    const pc = per({ intent: 'build', projectKind: 'structure', materialsMissing: 5 });
    expect(best(calm, neutral, pc)).toBe('gather');
  });

  it('Reflexe schlagen Absichten: großer Hunger geht vor', () => {
    expect(best({ ...calm, hunger: 0.95 }, neutral, per({ intent: 'explore', food: 2 }))).toBe('eat');
  });

  it('erlaubt Kindern weder Bauen noch Sammeln noch Nachdenken', () => {
    const kinds = scoreActions(calm, neutral, per({ child: true, canBuild: true, projectKind: 'tool', materialsMissing: 2 })).map(
      (a) => a.kind,
    );
    expect(kinds).not.toContain('build');
    expect(kinds).not.toContain('gather');
    expect(kinds).not.toContain('think');
  });

  it('dämpft monotone Wiederholung', () => {
    const pc = { projectKind: 'structure' as const, materialsMissing: 10 };
    const fresh = score('gather', calm, neutral, per({ ...pc, lastAction: 'gather', sameActionCount: 1 }));
    const tired = score('gather', calm, neutral, per({ ...pc, lastAction: 'gather', sameActionCount: 9 }));
    expect(tired).toBeLessThan(fresh);
  });
});

describe('soziales Verhalten', () => {
  it('Groll kann bei Reizbaren in Gewalt umschlagen, Sanfte bleiben ruhig', () => {
    const angry = { ...neutral, temper: 1 };
    const calmOne = { ...neutral, temper: 0 };
    expect(score('fight', calm, angry, per({ enemyHate: 0.9 }))).toBeGreaterThan(0);
    expect(score('fight', calm, calmOne, per({ enemyHate: 0.9 }))).toBe(0);
    expect(score('fight', calm, angry, per({ enemyHate: 0.3 }))).toBe(0);
  });

  it('Hunger ohne Essen kann zu Diebstahl führen', () => {
    expect(score('steal', { ...calm, hunger: 0.9 }, neutral, per({ stealTargetNearby: true }))).toBeGreaterThan(0);
    expect(score('steal', { ...calm, hunger: 0.9 }, neutral, per({ stealTargetNearby: true, food: 2 }))).toBe(0);
  });

  it('Gesellige teilen mit hungrigen Freunden', () => {
    expect(score('give', calm, { ...neutral, sociability: 0.9 }, per({ hungryFriendNearby: true, food: 4 }))).toBeGreaterThan(0);
  });

  it('Kinder kämpfen und stehlen nicht', () => {
    const kinds = scoreActions({ ...calm, hunger: 0.9 }, { ...neutral, temper: 1 }, per({ child: true, enemyHate: 1, stealTargetNearby: true })).map(
      (a) => a.kind,
    );
    expect(kinds).not.toContain('fight');
    expect(kinds).not.toContain('steal');
  });
});

describe('Beten', () => {
  it('nur Gläubige beten, vor allem in schweren Zeiten', () => {
    expect(score('pray', calm, neutral, per({ faith: 0.1, hardship: 0.9 }))).toBe(0);
    const hard = score('pray', calm, neutral, per({ faith: 0.9, hardship: 0.9 }));
    const easy = score('pray', calm, neutral, per({ faith: 0.9, hardship: 0.1 }));
    expect(hard).toBeGreaterThan(easy);
    expect(easy).toBeGreaterThan(0);
  });
});

describe('rankActions', () => {
  it('ist sortiert und mit gleichem Seed reproduzierbar', () => {
    const a = rankActions(calm, neutral, per(), new Rng(5));
    const b = rankActions(calm, neutral, per(), new Rng(5));
    expect(a).toEqual(b);
    for (let i = 1; i < a.length; i++) expect(a[i - 1].score).toBeGreaterThanOrEqual(a[i].score);
  });
});
