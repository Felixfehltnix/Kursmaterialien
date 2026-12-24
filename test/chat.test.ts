import { describe, expect, it } from 'vitest';
import { SAY_MAX, cleanSay, sayDurationMs } from '../shared/src/index.js';

describe('Chat', () => {
  it('säubert Text: Steuerzeichen und Leerraum, Länge begrenzt', () => {
    expect(cleanSay('  Hallo\n\t  Welt  ')).toBe('Hallo Welt');
    expect(cleanSay('a\u202eb')).toBe('a b');
    expect(cleanSay(42)).toBe('');
    expect(cleanSay('   ')).toBe('');
    expect(cleanSay('x'.repeat(500))).toHaveLength(SAY_MAX);
  });
  it('lange Sätze bleiben länger stehen, aber nicht ewig', () => {
    expect(sayDurationMs('hi')).toBe(3000);
    expect(sayDurationMs('x'.repeat(60))).toBeGreaterThan(sayDurationMs('x'.repeat(20)));
    expect(sayDurationMs('x'.repeat(SAY_MAX))).toBeLessThanOrEqual(12_000);
  });
});
