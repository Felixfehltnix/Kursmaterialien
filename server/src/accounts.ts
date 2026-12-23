// Konten mit bis zu fünf Figuren, gespeichert als JSON-Datei. Passwörter liegen nur als
// scrypt-Hash mit eigenem Salz vor. Für den Anfang reicht eine Datei; später kann hier eine
// Datenbank stehen, ohne dass sich der Rest ändert.

import { randomBytes, randomUUID, scrypt, timingSafeEqual } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import {
  type CharacterProgress,
  type CharacterSummary,
  type Look,
  MAX_CHARACTERS,
  sanitizeAccountName,
  sanitizeLook,
  sanitizeName,
  validPassword,
} from '../../shared/src/index.js';

interface StoredCharacter {
  id: string;
  slot: number;
  name: string;
  look: Look;
  progress: CharacterProgress | null;
}

interface StoredAccount {
  /** Name, wie er eingegeben wurde (Anzeige) */
  name: string;
  /** scrypt$salz$hash (hex) */
  password: string;
  createdAt: number;
  characters: StoredCharacter[];
}

interface Data {
  version: 1;
  accounts: Record<string, StoredAccount>;
}

export type Result<T> = { ok: true; value: T } | { ok: false; error: string };

const KEY_LEN = 64;

function hash(password: string, salt: Buffer): Promise<Buffer> {
  return new Promise((resolve, reject) => scrypt(password, salt, KEY_LEN, (err, key) => (err ? reject(err) : resolve(key))));
}

/** Schlüssel eines Kontos: Groß- und Kleinschreibung zählt nicht. */
const keyOf = (name: string): string => name.toLowerCase();

export class AccountStore {
  private data: Data = { version: 1, accounts: {} };
  /** Schlüssel zum Wiederverbinden → Konto (nur im Speicher; nach einem Neustart neu anmelden) */
  private readonly tokens = new Map<string, string>();
  private saveTimer: ReturnType<typeof setTimeout> | null = null;

  /** `file` null: nur im Speicher (Tests). */
  constructor(private readonly file: string | null) {
    if (file && existsSync(file)) this.data = JSON.parse(readFileSync(file, 'utf8')) as Data;
  }

  async register(name: unknown, password: unknown): Promise<Result<string>> {
    const n = sanitizeAccountName(name);
    if (!n) return { ok: false, error: 'Kontoname: 3–20 Zeichen aus Buchstaben, Ziffern, _ und -.' };
    if (!validPassword(password)) return { ok: false, error: 'Das Passwort braucht mindestens 6 Zeichen.' };
    if (this.data.accounts[keyOf(n)]) return { ok: false, error: 'Diesen Kontonamen gibt es schon.' };
    const salt = randomBytes(16);
    const key = await hash(password, salt);
    // nach dem Warten noch einmal prüfen: zwei gleichzeitige Anmeldungen mit demselben Namen
    if (this.data.accounts[keyOf(n)]) return { ok: false, error: 'Diesen Kontonamen gibt es schon.' };
    this.data.accounts[keyOf(n)] = { name: n, password: `scrypt$${salt.toString('hex')}$${key.toString('hex')}`, createdAt: Date.now(), characters: [] };
    this.persist();
    return { ok: true, value: keyOf(n) };
  }

  async login(name: unknown, password: unknown): Promise<Result<string>> {
    const fail: Result<string> = { ok: false, error: 'Kontoname oder Passwort stimmen nicht.' };
    const n = sanitizeAccountName(name);
    if (!n || typeof password !== 'string') return fail;
    const acc = this.data.accounts[keyOf(n)];
    if (!acc) {
      // gleich lange rechnen, damit man an der Zeit nicht ablesen kann, ob es das Konto gibt
      await hash(password, randomBytes(16));
      return fail;
    }
    const [, saltHex, keyHex] = acc.password.split('$');
    const key = await hash(password, Buffer.from(saltHex, 'hex'));
    const stored = Buffer.from(keyHex, 'hex');
    return stored.length === key.length && timingSafeEqual(stored, key) ? { ok: true, value: keyOf(n) } : fail;
  }

  /** Neuer Schlüssel zum Wiederverbinden. */
  issueToken(account: string): string {
    const token = randomBytes(24).toString('hex');
    this.tokens.set(token, account);
    return token;
  }

  resume(token: unknown): string | null {
    return typeof token === 'string' ? (this.tokens.get(token) ?? null) : null;
  }

  displayName(account: string): string {
    return this.data.accounts[account]?.name ?? account;
  }

  characters(account: string): CharacterSummary[] {
    const acc = this.data.accounts[account];
    if (!acc) return [];
    return acc.characters
      .map((c) => ({ id: c.id, slot: c.slot, name: c.name, look: c.look, job: c.progress?.job ?? 'Novice', baseLevel: c.progress?.baseLevel ?? 1, jobLevel: c.progress?.jobLevel ?? 1 }))
      .sort((a, b) => a.slot - b.slot);
  }

  createCharacter(account: string, slot: unknown, name: unknown, look: unknown): Result<string> {
    const acc = this.data.accounts[account];
    if (!acc) return { ok: false, error: 'Unbekanntes Konto.' };
    if (!Number.isInteger(slot) || (slot as number) < 0 || (slot as number) >= MAX_CHARACTERS) return { ok: false, error: 'Ungültiger Platz.' };
    if (acc.characters.length >= MAX_CHARACTERS) return { ok: false, error: `Mehr als ${MAX_CHARACTERS} Figuren gehen nicht.` };
    if (acc.characters.some((c) => c.slot === slot)) return { ok: false, error: 'Dieser Platz ist schon belegt.' };
    const n = sanitizeName(name);
    if (!n) return { ok: false, error: 'Der Name braucht 2–16 Zeichen (Buchstaben, Ziffern, Leerzeichen, _ und -).' };
    const taken = Object.values(this.data.accounts).some((a) => a.characters.some((c) => c.name.toLowerCase() === n.toLowerCase()));
    if (taken) return { ok: false, error: 'Diesen Namen trägt schon jemand.' };
    // Ausrüstung kommt aus dem Inventar, nicht aus dem gewählten Aussehen
    const l = sanitizeLook(look);
    const id = randomUUID();
    acc.characters.push({ id, slot: slot as number, name: n, look: { ...l, weapon: 'none', shield: 'none', top: 'none', mid: 'none', low: 'none' }, progress: null });
    this.persist();
    return { ok: true, value: id };
  }

  deleteCharacter(account: string, id: unknown): boolean {
    const acc = this.data.accounts[account];
    const i = acc ? acc.characters.findIndex((c) => c.id === id) : -1;
    if (i < 0) return false;
    acc.characters.splice(i, 1);
    this.persist();
    return true;
  }

  character(account: string, id: unknown): StoredCharacter | null {
    return this.data.accounts[account]?.characters.find((c) => c.id === id) ?? null;
  }

  saveProgress(account: string, id: string, progress: CharacterProgress): void {
    const c = this.character(account, id);
    if (!c) return;
    c.progress = progress;
    this.persist();
  }

  /** Gebündelt speichern: höchstens einmal pro Sekunde auf die Platte. */
  private persist(): void {
    if (!this.file || this.saveTimer) return;
    this.saveTimer = setTimeout(() => {
      this.saveTimer = null;
      this.flush();
    }, 1000);
  }

  /** Sofort speichern (beim Beenden). Erst in eine Zwischendatei, dann umbenennen: nie halb geschrieben. */
  flush(): void {
    if (!this.file) return;
    mkdirSync(dirname(this.file), { recursive: true });
    const tmp = `${this.file}.tmp`;
    writeFileSync(tmp, JSON.stringify(this.data));
    renameSync(tmp, this.file);
  }
}
