// Kampfgeräusche sind reine Rechnung: hörbar, nicht übersteuert, ohne Knackser am Ende.
import { expect, it } from 'vitest';
import { COMBAT_NAMES, renderCombat } from '../client/src/sound/combat.js';

it('jede Welle ist sauber, und die Fassungen unterscheiden sich', () => {
  for (const n of COMBAT_NAMES) for (let v = 0, first = renderCombat(n); v < 4; v++) {
    const d = renderCombat(n, v), peak = d.reduce((a, x) => Math.max(a, Math.abs(x)), 0);
    expect(peak, n).toBeGreaterThan(0.1);
    expect(peak, n).toBeLessThanOrEqual(0.951);
    expect(Math.abs(d[d.length - 1]), n).toBeLessThan(0.001);
    if (v) expect(d.some((x, i) => x !== first[i]), n).toBe(true);
  }
});
