import { mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import { DatabaseSync } from 'node:sqlite';

export function openDatabase(path: string) {
  mkdirSync(dirname(path), { recursive: true });
  const db = new DatabaseSync(path, { timeout: 5_000 });
  try {
    db.exec('PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON;');
    db.exec(/* sql */ `
      CREATE TABLE IF NOT EXISTS users (
        id TEXT PRIMARY KEY NOT NULL,
        name TEXT NOT NULL,
        email TEXT NOT NULL UNIQUE,
        password_hash TEXT NOT NULL,
        role TEXT NOT NULL CHECK (role IN ('attendee', 'admin'))
      ) STRICT;
      CREATE TABLE IF NOT EXISTS events (
        id TEXT PRIMARY KEY NOT NULL,
        code TEXT NOT NULL UNIQUE,
        name TEXT NOT NULL,
        venue TEXT NOT NULL,
        category TEXT NOT NULL,
        starts_at_ms INTEGER NOT NULL,
        price_minor INTEGER NOT NULL CHECK (price_minor BETWEEN 0 AND 100000000),
        capacity INTEGER NOT NULL CHECK (capacity BETWEEN 0 AND 1000000),
        available_seats INTEGER NOT NULL CHECK (available_seats BETWEEN 0 AND capacity),
        deleted_at_ms INTEGER
      ) STRICT;
      CREATE INDEX IF NOT EXISTS events_upcoming ON events(starts_at_ms, id) WHERE deleted_at_ms IS NULL;
    `);
    db.function('fold_text', { deterministic: true }, value => String(value).toLowerCase());
    return db;
  } catch (error) {
    db.close();
    throw error;
  }
}

export function sqliteCode(error: unknown) {
  if (error instanceof Error && 'errcode' in error && typeof error.errcode === 'number') {
    return error.errcode;
  }
  return undefined;
}

export function writeTransaction<T>(db: DatabaseSync, write: () => T): T {
  // Reserve the writer lock before reading any state used to decide the mutation.
  db.exec('BEGIN IMMEDIATE');
  try {
    const result = write();
    db.exec('COMMIT');
    return result;
  } catch (error) {
    db.exec('ROLLBACK');
    throw error;
  }
}
