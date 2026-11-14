// Speichern und Laden des Weltzustands in SQLite.
// Der Zustand liegt als ein JSON-Dokument in `world_state`.

import Database from 'better-sqlite3';
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import type { SavedWorld, World } from './sim/world.js';

export class Persistence {
  private readonly db: Database.Database;
  private readonly upsertState: Database.Statement;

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
      DROP TABLE IF EXISTS chronicle;
    `);
    this.upsertState = this.db.prepare(
      `INSERT INTO world_state (id, saved_at, tick, data) VALUES (1, @savedAt, @tick, @data)
       ON CONFLICT(id) DO UPDATE SET saved_at = excluded.saved_at, tick = excluded.tick, data = excluded.data`,
    );
  }

  /** Lädt den gespeicherten Zustand oder null, wenn es keinen gibt. */
  load(): SavedWorld | null {
    const row = this.db.prepare('SELECT data FROM world_state WHERE id = 1').get() as { data: string } | undefined;
    if (!row) return null;
    return JSON.parse(row.data) as SavedWorld;
  }

  /** Speichert den aktuellen Zustand. Gibt die Dauer in ms zurück. */
  save(world: World): number {
    const start = performance.now();
    const save = world.toSave();
    this.upsertState.run({ savedAt: Date.now(), tick: save.tick, data: JSON.stringify(save) });
    return performance.now() - start;
  }

  /** Löscht den gespeicherten Zustand (für einen Neustart der Welt). */
  reset(): void {
    this.db.exec('DELETE FROM world_state;');
  }

  close(): void {
    this.db.close();
  }
}
