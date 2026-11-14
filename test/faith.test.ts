import { describe, expect, it } from 'vitest';
import { parseAnswer } from '../server/llm/parser.js';
import { BELIEVER, fallbackWish, finishPrayer, recordWish, shareBelief, wishViews } from '../server/sim/faith.js';
import type { ThoughtRequest } from '../server/sim/thoughts.js';
import { World } from '../server/sim/world.js';

function world(): World {
  const w = World.create({ seed: 70, settlers: 4 });
  w.takeThoughtRequests();
  for (const a of w.agents.values()) a.pendingThought = null;
  return w;
}

describe('Glaube und Gebete', () => {
  it('manche glauben, manche zweifeln', () => {
    const w = World.create({ seed: 71, settlers: 40 });
    const faiths = [...w.agents.values()].map((a) => a.faith);
    expect(faiths.some((f) => f < BELIEVER)).toBe(true);
    expect(faiths.some((f) => f >= BELIEVER)).toBe(true);
  });

  it('Beten tröstet und führt zu einem Wunsch an die Schöpfer', () => {
    const w = world();
    const a = [...w.agents.values()][0];
    a.faith = 0.9;
    a.needs.meaning = 0.2;
    a.wishCooldown = 0;
    finishPrayer(w, a, true);
    expect(a.needs.meaning).toBeGreaterThan(0.2);
    const req = w.takeThoughtRequests().find((r) => r.kind === 'wish');
    expect(req).toBeDefined();
    expect(req!.fallback.wish?.text.length).toBeGreaterThan(3);
  });

  it('gleiche Wünsche werden zusammengefasst und gezählt', () => {
    const w = world();
    const [a, b] = [...w.agents.values()];
    recordWish(w, a, { emojis: '🦌', text: 'Tiere, die man jagen kann', topic: 'tiere' });
    recordWish(w, b, { emojis: '🦌', text: 'Tiere, die man jagen kann.', topic: 'tiere' });
    recordWish(w, b, { emojis: '🎶', text: 'Musik', topic: 'fähigkeit' });
    const views = wishViews(w);
    expect(views).toHaveLength(2);
    expect(views[0].count).toBe(2);
    expect(views[0].by).toEqual([b.name, a.name]);
    expect('key' in views[0]).toBe(false);
  });

  it('Hunger führt zu Wünschen rund ums Essen', () => {
    const w = world();
    const a = [...w.agents.values()][0];
    a.needs = { hunger: 0.95, energy: 0.8, loneliness: 0, boredom: 0, meaning: 0.9 };
    a.homeId = 1;
    for (let i = 0; i < 10; i++) expect(['nahrung', 'tiere']).toContain(fallbackWish(w, a).topic);
  });

  it('Glaube färbt im Gespräch ab – in beide Richtungen', () => {
    const w = world();
    const [a, b] = [...w.agents.values()];
    a.faith = 1;
    b.faith = 0;
    shareBelief(a, b);
    expect(b.faith).toBeGreaterThan(0);
    a.faith = 0;
    b.faith = 1;
    shareBelief(a, b);
    expect(b.faith).toBeLessThan(1);
  });

  it('der Parser liest Wünsche und Glauben', () => {
    const req: ThoughtRequest = {
      id: 1,
      kind: 'wish',
      agentId: 1,
      priority: 1,
      persona: null,
      situation: '',
      choices: [],
      fallback: { choice: null, thought: '🙏', idea: null, traits: null, wish: { emojis: '✨', text: 'x', topic: 'sinn' } },
      data: {},
    };
    const a = parseAnswer('{"wunsch": "Boote, um übers Meer zu fahren", "emojis": "⛵🌊", "thema": "Fähigkeit"}', req);
    expect(a?.wish).toEqual({ text: 'Boote, um übers Meer zu fahren', emojis: '⛵🌊', topic: 'fähigkeit' });
    expect(parseAnswer('{"emojis": "⛵"}', req)).toBeNull();
    const t = parseAnswer('{"neugier": 0.5, "fleiß": 0.5, "geselligkeit": 0.5, "melancholie": 0.5, "glaube": 0.2}', {
      ...req,
      kind: 'traits',
      fallback: { choice: null, thought: '👶', idea: null, traits: null },
    });
    expect(t?.faith).toBe(0.2);
  });
});
