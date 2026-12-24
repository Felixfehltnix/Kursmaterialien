// Konten mit bis zu fünf Figuren, gespeichert in einer SQLite-Datenbank (eingebaut in Node, eine
// Datei, kein eigener Datenbankserver). Passwörter liegen nur als scrypt-Hash mit eigenem Salz vor.
//
// Aufbau wie bei Ragnarok-Servern: Konten, Figuren, Gegenstände (Inventar und Ausrüstung) und
// Fertigkeiten in eigenen Tabellen. Eine Figur wird immer in einem Rutsch gespeichert (Transaktion):
// entweder alles oder nichts, auch wenn der Server mittendrin abstürzt.
//
// Ältere Spielstände aus accounts.json werden beim ersten Start übernommen.

import { createHash, randomBytes, randomUUID, scrypt, timingSafeEqual } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, renameSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { DatabaseSync, type StatementSync } from 'node:sqlite';
import {
  type CharacterProgress,
  type CharacterSummary,
  EQUIP_SLOTS,
  type EquipSlot,
  type InvItem,
  sanitizeExtra,
  type Look,
  MAX_CHARACTERS,
  STAT_KEYS,
  type Stats,
  sanitizeAccountName,
  sanitizeLook,
  sanitizeName,
  validPassword,
} from '../../shared/src/index.js';

export interface StoredCharacter {
  id: string;
  slot: number;
  name: string;
  look: Look;
  progress: CharacterProgress | null;
}

export type Result<T> = { ok: true; value: T } | { ok: false; error: string };

const KEY_LEN = 64;
const SCHEMA_VERSION = 1;
/** So lange bleibt man angemeldet, ohne zu spielen (bei jeder Nutzung verlängert) */
const SESSION_MS = 7 * 24 * 3600_000;
/** In der Datenbank liegt nur der Hash eines Schlüssels: wer die Datei liest, kann sich nicht anmelden */
const tokenHash = (token: string): string => createHash('sha256').update(token).digest('hex');

function hash(password: string, salt: Buffer): Promise<Buffer> {
  return new Promise((resolve, reject) => scrypt(password, salt, KEY_LEN, (err, key) => (err ? reject(err) : resolve(key))));
}

/** Schlüssel eines Kontos: Groß- und Kleinschreibung zählt nicht. */
const keyOf = (name: string): string => name.toLowerCase();

const SCHEMA = `
CREATE TABLE IF NOT EXISTS meta (
  key   TEXT PRIMARY KEY,
  value TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS accounts (
  id         TEXT PRIMARY KEY,          -- Kontoname klein geschrieben
  name       TEXT NOT NULL,             -- wie eingegeben (Anzeige)
  password   TEXT NOT NULL,             -- scrypt$salz$hash (hex)
  created_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS characters (
  id           TEXT PRIMARY KEY,
  account_id   TEXT NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
  slot         INTEGER NOT NULL,
  name         TEXT NOT NULL,
  name_key     TEXT NOT NULL UNIQUE,    -- Name klein geschrieben: weltweit eindeutig
  look         TEXT NOT NULL,           -- Aussehen als JSON
  created_at   INTEGER NOT NULL,
  -- Fortschritt; has_progress = 0: neu angelegt, noch nie gespielt
  has_progress INTEGER NOT NULL DEFAULT 0,
  job          TEXT NOT NULL DEFAULT 'Novice',
  base_level   INTEGER NOT NULL DEFAULT 1,
  job_level    INTEGER NOT NULL DEFAULT 1,
  base_exp     INTEGER NOT NULL DEFAULT 0,
  job_exp      INTEGER NOT NULL DEFAULT 0,
  skill_points INTEGER NOT NULL DEFAULT 0,
  stat_points  INTEGER NOT NULL DEFAULT 0,
  str INTEGER, agi INTEGER, vit INTEGER, int INTEGER, dex INTEGER, luk INTEGER,
  gambila      INTEGER NOT NULL DEFAULT 0,
  map          TEXT,                    -- letzter Ort; leer: Start
  x            INTEGER,
  y            INTEGER,
  dir          INTEGER,
  hp           INTEGER,
  sp           INTEGER,
  saved_at     INTEGER,
  UNIQUE (account_id, slot)
);
CREATE TABLE IF NOT EXISTS character_items (
  character_id TEXT NOT NULL REFERENCES characters(id) ON DELETE CASCADE,
  pos          INTEGER NOT NULL,        -- Reihenfolge im Inventar
  item_id      TEXT NOT NULL,
  count        INTEGER NOT NULL CHECK (count > 0),
  equip_slot   TEXT,                    -- gesetzt: angelegt in diesem Platz
  extra        TEXT,                    -- JSON: Sockel und Kerne dieses Stücks
  PRIMARY KEY (character_id, pos)
);
CREATE TABLE IF NOT EXISTS sessions (
  token_hash TEXT PRIMARY KEY,          -- sha256 des Schlüssels zum Wiederverbinden
  account_id TEXT NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
  expires_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS character_skills (
  character_id TEXT NOT NULL REFERENCES characters(id) ON DELETE CASCADE,
  skill_id     TEXT NOT NULL,
  level        INTEGER NOT NULL CHECK (level > 0),
  PRIMARY KEY (character_id, skill_id)
);
CREATE TABLE IF NOT EXISTS character_quests (
  character_id TEXT NOT NULL REFERENCES characters(id) ON DELETE CASCADE,
  quest_id     TEXT NOT NULL,
  step         INTEGER NOT NULL,        -- Stand der Aufgabe (je Aufgabe eigene Bedeutung)
  PRIMARY KEY (character_id, quest_id)
);
`;

interface CharRow {
  id: string;
  slot: number;
  name: string;
  look: string;
  has_progress: number;
  job: string;
  base_level: number;
  job_level: number;
  base_exp: number;
  job_exp: number;
  skill_points: number;
  stat_points: number;
  str: number | null;
  agi: number | null;
  vit: number | null;
  int: number | null;
  dex: number | null;
  luk: number | null;
  gambila: number;
  map: string | null;
  x: number | null;
  y: number | null;
  dir: number | null;
  hp: number | null;
  sp: number | null;
}

/** Ganzzahl oder null (für optionale Spalten). */
const intOrNull = (v: unknown): number | null => (typeof v === 'number' && Number.isFinite(v) ? Math.round(v) : null);
const intOr = (v: unknown, d: number): number => intOrNull(v) ?? d;

export class AccountStore {
  private readonly db: DatabaseSync;
  private readonly q: Record<string, StatementSync>;

  /**
   * `file` ist die Datenbankdatei; null: nur im Speicher (Tests). Liegt neben der Datenbank noch
   * eine accounts.json aus der Zeit vor der Datenbank, wird sie einmalig übernommen.
   */
  constructor(private readonly file: string | null) {
    if (file) mkdirSync(dirname(file), { recursive: true });
    this.db = new DatabaseSync(file ?? ':memory:');
    this.db.exec('PRAGMA foreign_keys = ON');
    if (file) {
      // WAL: Lesen und Schreiben behindern sich nicht; NORMAL ist mit WAL absturzsicher
      this.db.exec('PRAGMA journal_mode = WAL');
      this.db.exec('PRAGMA synchronous = NORMAL');
    }
    this.db.exec(SCHEMA);
    // Ältere Datenbanken: Spalte für Sockel und Kerne nachrüsten
    const cols = this.db.prepare('PRAGMA table_info(character_items)').all() as { name: string }[];
    if (!cols.some((c) => c.name === 'extra')) this.db.exec('ALTER TABLE character_items ADD COLUMN extra TEXT');
    this.db.prepare('INSERT OR IGNORE INTO meta (key, value) VALUES (?, ?)').run('schema', String(SCHEMA_VERSION));
    this.q = {
      accountName: this.db.prepare('SELECT name FROM accounts WHERE id = ?'),
      accountPassword: this.db.prepare('SELECT password FROM accounts WHERE id = ?'),
      insertAccount: this.db.prepare('INSERT INTO accounts (id, name, password, created_at) VALUES (?, ?, ?, ?)'),
      listChars: this.db.prepare('SELECT id, slot, name, look, job, base_level, job_level FROM characters WHERE account_id = ? ORDER BY slot'),
      countChars: this.db.prepare('SELECT COUNT(*) AS n FROM characters WHERE account_id = ?'),
      slotTaken: this.db.prepare('SELECT 1 FROM characters WHERE account_id = ? AND slot = ?'),
      nameTaken: this.db.prepare('SELECT 1 FROM characters WHERE name_key = ?'),
      insertChar: this.db.prepare('INSERT INTO characters (id, account_id, slot, name, name_key, look, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)'),
      deleteChar: this.db.prepare('DELETE FROM characters WHERE account_id = ? AND id = ?'),
      getChar: this.db.prepare('SELECT * FROM characters WHERE account_id = ? AND id = ?'),
      getItems: this.db.prepare('SELECT item_id, count, equip_slot, extra FROM character_items WHERE character_id = ? ORDER BY pos'),
      getSkills: this.db.prepare('SELECT skill_id, level FROM character_skills WHERE character_id = ?'),
      updateChar: this.db.prepare(`UPDATE characters SET has_progress = 1, job = ?, base_level = ?, job_level = ?, base_exp = ?, job_exp = ?,
        skill_points = ?, stat_points = ?, str = ?, agi = ?, vit = ?, int = ?, dex = ?, luk = ?, gambila = ?,
        map = ?, x = ?, y = ?, dir = ?, hp = ?, sp = ?, saved_at = ? WHERE account_id = ? AND id = ?`),
      clearItems: this.db.prepare('DELETE FROM character_items WHERE character_id = ?'),
      insertItem: this.db.prepare('INSERT INTO character_items (character_id, pos, item_id, count, equip_slot, extra) VALUES (?, ?, ?, ?, ?, ?)'),
      clearSkills: this.db.prepare('DELETE FROM character_skills WHERE character_id = ?'),
      insertSkill: this.db.prepare('INSERT INTO character_skills (character_id, skill_id, level) VALUES (?, ?, ?)'),
      getQuests: this.db.prepare('SELECT quest_id, step FROM character_quests WHERE character_id = ?'),
      clearQuests: this.db.prepare('DELETE FROM character_quests WHERE character_id = ?'),
      insertQuest: this.db.prepare('INSERT INTO character_quests (character_id, quest_id, step) VALUES (?, ?, ?)'),
      insertSession: this.db.prepare('INSERT INTO sessions (token_hash, account_id, expires_at) VALUES (?, ?, ?)'),
      getSession: this.db.prepare('SELECT account_id FROM sessions WHERE token_hash = ? AND expires_at > ?'),
      touchSession: this.db.prepare('UPDATE sessions SET expires_at = ? WHERE token_hash = ?'),
    };
    // abgelaufene Anmeldungen aufräumen
    this.db.prepare('DELETE FROM sessions WHERE expires_at <= ?').run(Date.now());
    if (file) this.importJson(join(dirname(file), 'accounts.json'));
  }

  /** Mehrere Schritte als eine Einheit: alles oder nichts. */
  private transaction<T>(fn: () => T): T {
    this.db.exec('BEGIN IMMEDIATE');
    try {
      const r = fn();
      this.db.exec('COMMIT');
      return r;
    } catch (err) {
      this.db.exec('ROLLBACK');
      throw err;
    }
  }

  async register(name: unknown, password: unknown): Promise<Result<string>> {
    const n = sanitizeAccountName(name);
    const taken: Result<string> = { ok: false, error: 'Diesen Kontonamen gibt es schon.' };
    if (!n) return { ok: false, error: 'Kontoname: 3–20 Zeichen aus Buchstaben, Ziffern, _ und -.' };
    if (!validPassword(password)) return { ok: false, error: 'Das Passwort braucht mindestens 6 Zeichen.' };
    if (this.q.accountName.get(keyOf(n))) return taken;
    const salt = randomBytes(16);
    const key = await hash(password, salt);
    // Der Primärschlüssel fängt zwei gleichzeitige Anmeldungen mit demselben Namen ab
    try {
      this.q.insertAccount.run(keyOf(n), n, `scrypt$${salt.toString('hex')}$${key.toString('hex')}`, Date.now());
    } catch {
      return taken;
    }
    return { ok: true, value: keyOf(n) };
  }

  async login(name: unknown, password: unknown): Promise<Result<string>> {
    const fail: Result<string> = { ok: false, error: 'Kontoname oder Passwort stimmen nicht.' };
    const n = sanitizeAccountName(name);
    if (!n || typeof password !== 'string') return fail;
    const row = this.q.accountPassword.get(keyOf(n)) as { password: string } | undefined;
    if (!row) {
      // gleich lange rechnen, damit man an der Zeit nicht ablesen kann, ob es das Konto gibt
      await hash(password, randomBytes(16));
      return fail;
    }
    const [, saltHex, keyHex] = row.password.split('$');
    const key = await hash(password, Buffer.from(saltHex, 'hex'));
    const stored = Buffer.from(keyHex, 'hex');
    return stored.length === key.length && timingSafeEqual(stored, key) ? { ok: true, value: keyOf(n) } : fail;
  }

  /** Neuer Schlüssel zum Wiederverbinden; gilt auch nach einem Neustart des Servers. */
  issueToken(account: string): string {
    const token = randomBytes(24).toString('hex');
    this.q.insertSession.run(tokenHash(token), account, Date.now() + SESSION_MS);
    return token;
  }

  /** Konto zu einem Schlüssel (null: unbekannt oder abgelaufen); jede Nutzung verlängert ihn. */
  resume(token: unknown): string | null {
    if (typeof token !== 'string' || token.length > 100) return null;
    const h = tokenHash(token);
    const row = this.q.getSession.get(h, Date.now()) as { account_id: string } | undefined;
    if (!row) return null;
    this.q.touchSession.run(Date.now() + SESSION_MS, h);
    return row.account_id;
  }

  displayName(account: string): string {
    return (this.q.accountName.get(account) as { name: string } | undefined)?.name ?? account;
  }

  characters(account: string): CharacterSummary[] {
    const rows = this.q.listChars.all(account) as { id: string; slot: number; name: string; look: string; job: string; base_level: number; job_level: number }[];
    return rows.map((c) => ({ id: c.id, slot: c.slot, name: c.name, look: sanitizeLook(JSON.parse(c.look)), job: c.job, baseLevel: c.base_level, jobLevel: c.job_level }));
  }

  createCharacter(account: string, slot: unknown, name: unknown, look: unknown): Result<string> {
    if (!this.q.accountName.get(account)) return { ok: false, error: 'Unbekanntes Konto.' };
    if (!Number.isInteger(slot) || (slot as number) < 0 || (slot as number) >= MAX_CHARACTERS) return { ok: false, error: 'Ungültiger Platz.' };
    if ((this.q.countChars.get(account) as { n: number }).n >= MAX_CHARACTERS) return { ok: false, error: `Mehr als ${MAX_CHARACTERS} Figuren gehen nicht.` };
    if (this.q.slotTaken.get(account, slot as number)) return { ok: false, error: 'Dieser Platz ist schon belegt.' };
    const n = sanitizeName(name);
    if (!n) return { ok: false, error: 'Der Name braucht 2–16 Zeichen (Buchstaben, Ziffern, Leerzeichen, _ und -).' };
    if (this.q.nameTaken.get(n.toLowerCase())) return { ok: false, error: 'Diesen Namen trägt schon jemand.' };
    // Ausrüstung kommt aus dem Inventar, nicht aus dem gewählten Aussehen
    const l = sanitizeLook(look);
    const id = randomUUID();
    try {
      this.q.insertChar.run(id, account, slot as number, n, n.toLowerCase(), JSON.stringify({ ...l, weapon: 'none', shield: 'none', top: 'none', mid: 'none', low: 'none' }), Date.now());
    } catch {
      return { ok: false, error: 'Diesen Namen trägt schon jemand.' };
    }
    return { ok: true, value: id };
  }

  deleteCharacter(account: string, id: unknown): boolean {
    if (typeof id !== 'string') return false;
    // Gegenstände und Fertigkeiten fallen über ON DELETE CASCADE mit weg
    return Number(this.q.deleteChar.run(account, id).changes) > 0;
  }

  character(account: string, id: unknown): StoredCharacter | null {
    if (typeof id !== 'string') return null;
    const r = this.q.getChar.get(account, id) as CharRow | undefined;
    if (!r) return null;
    return { id: r.id, slot: r.slot, name: r.name, look: sanitizeLook(JSON.parse(r.look)), progress: r.has_progress ? this.progressOf(r) : null };
  }

  private progressOf(r: CharRow): CharacterProgress {
    const inventory: InvItem[] = [];
    const equipment: Partial<Record<EquipSlot, InvItem>> = {};
    let uid = 1;
    for (const i of this.q.getItems.all(r.id) as { item_id: string; count: number; equip_slot: string | null; extra: string | null }[]) {
      let raw: unknown = null;
      try {
        raw = i.extra ? JSON.parse(i.extra) : null;
      } catch {
        raw = null;
      }
      const item: InvItem = { uid: uid++, itemId: i.item_id, count: i.count, ...sanitizeExtra(i.item_id, raw) };
      if (i.equip_slot && (EQUIP_SLOTS as readonly string[]).includes(i.equip_slot)) equipment[i.equip_slot as EquipSlot] = item;
      else inventory.push(item);
    }
    const skills: Record<string, number> = {};
    for (const s of this.q.getSkills.all(r.id) as { skill_id: string; level: number }[]) skills[s.skill_id] = s.level;
    const quests: Record<string, number> = {};
    for (const q of this.q.getQuests.all(r.id) as { quest_id: string; step: number }[]) quests[q.quest_id] = q.step;
    const stats = {} as Stats;
    for (const k of STAT_KEYS) stats[k] = r[k] ?? 5;
    return {
      job: r.job,
      baseLevel: r.base_level,
      jobLevel: r.job_level,
      baseExp: r.base_exp,
      jobExp: r.job_exp,
      skillPoints: r.skill_points,
      skills,
      stats,
      statPoints: r.stat_points,
      inventory,
      equipment,
      gambila: r.gambila,
      quests,
      ...(r.map !== null && r.x !== null && r.y !== null ? { place: { map: r.map, x: r.x, y: r.y, dir: r.dir ?? 4 } } : {}),
      ...(r.hp !== null ? { hp: r.hp } : {}),
      ...(r.sp !== null ? { sp: r.sp } : {}),
    };
  }

  /** Fortschritt einer Figur speichern: Werte, Gegenstände und Fertigkeiten in einer Transaktion. */
  saveProgress(account: string, id: string, progress: CharacterProgress): void {
    this.transaction(() => this.writeProgress(account, id, progress));
  }

  private writeProgress(account: string, id: string, p: CharacterProgress): void {
    const pl = p.place;
    const res = this.q.updateChar.run(
      typeof p.job === 'string' ? p.job : 'Novice',
      intOr(p.baseLevel, 1),
      intOr(p.jobLevel, 1),
      intOr(p.baseExp, 0),
      intOr(p.jobExp, 0),
      intOr(p.skillPoints, 0),
      intOr(p.statPoints, 0),
      ...STAT_KEYS.map((k) => intOrNull(p.stats?.[k])),
      intOr(p.gambila, 0),
      pl && typeof pl.map === 'string' ? pl.map : null,
      pl ? intOrNull(pl.x) : null,
      pl ? intOrNull(pl.y) : null,
      pl ? intOrNull(pl.dir) : null,
      intOrNull(p.hp),
      intOrNull(p.sp),
      Date.now(),
      account,
      id,
    );
    if (Number(res.changes) === 0) return; // Figur gibt es nicht (mehr)
    this.q.clearItems.run(id);
    let pos = 0;
    for (const i of p.inventory ?? []) if (i && typeof i.itemId === 'string' && intOr(i.count, 0) > 0) this.q.insertItem.run(id, pos++, i.itemId, intOr(i.count, 1), null, extraJson(i));
    for (const slot of EQUIP_SLOTS) {
      const i = p.equipment?.[slot];
      if (i && typeof i.itemId === 'string') this.q.insertItem.run(id, pos++, i.itemId, 1, slot, extraJson(i));
    }
    this.q.clearSkills.run(id);
    for (const [skill, lv] of Object.entries(p.skills ?? {})) if (intOr(lv, 0) > 0) this.q.insertSkill.run(id, skill, intOr(lv, 1));
    this.q.clearQuests.run(id);
    for (const [quest, step] of Object.entries(p.quests ?? {})) if (typeof quest === 'string' && quest.length <= 40) this.q.insertQuest.run(id, quest, intOr(step, 0));
  }

  /** Alles sicher auf die Platte bringen (beim Beenden): das Schreibprotokoll in die Datenbank übernehmen. */
  flush(): void {
    if (this.file) this.db.exec('PRAGMA wal_checkpoint(TRUNCATE)');
  }

  close(): void {
    this.flush();
    this.db.close();
  }

  /**
   * Einmalige Übernahme aus der früheren accounts.json. Nur wenn die Datenbank noch leer ist;
   * danach wird die Datei in accounts.json.migriert umbenannt, damit nichts doppelt übernommen wird.
   */
  private importJson(path: string): void {
    if (!existsSync(path)) return;
    if ((this.db.prepare('SELECT COUNT(*) AS n FROM accounts').get() as { n: number }).n > 0) return;
    type Old = { accounts: Record<string, { name: string; password: string; createdAt: number; characters: StoredCharacter[] }> };
    const old = JSON.parse(readFileSync(path, 'utf8')) as Old;
    this.transaction(() => {
      for (const [key, a] of Object.entries(old.accounts ?? {})) {
        this.q.insertAccount.run(key, a.name, a.password, intOr(a.createdAt, Date.now()));
        for (const c of a.characters ?? []) {
          this.q.insertChar.run(c.id, key, c.slot, c.name, c.name.toLowerCase(), JSON.stringify(c.look), Date.now());
          if (c.progress) this.writeProgress(key, c.id, c.progress);
        }
      }
    });
    renameSync(path, `${path}.migriert`);
  }
}

/** Sockel und Kerne eines Stücks als JSON für die Datenbank (null, wenn nichts Besonderes) */
function extraJson(i: { itemId: string }): string | null {
  const e = sanitizeExtra(i.itemId, i);
  return e.sockets !== undefined || e.cores ? JSON.stringify(e) : null;
}
