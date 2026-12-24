import { describe, expect, it } from 'vitest';
import { CORES, defaultLook, FAMILY_OF, ITEMS, LORE, MONSTER_DEFS, type SelfState, type ServerMessage, itemDisplayName, rollDrops, sanitizeExtra, sellPriceOf, socketsOf } from '../shared/src/index.js';
import { Game } from '../server/src/game.js';
import { AccountStore } from '../server/src/accounts.js';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';

describe('Sockel und Kerne: Katalog', () => {
  it('jeder Kern, den ein Gegner fallen lässt, ist ein Gegenstand mit Geschichte', () => {
    for (const m of Object.values(MONSTER_DEFS)) {
      for (const d of m.drops) {
        if (!/kern$|herzholz/.test(d.itemId)) continue;
        expect(CORES[d.itemId], `${m.id}: ${d.itemId}`).toBeDefined();
        expect(ITEMS[d.itemId].stack).toBe(true);
        expect(LORE[d.itemId]).toBeTruthy();
      }
    }
  });

  it('jeder Gegner gehört zu einer Familie', () => {
    for (const id of Object.keys(MONSTER_DEFS)) expect(FAMILY_OF[id], id).toBeDefined();
  });

  it('Laden-Waffen haben einen Sockel, die Anfangsausrüstung keinen', () => {
    expect(socketsOf({ itemId: 'dolch' })).toBe(1);
    expect(socketsOf({ itemId: 'beil' })).toBe(1);
    expect(socketsOf({ itemId: 'holzknueppel' })).toBe(0);
    expect(socketsOf({ itemId: 'holzschild' })).toBe(0);
    expect(socketsOf({ itemId: 'dolch', sockets: 3 })).toBe(3);
    expect(socketsOf({ itemId: 'apfel' })).toBe(0);
  });
});

describe('Namen mit Kernen', () => {
  it('Beiname vom häufigsten Kern, weitere als Eigenschaftswort mit passender Endung', () => {
    expect(itemDisplayName({ itemId: 'dolch' })).toBe('Dolch [1]');
    expect(itemDisplayName({ itemId: 'holzknueppel' })).toBe('Holzknüppel');
    expect(itemDisplayName({ itemId: 'dolch', cores: ['raupenkern'] })).toBe('Dolch der Raupe [1]');
    expect(itemDisplayName({ itemId: 'dolch', sockets: 2, cores: ['raupenkern', 'raupenkern'] })).toBe('Dolch der zweifachen Raupe [2]');
    expect(itemDisplayName({ itemId: 'dolch', sockets: 2, cores: ['raupenkern', 'morchelkern'] })).toBe('Zehrender Dolch der Raupe [2]');
    expect(itemDisplayName({ itemId: 'beil', sockets: 3, cores: ['dornkern', 'raupenkern', 'dornkern'] })).toBe('Stachliges Beil des zweifachen Dorns [3]');
    expect(itemDisplayName({ itemId: 'streitkolben', sockets: 3, cores: ['herzholz', 'raupenkern', 'morchelkern'] })).toBe('Stachliger, zehrender Streitkolben des Altknorrs [3]');
    expect(itemDisplayName({ itemId: 'knorrkrone', cores: ['falterkern'] })).toBe('Knorrkrone des Falters [1]');
    expect(itemDisplayName({ itemId: 'wurzelstiefel', cores: ['zweigkern'] })).toBe('Wurzelstiefel des Zweiglings [1]');
  });

  it('beim Laden bleiben nur gültige Sockel und passende Kerne', () => {
    expect(sanitizeExtra('dolch', { sockets: 2, cores: ['raupenkern', 'mooskern', 'quatsch', 'raupenkern', 'raupenkern'] })).toEqual({ sockets: 2, cores: ['raupenkern', 'raupenkern'] });
    expect(sanitizeExtra('dolch', { sockets: 9 })).toEqual({});
    expect(sanitizeExtra('apfel', { sockets: 2 })).toEqual({});
    expect(sanitizeExtra('dolch', { sockets: 1 })).toEqual({});
  });

  it('mehr Sockel verdoppeln den Händlerpreis, Kerne zahlt er dazu', () => {
    const base = ITEMS.dolch.sell!;
    expect(sellPriceOf({ itemId: 'dolch' })).toBe(base);
    expect(sellPriceOf({ itemId: 'dolch', sockets: 2 })).toBe(base * 2);
    expect(sellPriceOf({ itemId: 'dolch', sockets: 3 })).toBe(base * 4);
    expect(sellPriceOf({ itemId: 'dolch', cores: ['raupenkern'] })).toBe(base + CORES.raupenkern.sell);
  });

  it('Droptabellen können Sockel vorgeben', () => {
    expect(rollDrops([{ itemId: 'dolch', chance: 10_000, sockets: 2 }], () => 0)).toEqual([{ itemId: 'dolch', count: 1, sockets: 2 }]);
  });
});

type Me = { maxHp: number; hp: number; player: { inventory: { uid: number; itemId: string; count: number; sockets?: number; cores?: string[] }[]; derived: { atk: number; flee: number; def: number } } };

function setup() {
  const game = new Game(1907, () => 1000, () => 0.5);
  const inbox: ServerMessage[] = [];
  const id = game.join({ send: (m) => inbox.push(m) }, { name: 'Steinsetzer' });
  const me = (game as unknown as { entities: Map<number, Me> }).entities.get(id)!;
  const self = (): SelfState => ([...inbox].reverse().find((x) => x.t === 'self') as { self: SelfState }).self;
  const info = (): string[] => inbox.filter((m) => m.t === 'info').map((m) => (m as { text: string }).text);
  return { game, id, me, self, info };
}

describe('Kern einsetzen auf dem Server', () => {
  it('ein Kern wandert in den freien Sockel, der Stapel wird kleiner, Werte gelten beim Anlegen', () => {
    const { game, id, me, self, info } = setup();
    me.player.inventory.push({ uid: 601, itemId: 'raupenkern', count: 2 }, { uid: 602, itemId: 'dolch', count: 1, sockets: 2 });
    game.handle(id, { t: 'socket', core: 601, target: 602 });
    let dolch = self().inventory.find((i) => i.uid === 602)!;
    expect(dolch.cores).toEqual(['raupenkern']);
    expect(self().inventory.find((i) => i.uid === 601)!.count).toBe(1);
    expect(info().at(-1)).toContain('Dolch der Raupe [2]');
    game.handle(id, { t: 'socket', core: 601, target: 602 });
    dolch = self().inventory.find((i) => i.uid === 602)!;
    expect(dolch.cores).toEqual(['raupenkern', 'raupenkern']);
    expect(self().inventory.some((i) => i.uid === 601)).toBe(false);
    // zwei Raupenkerne: STR +2 und ATK +6 obendrauf
    game.handle(id, { t: 'equip', uid: 602 });
    expect(self().bonus.str).toBe(2);
    const plain = setup();
    plain.me.player.inventory.push({ uid: 700, itemId: 'dolch', count: 1 });
    plain.game.handle(plain.id, { t: 'equip', uid: 700 });
    expect(me.player.derived.atk - plain.me.player.derived.atk).toBeGreaterThanOrEqual(6);
  });

  it('kein Platz, falscher Platz oder angelegt: nichts passiert', () => {
    const { game, id, me, self, info } = setup();
    me.player.inventory.push({ uid: 601, itemId: 'raupenkern', count: 1 }, { uid: 602, itemId: 'holzknueppel', count: 1 }, { uid: 603, itemId: 'moospanzer', count: 1 }, { uid: 604, itemId: 'dolch', count: 1 });
    game.handle(id, { t: 'socket', core: 601, target: 602 });
    expect(info().at(-1)).toContain('keine Sockel');
    game.handle(id, { t: 'socket', core: 601, target: 603 });
    expect(info().at(-1)).toContain('passt nur in');
    game.handle(id, { t: 'equip', uid: 604 });
    game.handle(id, { t: 'socket', core: 601, target: 604 });
    expect(self().inventory.find((i) => i.uid === 601)!.count).toBe(1);
    expect(self().equipment.right!.cores).toBeUndefined();
  });

  it('Rüstungskerne bringen Max-HP, Schildkerne DEF', () => {
    const { game, id, me } = setup();
    me.player.inventory.push({ uid: 601, itemId: 'glibberkern', count: 1 }, { uid: 602, itemId: 'moospanzer', count: 1 }, { uid: 603, itemId: 'steinkern', count: 1 }, { uid: 604, itemId: 'chitinschild', count: 1 });
    game.handle(id, { t: 'equip', uid: 602 });
    const hpPlain = me.maxHp;
    game.handle(id, { t: 'unequip', slot: 'armor' });
    const armor = me.player.inventory.find((i) => i.itemId === 'moospanzer')!;
    game.handle(id, { t: 'socket', core: 601, target: armor.uid });
    game.handle(id, { t: 'equip', uid: armor.uid });
    expect(me.maxHp).toBeGreaterThanOrEqual(hpPlain + 40);
    game.handle(id, { t: 'equip', uid: 604 });
    const defPlain = me.player.derived.def;
    game.handle(id, { t: 'unequip', slot: 'left' });
    const shield = me.player.inventory.find((i) => i.itemId === 'chitinschild')!;
    game.handle(id, { t: 'socket', core: 603, target: shield.uid });
    game.handle(id, { t: 'equip', uid: shield.uid });
    expect(me.player.derived.def).toBe(defPlain + 3);
  });
});

describe('Sockel und Kerne in der Datenbank', () => {
  it('Sockel und Kerne überstehen Speichern und Laden, auch in einer alten Datenbank ohne Spalte', async () => {
    const file = join(mkdtempSync(join(tmpdir(), 'swift-')), 'alt.db');
    // alte Tabelle ohne Spalte für Sockel und Kerne
    const old = new DatabaseSync(file);
    old.exec(`CREATE TABLE character_items (character_id TEXT NOT NULL, pos INTEGER NOT NULL, item_id TEXT NOT NULL,
      count INTEGER NOT NULL CHECK (count > 0), equip_slot TEXT, PRIMARY KEY (character_id, pos))`);
    old.close();
    const store = new AccountStore(file);
    await store.register('dora', 'geheim1');
    const id = (store.createCharacter('dora', 0, 'Dora', defaultLook('f')) as { value: string }).value;
    store.saveProgress('dora', id, {
      job: 'Novice', baseLevel: 5, jobLevel: 3, baseExp: 0, jobExp: 0, skillPoints: 0, skills: {},
      stats: { str: 5, agi: 5, vit: 5, int: 5, dex: 5, luk: 5 }, statPoints: 0,
      inventory: [{ uid: 1, itemId: 'dolch', count: 1, sockets: 3, cores: ['raupenkern', 'dornkern'] }, { uid: 2, itemId: 'raupenkern', count: 4 }],
      equipment: { right: { uid: 3, itemId: 'kurzschwert', count: 1, cores: ['morchelkern'] } }, gambila: 0,
      place: { map: 'perseia', x: 40, y: 51, dir: 6 }, hp: 50, sp: 10, quests: {},
    });
    store.close();
    const back = new AccountStore(file).character('dora', id)!.progress!;
    expect(back.inventory[0]).toMatchObject({ itemId: 'dolch', sockets: 3, cores: ['raupenkern', 'dornkern'] });
    expect(back.inventory[1]).toEqual({ uid: 2, itemId: 'raupenkern', count: 4 });
    expect(back.equipment.right).toMatchObject({ itemId: 'kurzschwert', cores: ['morchelkern'] });
  });
});

describe('Kerne im Kampf', () => {
  it('Familienschaden, Lebensraub und Schutz vor einer Familie wirken', () => {
    const { game, id, me } = setup();
    type G = { entities: Map<number, { kind: string; hp: number; maxHp: number; mon?: { def: { id: string } } }>; playerAttack: (...a: unknown[]) => { damage: number; miss: boolean }; landHit: (...a: unknown[]) => void };
    const g = game as unknown as G;
    const mon = [...g.entities.values()].find((e) => e.mon && FAMILY_OF[e.mon.def.id] === 'glibber')!;
    expect(mon).toBeDefined();
    const meE = g.entities.get(id)! as unknown as { player: unknown; hp: number; maxHp: number };
    me.player.inventory.push({ uid: 700, itemId: 'dolch', count: 1, sockets: 2 });
    game.handle(id, { t: 'equip', uid: 700 });
    const plain = g.playerAttack(meE, meE.player, mon, null, 0, 1000).damage;
    game.handle(id, { t: 'unequip', slot: 'right' });
    me.player.inventory.push({ uid: 701, itemId: 'distelkern', count: 1 }, { uid: 702, itemId: 'morchelkern', count: 1 });
    game.handle(id, { t: 'socket', core: 701, target: 700 });
    game.handle(id, { t: 'socket', core: 702, target: 700 });
    game.handle(id, { t: 'equip', uid: 700 });
    const res = g.playerAttack(meE, meE.player, mon, null, 0, 1000);
    expect(res.damage).toBe(Math.round(plain * 1.15));
    // Lebensraub: 3 % des Schadens zurück, wenn man verletzt ist
    meE.hp = 10;
    mon.hp = mon.maxHp = 100_000;
    g.landHit(meE, meE.player, mon, { damage: 400, miss: false, crit: false }, undefined, 1000);
    expect(meE.hp).toBe(10 + 12);
  });
});

describe('Kanal-Ausrüstung', () => {
  it('Kette, Schuhe, Haube und Umhang bringen ATK und FLEE, Schlammstiefel machen unverlangsambar', () => {
    const { game, id, me } = setup();
    const before = { ...me.player.derived };
    me.player.inventory.push(
      { uid: 801, itemId: 'rattenzahnkette', count: 1 },
      { uid: 802, itemId: 'laeuferschuhe', count: 1 },
      { uid: 803, itemId: 'flederhaube', count: 1 },
      { uid: 804, itemId: 'nachtumhang', count: 1 },
    );
    for (const uid of [801, 802, 803, 804]) game.handle(id, { t: 'equip', uid });
    // ATK +4 plus STR +1; FLEE +3 +2 +6 plus AGI +5
    expect(me.player.derived.atk - before.atk).toBeGreaterThanOrEqual(4);
    expect(me.player.derived.flee - before.flee).toBeGreaterThanOrEqual(11);
    const p = me.player as unknown as { slowImmune?: boolean };
    expect(p.slowImmune).toBe(false);
    me.player.inventory.push({ uid: 805, itemId: 'schlammstiefel', count: 1 });
    game.handle(id, { t: 'equip', uid: 805 });
    expect(p.slowImmune).toBe(true);
    game.handle(id, { t: 'unequip', slot: 'shoes' });
    expect(p.slowImmune).toBe(false);
  });

  it('die Haube sitzt an der Figur, die übrigen Teile nicht', () => {
    const { game, id, me } = setup();
    me.player.inventory.push({ uid: 803, itemId: 'flederhaube', count: 1 }, { uid: 804, itemId: 'nachtumhang', count: 1 });
    game.handle(id, { t: 'equip', uid: 803 });
    game.handle(id, { t: 'equip', uid: 804 });
    expect((me as unknown as { look: { top: string } }).look.top).toBe('flederhaube');
  });
});
