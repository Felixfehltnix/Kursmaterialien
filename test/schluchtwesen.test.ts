// Klapperschlucht im Spiel: Übergang, Bewohner, Böen, Seilkorb, Gegner und die neuen Kerne.
import { describe, expect, it } from 'vitest';
import { BASKET_RIDE_MS, BASKET_STEPS, BASKET_WAIT_MS, CANYON_BRIDGES, FAMILY_OF, Ground, ITEMS, LORE, MONSTER_DEFS, SHOPS, type ServerMessage, basketAtStation, basketPlace, canWear, findPath, generateMap, gustPhase, isWalkable, onCanyonBridge, raceOf } from '../shared/src/index.js';
import { Game } from '../server/src/game.js';

const CANYON = ['geroellechse', 'klapperbein', 'knochenschuetze', 'kluftwaran', 'schluchtharpyie'];

function setup(mons: string[] = [], gap = 1, mapId = 'glutsaum') {
  const clock = { t: 100_000 };
  let s = 11;
  const rnd = { fix: null as number | null };
  const msgs: ServerMessage[] = [];
  const game = new Game(1907, () => clock.t, () => rnd.fix ?? (s = (s * 16807) % 2147483647) / 2147483647, mapId, mons.map((id) => ({ id, count: 1 })));
  const id = game.join({ send: (m: ServerMessage) => msgs.push(m) }, { name: 'Seilgänger' });
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const g = game as any, m = game.map, me = g.entities.get(id), foes = [...g.entities.values()].filter((e) => e.mon), foe = foes[0];
  me.player.job = 'Heiler';
  me.maxHp = me.hp = 1_000_000;
  if (foe) {
    let spot: [number, number] | null = null;
    for (let y = 12; y < m.height - 12 && !spot; y++) for (let x = 12; x < m.width - 14 && !spot; x++) {
      let ok = true;
      for (let dy = -4; dy <= 4 && ok; dy++) for (let dx = -5; dx <= 6 && ok; dx++) ok = isWalkable(m, x + dx, y + dy);
      if (ok) spot = [x, y];
    }
    [me.x, me.y] = spot!;
    foes.forEach((f, i) => {
      [f.x, f.y] = [spot![0] + gap, spot![1] + i];
      Object.assign(f.mon, { home: [f.x, f.y], activeAt: 0 });
    });
  }
  const run = (ms: number, each?: () => void): void => {
    for (let k = 0; k < ms / 50; k++) {
      clock.t += 50;
      game.tick();
      each?.();
    }
  };
  const wear = (item: string, core: string): void => {
    me.player.job = 'Schwertkämpfer';
    me.player.inventory.push({ uid: 900, itemId: item, count: 1, sockets: 1, cores: [core] });
    game.handle(id, { t: 'equip', uid: 900 });
    me.maxHp = me.hp = 1_000_000;
  };
  const hit = (): void => g.landStrike(foe, foe.mon, me, me.player, { damage: 100, crit: false, miss: false }, clock.t);
  const dist = (): number => Math.max(Math.abs(me.x - foe.x), Math.abs(me.y - foe.y));
  return { game, g, id, me, p: me.player, foe, foes, clock, msgs, run, wear, rnd, dist, hit };
}

describe('Klapperschlucht: Anschluss', () => {
  it('Irrlichtmoor ↔ Klapperschlucht führt auf freie Felder, abseits der Übergänge', () => {
    for (const [from, to] of [['klapperschlucht', 'irrlichtmoor'], ['irrlichtmoor', 'klapperschlucht']] as const) {
      const a = generateMap(from), b = generateMap(to), e = a.exits.find((x) => x.to === to)!;
      expect(isWalkable(b, e.tx, e.ty)).toBe(true);
      expect(findPath(b, b.playerSpawn.x, b.playerSpawn.y, e.tx, e.ty), to).toBeTruthy();
      expect(b.exits.some((x) => e.tx >= x.x0 && e.tx <= x.x1 && e.ty >= x.y0 && e.ty <= x.y1)).toBe(false);
      expect(findPath(a, a.playerSpawn.x, a.playerSpawn.y, e.x0, e.y0), from).toBeTruthy();
    }
  });

  it('alle Bewohner stehen auf erreichbarem Fels; am Hauptweg ist nichts, das von selbst angreift', () => {
    const m = generateMap('klapperschlucht'), game = new Game(1907, () => 1000, Math.random, 'klapperschlucht');
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const all = [...(game as any).entities.values()].filter((e) => e.mon);
    expect(new Set(all.map((e) => e.mon.def.id))).toEqual(new Set(CANYON));
    for (const e of all) {
      expect(findPath(m, m.playerSpawn.x, m.playerSpawn.y, e.x, e.y), `${e.mon.def.id} ${e.x},${e.y}`).toBeTruthy();
      expect(m.ground[e.y * m.width + e.x]).not.toBe(Ground.Water);
      if (e.mon.def.behaviour === 'aggressive') expect(e.y <= 20 || e.y >= 58, `${e.mon.def.id} ${e.x},${e.y}`).toBe(true);
    }
    for (const who of ['tilda', 'kord', 'hilke']) {
      const n = m.npcs.find((x) => x.shop === who)!;
      expect([[0, 1], [1, 0], [-1, 0], [0, -1]].some(([dx, dy]) => findPath(m, m.playerSpawn.x, m.playerSpawn.y, n.x + dx, n.y + dy)), who).toBe(true);
    }
    for (const [x, y] of BASKET_STEPS) expect(findPath(m, m.playerSpawn.x, m.playerSpawn.y, x, y)).toBeTruthy();
    for (const r of SHOPS.tilda.crafts!) for (const n of r.needs) expect(ITEMS[n.itemId], n.itemId).toBeDefined();
  });

  it('Beute, Familien, Geschichten und Klassenbindung stimmen', () => {
    for (const id of CANYON) {
      expect(FAMILY_OF[id]).toBeTruthy();
      for (const d of MONSTER_DEFS[id].drops) expect(ITEMS[d.itemId], d.itemId).toBeDefined();
    }
    for (const i of ['raeuberzwieback', 'panzerstein', 'klapperknochen', 'glutzacke', 'zackenklinge', 'sturmklinge', 'windstab', 'raeuberband', 'schlapphut', 'federkrone', 'geroellkern', 'klapperkern', 'schuetzenkern', 'warankern', 'harpyienherz']) {
      expect(ITEMS[i], i).toBeDefined();
      expect(LORE[i], i).toBeTruthy();
    }
    expect(raceOf('klapperbein')).toBe('untote');
    expect(canWear(ITEMS.sturmklinge, 'Schwertkämpfer')).toBe(true);
    expect(canWear(ITEMS.sturmklinge, 'Heiler')).toBe(false);
    expect(canWear(ITEMS.windstab, 'Heiler')).toBe(true);
  });
});

describe('Böen und Seilkorb', () => {
  const [x0, y0, x1] = CANYON_BRIDGES[2].r;
  const until = (g: ReturnType<typeof setup>, phase: string): void => {
    while (gustPhase(1, g.clock.t) !== phase) g.run(50);
  };

  it('wer in der Böe steht, hält sich fest; wer läuft, landet angeschlagen in der Klamm', () => {
    const s = setup([], 1, 'klapperschlucht');
    [s.me.x, s.me.y] = [x0 + 7, y0];
    until(s, 'calm');
    until(s, 'blow');
    expect(s.msgs.some((x) => x.t === 'info' && x.text.includes('klappern'))).toBe(true);
    until(s, 'calm');
    expect([s.me.x, s.me.y]).toEqual([x0 + 7, y0]);
    until(s, 'blow');
    s.game.handle(s.id, { t: 'move', x: x1 + 1, y: y0 });
    s.run(100);
    expect(s.me.y).toBeGreaterThanOrEqual(58);
    expect(isWalkable(s.game.map, s.me.x, s.me.y)).toBe(true);
    expect(s.me.hp).toBeLessThan(s.me.maxHp);
    expect(s.me.hp).toBeGreaterThan(0);
    expect(s.me.walk).toBeNull();
  });

  it('bei Windstille kommt man über jede Brücke, und auf Fels weht nichts', () => {
    for (const { r: [a, b, c, d], along } of CANYON_BRIDGES) {
      expect(onCanyonBridge(a, b)).toBe(false);
      expect(onCanyonBridge(along ? a + 2 : a, along ? b : b + 2)).toBe(true);
      expect(onCanyonBridge(c, d)).toBe(false);
    }
    // zwischen zwei Böen reicht die Zeit für die lange Brücke
    const s = setup([], 1, 'klapperschlucht');
    until(s, 'blow');
    until(s, 'calm');
    [s.me.x, s.me.y] = [x0 - 1, y0];
    s.game.handle(s.id, { t: 'move', x: x1 + 1, y: y0 });
    let calm = true;
    s.run(6000, () => { if (s.me.walk && onCanyonBridge(s.me.x, s.me.y) && gustPhase(1, s.clock.t) === 'blow') calm = false; });
    expect(calm).toBe(true);
    expect([s.me.x, s.me.y]).toEqual([x1 + 1, y0]);
  });

  it('immer steht ein Korb auf der einen Seite, wenn der andere drüben ist', () => {
    for (let t = 0; t < 40_000; t += 100) {
      expect(basketPlace(0, t) + basketPlace(1, t)).toBeCloseTo(1, 6);
      const b = basketAtStation(0, t);
      if (b) {
        expect(basketPlace(b.basket, t)).toBeCloseTo(0, 6);
        expect(basketPlace(b.basket, b.arrives)).toBeCloseTo(1, 6);
        expect(basketAtStation(1, t)!.basket).toBe(1 - b.basket);
      }
    }
  });

  it('Kord hebt einen in den Korb; unterwegs ist man sicher und steigt drüben aus', () => {
    const s = setup([], 1, 'klapperschlucht');
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const kord = ([...s.g.entities.values()] as any[]).find((e) => e.npc?.shop === 'kord');
    [s.me.x, s.me.y] = [kord.x, kord.y + 1];
    s.game.handle(s.id, { t: 'talk', id: kord.id });
    s.run(100);
    s.game.handle(s.id, { t: 'answer', npc: kord.id, option: 'einsteigen' });
    for (let k = 0; k < 2 * (BASKET_RIDE_MS + BASKET_WAIT_MS) && !s.p.ride; k += 50) s.run(50);
    expect(s.p.ride).toBeTruthy();
    expect(s.msgs.some((x) => x.t === 'ride' && x.id === s.id && x.basket !== null)).toBe(true);
    const at = [s.me.x, s.me.y];
    s.game.handle(s.id, { t: 'move', x: 60, y: 10 });
    s.run(1000);
    expect([s.me.x, s.me.y]).toEqual(at);
    s.run(BASKET_RIDE_MS + BASKET_WAIT_MS);
    expect(s.p.ride).toBeUndefined();
    expect([s.me.x, s.me.y]).toEqual([...BASKET_STEPS[1]]);
    s.game.handle(s.id, { t: 'move', x: 9, y: 9 });
    s.run(1500);
    expect(s.me.y).toBeGreaterThan(6);
  });
});

describe('Gegner der Klapperschlucht', () => {
  it('Geröllechse duckt sich: Schläge prallen ab, Zauber nicht', () => {
    const { g, foe, me, p, clock, rnd, run } = setup(['geroellechse']);
    rnd.fix = 0.01;
    g.monsterHurt(foe, foe.mon, me, 5, clock.t);
    expect(foe.mon.form.duck).toBe(true);
    const blow = { damage: 100, crit: false, miss: false }, spell = { ...blow };
    g.temper(p, foe, blow);
    g.temper(p, foe, spell, true);
    expect(blow.damage).toBe(35);
    expect(spell.damage).toBe(100);
    run(3000);
    expect(foe.mon.form.duck).toBeUndefined();
  });

  it('Klapperbein setzt sich genau einmal wieder zusammen', () => {
    const { g, foe, me, p, clock, rnd, run } = setup(['klapperbein']);
    rnd.fix = 0.01;
    const kill = (): void => g.landHit(me, p, foe, { damage: 9999, crit: false, miss: false }, undefined, clock.t);
    kill();
    expect(foe.dead).toBe(false);
    expect(foe.mon.form.heap).toBe(true);
    expect(g.coreHurt(foe, foe.mon, me.id, 999, undefined, clock.t)).toBe(false);
    run(2500);
    expect(foe.mon.form.heap).toBeUndefined();
    expect(foe.hp).toBe(Math.round(foe.maxHp * 0.4));
    kill();
    expect(foe.dead).toBe(true);
  });

  it('Heilen verletzt Untote, andere Gegner nicht', () => {
    for (const [mon, hurts] of [['klapperbein', true], ['geroellechse', false]] as const) {
      const s = setup([mon]);
      Object.assign(s.p, { skills: { heilen: 5 }, sp: 500, protectedUntil: 1e12 });
      const hp = s.foe.hp;
      s.game.handle(s.id, { t: 'skill', skill: 'heilen', target: s.foe.id });
      s.run(400);
      expect(s.foe.hp < hp, mon).toBe(hurts);
    }
  });

  it('Knochenschütze wirft aus der Ferne; der Schützenkern dämpft Würfe', () => {
    const { foe, id, msgs, run, g, me, p, clock, wear } = setup(['knochenschuetze'], 5);
    foe.mon.target = id;
    run(3000);
    expect(msgs.some((x) => x.t === 'attack' && x.skill === 'knochenwurf')).toBe(true);
    wear('kragenumhang' in ITEMS ? 'kragenumhang' : Object.values(ITEMS).find((i) => i.kind === 'garment')!.id, 'schuetzenkern');
    expect(p.coreFx.guardRanged).toBeCloseTo(0.2);
    const take = (skill?: string): number => {
      const hp = me.hp;
      g.landStrike(foe, foe.mon, me, p, { damage: 100, crit: false, miss: false }, clock.t, skill);
      return hp - me.hp;
    };
    expect(take('knochenwurf')).toBe(80);
    expect(take()).toBe(100);
  });

  it('Kluftwaran fegt alle ringsum weg', () => {
    const { foe, id, msgs, run, dist, rnd } = setup(['kluftwaran']);
    foe.mon.target = id;
    foe.mon.sweepAt = 1;
    rnd.fix = 0.5;
    run(50);
    expect(msgs.some((x) => x.t === 'effect' && x.kind === 'sweep')).toBe(true);
    expect(dist()).toBeGreaterThanOrEqual(3);
  });

  it('Harpyie: Der Flügelschlag weht nur weg, wer läuft', () => {
    for (const walks of [false, true]) {
      const { g, foe, me, id, msgs, run, clock, rnd } = setup(['schluchtharpyie'], 2);
      rnd.fix = 0.5;
      foe.mon.target = id;
      Object.assign(foe.mon, { beatAt: 1, dustAt: 1e15, swoopAt: 1e15 });
      run(50);
      expect(foe.mon.form.soar).toBe(true);
      expect(msgs.some((x) => x.t === 'effect' && x.kind === 'galewarn')).toBe(true);
      const from = [me.x, me.y];
      run(1500);
      if (walks) g.startWalk(me, [[me.x, me.y + 1], [me.x, me.y + 2]], clock.t);
      run(250);
      expect(msgs.some((x) => x.t === 'effect' && x.kind === 'gale')).toBe(true);
      expect(foe.mon.form.soar).toBeUndefined();
      expect(from[0] - me.x >= 2, String(walks)).toBe(walks);
    }
  });

  it('Harpyie stürzt sich auf den, der am weitesten weg steht, und ruft bei halben HP Klapperbeine', () => {
    const { game, g, foe, id, run, me } = setup(['schluchtharpyie'], 2);
    const far = g.entities.get(game.join({ send: () => {} }, { name: 'Weit' }));
    [far.x, far.y, far.maxHp, far.hp] = [me.x - 5, me.y, 1e6, 1e6];
    foe.mon.target = id;
    Object.assign(foe.mon, { beatAt: 1e15, dustAt: 1e15, swoopAt: 1 });
    run(50);
    expect(foe.mon.swoopOn).toBe(far.id);
    foe.hp = Math.floor(foe.maxHp * 0.49);
    run(1500);
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const helpers = ([...g.entities.values()] as any[]).filter((e) => e.mon?.def.id === 'klapperbein');
    expect(helpers.length).toBeGreaterThanOrEqual(2);
    expect(foe.mon.summoned).toBe(1);
  });
});

describe('Kerne der Klapperschlucht', () => {
  it('Klapperkern rettet einmal, danach ist Pause; die Pause geht beim Kartenwechsel mit', () => {
    const { game, id, me, p, wear, hit } = setup(['geroellechse']);
    wear('holzschild', 'klapperkern');
    me.maxHp = 1000;
    me.hp = 50;
    hit();
    expect(me.dead).toBe(false);
    expect(me.hp).toBe(200);
    expect(p.coreReady.klapperkern).toBeGreaterThan(0);
    me.hp = 50;
    hit();
    expect(me.dead).toBe(true);
    expect(game.takeOut(id)!.coreReady.klapperkern).toBeGreaterThan(0);
  });

  it('Warankern fegt über den Nachbarn', () => {
    const { g, foe, foes, me, p, clock, rnd, wear } = setup(['geroellechse', 'geroellechse']);
    wear('kurzschwert', 'warankern');
    rnd.fix = 0.05;
    g.landHit(me, p, foe, { damage: 100, crit: false, miss: false }, undefined, clock.t);
    expect(foes[1].maxHp - foes[1].hp).toBe(60);
  });

  it('Harpyienherz trägt einen weg und macht schnell', () => {
    const { me, p, wear, hit, dist, g, run } = setup(['geroellechse']);
    wear(Object.values(ITEMS).find((i) => i.kind === 'shoes' && !i.minTier && !i.jobs)!.id, 'harpyienherz');
    me.maxHp = 1000;
    me.hp = 380;
    const slow = g.walkSpeed(me);
    hit();
    expect(dist()).toBeGreaterThanOrEqual(4);
    expect(g.walkSpeed(me)).toBeLessThan(slow * 0.75);
    expect(g.selfView(me).buffs.some((b: { id: string }) => b.id === 'harpyienherz')).toBe(true);
    run(5200);
    expect(p.hasteUntil).toBe(0);
    expect(g.walkSpeed(me)).toBe(slow);
  });

  it('Windstab verkürzt die Zauberzeit um 8 %', () => {
    const { game, g, id, p } = setup();
    expect(g.castFaster(p)).toBe(0);
    p.inventory.push({ uid: 901, itemId: 'windstab', count: 1 });
    game.handle(id, { t: 'equip', uid: 901 });
    expect(g.castFaster(p)).toBeCloseTo(0.08);
  });
});
