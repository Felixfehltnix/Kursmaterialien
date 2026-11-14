import { describe, expect, it } from 'vitest';
import type { Agent } from '../server/sim/agent.js';
import {
  applyReaction,
  courage,
  giveFood,
  groupFeeling,
  makePeace,
  reactToAttack,
  relation,
  startRaid,
  stealFrom,
  strength,
  strike,
  updateRaids,
  wrong,
} from '../server/sim/conflict.js';
import { registerIdea } from '../server/sim/inventions.js';
import { World } from '../server/sim/world.js';

function setup(seed = 50): { w: World; a: Agent; b: Agent; c: Agent } {
  const w = World.create({ seed, settlers: 8 });
  w.takeThoughtRequests();
  const [a, b, c] = [...w.agents.values()];
  // Nebeneinander stellen
  for (const [i, x] of [a, b, c].entries()) {
    x.x = a.x + i;
    x.y = a.y;
    x.task = null;
    x.pendingThought = null;
  }
  return { w, a, b, c };
}

/** Eine kleine Siedlung mit Hütte für eine Figur anlegen. */
function settle(w: World, who: Agent[], x: number, y: number, name: string): number {
  const inv = registerIdea(w, who[0], { emoji: '⛺', kind: 'structure', purpose: 'shelter', materials: { wood: 8, stone: 2 } });
  const s = w.addSettlement(name, x, y);
  const hut = w.addBuilding(inv.id, x, y, who[0].id);
  hut.progress = 1;
  hut.settlementId = s.id;
  for (const p of who) p.homeId = hut.id;
  return s.id;
}

describe('Groll und Parteinahme', () => {
  it('ein Unrecht erzeugt Groll beim Opfer und bei Zeugen', () => {
    const { w, a, b, c } = setup();
    wrong(w, b, a, 0.5, 'theft');
    expect(relation(b, a.id)).toBeLessThan(0);
    expect(relation(c, a.id)).toBeLessThan(0);
    // Das Opfer wird gefragt, wie es reagiert (freier Wille)
    expect(w.takeThoughtRequests().some((r) => r.kind === 'reaction' && r.agentId === b.id)).toBe(true);
  });

  it('reizbare Figuren grollen stärker', () => {
    const { w, a, b, c } = setup();
    b.personality.temper = 0;
    c.personality.temper = 1;
    c.x = b.x + 20; // kein Zeuge
    wrong(w, b, a, 0.4, 'attack', false);
    wrong(w, c, a, 0.4, 'attack', false);
    expect(relation(c, a.id)).toBeLessThan(relation(b, a.id));
  });

  it('Reaktionen: verzeihen, rächen, meiden', () => {
    const { w, a, b } = setup();
    b.relations[a.id] = -0.6;
    applyReaction(w, b, 'verzeihen', '🕊️', a.id);
    expect(relation(b, a.id)).toBeGreaterThan(-0.6);
    applyReaction(w, b, 'rächen', '⚔️', a.id);
    expect(b.intent?.action).toBe('fight');
    expect(b.intent?.targetId).toBe(a.id);
    applyReaction(w, b, 'meiden', '🙈', a.id);
    expect(b.avoid).toContain(a.id);
  });
});

describe('Kampf (Physik)', () => {
  it('Kinder sind schwächer, Waffen machen stärker', () => {
    const { w, a, b } = setup();
    b.birthTick = w.tick; // Neugeboren
    expect(strength(w, b)).toBeLessThan(strength(w, a));
    const before = strength(w, a);
    const spear = registerIdea(w, a, { emoji: '🗡️', kind: 'tool', purpose: 'weapon', materials: { wood: 2, stone: 1 } });
    expect(spear.strength).toBeGreaterThan(0);
    a.items[spear.id] = 1;
    expect(strength(w, a)).toBeGreaterThan(before);
  });

  it('Schläge verletzen, und wer stirbt, hinterlässt ein Grab und Groll bei der Familie', () => {
    const { w, a, b, c } = setup();
    c.relations[b.id] = 0.9; // c liebt b
    b.health = 0.01;
    let died = false;
    for (let i = 0; i < 50 && !died; i++) died = strike(w, a, b);
    expect(died).toBe(true);
    expect(w.agents.has(b.id)).toBe(false);
    expect([...w.markers.values()].some((m) => m.kind === 'grave')).toBe(true);
    expect(relation(c, a.id)).toBeLessThan(-0.3);
    expect(w.stats.killed).toBe(1);
  });

  it('Mutige wehren sich, Ängstliche fliehen', () => {
    const { w, a, b, c } = setup();
    b.personality = { ...b.personality, temper: 1, melancholy: 0 };
    b.health = 1;
    reactToAttack(w, b, a);
    expect(b.task?.kind).toBe('fight');
    c.personality = { ...c.personality, temper: 0, melancholy: 1 };
    c.health = 0.3;
    expect(courage(w, c)).toBeLessThan(0.6);
    reactToAttack(w, c, a);
    expect(c.task?.kind === 'flee' || c.task === null).toBe(true);
  });
});

describe('Diebstahl und Teilen', () => {
  it('Diebstahl nimmt Essen weg, Teilen stärkt die Bindung', () => {
    const { w, a, b, c } = setup();
    b.inventory.fish = 3;
    const loot = stealFrom(w, a, b);
    expect(loot).toBeGreaterThan(0);
    expect(a.inventory.fish + a.inventory.berries).toBeGreaterThan(0);
    c.inventory.berries = 4;
    const before = relation(b, c.id);
    expect(giveFood(w, c, b)).toBe(true);
    expect(relation(b, c.id)).toBeGreaterThan(before);
  });
});

describe('Gruppen, Überfälle und Frieden', () => {
  it('Groll zwischen Gruppen führt zu Überfällen, die irgendwann enden', () => {
    const w = World.create({ seed: 60, settlers: 8 });
    w.takeThoughtRequests();
    const all = [...w.agents.values()];
    const ours = all.slice(0, 4);
    const theirs = all.slice(4, 8);
    const sa = settle(w, ours, ours[0].x, ours[0].y, 'Ba');
    const sb = settle(w, theirs, ours[0].x + 20, ours[0].y, 'Ko');
    for (const x of ours) {
      x.personality.temper = 0.9;
      x.health = 1;
      x.x = ours[0].x;
      x.y = ours[0].y;
      for (const y of theirs) x.relations[y.id] = -0.7;
    }
    expect(groupFeeling(w, sa, sb)).toBeLessThan(-0.5);
    const raid = startRaid(w, ours[0], sb)!;
    expect(raid).not.toBeNull();
    expect(raid.members.length).toBeGreaterThanOrEqual(2);
    expect(ours[0].raidId).toBe(raid.id);
    w.tick = raid.endTick + 1;
    updateRaids(w);
    expect(w.raids.size).toBe(0);
    expect(ours[0].raidId).toBeNull();
  });

  it('allein zieht niemand in einen Überfall', () => {
    const w = World.create({ seed: 61, settlers: 8 });
    w.takeThoughtRequests();
    const [a, b] = [...w.agents.values()];
    settle(w, [a], a.x, a.y, 'Ba');
    const sb = settle(w, [b], a.x + 20, a.y, 'Ko');
    for (const o of w.agents.values()) if (o !== a) o.x = a.x + 60; // niemand in der Nähe
    expect(startRaid(w, a, sb)).toBeNull();
  });

  it('Frieden mildert den Groll beider Gruppen', () => {
    const w = World.create({ seed: 62, settlers: 8 });
    w.takeThoughtRequests();
    const all = [...w.agents.values()];
    const ours = all.slice(0, 2);
    const theirs = all.slice(2, 4);
    const sa = settle(w, ours, ours[0].x, ours[0].y, 'Ba');
    const sb = settle(w, theirs, ours[0].x + 10, ours[0].y, 'Ko');
    for (const x of ours) for (const y of theirs) {
      x.relations[y.id] = -0.5;
      y.relations[x.id] = -0.5;
    }
    ours[0].inventory.fish = 2;
    const before = groupFeeling(w, sb, sa);
    makePeace(w, ours[0], sb);
    expect(groupFeeling(w, sb, sa)).toBeGreaterThan(before);
  });
});
