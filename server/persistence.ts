// Speichern und Laden des Weltzustands in SQLite.
// Der Zustand liegt als ein JSON-Dokument in `world_state`; die Chronik wird
// zusätzlich vollständig in einer eigenen Tabelle archiviert (die Welt selbst
// behält nur die letzten Einträge im Speicher).

import Database from 'better-sqlite3';
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import type { ChronicleEntry } from '../shared/types.js';
import type { SavedWorld, World } from './sim/world.js';

export class Persistence {
  private readonly db: Database.Database;
  private readonly upsertState: Database.Statement;
  private readonly insertChronicle: Database.Statement;
  private lastChronicleId = 0;

  constructor(dataDirOrMemory: string) {
    let file = dataDirOrMemory;
    if (dataDirOrMemory !== ':memory:') {
      mkdirSync(dataDirOrMemory, { recursive: true });
      file = join(dataDirOrMemory, 'world.db');
    }
    this.db = new Database(file);
    this.db.pragma('journal_mode = WAL');
    this.db.pragma('synchronous = NORMAL');
    this.db.exec(`
      CREATE TABLE IF NOT EXISTS world_state (
        id INTEGER PRIMARY KEY CHECK (id = 1),
        saved_at INTEGER NOT NULL,
        tick INTEGER NOT NULL,
        data TEXT NOT NULL
      );
      CREATE TABLE IF NOT EXISTS chronicle (
        id INTEGER PRIMARY KEY,
        tick INTEGER NOT NULL,
        day INTEGER NOT NULL,
        kind TEXT NOT NULL,
        text TEXT NOT NULL
      );
    `);
    this.upsertState = this.db.prepare(
      `INSERT INTO world_state (id, saved_at, tick, data) VALUES (1, @savedAt, @tick, @data)
       ON CONFLICT(id) DO UPDATE SET saved_at = excluded.saved_at, tick = excluded.tick, data = excluded.data`,
    );
    this.insertChronicle = this.db.prepare(
      'INSERT OR IGNORE INTO chronicle (id, tick, day, kind, text) VALUES (@id, @tick, @day, @kind, @text)',
    );
    const row = this.db.prepare('SELECT MAX(id) AS id FROM chronicle').get() as { id: number | null };
    this.lastChronicleId = row.id ?? 0;
  }

  /** Lädt den gespeicherten Zustand oder null, wenn es keinen gibt. */
  load(): SavedWorld | null {
    const row = this.db.prepare('SELECT data FROM world_state WHERE id = 1').get() as { data: string } | undefined;
    if (!row) return null;
    return JSON.parse(row.data) as SavedWorld;
  }

  /** Speichert den aktuellen Zustand in einer Transaktion. Gibt die Dauer in ms zurück. */
  save(world: World): number {
    const start = performance.now();
    const save = world.toSave();
    const data = JSON.stringify(save);
    const fresh = save.chronicle.filter((e) => e.id > this.lastChronicleId);
    this.db.transaction(() => {
      this.upsertState.run({ savedAt: Date.now(), tick: save.tick, data });
      for (const e of fresh) this.insertChronicle.run(e);
    })();
    if (fresh.length) this.lastChronicleId = fresh[fresh.length - 1].id;
    return performance.now() - start;
  }

  /** Ältere Chronik-Einträge aus dem Archiv, neueste zuerst. */
  chronicleBefore(beforeId: number, limit: number): ChronicleEntry[] {
    return this.db
      .prepare('SELECT id, tick, day, kind, text FROM chronicle WHERE id < ? ORDER BY id DESC LIMIT ?')
      .all(beforeId, Math.min(200, Math.max(1, limit))) as ChronicleEntry[];
  }

  /** Löscht den gespeicherten Zustand (für einen Neustart der Welt). */
  reset(): void {
    this.db.exec('DELETE FROM world_state; DELETE FROM chronicle;');
    this.lastChronicleId = 0;
  }

  close(): void {
    this.db.close();
  }
}
