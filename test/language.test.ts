import { describe, expect, it } from 'vitest';
import {
  bestWord,
  inheritLexicon,
  inheritPhonology,
  type Lexicon,
  makeWord,
  randomPhonology,
  sharedWords,
  speak,
} from '../server/sim/language.js';
import { Rng } from '../server/sim/rng.js';

const emoji = (c: string): string => ({ fish: '🐟', food: '🍖', wood: '🪵' })[c] ?? '❔';

function person(rng: Rng, curiosity = 0.8): { lexicon: Lexicon; phonology: ReturnType<typeof randomPhonology>; personality: { curiosity: number } } {
  return { lexicon: {}, phonology: randomPhonology(rng), personality: { curiosity } };
}

describe('Sprache', () => {
  it('Wörter bestehen nur aus den eigenen Lauten', () => {
    const rng = new Rng(1);
    const p = randomPhonology(rng);
    for (let i = 0; i < 50; i++) {
      for (const ch of makeWord(rng, p)) expect([...p.c, ...p.v, 'n']).toContain(ch);
    }
  });

  it('ohne Wörter wird nur gezeigt (Emoji)', () => {
    const rng = new Rng(2);
    const a = person(rng, 0); // erfindet selten Wörter
    const b = person(rng);
    let onlyEmoji = 0;
    for (let i = 0; i < 20; i++) {
      a.lexicon = {};
      if (speak(rng, a, b, ['fish'], emoji).text === '🐟') onlyEmoji++;
    }
    expect(onlyEmoji).toBeGreaterThan(5);
  });

  it('zwei Figuren einigen sich durch Reden auf gemeinsame Wörter', () => {
    const rng = new Rng(3);
    const a = person(rng);
    const b = person(rng);
    for (let i = 0; i < 60; i++) {
      speak(rng, a, b, ['fish', 'food'], emoji);
      speak(rng, b, a, ['fish', 'wood'], emoji);
    }
    expect(bestWord(a.lexicon, 'fish')).not.toBeNull();
    expect(bestWord(a.lexicon, 'fish')).toBe(bestWord(b.lexicon, 'fish'));
    expect(sharedWords(a.lexicon, b.lexicon)).toBeGreaterThanOrEqual(2);
  });

  it('getrennte Gruppen entwickeln verschiedene Wörter (Dialekte)', () => {
    const rng = new Rng(4);
    const g1 = [person(rng), person(rng)];
    const g2 = [person(rng), person(rng)];
    for (let i = 0; i < 60; i++) {
      speak(rng, g1[0], g1[1], ['fish'], emoji);
      speak(rng, g1[1], g1[0], ['fish'], emoji);
      speak(rng, g2[0], g2[1], ['fish'], emoji);
      speak(rng, g2[1], g2[0], ['fish'], emoji);
    }
    expect(bestWord(g1[0].lexicon, 'fish')).not.toBe(bestWord(g2[0].lexicon, 'fish'));
  });

  it('Kinder übernehmen die starken Wörter und eine Mischung der Laute', () => {
    const rng = new Rng(5);
    const lexA: Lexicon = { fish: [{ w: 'bu', s: 0.9 }], wood: [{ w: 'ko', s: 0.1 }] };
    const lexB: Lexicon = { food: [{ w: 'ma', s: 0.8 }] };
    const child = inheritLexicon(lexA, lexB);
    expect(bestWord(child, 'fish')).toBe('bu');
    expect(bestWord(child, 'food')).toBe('ma');
    expect(child.wood).toBeUndefined();
    const pa = randomPhonology(rng);
    const pb = randomPhonology(rng);
    const pc = inheritPhonology(rng, pa, pb);
    expect(pc.c.length).toBeGreaterThan(0);
    expect(pc.v.length).toBeGreaterThan(0);
  });
});
