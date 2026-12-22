import { describe, expect, it } from 'vitest';
import { ITEMS, LORE } from '../shared/src/index.js';

describe('Lore', () => {
  it('jeder Gegenstand hat eine kurze Geschichte, und es gibt keine für Unbekanntes', () => {
    for (const id of Object.keys(ITEMS)) expect(LORE[id], id).toBeTruthy();
    for (const id of Object.keys(LORE)) expect(ITEMS[id], id).toBeDefined();
  });
});
