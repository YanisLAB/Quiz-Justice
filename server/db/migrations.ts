import type { DatabaseSync } from 'node:sqlite';
import { transaction } from './transaction';

/** Applied in order; `PRAGMA user_version` holds how many already ran. Never edit one that shipped. */
export const MIGRATIONS: readonly string[] = [
  `CREATE TABLE themes (
     id TEXT PRIMARY KEY,
     name TEXT NOT NULL,
     name_key TEXT NOT NULL UNIQUE,
     description TEXT NOT NULL DEFAULT '',
     categories TEXT NOT NULL,
     is_base INTEGER NOT NULL DEFAULT 0,
     position INTEGER NOT NULL,
     created_at INTEGER NOT NULL
   );
   CREATE TABLE questions (
     id INTEGER PRIMARY KEY,
     theme_id TEXT NOT NULL REFERENCES themes (id) ON DELETE CASCADE,
     category INTEGER NOT NULL CHECK (category BETWEEN 0 AND 4),
     level INTEGER NOT NULL CHECK (level BETWEEN 1 AND 3),
     type TEXT NOT NULL CHECK (type IN ('qcm', 'num', 'txt')),
     text TEXT NOT NULL,
     data TEXT NOT NULL,
     explanation TEXT NOT NULL DEFAULT '',
     norm_key TEXT NOT NULL,
     origin TEXT NOT NULL CHECK (origin IN ('base', 'imported', 'generated')),
     added_at INTEGER NOT NULL,
     play_count INTEGER NOT NULL DEFAULT 0,
     last_played_at INTEGER,
     UNIQUE (theme_id, norm_key)
   );
   CREATE INDEX questions_reserve ON questions (theme_id, category, play_count, last_played_at);
   CREATE TABLE games (
     id TEXT PRIMARY KEY,
     room_code TEXT,
     theme_id TEXT NOT NULL,
     theme_name TEXT NOT NULL,
     mystery INTEGER NOT NULL DEFAULT 0,
     started_at INTEGER NOT NULL,
     ended_at INTEGER,
     players TEXT NOT NULL DEFAULT '[]',
     question_ids TEXT NOT NULL DEFAULT '[]',
     source TEXT NOT NULL DEFAULT 'live' CHECK (source IN ('live', 'legacy'))
   );
   CREATE INDEX games_by_theme ON games (theme_id, started_at);`,
  `CREATE TABLE rooms (
     code TEXT PRIMARY KEY,
     state TEXT NOT NULL,
     updated_at INTEGER NOT NULL
   );`,
  `CREATE TABLE generation_tasks (
     id TEXT PRIMARY KEY,
     status TEXT NOT NULL,
     task TEXT NOT NULL,
     created_at INTEGER NOT NULL
   );
   CREATE TABLE app_state (
     key TEXT PRIMARY KEY,
     value TEXT NOT NULL
   );`,
];

export function schemaVersion(db: DatabaseSync): number {
  const row = db.prepare('PRAGMA user_version').get();
  return Number(row?.user_version ?? 0);
}

export function migrate(db: DatabaseSync): void {
  const current = schemaVersion(db);
  if (current > MIGRATIONS.length) {
    throw new Error(
      `Base en version ${current}, plus récente que ce serveur (${MIGRATIONS.length})`,
    );
  }
  MIGRATIONS.slice(current).forEach((sql, i) => {
    transaction(db, () => {
      db.exec(sql);
      db.exec(`PRAGMA user_version = ${current + i + 1}`);
    });
  });
}
