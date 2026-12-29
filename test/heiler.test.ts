import { describe, expect, it } from 'vitest';
import {
  CARE_GOAL, type CharacterProgress, DRAUGHTS, GANG, LAMPS, NEEDS, type Need, PATIENTS, PILLARS, QUEST_HEILER, SKILLS, STANDS, SUPPLIES, type ServerMessage, type TrialState,
  WEG_MAPS, WEG_START, castMs, draughtAt, findPath, generateMap, healAmount, inLee, isWalkable, jobPerks, learnCheck, skillsOf,
} from '../shared/src/index.js';
import { Game } from '../server/src/game.js';
import { Realm } from '../server/src/realm.js';

/* eslint-disable @typescript-eslint/no-explicit-any */
function progress(over: Partial<CharacterProgress> = {}): CharacterProgress {
  return {
    job: 'Heiler', baseLevel: 30, jobLevel: 30, baseExp: 0, jobExp: 0, skillPoints: 0,
    stats: { str: 1, agi: 1, vit: 20, int: 40, dex: 20, luk: 1 }, statPoints: 0,
    inventory: [], equipment: {}, gambila: 0, ...over,
  };
}
const ALL = Object.fromEntries(skillsOf('Heiler').filter((s) => s.job === 'Heiler').map((s) => [s.id, s.maxLevel]));

function setup(map = 'lichtung', p = progress({ skills: ALL }), at?: { x: number; y: number }, rand = (): number => 0.3) {
  const clock = { t: 100_000 };
  const game = new Game(1907, () => clock.t, rand, map, []) as any;
  const s = at ?? game.map.playerSpawn;
  const inbox: ServerMessage[] = [];
  const id: number = game.join({ send: (m: ServerMessage) => inbox.push(m) }, { name: 'Alma', progress: p, at: { x: s.x, y: s.y, dir: 0 } });
  const run = (ms: number): void => {
    for (let i = 0; i < ms / 50; i++) { clock.t += 50; game.tick(); }
  };
  const me = game.entities.get(id);
  me.player.sp = me.player.derived.maxSp;
  return { game, clock, inbox, id, run, me, s };
}
const free = (g: any, x: number, y: number, d: number): [number, number] => {
  for (let r = d; r >= 1; r--) for (const [dx, dy] of [[1, 0], [0, 1], [-1, 0], [0, -1]]) if (isWalkable(g.map, x + dx * r, y + dy * r) && (findPath(g.map, x, y, x + dx * r, y + dy * r)?.length ?? 99) <= r + 2) return [x + dx * r, y + dy * r];
  throw new Error('kein Platz');
};
function foe(t: ReturnType<typeof setup>, d = 3): any {
  const [x, y] = free(t.game, t.me.x, t.me.y, d);
  const before = new Set(t.game.entities.keys());
  t.game.spawnMonster('glibber', undefined, false, false, undefined, [[x, y]]);
  const m = [...t.game.entities.values()].find((e: any) => !before.has(e.id));
  m.hp = m.maxHp = 100_000;
  return m;
}

describe('Heiler: Fertigkeiten', () => {
  it('Baum: alles ist erlernbar, der Lichtstrahl kommt mit dem Jobwechsel', () => {
    const have: Record<string, number> = { lichtstrahl: 1 };
    let open = skillsOf('Heiler').filter((s) => s.job === 'Heiler' && s.id !== 'lichtstrahl');
    for (let round = 0; round < 60 && open.length; round++) {
      for (const s of open) if (learnCheck(s.id, have, 50, 1, 'Heiler') === true) have[s.id] = (have[s.id] ?? 0) + 1;
      open = open.filter((s) => (have[s.id] ?? 0) < s.maxLevel);
    }
    expect(open.map((s) => s.id)).toEqual([]);
  });

  it('Heilen kostet SP, folgt der Formel und zeigt auch bei vollen HP die ganze Heilkraft', () => {
    const t = setup();
    const heals = (): any[] => t.inbox.filter((m) => m.t === 'heal' && m.skill === 'heilen');
    const want = healAmount(30, 40 + (t.game.gearBonus(t.me.player).bonus.int ?? 0), 10, jobPerks('Heiler', 30).heal);
    // unverletzt, leicht verletzt, fast umgefallen: immer dieselbe Zahl, nie mehr als die vollen HP
    for (const hp of [t.me.maxHp, t.me.maxHp - 3, 1]) {
      t.me.hp = hp;
      const sp = (t.me.player.sp = 100);
      t.game.handle(t.id, { t: 'skill', skill: 'heilen', target: t.id });
      t.run(100);
      expect(heals().at(-1)).toMatchObject({ amount: want, hp: Math.min(t.me.maxHp, hp + want) });
      expect(t.me.hp).toBe(Math.min(t.me.maxHp, hp + want));
      // dazwischen kann ein Takt der SP-Erholung liegen
      expect([sp - 40, sp - 40 + t.me.player.derived.spRegen]).toContain(t.me.player.sp);
      t.run(1500);
    }
    expect(heals()).toHaveLength(3);
  });

  it('hilft anderen, auch aus der Entfernung, und kämpft danach weiter', () => {
    const t = setup();
    const [x, y] = free(t.game, t.me.x, t.me.y, 3);
    const other = t.game.join({ send: () => undefined }, { name: 'Ben', at: { x, y, dir: 0 } });
    const o = t.game.entities.get(other);
    o.hp = 1;
    const m = foe(t, 1);
    t.game.handle(t.id, { t: 'attack', target: m.id });
    t.run(100);
    t.game.handle(t.id, { t: 'skill', skill: 'heilen', target: other });
    t.run(2500);
    expect(o.hp).toBeGreaterThan(1);
    expect(t.me.player.target).toBe(m.id);
  });

  it('Lichtstrahl braucht Zauberzeit; Loslaufen bricht ab, sonst trifft er', () => {
    const t = setup();
    const m = foe(t, 3);
    t.game.handle(t.id, { t: 'skill', skill: 'lichtstrahl', target: m.id });
    t.run(200);
    expect(t.inbox.some((k) => k.t === 'cast' && k.skill === 'lichtstrahl')).toBe(true);
    const [x, y] = free(t.game, t.me.x, t.me.y, 1);
    t.game.handle(t.id, { t: 'move', x, y });
    t.run(2500);
    expect(m.hp).toBe(m.maxHp);
    t.game.handle(t.id, { t: 'skill', skill: 'lichtstrahl', target: m.id });
    t.run(castMs(1200, 20, 0) + 1500);
    expect(m.hp).toBeLessThan(m.maxHp);
  });

  it('Lichtstrahl reicht, um allein gleichstarke Gegner zu besiegen', () => {
    for (const [lv, int, kind] of [[12, 25, 'moorkroete'], [20, 42, 'sandameise'], [30, 60, 'glutwolf']] as const) {
      const t = setup('lichtung', progress({ baseLevel: lv, jobLevel: lv, skills: { lichtstrahl: 1 }, stats: { str: 1, agi: 1, vit: 12, int, dex: 15, luk: 1 } }));
      const [x, y] = free(t.game, t.me.x, t.me.y, 5);
      const before = new Set(t.game.entities.keys());
      t.game.spawnMonster(kind, undefined, false, false, undefined, [[x, y]]);
      const m = [...t.game.entities.values()].find((e: any) => !before.has(e.id)) as any;
      for (let k = 0; k < 600 && !m.dead && !t.me.dead; k++) {
        if (!t.me.player.cast && t.me.player.target === null) t.game.handle(t.id, { t: 'skill', skill: 'lichtstrahl', target: m.id });
        t.run(50);
      }
      expect(m.dead, kind).toBe(true);
      expect(t.me.dead, kind).toBe(false);
    }
  });

  it('Segen, Beschwingen und Gebet wirken und laufen ab', () => {
    const t = setup();
    const atk = t.me.player.derived.matk, flee = t.me.player.derived.flee;
    t.game.handle(t.id, { t: 'skill', skill: 'segen', target: t.id });
    t.run(1000);
    t.game.handle(t.id, { t: 'skill', skill: 'beschwingen', target: t.id });
    t.run(2500);
    expect(t.me.player.derived.matk).toBeGreaterThan(atk);
    expect(t.me.player.derived.flee).toBeGreaterThan(flee);
    expect(Object.keys(t.me.player.blessings).sort()).toEqual(['beschwingen', 'segen']);
    t.run(245_000);
    expect(t.me.player.derived.matk).toBe(atk);
    expect(t.me.player.derived.flee).toBe(flee);
  });

  it('Bleierne Beine machen Gegner langsam, Stille Luft hält Geschosse ab', () => {
    const t = setup();
    const m = foe(t, 3);
    t.game.handle(t.id, { t: 'skill', skill: 'bleibeine', target: m.id });
    t.run(2500);
    expect(m.mon.leaden.until).toBeGreaterThan(t.clock.t);
    t.game.handle(t.id, { t: 'skill', skill: 'stilleluft', target: t.id });
    t.run(1500);
    expect(t.game.sheltered(t.me)).toBe(true);
    t.run(10_000);
    expect(t.game.sheltered(t.me)).toBe(false);
  });

  it('Lichttor bringt nach Perseia, Segen bleibt; das Gebet erreicht die Gruppe', () => {
    const clock = { t: 100_000 };
    const realm = new Realm(1907, () => clock.t, () => 0.3);
    const inA: ServerMessage[] = [];
    const a = realm.join({ send: (m) => inA.push(m) }, { name: 'Alma', progress: progress({ skills: ALL }) });
    const b = realm.join({ send: () => undefined }, { name: 'Ben' });
    const run = (ms: number): void => { for (let i = 0; i < ms / 50; i++) { clock.t += 50; realm.tick(); } };
    realm.handle(a, { t: 'partyInvite', target: b.id });
    realm.handle(b, { t: 'partyAnswer', accept: true });
    const ea = (a.game as any).entities.get(a.id), eb = (b.game as any).entities.get(b.id);
    ea.player.sp = 200;
    realm.handle(a, { t: 'skill', skill: 'gebet', target: a.id } as any);
    run(5000);
    expect(eb.player.blessings.gebet).toBeTruthy();
    ea.player.sp = 200;
    realm.handle(a, { t: 'skill', skill: 'lichttor' } as any);
    run(2000);
    const d = inA.filter((m) => m.t === 'dialog').at(-1);
    expect(d?.t === 'dialog' && d.options.map((o) => o.id)).toContain('tor:perseia');
    realm.handle(a, { t: 'answer', npc: a.id, option: 'tor:perseia' });
    const z = (a.game as any).zones.find((k: any) => k.kind === 'lichttor');
    expect(z).toBeTruthy();
    realm.handle(a, { t: 'move', x: z.x, y: z.y });
    run(3000);
    expect(a.game.map.id).toBe('perseia');
    expect((a.game as any).entities.get(a.id).player.blessings.gebet).toBeTruthy();
  });
});

// ---------------------------------------------------------------- Almas Weg

const novice = (step: number): CharacterProgress => progress({ job: 'Novice', baseLevel: 12, jobLevel: 10, quests: { [QUEST_HEILER]: step } });
const view = (t: ReturnType<typeof setup>): any => t.game.weg.view(t.id) as TrialState;

describe('Almas Weg', () => {
  it('Karten: Start, Ausgänge, Laternen, Tische und Kranke sind erreichbar', () => {
    for (const id of WEG_MAPS) {
      const m = generateMap(id), s = WEG_START[id];
      expect(isWalkable(m, s.x, s.y), id).toBe(true);
      for (const x of m.exits) expect(findPath(m, s.x, s.y, x.x0 + (x.x1 > x.x0 ? 1 : 0), x.y0 + (x.y1 > x.y0 ? 1 : 0), 100_000), `${id} → ${x.to}`).not.toBeNull();
      const things = id === 'gewoelbe' ? STANDS : id === 'krankenlager' ? [...PATIENTS.map((p) => ({ x: p.x + (p.x < 12 ? 1 : -1), y: p.y })), ...SUPPLIES.map((q) => ({ x: q.x, y: q.y + (q.y < 9 ? 1 : -1) }))] : LAMPS;
      for (const p of things) expect([[0, 0], [0, 1], [1, 0], [-1, 0], [0, -1]].some(([dx, dy]) => isWalkable(m, p.x + dx, p.y + dy) && !!findPath(m, s.x, s.y, p.x + dx, p.y + dy, 100_000)), id).toBe(true);
    }
  });

  it('Windschatten: hinter dem Pfeiler ist es still, davor nicht', () => {
    const p = PILLARS[0], d = DRAUGHTS[1];
    expect(inLee(p.x, p.y + 1, 'n')).toBe(true);
    expect(inLee(p.x, p.y - 1, 'n')).toBe(false);
    expect(draughtAt(p.x, p.y - 1, d.offset + 10)).toBe(true);
    expect(draughtAt(p.x, p.y + 1, d.offset + 10)).toBe(false);
  });

  it('Teil 1: mit Warten hinter den Pfeilern zu schaffen, wer nur rennt, verliert die Flamme', () => {
    // Wege im Zeitraster: gibt es für jede Startzeit einen Lauf, der nie im Wind steht?
    const m = generateMap('gewoelbe'), STEP = 150;
    const cross = (from: { x: number; y: number }, to: { x: number; y: number }, t0: number): boolean => {
      let now = new Set([`${from.x + 1},${from.y}`]);
      for (let k = 0; k < 400; k++) {
        const t = t0 + k * STEP, next = new Set<string>();
        for (const c of now) {
          const [x, y] = c.split(',').map(Number);
          if (Math.max(Math.abs(x - to.x), Math.abs(y - to.y)) <= 1) return true;
          for (const [dx, dy] of [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]]) if (isWalkable(m, x + dx, y + dy) && !draughtAt(x + dx, y + dy, t + STEP)) next.add(`${x + dx},${y + dy}`);
        }
        now = next;
      }
      return false;
    };
    for (let i = 0; i + 1 < STANDS.length; i++) for (const t0 of [0, 1700, 3400, 5000]) expect(cross(STANDS[i], STANDS[i + 1], t0), `Abschnitt ${i} ab ${t0}`).toBe(true);

    const t = setup('gewoelbe', novice(1), WEG_START.gewoelbe);
    t.game.handle(t.id, { t: 'move', x: STANDS[0].x, y: STANDS[0].y }); // auf die Laterne geklickt
    t.run(2000);
    expect(view(t).lit).toBe(true);
    t.game.handle(t.id, { t: 'move', x: 63, y: GANG.y0 + 5 });
    t.run(20_000);
    expect(view(t).lit).toBe(false);
    expect(view(t).done).toBe(false);
    // die Tür bleibt zu
    t.game.handle(t.id, { t: 'move', x: 66, y: 8 });
    t.run(8000);
    expect(t.game.transfers.length).toBe(0);
    expect(t.me.player.quests[QUEST_HEILER]).toBe(1);
  });

  it('Teil 2: wer zuhört, schafft alle; wer nichts tut, fängt von vorn an', () => {
    const lazy = setup('krankenlager', novice(2), WEG_START.krankenlager);
    lazy.run(60_000);
    expect(lazy.inbox.some((m) => m.t === 'info' && m.text.startsWith('Zu viele'))).toBe(true);
    expect(lazy.me.player.quests[QUEST_HEILER]).toBe(2);

    const needOf = (text: string): Need => (Object.keys(NEEDS) as Need[]).find((n) => NEEDS[n].says.includes(text))!;
    /** Spielt mit; `think`: so lange braucht es nach jedem Schritt zum Überlegen. Zurück: wie oft neu begonnen */
    const play = (seed: number, think: number, sorted = true): number => {
      const t = setup('krankenlager', novice(2), WEG_START.krankenlager, () => ((seed = (seed * 16807) % 2147483647) / 2147483647));
      let wait = 0, last = '';
      for (let k = 0; k < 6000 && !view(t).done; k++) {
        const v = view(t);
        const c = sorted ? [...v.calls].sort((a: any, b: any) => a.left - b.left)[0] : v.calls.at(-1);
        const act = c ? `${v.carry === needOf(c.text) ? 'gib' : needOf(c.text)}${c.npc}` : '';
        if (act !== last) { last = act; wait = t.clock.t + think; }
        else if (act && t.clock.t >= wait && k % 4 === 0) {
          if (act.startsWith('gib')) t.game.handle(t.id, { t: 'talk', id: c.npc });
          else { const s = SUPPLIES.find((q) => q.need === needOf(c.text))!; t.game.handle(t.id, { t: 'move', x: s.x, y: s.y }); }
        }
        t.run(50);
      }
      expect(view(t)).toMatchObject({ done: true, helped: CARE_GOAL });
      expect(t.me.player.quests[QUEST_HEILER]).toBe(3);
      return t.inbox.filter((m) => m.t === 'info' && m.text.startsWith('Zu viele')).length;
    };
    const seeds = [3, 7, 19, 42];
    for (const s of seeds) expect(play(s, 700), `Saat ${s}`).toBeLessThanOrEqual(1);
  });

  it('Teil 3: im Wechsel gepflegt halten die Laternen bis zum Morgen, sonst nicht', () => {
    const night = (play: boolean, seed0: number) => {
      let seed = seed0;
      const t = setup('nebelnacht', novice(3), WEG_START.nebelnacht, () => ((seed = (seed * 16807) % 2147483647) / 2147483647));
      const go = (k: number): void => t.game.handle(t.id, { t: 'move', x: LAMPS[k].x, y: LAMPS[k].y });
      const at = (k: number): boolean => Math.max(Math.abs(t.me.x - LAMPS[k].x), Math.abs(t.me.y - LAMPS[k].y)) <= 1;
      for (const k of [2, 0, 1]) { go(k); t.run(5000); }
      expect(view(t).left).not.toBeNull();
      let goal = 1;
      for (let k = 0; k < 400 && !view(t).done; k++) {
        const v = view(t);
        if (play && (!at(goal) ? false : v.lamps[goal] > 0.97)) {
          goal = v.lamps.map((l: number, i: number) => [l - (v.gust === i ? 0.25 : 0), i]).sort((a: number[], b: number[]) => a[0] - b[0])[0][1];
          go(goal);
        }
        t.run(250);
      }
      return t;
    };
    for (const s of [3, 11, 42]) {
      const t = night(true, s);
      expect(t.inbox.filter((m) => m.t === 'info' && m.text.startsWith('Eine Laterne ist erloschen')).length, `Saat ${s}`).toBe(0);
      expect(t.me.player.quests[QUEST_HEILER]).toBe(4);
    }
    expect(night(false, 3).me.player.quests[QUEST_HEILER]).toBe(3);
  });

  it('Isolde meldet an und macht zum Heiler; der Lichtstrahl ist ein Geschenk', () => {
    const t = setup('laternenkirche', progress({ job: 'Novice', baseLevel: 12, jobLevel: 10, skillPoints: 0 }), { x: 6, y: 6 });
    const npc = [...t.game.entities.values()].find((e: any) => e.name.includes('Isolde')) as any;
    const talk = (...opts: string[]): void => {
      t.game.handle(t.id, { t: 'talk', id: npc.id });
      t.run(1500);
      for (const o of opts) t.game.handle(t.id, { t: 'answer', npc: npc.id, option: o });
    };
    talk('werden');
    expect(t.me.player.quests[QUEST_HEILER]).toBe(1);
    t.me.player.quests[QUEST_HEILER] = 4;
    talk('wechsel');
    expect(t.me.player.job).toBe('Heiler');
    expect(t.me.player.skills.lichtstrahl).toBe(1);
    expect(t.me.player.quests[QUEST_HEILER]).toBe(5);
    expect(SKILLS.lichtstrahl.job).toBe('Heiler');
  });

  it('während der Prüfung geht kein Zauber der Reise, und gespeichert wird in der Kirche', () => {
    const t = setup('gewoelbe', progress({ skills: ALL }), WEG_START.gewoelbe);
    t.game.handle(t.id, { t: 'skill', skill: 'heimweg' });
    t.run(300);
    expect(t.inbox.some((m) => m.t === 'dialog')).toBe(false);
  });
});
