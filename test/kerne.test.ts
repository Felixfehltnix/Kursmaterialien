// Kerne mit Fähigkeiten, Rassen und die Beute von Adlern, Wölfen und Ameisen.
import { describe, expect, it } from 'vitest';
import { CORES, FAMILY_OF, FRENZY_MAX_MS, ITEMS, LORE, MONSTER_DEFS, RACE_LABEL, type ServerMessage, coreEffects, isWalkable, raceOf } from '../shared/src/index.js';
import { Game } from '../server/src/game.js';

/** Figur und ein Gegner nebeneinander; `core` steckt in `item` (angelegt). */
function setup(core: string, item: string, mon: string, count = 1) {
  const clock = { t: 100_000 };
  let s = 7;
  const rnd = { fix: null as number | null };
  const msgs: ServerMessage[] = [];
  const game = new Game(1907, () => clock.t, () => rnd.fix ?? (s = (s * 16807) % 2147483647) / 2147483647, 'glutsaum', [{ id: mon, count }]);
  const id = game.join({ send: (m: ServerMessage) => msgs.push(m) }, { name: 'Kernträger' });
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const g = game as any, m = game.map;
  const me = g.entities.get(id);
  me.player.job = 'Schwertkämpfer';
  const foes = [...g.entities.values()].filter((e) => e.mon);
  let spot: [number, number] | null = null;
  for (let y = 12; y < m.height - 12 && !spot; y++) for (let x = 12; x < m.width - 12 && !spot; x++) {
    let ok = true;
    for (let dy = -4; dy <= 4 && ok; dy++) for (let dx = -4; dx <= 4 && ok; dx++) ok = isWalkable(m, x + dx, y + dy);
    if (ok) spot = [x, y];
  }
  [me.x, me.y] = spot!;
  foes.forEach((f, i) => {
    [f.x, f.y] = [spot![0] + 1, spot![1] + i - (count > 1 ? 1 : 0)];
    Object.assign(f.mon, { home: [f.x, f.y], activeAt: 0 });
  });
  me.player.inventory.push({ uid: 900, itemId: item, count: 1, sockets: 1, cores: core ? [core] : [] });
  game.handle(id, { t: 'equip', uid: 900 });
  me.maxHp = me.hp = 1_000_000;
  const run = (ms: number): void => {
    for (let k = 0; k < ms / 50; k++) {
      clock.t += 50;
      game.tick();
    }
  };
  const allies = () => [...g.entities.values()].filter((e) => e.mon?.ally);
  return { game, g, id, me, p: me.player, foes, clock, msgs, run, allies, rnd };
}

describe('Rassen', () => {
  it('jeder Gegner hat Familie und Rasse; Käfer, Raupen, Falter und Ameisen sind Insekten', () => {
    for (const id of Object.keys(MONSTER_DEFS)) expect(RACE_LABEL[raceOf(id)!], id).toBeTruthy();
    for (const id of ['kugelkaefer', 'stachelraupe', 'daemmerfalter', 'sandameise', 'ameisenkoenigin']) expect(raceOf(id), id).toBe('insekten');
    for (const id of ['kanalratte', 'wuestenwolf', 'jungadler', 'flederling', 'eichling', 'glibber']) expect(raceOf(id), id).not.toBe('insekten');
    for (const id of Object.keys(FAMILY_OF)) expect(raceOf(id), id).toBeDefined();
  });

  it('Glutkern: 10 % mehr Schaden gegen Insekten, sonst nichts', () => {
    expect(coreEffects(CORES.glutkern)).toEqual(['+10\u00a0% Schaden gegen Insekten']);
    for (const [mon, k] of [['sandameise', 1.1], ['wuestenwolf', 1]] as const) {
      const hit = (core: string): number => {
        const w = setup(core, 'fahlzahn', mon);
        w.rnd.fix = 0.5;
        return w.g.playerAttack(w.me, w.p, w.foes[0], null, 0, w.clock.t).damage;
      };
      expect(hit('glutkern')).toBe(Math.round(hit('') * k));
    }
  });
});

describe('Kerne mit Fähigkeiten', () => {
  it('Adlerkern: der erste Schlag trifft immer und härter, danach nicht mehr', () => {
    const w = setup('adlerkern', 'lauscherohren', 'wuestenwolf'), f = w.foes[0];
    f.mon.def = { ...f.mon.def, flee: 9999 };
    for (let i = 0; i < 100; i++) expect(w.g.playerAttack(w.me, w.p, f, null, 0, w.clock.t).miss).toBe(false);
    f.hp--;
    let miss = 0;
    for (let i = 0; i < 100; i++) if (w.g.playerAttack(w.me, w.p, f, null, 0, w.clock.t).miss) miss++;
    expect(miss).toBeGreaterThan(50);
    const dmg = (hp: number): number => {
      f.hp = hp;
      w.rnd.fix = 0.5;
      f.mon.def = { ...f.mon.def, flee: 0 };
      return w.g.playerAttack(w.me, w.p, f, null, 0, w.clock.t).damage;
    };
    expect(Math.abs(dmg(f.maxHp) - dmg(f.maxHp - 1) * 1.5)).toBeLessThanOrEqual(1);
  });

  it('Wolfskern: nach dem Sieg schneller, begrenzt lange, danach wieder normal', () => {
    const w = setup('wolfskern', 'fahlzahn', 'wuestenwolf');
    const base = w.p.derived.attackDelay;
    w.g.landHit(w.me, w.p, w.foes[0], { damage: 99_999, crit: false, miss: false }, undefined, w.clock.t);
    expect(w.foes[0].dead).toBe(true);
    expect(w.p.derived.attackDelay / base).toBeCloseTo(0.8, 1);
    expect(w.p.frenzyUntil).toBe(w.clock.t + 6000);
    expect(FRENZY_MAX_MS).toBeGreaterThan(6000);
    w.run(6200);
    expect(w.p.derived.attackDelay).toBe(base);
  });

  it('Ameisenkern: Nahkämpfer verletzen sich und können daran umfallen, Fernangriffe nicht', () => {
    const w = setup('ameisenkern', 'moospanzer', 'wuestenwolf'), f = w.foes[0];
    const res = { damage: 100, crit: false, miss: false };
    w.g.landStrike(f, f.mon, w.me, w.p, res, w.clock.t);
    expect(f.hp).toBe(f.maxHp - 15);
    w.g.landStrike(f, f.mon, w.me, w.p, res, w.clock.t, 'saeurewurf');
    expect(f.hp).toBe(f.maxHp - 15);
    f.hp = 5;
    w.g.landStrike(f, f.mon, w.me, w.p, res, w.clock.t);
    expect(f.dead).toBe(true);
    expect(w.msgs.some((m) => m.t === 'exp')).toBe(true);
    w.run(5000);
  });

  it('Sturmherz: fegt Gegner weg, macht schneller und braucht dann eine Pause', () => {
    const w = setup('sturmherz', 'laeuferschuhe', 'wuestenwolf', 3), f = w.foes[0];
    const slow = w.g.walkSpeed(w.me);
    w.rnd.fix = 0.01;
    w.g.landStrike(f, f.mon, w.me, w.p, { damage: 10, crit: false, miss: false }, w.clock.t);
    for (const o of w.foes) expect(Math.max(Math.abs(o.x - w.me.x), Math.abs(o.y - w.me.y))).toBe(3);
    expect(w.g.walkSpeed(w.me)).toBe(Math.round(slow / 1.3));
    const ready = w.p.gustReadyAt;
    w.g.landStrike(f, f.mon, w.me, w.p, { damage: 10, crit: false, miss: false }, w.clock.t + 1000);
    expect(w.p.gustReadyAt).toBe(ready);
    w.rnd.fix = null;
    w.run(4200);
    expect(w.g.walkSpeed(w.me)).toBe(slow);
  });

  it('Mähnenherz: Gegner erstarren zwei Sekunden, Bosse nicht', () => {
    for (const [mon, held] of [['wuestenwolf', true], ['fahlmaehne', false]] as const) {
      const w = setup('maehnenherz', 'fahlzahn', mon), f = w.foes[0];
      w.rnd.fix = 0.01;
      w.g.landHit(w.me, w.p, f, { damage: 1, crit: false, miss: false }, undefined, w.clock.t);
      w.rnd.fix = null;
      f.mon.nextAttackAt = 0;
      w.msgs.length = 0;
      w.run(1800);
      expect(w.msgs.some((m) => m.t === 'attack' && m.id === f.id), mon).toBe(!held);
      w.run(3000);
      expect(w.msgs.some((m) => m.t === 'attack' && m.id === f.id), mon).toBe(true);
    }
  });

  it('Königinnenherz: eine Leibwache, die mitkämpft, nicht angreifbar ist und wieder geht', () => {
    const w = setup('koeniginnenherz', 'sturmfeder', 'wuestenwolf'), f = w.foes[0];
    f.maxHp = f.hp = 1_000_000;
    f.mon.target = w.id;
    w.rnd.fix = 0.01;
    for (let i = 0; i < 3; i++) w.g.landStrike(f, f.mon, w.me, w.p, { damage: 10, crit: false, miss: false }, w.clock.t);
    w.rnd.fix = null;
    expect(w.allies()).toHaveLength(1);
    const ant = w.allies()[0];
    expect(w.msgs.some((m) => m.t === 'spawn' && m.e.id === ant.id && m.e.ally)).toBe(true);
    w.p.coreFx.guard = null; // im Test keine zweite
    w.game.handle(w.id, { t: 'attack', target: ant.id });
    expect(w.p.target).toBeNull();
    w.run(12_000);
    expect(w.msgs.some((m) => m.t === 'hit' && m.src === ant.id && m.dst === f.id && !m.miss)).toBe(true);
    expect(f.mon.damage.get(w.id)).toBeGreaterThan(0);
    expect(w.allies()).toHaveLength(1);
    w.run(4000);
    expect(w.allies()).toHaveLength(0);
    expect(w.g.respawns.some((r: { defId: string }) => r.defId === 'soldatenameise')).toBe(false);
  });
});

describe('Beute von Adlern, Wölfen und Ameisen', () => {
  it('fällt bei den richtigen Gegnern und hat eine Geschichte', () => {
    const from: Record<string, string[]> = {
      adlerei: ['jungadler', 'felsadler', 'seeadler', 'sturmkoenig'], kaktusfeige: ['duenenschakal', 'wuestenwolf', 'glutwolf', 'fahlmaehne'],
      honigtau: ['sandameise', 'saeureameise', 'brutpflegerin'], koeniginnengelee: ['brutpflegerin', 'soldatenameise', 'ameisenkoenigin'],
      fahlzahn: ['fahlmaehne'], bernsteinzepter: ['ameisenkoenigin'], sturmfeder: ['sturmkoenig', 'schluchtharpyie'],
      adlerkern: ['felsadler'], glutkern: ['feuerameise'], wolfskern: ['wuestenwolf'], ameisenkern: ['soldatenameise'],
      sturmherz: ['sturmkoenig'], maehnenherz: ['fahlmaehne'], koeniginnenherz: ['ameisenkoenigin'],
    };
    for (const [item, mons] of Object.entries(from)) {
      expect(ITEMS[item], item).toBeDefined();
      expect(LORE[item], item).toBeTruthy();
      expect(Object.values(MONSTER_DEFS).filter((d) => d.drops.some((x) => x.itemId === item)).map((d) => d.id).sort(), item).toEqual([...mons].sort());
    }
  });

  it('Kerne: gewöhnliche Gegner 0,1 %, Bosse 0,5 %', () => {
    for (const d of Object.values(MONSTER_DEFS)) for (const x of d.drops) if (CORES[x.itemId]) expect(x.chance, `${d.id}: ${x.itemId}`).toBe(d.boss || d.respawnAs ? 50 : 10);
  });

  it('Kaktusfeige heilt HP und SP zugleich', () => {
    const w = setup('', 'fahlzahn', 'wuestenwolf');
    w.p.inventory.push({ uid: 950, itemId: 'kaktusfeige', count: 1 });
    w.me.hp = 100;
    w.p.sp = 0;
    w.game.handle(w.id, { t: 'useItem', uid: 950 });
    expect(w.me.hp).toBe(190);
    expect(w.p.sp).toBe(Math.min(8, w.p.derived.maxSp));
  });
});
