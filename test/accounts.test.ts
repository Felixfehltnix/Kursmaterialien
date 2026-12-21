import { mkdtempSync, readFileSync } from 'node:fs';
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
    expect(JSON.stringify((store as unknown as { data: unknown }).data)).not.toContain('geheim1');
  });

  it('speichert in eine Datei und liest sie wieder', async () => {
    const file = join(mkdtempSync(join(tmpdir(), 'swift-')), 'accounts.json');
    const store = new AccountStore(file);
    await store.register('carla', 'geheim1');
    store.createCharacter('carla', 0, 'Carla', defaultLook('f'));
    store.flush();
    expect(readFileSync(file, 'utf8')).toContain('Carla');
    const again = new AccountStore(file);
    expect(again.characters('carla')[0].name).toBe('Carla');
    expect((await again.login('carla', 'geheim1')).ok).toBe(true);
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
