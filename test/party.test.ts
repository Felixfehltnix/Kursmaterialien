import { describe, expect, it } from 'vitest';
import type { ServerMessage } from '../shared/src/index.js';
import { Realm } from '../server/src/realm.js';

type Ent = { id: number; kind: string; dead: boolean; name: string; mon?: { damage: Map<number, number>; def: { exp: { base: number; job: number } } } };
const ents = (g: unknown): Ent[] => [...(g as { entities: Map<number, Ent> }).entities.values()];

function setup() {
  const clock = { t: 1000 };
  const realm = new Realm(1907, () => clock.t, () => 0.5);
  const inA: ServerMessage[] = [], inB: ServerMessage[] = [], inC: ServerMessage[] = [];
  const a = realm.join({ send: (m) => inA.push(m) }, { name: 'Anna' });
  const b = realm.join({ send: (m) => inB.push(m) }, { name: 'Ben' });
  const c = realm.join({ send: (m) => inC.push(m) }, { name: 'Cleo' });
  const tick = (n = 20): void => {
    for (let i = 0; i < n; i++) {
      clock.t += 50;
      realm.tick();
    }
  };
  return { clock, realm, a, b, c, inA, inB, inC, tick };
}

/** Gegner umfallen lassen, als hätte nur `by` ihn besiegt */
function kill(game: unknown, by: number): { base: number; job: number } {
  const m = ents(game).find((e) => e.kind === 'monster' && !e.dead)!;
  m.mon!.damage.clear();
  m.mon!.damage.set(by, 100);
  (game as { monsterDie(t: unknown, m: unknown, now: number): void }).monsterDie(m, m.mon, 1000);
  return m.mon!.def.exp;
}

describe('Gruppen', () => {
  it('einladen, annehmen, Erfahrung teilen, verlassen', () => {
    const { realm, a, b, inA, inB, inC, tick } = setup();
    realm.handle(a, { t: 'partyInvite', target: b.id });
    expect(inB.some((m) => m.t === 'partyAsk' && m.from === 'Anna')).toBe(true);
    realm.handle(b, { t: 'partyAnswer', accept: true });
    tick();
    const last = [...inA].reverse().find((m) => m.t === 'party');
    expect(last?.t === 'party' && last.members?.map((m) => [m.name, m.leader, m.you])).toEqual([['Anna', true, true], ['Ben', false, false]]);

    // Anna besiegt allein einen Gegner: Anna und Ben bekommen je die Hälfte, Cleo nichts
    inA.length = inB.length = inC.length = 0;
    const exp = kill(a.game, a.id);
    const gotA = inA.find((m) => m.t === 'exp'), gotB = inB.find((m) => m.t === 'exp');
    expect(gotA?.t === 'exp' && gotA.base).toBe(Math.max(1, Math.round(exp.base / 2)));
    expect(gotB?.t === 'exp' && gotB.base).toBe(Math.max(1, Math.round(exp.base / 2)));
    expect(inC.some((m) => m.t === 'exp')).toBe(false);

    // Ben verlässt die Gruppe: aufgelöst, danach wieder jeder für sich
    realm.handle(b, { t: 'partyLeave' });
    expect([...inA].reverse().find((m) => m.t === 'party')).toEqual({ t: 'party', members: null });
    inA.length = inB.length = 0;
    kill(a.game, a.id);
    expect(inA.find((m) => m.t === 'exp')).toMatchObject({ base: exp.base });
    expect(inB.some((m) => m.t === 'exp')).toBe(false);
  });

  it('ablehnen, nur die Leitung lädt ein, wer schon in einer Gruppe ist, kann nicht eingeladen werden', () => {
    const { realm, a, b, c, inA, inB, tick } = setup();
    realm.handle(a, { t: 'partyInvite', target: b.id });
    realm.handle(b, { t: 'partyAnswer', accept: false });
    expect(inA.some((m) => m.t === 'info' && m.text.includes('abgelehnt'))).toBe(true);
    expect(inB.some((m) => m.t === 'party')).toBe(false);

    realm.handle(a, { t: 'partyInvite', target: b.id });
    realm.handle(b, { t: 'partyAnswer', accept: true });
    // Ben ist nicht die Leitung
    realm.handle(b, { t: 'partyInvite', target: c.id });
    expect(inB.some((m) => m.t === 'info' && m.text.includes('Gruppenleitung'))).toBe(true);
    // Cleo kann Ben nicht einladen: schon in einer Gruppe
    realm.handle(c, { t: 'partyInvite', target: b.id });
    tick();
    // Anna lädt Cleo ein: drei in der Gruppe
    realm.handle(a, { t: 'partyInvite', target: c.id });
    realm.handle(c, { t: 'partyAnswer', accept: true });
    tick();
    const last = [...inB].reverse().find((m) => m.t === 'party');
    expect(last?.t === 'party' && last.members?.length).toBe(3);
    // die Leitung geht weg: Ben übernimmt
    realm.leave(a);
    tick();
    const after = [...inB].reverse().find((m) => m.t === 'party');
    expect(after?.t === 'party' && after.members?.find((m) => m.leader)?.name).toBe('Ben');
  });

  it('Einladungen verfallen nach 30 Sekunden', () => {
    const { realm, a, b, inB, clock } = setup();
    realm.handle(a, { t: 'partyInvite', target: b.id });
    clock.t += 31_000;
    realm.handle(b, { t: 'partyAnswer', accept: true });
    expect(inB.some((m) => m.t === 'info' && m.text.includes('gilt nicht mehr'))).toBe(true);
    expect(inB.some((m) => m.t === 'party')).toBe(false);
  });
});
