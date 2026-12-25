import { describe, expect, it } from 'vitest';
import { BLOWHOLES, BLOWHOLE_REACH, BREAKERS, BRANDUNGSLAUF_START, CHECKPOINTS, type CharacterProgress, QUEST_SCHWERT, type ServerMessage, TRIAL_RETURN, breakerPhase, findPath, generateMap, isWalkable, jobBonus, jobGain, jobPerks, nextJobGain } from '../shared/src/index.js';
import { Game } from '../server/src/game.js';
import { Realm } from '../server/src/realm.js';

type Dialog = Extract<ServerMessage, { t: 'dialog' }>;

function progress(over: Partial<CharacterProgress> = {}): CharacterProgress {
  return {
    job: 'Novice', baseLevel: 15, jobLevel: 10, baseExp: 0, jobExp: 0, skillPoints: 9,
    stats: { str: 10, agi: 10, vit: 10, int: 1, dex: 10, luk: 1 }, statPoints: 0,
    inventory: [], equipment: {}, gambila: 0, ...over,
  };
}

function setup(map: string, at: { x: number; y: number }, p?: CharacterProgress) {
  const clock = { t: 10_000 };
  const game = new Game(1907, () => clock.t, () => 0.5, map);
  const inbox: ServerMessage[] = [];
  const id = game.join({ send: (m) => inbox.push(m) }, { name: 'Prüfling', progress: p ?? progress(), at: { ...at, dir: 0 } });
  const run = (ms: number): void => {
    for (let i = 0; i < ms / 50; i++) {
      clock.t += 50;
      game.tick();
    }
  };
  const npc = (name: string): number => [...(game as unknown as { entities: Map<number, { id: number; name: string; kind: string }> }).entities.values()].find((e) => e.kind === 'npc' && e.name === name)!.id;
  const lastDialog = (): Dialog | undefined => inbox.filter((m): m is Dialog => m.t === 'dialog').at(-1);
  return { game, clock, inbox, id, run, npc, lastDialog };
}

describe('Brandungswacht und Brandungslauf', () => {
  it('die Stadt ist von der Seilbahn aus überall erreichbar: Gilde, Hafen, Brücke, Prüfungssteg', () => {
    const m = generateMap('brandungswacht');
    const from = m.playerSpawn;
    const guild = m.exits.find((x) => x.to === 'gildenhalle')!;
    const trial = m.exits.find((x) => x.to === 'brandungslauf')!;
    expect(findPath(m, from.x, from.y, guild.x0, guild.y0, 100000)).not.toBeNull();
    expect(findPath(m, from.x, from.y, trial.x0, trial.y0, 100000)).not.toBeNull();
    expect(findPath(m, from.x, from.y, 60, 19, 100000)).not.toBeNull(); // Steg im Hafen
    expect(findPath(m, from.x, from.y, 5, 18, 100000)).not.toBeNull(); // über die Hängebrücke zur Mühle
    expect(isWalkable(m, 30, 50)).toBe(true); // Südgasse
    expect(isWalkable(m, 15, 25)).toBe(false); // Meer zwischen Festland und Insel
  });

  it('im Lauf: jede Wellenbahn kreuzt den Weg, Wegsteine liegen auf Felsen außerhalb der Bahnen', () => {
    const m = generateMap('brandungslauf');
    for (const b of BREAKERS) {
      let crossings = 0;
      for (let y = 0; y < m.height; y++) for (let x = b.x0; x <= b.x1; x++) if (isWalkable(m, x, y)) crossings++;
      expect(crossings).toBeGreaterThan(0);
    }
    for (const c of CHECKPOINTS) {
      expect(isWalkable(m, c.x, c.y)).toBe(true);
      expect(BREAKERS.some((b) => c.x >= b.x0 && c.x <= b.x1)).toBe(false);
    }
  });

  it('Meisterin Varga nimmt Novizen erst ab Job-Level 10 zur Prüfung an', () => {
    const t = setup('gildenhalle', { x: 9, y: 5 }, progress({ jobLevel: 6 }));
    t.game.handle(t.id, { t: 'talk', id: t.npc('Meisterin Varga') });
    t.run(100);
    expect(t.lastDialog()!.options.map((o) => o.id)).toContain('werden');
    t.game.handle(t.id, { t: 'answer', npc: t.npc('Meisterin Varga'), option: 'werden' });
    expect(t.lastDialog()!.text).toContain('Job-Level 10');
    expect(t.game.progressOf(t.id)!.quests?.[QUEST_SCHWERT]).toBeUndefined();
    // nicht angebotene Antworten zählen nicht
    t.game.handle(t.id, { t: 'answer', npc: t.npc('Meisterin Varga'), option: 'wechsel' });
    expect(t.game.progressOf(t.id)!.job).toBe('Novice');

    const u = setup('gildenhalle', { x: 9, y: 5 });
    u.game.handle(u.id, { t: 'talk', id: u.npc('Meisterin Varga') });
    u.run(100);
    u.game.handle(u.id, { t: 'answer', npc: u.npc('Meisterin Varga'), option: 'werden' });
    expect(u.game.progressOf(u.id)!.quests?.[QUEST_SCHWERT]).toBe(1);
  });

  it('ohne Anmeldung sperrt das Tor am Prüfungssteg, mit Anmeldung geht es hinaus', () => {
    const clock = { t: 1000 };
    const realm = new Realm(1907, () => clock.t, () => 0.5);
    const tick = (n: number): void => {
      for (let i = 0; i < n; i++) {
        clock.t += 50;
        realm.tick();
      }
    };
    const city = realm.games.get('brandungswacht')!;
    const gate = city.map.exits.find((x) => x.to === 'brandungslauf')!;
    for (const [quest, want] of [[0, 'brandungswacht'], [1, 'brandungslauf']] as const) {
      const inbox: ServerMessage[] = [];
      const t = { game: city, id: city.join({ send: (m) => inbox.push(m) }, { name: `P${quest}`, progress: progress({ quests: { [QUEST_SCHWERT]: quest } }), at: { x: 40, y: 54, dir: 4 } }) };
      (realm as unknown as { tickets: Set<typeof t> }).tickets.add(t);
      city.handle(t.id, { t: 'move', x: gate.x0 + 1, y: gate.y0 });
      tick(60);
      expect(t.game.map.id).toBe(want);
      if (quest === 0) expect(inbox.some((m) => m.t === 'info' && m.text.includes('Erlaubnis'))).toBe(true);
      else expect([t.game.getEntity(t.id)!.x, t.game.getEntity(t.id)!.y]).toEqual([BRANDUNGSLAUF_START.x, BRANDUNGSLAUF_START.y]);
    }
  });

  it('ein Brecher spült zurück zum letzten Wegstein; auf dem Felsen ist man sicher', () => {
    const b = BREAKERS[1];
    const t = setup('brandungslauf', { x: 20, y: 16 }, progress({ quests: { [QUEST_SCHWERT]: 1 } }));
    t.run(100); // Wegstein 1 erreicht
    // kurz vor dem Brechen in die Bahn stellen
    const me = t.game.getEntity(t.id)! as { x: number; y: number };
    while (breakerPhase(b, t.clock.t) < b.period - 400 || breakerPhase(b, t.clock.t) > b.period - 300) t.run(50);
    me.x = 23;
    me.y = 15;
    t.run(600);
    expect([me.x, me.y]).toEqual([CHECKPOINTS[1].x, CHECKPOINTS[1].y]);
    expect(t.inbox.some((m) => m.t === 'effect' && m.kind === 'splash')).toBe(true);
    // auf dem Felsen bleibt man stehen
    me.x = 20;
    me.y = 16;
    t.run(b.period + 200);
    expect([me.x, me.y]).toEqual([20, 16]);
  });

  it('der ganze Lauf ist vom Start bis zum Ziel begehbar, Wegsteine liegen außerhalb der Fontänen', () => {
    const m = generateMap('brandungslauf');
    expect(findPath(m, BRANDUNGSLAUF_START.x, BRANDUNGSLAUF_START.y, 96, 20, 200000)).not.toBeNull();
    for (const g of BLOWHOLES) {
      expect(isWalkable(m, g.x, g.y)).toBe(false);
      for (const c of CHECKPOINTS) expect(Math.max(Math.abs(c.x - g.x), Math.abs(c.y - g.y))).toBeGreaterThan(BLOWHOLE_REACH);
    }
  });

  it('eine Fontäne aus dem Gischtloch wirft zurück zum Wegstein', () => {
    const g = BLOWHOLES[2];
    const t = setup('brandungslauf', { x: 58, y: 20 }, progress({ quests: { [QUEST_SCHWERT]: 1 } }));
    t.run(100); // Wegstein vor dem Plateau
    const me = t.game.getEntity(t.id)! as { x: number; y: number };
    while (breakerPhase(g, t.clock.t) < g.period - 400 || breakerPhase(g, t.clock.t) > g.period - 300) t.run(50);
    me.x = g.x + 1;
    me.y = g.y;
    t.run(600);
    expect([me.x, me.y]).toEqual([CHECKPOINTS[4].x, CHECKPOINTS[4].y]);
    expect(t.inbox.some((m) => m.t === 'info' && m.text.includes('Gischtloch'))).toBe(true);
  });

  it('am Ziel ist der Lauf geschafft, Varga macht daraus einen Schwertkämpfer mit Job-Boni', () => {
    const t = setup('brandungslauf', { x: 96, y: 20 }, progress({ quests: { [QUEST_SCHWERT]: 1 } }));
    t.run(100);
    expect(t.game.progressOf(t.id)!.quests?.[QUEST_SCHWERT]).toBe(2);
    // wer mitten im Lauf speichert, steht beim nächsten Mal am Prüfungssteg
    expect(t.game.progressOf(t.id)!.place).toEqual({ map: 'brandungswacht', ...TRIAL_RETURN });

    const v = setup('gildenhalle', { x: 9, y: 5 }, progress({ quests: { [QUEST_SCHWERT]: 2 } }));
    v.game.handle(v.id, { t: 'talk', id: v.npc('Meisterin Varga') });
    v.run(100);
    expect(v.lastDialog()!.options.map((o) => o.id)).toEqual(['wechsel', 'bye']);
    v.game.handle(v.id, { t: 'answer', npc: v.npc('Meisterin Varga'), option: 'wechsel' });
    const p = v.game.progressOf(v.id)!;
    expect(p).toMatchObject({ job: 'Schwertkämpfer', jobLevel: 1, quests: { [QUEST_SCHWERT]: 3 } });
    expect(v.game.getEntity(v.id)!.look?.outfit).toBe('schwert');
    expect(v.inbox.some((m) => m.t === 'info' && m.text.includes('Schwertkämpfer'))).toBe(true);
  });

  it('Job-Boni gibt es nur für echte Klassen, sie wachsen mit dem Job-Level', () => {
    expect(jobBonus('Novice', 10)).toEqual({});
    expect(jobBonus('Schwertkämpfer', 1)).toEqual({});
    expect(jobBonus('Schwertkämpfer', 10)).toEqual({ str: 1, vit: 1, dex: 1 });
    expect(Object.values(jobBonus('Schwertkämpfer', 50)).reduce((a, b) => a + b, 0)).toBe(14);
  });

  it('Schwertkämpfer haben mehr HP als Novizen, Meilensteine wirken ab ihrem Job-Level', () => {
    const hero = (job: 'Novice' | 'Schwertkämpfer', jobLevel: number) => {
      const t = setup('brandungswacht', { ...TRIAL_RETURN }, progress({ job, jobLevel, baseLevel: 30 }));
      const e = t.game.getEntity(t.id) as unknown as { maxHp: number; player: { derived: { atk: number; hpRegen: number; attackDelay: number } } };
      return { hp: e.maxHp, ...e.player.derived };
    };
    const nov = hero('Novice', 9), s1 = hero('Schwertkämpfer', 1), s9 = hero('Schwertkämpfer', 9), s10 = hero('Schwertkämpfer', 10), s19 = hero('Schwertkämpfer', 19), s20 = hero('Schwertkämpfer', 20);
    expect(s1.hp / nov.hp).toBeCloseTo(1.3, 1);
    expect(s10.atk).toBeGreaterThan(s9.atk);
    expect(s20.hp / s19.hp).toBeCloseTo(1.05, 2);
    expect(hero('Schwertkämpfer', 30).hpRegen).toBeGreaterThan(hero('Schwertkämpfer', 29).hpRegen);
    expect(hero('Schwertkämpfer', 40).attackDelay).toBeLessThan(hero('Schwertkämpfer', 39).attackDelay);
    const p = jobPerks('Schwertkämpfer', 50);
    expect(p.atk).toBeCloseTo(0.08);
    expect(p.hp).toBeCloseTo(0.1);
    expect(jobPerks('Novice', 10)).toMatchObject({ atk: 0, hp: 0, regen: 0, aspd: 0 });
  });

  it('der nächste Bonus steht fest, am Ende kommt keiner mehr', () => {
    expect(nextJobGain('Schwertkämpfer', 8)).toEqual({ level: 10, gains: ['+1 DEX', '+3 % Angriff'] });
    expect(nextJobGain('Schwertkämpfer', 50)).toBeNull();
    expect(nextJobGain('Novice', 3)).toBeNull();
    expect(jobGain('Schwertkämpfer', 3)).toEqual([]);
  });

  it('Greta am Windkamm lässt rasten: volle HP', () => {
    const m = generateMap('windkamm');
    const g = m.npcs.find((n) => n.shop === 'greta')!;
    const t = setup('windkamm', { x: g.x, y: g.y + 1 });
    const me = t.game.getEntity(t.id)! as { hp: number; maxHp: number };
    me.hp = 5;
    t.game.handle(t.id, { t: 'talk', id: t.npc('Greta') });
    t.run(100);
    t.game.handle(t.id, { t: 'answer', npc: t.npc('Greta'), option: 'rasten' });
    expect(me.hp).toBe(me.maxHp);
  });
});
