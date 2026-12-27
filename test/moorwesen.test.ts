// Irrlichtmoor im Spiel: Übergang, Kröten, Irrlichter, Boss, morsche Bohlen und die neuen Kerne.
import { describe, expect, it } from 'vitest';
import { FAMILY_OF, ITEMS, KAEFERWALD_WEST, MONSTER_DEFS, MOOR_PIERS, SHOPS, type ServerMessage, Ground, canWear, findPath, generateMap, isWalkable, sinkingPlank } from '../shared/src/index.js';
import { Game } from '../server/src/game.js';

const MOOR = ['moorkroete', 'irrlicht', 'feuerunke', 'moorlaterne', 'schlammschlucker'];

function setup(mon: string | null, gap = 1, mapId = 'glutsaum') {
  const clock = { t: 100_000 };
  let s = 11;
  const rnd = { fix: null as number | null };
  const msgs: ServerMessage[] = [];
  const game = new Game(1907, () => clock.t, () => rnd.fix ?? (s = (s * 16807) % 2147483647) / 2147483647, mapId, mon ? [{ id: mon, count: 1 }] : []);
  const id = game.join({ send: (m: ServerMessage) => msgs.push(m) }, { name: 'Moorgänger' });
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const g = game as any, m = game.map, me = g.entities.get(id), foe = [...g.entities.values()].find((e) => e.mon);
  me.player.job = 'Schwertkämpfer';
  me.maxHp = me.hp = 1_000_000;
  if (foe) {
    let spot: [number, number] | null = null;
    for (let y = 12; y < m.height - 12 && !spot; y++) for (let x = 12; x < m.width - 14 && !spot; x++) {
      let ok = true;
      for (let dy = -4; dy <= 4 && ok; dy++) for (let dx = -4; dx <= 5 && ok; dx++) ok = isWalkable(m, x + dx, y + dy);
      if (ok) spot = [x, y];
    }
    [me.x, me.y] = spot!;
    [foe.x, foe.y] = [spot![0] + gap, spot![1]];
    Object.assign(foe.mon, { home: [foe.x, foe.y], activeAt: 0 });
  }
  const run = (ms: number, each?: () => void): void => {
    for (let k = 0; k < ms / 50; k++) {
      clock.t += 50;
      game.tick();
      each?.();
    }
  };
  const wear = (item: string, core: string): void => {
    me.player.inventory.push({ uid: 900, itemId: item, count: 1, sockets: 1, cores: [core] });
    game.handle(id, { t: 'equip', uid: 900 });
    me.maxHp = me.hp = 1_000_000;
  };
  const dist = (): number => Math.max(Math.abs(me.x - foe.x), Math.abs(me.y - foe.y));
  return { game, g, id, me, p: me.player, foe, clock, msgs, run, wear, rnd, dist };
}

describe('Irrlichtmoor: Anschluss', () => {
  it('Käferwald ↔ Irrlichtmoor führt auf freie Felder, abseits der Übergänge', () => {
    for (const [from, to] of [['kaeferwald', 'irrlichtmoor'], ['irrlichtmoor', 'kaeferwald']] as const) {
      const a = generateMap(from), b = generateMap(to), e = a.exits.find((x) => x.to === to)!;
      expect(isWalkable(b, e.tx, e.ty)).toBe(true);
      expect(b.exits.some((x) => e.tx >= x.x0 && e.tx <= x.x1 && e.ty >= x.y0 && e.ty <= x.y1)).toBe(false);
      expect(findPath(a, a.playerSpawn.x, a.playerSpawn.y, e.x0, e.y0), from).toBeTruthy();
    }
    const k = generateMap('kaeferwald');
    expect(findPath(k, k.playerSpawn.x, k.playerSpawn.y, KAEFERWALD_WEST.x, KAEFERWALD_WEST.y)).toBeTruthy();
  });

  it('alle Gegner erscheinen auf festem, erreichbarem Boden; Wiebke ist erreichbar', () => {
    const { g } = setup(null, 1, 'irrlichtmoor');
    const game = new Game(1907, () => 1000, Math.random, 'irrlichtmoor');
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const all = [...(game as any).entities.values()].filter((e) => e.mon), m = generateMap('irrlichtmoor');
    expect(all.length).toBe(m.spawns!.reduce((n, s) => n + s.count, 0));
    expect(new Set(all.map((e) => e.mon.def.id))).toEqual(new Set(MOOR));
    for (const e of all) {
      expect(m.ground[e.y * m.width + e.x]).not.toBe(Ground.Water);
      expect(findPath(m, m.playerSpawn.x, m.playerSpawn.y, e.x, e.y), `${e.mon.def.id} ${e.x},${e.y}`).toBeTruthy();
    }
    expect(g).toBeTruthy();
    const w = m.npcs.find((n) => n.shop === 'wiebke')!;
    expect([[0, 1], [1, 0], [-1, 0], [0, -1]].some(([dx, dy]) => findPath(m, m.playerSpawn.x, m.playerSpawn.y, w.x + dx, w.y + dy))).toBe(true);
    for (const r of SHOPS.wiebke.crafts!) for (const n of r.needs) expect(ITEMS[n.itemId], n.itemId).toBeDefined();
  });

  it('Familien, Beute und die Klassenbindung des Schilfstabs stimmen', () => {
    for (const id of MOOR) {
      expect(['kroeten', 'irrlichter']).toContain(FAMILY_OF[id]);
      for (const d of MONSTER_DEFS[id].drops) expect(ITEMS[d.itemId], d.itemId).toBeDefined();
    }
    expect(canWear(ITEMS.schilfstab, 'Heiler')).toBe(true);
    expect(canWear(ITEMS.schilfstab, 'Schwertkämpfer')).toBe(false);
    expect(canWear(ITEMS.schilfstab, 'Novice')).toBe(false);
  });
});

describe('Moorwesen', () => {
  it('Moorkröte zieht mit der Zunge heran', () => {
    const { foe, id, msgs, run, dist } = setup('moorkroete', 3);
    foe.mon.target = id;
    foe.mon.tongueAt = 0;
    run(50);
    expect(msgs.some((x) => x.t === 'tongue' && x.from === foe.id && x.to === id)).toBe(true);
    expect(dist()).toBe(1);
  });

  it('Irrlicht erlischt bei halber HP einmal, ist dann nicht zu treffen und leuchtet woanders auf', () => {
    const { g, foe, me, id, clock, run } = setup('irrlicht', 1);
    const at = [foe.x, foe.y];
    foe.hp = Math.floor(foe.maxHp * 0.45);
    g.monsterHurt(foe, foe.mon, me, 5, clock.t);
    expect(foe.mon.form.out).toBe(true);
    const hp = foe.hp;
    g.coreHurt(foe, foe.mon, id, 50, undefined, clock.t);
    expect(foe.hp).toBe(hp);
    run(1600);
    expect(foe.mon.form.out).toBeUndefined();
    expect(Math.hypot(foe.x - at[0], foe.y - at[1])).toBeGreaterThan(1.9);
    g.monsterHurt(foe, foe.mon, me, 5, clock.t);
    expect(foe.mon.form.out).toBeUndefined();
  });

  it('Irrlicht lockt auf Abstand und greift erst an, wenn man ihm zu nahe kommt', () => {
    const { foe, run, dist } = setup('irrlicht', 4);
    let min = 99, moved = 0, last = `${foe.x},${foe.y}`;
    run(15_000, () => {
      min = Math.min(min, dist());
      if (`${foe.x},${foe.y}` !== last) moved++;
      last = `${foe.x},${foe.y}`;
    });
    expect(foe.mon.target === null || min <= 2).toBe(true);
    expect(moved).toBeGreaterThan(2);
  });

  it('Moorlaterne blendet; der Laternenkern schützt davor', () => {
    const a = setup('moorlaterne', 1);
    a.foe.mon.target = a.id;
    a.run(25_000);
    expect(a.msgs.some((x) => x.t === 'effect' && x.kind === 'glare')).toBe(true);
    expect(a.p.blindUntil ?? 0).toBeGreaterThan(0);
    const b = setup('moorlaterne', 1);
    b.wear('kopflaterne', 'laternenkern');
    expect(b.p.coreFx.clearSight).toBe(true);
    expect(b.p.coreFx.hit).toBeGreaterThanOrEqual(5);
    b.foe.mon.target = b.id;
    b.run(25_000);
    expect(b.p.blindUntil ?? 0).toBe(0);
  });

  it('Feuerunke setzt in Brand', () => {
    const { foe, id, msgs, run } = setup('feuerunke', 1);
    foe.mon.target = id;
    run(20_000);
    expect(msgs.some((x) => x.t === 'effect' && x.kind === 'burn')).toBe(true);
  });

  it('Schlammschlucker kündigt den Bauchklatscher an: wer wegläuft, bleibt heil', () => {
    for (const flee of [false, true]) {
      const { foe, me, id, msgs, run } = setup('schlammschlucker', 2);
      Object.assign(foe.mon, { target: id, slamAt: 1, tongueAt: Infinity, spitAt: Infinity });
      run(50);
      expect(foe.mon.form.puff).toBe(true);
      expect(msgs.some((x) => x.t === 'hit' && x.skill === 'bauchklatscher')).toBe(false);
      if (flee) me.x -= 3;
      run(1600);
      expect(foe.mon.form.puff).toBeUndefined();
      expect(msgs.some((x) => x.t === 'effect' && x.kind === 'slam')).toBe(true);
      expect(msgs.some((x) => x.t === 'hit' && x.skill === 'bauchklatscher'), flee ? 'weggelaufen' : 'stehen geblieben').toBe(!flee);
    }
  });
});

describe('Morsche Bohlen', () => {
  it('wer stehen bleibt, wird gewarnt, ans Ufer gespült und verliert HP, stirbt aber nicht', () => {
    const { game, me, msgs, run } = setup(null, 1, 'irrlichtmoor');
    const [x0, y0, x1] = MOOR_PIERS.find((p) => p.sink)!.r;
    [me.x, me.y] = [Math.floor((x0 + x1) / 2), y0];
    me.maxHp = 1000;
    me.hp = 1000;
    run(1500);
    expect(msgs.some((x) => x.t === 'info' && x.text.includes('Bohlen'))).toBe(true);
    expect(sinkingPlank(me.x, me.y)).toBe(true);
    run(2700);
    expect(sinkingPlank(me.x, me.y)).toBe(false);
    expect(isWalkable(game.map, me.x, me.y)).toBe(true);
    expect(game.map.ground[me.y * game.map.width + me.x]).not.toBe(Ground.Water);
    expect(me.hp).toBeLessThan(900);
    [me.x, me.y] = [Math.floor((x0 + x1) / 2), y0];
    me.hp = 5;
    run(4200);
    expect(me.dead).toBe(false);
    expect(me.hp).toBeGreaterThanOrEqual(1);
  });

  it('wer durchläuft, kommt trocken drüber', () => {
    const { game, id, me, msgs, run } = setup(null, 1, 'irrlichtmoor');
    const [x0, y0, x1] = MOOR_PIERS.find((p) => p.sink)!.r;
    [me.x, me.y] = [x1, y0];
    game.handle(id, { t: 'move', x: x0, y: y0 });
    run(3000);
    expect(msgs.some((x) => x.t === 'effect' && x.kind === 'splash')).toBe(false);
  });
});

describe('Kerne aus dem Moor', () => {
  it('Unkenkern setzt den Gegner in Brand', () => {
    const { game, id, foe, msgs, run, wear, rnd } = setup('moorkroete', 1);
    wear('dolch', 'unkenkern');
    foe.maxHp = foe.hp = 100_000;
    game.handle(id, { t: 'attack', target: foe.id });
    rnd.fix = 0.05;
    run(6000);
    expect(msgs.some((x) => x.t === 'hit' && x.skill === 'brand' && x.dst === foe.id && x.damage === 24)).toBe(true);
  });

  it('Schlundherz zieht das Ziel heran, mit Pause; Bosse nicht', () => {
    const a = setup('moorkroete', 4);
    a.p.coreFx.pull = { range: 4, cooldownMs: 8000 };
    a.game.handle(a.id, { t: 'attack', target: a.foe.id });
    const x = a.me.x;
    a.run(50);
    expect(a.msgs.some((m) => m.t === 'tongue' && m.core)).toBe(true);
    expect(a.dist()).toBe(1);
    expect(a.me.x).toBe(x);
    expect(a.p.pullReadyAt).toBeGreaterThan(a.clock.t);
    const b = setup('schlammschlucker', 4);
    b.p.coreFx.pull = { range: 4, cooldownMs: 8000 };
    b.game.handle(b.id, { t: 'attack', target: b.foe.id });
    b.run(50);
    expect(b.msgs.some((m) => m.t === 'tongue' && m.core)).toBe(false);
  });

  it('Schlundherz und Irrlichtkern wirken angelegt', () => {
    const a = setup(null), garment = Object.values(ITEMS).find((i) => i.kind === 'garment')!;
    a.wear(garment.id, 'schlundherz');
    expect(a.p.coreFx.pull?.range).toBe(4);
    const b = setup(null), acc = Object.values(ITEMS).find((i) => i.kind === 'accessory')!;
    b.wear(acc.id, 'irrlichtkern');
    expect(b.p.coreFx.spRegen).toBeCloseTo(0.4);
  });
});
