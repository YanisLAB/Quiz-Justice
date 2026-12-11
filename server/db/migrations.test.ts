import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { describe, expect, it } from 'vitest';
import { IN_MEMORY, openDatabase } from './connection';
import { MIGRATIONS, migrate, schemaVersion } from './migrations';

describe('migrations', () => {
  it('bring a new database to the latest version, once', () => {
    const db = openDatabase(IN_MEMORY);
    expect(schemaVersion(db)).toBe(MIGRATIONS.length);
    migrate(db);
    expect(schemaVersion(db)).toBe(MIGRATIONS.length);
    const tables = db
      .prepare("SELECT name FROM sqlite_master WHERE type = 'table' ORDER BY name")
      .all()
      .map((row) => row.name);
    expect(tables).toEqual([
      'app_state',
      'games',
      'generation_tasks',
      'questions',
      'rooms',
      'themes',
    ]);
  });

  it('refuse a database written by a newer server', () => {
    const db = new DatabaseSync(IN_MEMORY);
    db.exec(`PRAGMA user_version = ${MIGRATIONS.length + 1}`);
    expect(() => migrate(db)).toThrow(/plus récente/);
  });

  it('create the folder of the database file and turn on WAL and foreign keys', () => {
    const root = mkdtempSync(join(tmpdir(), 'quiz-db-'));
    const db = openDatabase(join(root, 'nested/quiz.db'));
    expect(db.prepare('PRAGMA journal_mode').get()?.journal_mode).toBe('wal');
    expect(db.prepare('PRAGMA foreign_keys').get()?.foreign_keys).toBe(1);
    db.close();
    rmSync(root, { recursive: true, force: true });
  });
});
