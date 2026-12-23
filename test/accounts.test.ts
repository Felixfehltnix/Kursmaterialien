import { existsSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { type ServerMessage, defaultLook } from '../shared/src/index.js';
import { AccountStore } from '../server/src/accounts.js';
import { Realm } from '../server/src/realm.js';
import { Sessions } from '../server/src/session.js';

function client(sessions: Sessions): { inbox: ServerMessage[]; send: (m: Parameters<ReturnType<Sessions['open']>['handle']>[0]) => Promise<void>; close: () => void; last: <T extends ServerMessage['t']>(t: T) => Extract<ServerMessage, { t: T }> | undefined } {
  const inbox: ServerMessage[] = [];
  const s = sessions.open({ send: (m) => inbox.push(m) });
  return {
    inbox,
    send: (m) => s.handle(m),
    close: () => s.close(),
    last: (t) => [...inbox].reverse().find((m) => m.t === t) as never,
  };
}

describe('Konten', () => {
  it('registrieren, anmelden, falsches Passwort, doppelte Namen', async () => {
    const store = new AccountStore(null);
    expect((await store.register('Felix', 'geheim1')).ok).toBe(true);
    expect((await store.register('felix', 'anderes1')).ok).toBe(false);
    expect((await store.register('x', 'geheim1')).ok).toBe(false);
    expect((await store.register('Bert', '123')).ok).toBe(false);
    expect(await store.login('FELIX', 'geheim1')).toEqual({ ok: true, value: 'felix' });
    expect((await store.login('felix', 'falsch!')).ok).toBe(false);
    expect((await store.login('niemand', 'geheim1')).ok).toBe(false);
  });

  it('höchstens fünf Figuren, Namen weltweit eindeutig, Plätze einzeln', async () => {
    const store = new AccountStore(null);
    await store.register('anna', 'geheim1');
    await store.register('bert', 'geheim1');
    for (let i = 0; i < 5; i++) expect(store.createCharacter('anna', i, `Anna ${i}`, defaultLook('f')).ok).toBe(true);
    expect(store.createCharacter('anna', 0, 'Zuviel', defaultLook('f')).ok).toBe(false);
    expect(store.characters('anna')).toHaveLength(5);
    expect(store.createCharacter('bert', 0, 'anna 3', defaultLook('m')).ok).toBe(false);
    expect(store.createCharacter('bert', 7, 'Bert', defaultLook('m')).ok).toBe(false);
    const id = store.characters('anna')[2].id;
    expect(store.deleteCharacter('anna', id)).toBe(true);
    expect(store.characters('anna').map((c) => c.slot)).toEqual([0, 1, 3, 4]);
    // Passwörter liegen nie im Klartext
    const db = (store as unknown as { db: { prepare: (q: string) => { all: () => unknown[] } } }).db;
    expect(JSON.stringify(db.prepare('SELECT * FROM accounts').all())).not.toContain('geheim1');
  });

  it('speichert in die Datenbank und liest sie wieder', async () => {
    const file = join(mkdtempSync(join(tmpdir(), 'swift-')), 'swift-tuttle.db');
    const store = new AccountStore(file);
    await store.register('carla', 'geheim1');
    const id = (store.createCharacter('carla', 0, 'Carla', defaultLook('f')) as { value: string }).value;
    const progress = {
      job: 'Schwertkämpfer', baseLevel: 31, jobLevel: 12, baseExp: 1234, jobExp: 56, skillPoints: 3,
      skills: { wuchtschlag: 5, schwertkunde: 2 }, stats: { str: 40, agi: 20, vit: 15, int: 1, dex: 22, luk: 3 }, statPoints: 4,
      inventory: [{ uid: 9, itemId: 'apfel', count: 7 }, { uid: 3, itemId: 'dolch', count: 1 }],
      equipment: { right: { uid: 4, itemId: 'kurzschwert', count: 1 } }, gambila: 4321,
      place: { map: 'perseia', x: 40, y: 51, dir: 6 }, hp: 210, sp: 33, quests: { schwertpruefung: 3 },
    };
    store.saveProgress('carla', id, progress);
    store.close();
    const again = new AccountStore(file);
    expect(again.characters('carla')[0]).toMatchObject({ name: 'Carla', job: 'Schwertkämpfer', baseLevel: 31, jobLevel: 12 });
    expect((await again.login('carla', 'geheim1')).ok).toBe(true);
    const back = again.character('carla', id)!.progress!;
    expect(back).toMatchObject({ ...progress, inventory: [{ itemId: 'apfel', count: 7 }, { itemId: 'dolch', count: 1 }], equipment: { right: { itemId: 'kurzschwert', count: 1 } } });
    // Figur löschen nimmt Gegenstände und Fertigkeiten mit
    expect(again.deleteCharacter('carla', id)).toBe(true);
    const db = (again as unknown as { db: { prepare: (q: string) => { get: () => { n: number } } } }).db;
    expect(db.prepare('SELECT COUNT(*) AS n FROM character_items').get().n).toBe(0);
    expect(db.prepare('SELECT COUNT(*) AS n FROM character_skills').get().n).toBe(0);
    again.close();
  });

  it('Anmeldeschlüssel gilt auch nach einem Neustart; in der Datenbank liegt nur sein Hash', async () => {
    const file = join(mkdtempSync(join(tmpdir(), 'swift-')), 'swift-tuttle.db');
    const store = new AccountStore(file);
    await store.register('emil', 'geheim1');
    const token = store.issueToken('emil');
    expect(store.resume(token)).toBe('emil');
    expect(store.resume('falsch')).toBeNull();
    const db = (store as unknown as { db: { prepare: (q: string) => { all: () => unknown[] } } }).db;
    expect(JSON.stringify(db.prepare('SELECT * FROM sessions').all())).not.toContain(token);
    store.close();
    const again = new AccountStore(file);
    expect(again.resume(token)).toBe('emil');
    again.close();
  });

  it('der Server nennt beim Verbinden seine Version', () => {
    const sessions = new Sessions(new Realm(1907), new AccountStore(null), true);
    const inbox: ServerMessage[] = [];
    sessions.open({ send: (m) => inbox.push(m), version: 'abc123-xyz' });
    expect(inbox[0]).toEqual({ t: 'hello', login: true, version: 'abc123-xyz' });
  });

  it('übernimmt eine alte accounts.json einmalig', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'swift-'));
    const old = new AccountStore(null);
    await old.register('dora', 'geheim1');
    const pw = (old as unknown as { db: { prepare: (q: string) => { get: () => { password: string } } } }).db.prepare("SELECT password FROM accounts WHERE id = 'dora'").get().password;
    const json = {
      version: 1,
      accounts: {
        dora: {
          name: 'Dora', password: pw, createdAt: 1,
          characters: [{ id: 'c1', slot: 2, name: 'Dorle', look: defaultLook('f'), progress: { job: 'Novice', baseLevel: 7, jobLevel: 5, baseExp: 1, jobExp: 2, skillPoints: 0, skills: { firstAid: 1 }, stats: { str: 5, agi: 5, vit: 5, int: 5, dex: 5, luk: 5 }, statPoints: 0, inventory: [{ uid: 1, itemId: 'apfel', count: 2 }], equipment: {}, gambila: 50 } }],
        },
      },
    };
    writeFileSync(join(dir, 'accounts.json'), JSON.stringify(json));
    const store = new AccountStore(join(dir, 'swift-tuttle.db'));
    expect((await store.login('dora', 'geheim1')).ok).toBe(true);
    expect(store.displayName('dora')).toBe('Dora');
    expect(store.character('dora', 'c1')!.progress).toMatchObject({ baseLevel: 7, gambila: 50, skills: { firstAid: 1 }, inventory: [{ itemId: 'apfel', count: 2 }] });
    expect(existsSync(join(dir, 'accounts.json'))).toBe(false);
    expect(existsSync(join(dir, 'accounts.json.migriert'))).toBe(true);
    store.close();
  });
});

describe('Sitzungen', () => {
  it('ohne Anmeldepflicht geht es wie bisher direkt ins Spiel', async () => {
    const sessions = new Sessions(new Realm(1907), new AccountStore(null), false);
    const c = client(sessions);
    expect(c.inbox[0]).toEqual({ t: 'hello', login: false });
    await c.send({ t: 'join', name: 'Direkt', look: defaultLook('m') });
    expect(c.last('welcome')).toBeDefined();
  });

  it('mit Anmeldepflicht: anmelden, Figur anlegen, spielen; Fortschritt bleibt erhalten', async () => {
    const realm = new Realm(1907);
    const game = realm.start;
    const sessions = new Sessions(realm, new AccountStore(null), true);
    const c = client(sessions);
    expect(c.inbox[0]).toEqual({ t: 'hello', login: true });
    await c.send({ t: 'join', name: 'Schummler', look: defaultLook('m') });
    expect(c.last('welcome')).toBeUndefined();
    await c.send({ t: 'register', account: 'dora', password: 'geheim1' });
    const auth = c.last('auth')!;
    expect(auth.account).toBe('dora');
    expect(auth.characters).toEqual([]);
    await c.send({ t: 'createChar', slot: 2, name: 'Dora', look: defaultLook('f') });
    const char = c.last('chars')!.characters[0];
    expect(char).toMatchObject({ slot: 2, name: 'Dora', baseLevel: 1 });
    await c.send({ t: 'play', id: char.id });
    const welcome = c.last('welcome')!;
    // etwas verdienen, dann gehen
    (game as unknown as { entities: Map<number, { player: { gambila: number } }> }).entities.get(welcome.you)!.player.gambila = 123;
    c.close();
    // neu verbinden mit dem Schlüssel: Gambila sind noch da
    const c2 = client(sessions);
    await c2.send({ t: 'resume', token: auth.token });
    await c2.send({ t: 'play', id: char.id });
    expect(c2.last('welcome')!.self.gambila).toBe(123);
  });

  it('jede Figur nur einmal gleichzeitig in der Welt', async () => {
    const sessions = new Sessions(new Realm(1907), new AccountStore(null), true);
    const a = client(sessions);
    await a.send({ t: 'register', account: 'emil', password: 'geheim1' });
    await a.send({ t: 'createChar', slot: 0, name: 'Emil', look: defaultLook('m') });
    const id = a.last('chars')!.characters[0].id;
    await a.send({ t: 'play', id });
    const b = client(sessions);
    await b.send({ t: 'login', account: 'emil', password: 'geheim1' });
    await b.send({ t: 'play', id });
    expect(b.last('authError')?.text).toContain('schon in der Welt');
    expect(b.last('welcome')).toBeUndefined();
  });

  it('viele Fehlversuche sperren kurz', async () => {
    let t = 0;
    const sessions = new Sessions(new Realm(1907), new AccountStore(null), true, () => t);
    const c = client(sessions);
    for (let i = 0; i < 6; i++) await c.send({ t: 'login', account: 'keiner', password: 'falsch!' });
    expect(c.last('authError')?.text).toContain('Zu viele Versuche');
    t += 61_000;
    await c.send({ t: 'login', account: 'keiner', password: 'falsch!' });
    expect(c.last('authError')?.text).not.toContain('Zu viele');
  });
});
