import { mkdtempSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { backupDatabase, backupName } from './backup';
import { createRepositories } from './db/repositories';
import { openDatabase } from './db/connection';
import { SEED, testRepos } from './test-support';
import { seedDatabase } from './seed';

describe('daily backups', () => {
  let root: string;
  let dir: string;

  beforeEach(() => {
    root = mkdtempSync(join(tmpdir(), 'quiz-backup-'));
    dir = join(root, 'backups');
  });

  afterEach(() => rmSync(root, { recursive: true, force: true }));

  it('are named after the local date', () => {
    expect(backupName(new Date(2026, 0, 5, 23, 59))).toBe('quiz-2026-01-05.db');
  });

  it('write a complete, readable copy of the database', () => {
    const repos = createRepositories(openDatabase(join(root, 'quiz.db')));
    seedDatabase(repos, SEED);
    const path = backupDatabase(repos.db, dir, new Date(2026, 11, 9, 12));
    expect(path).toBe(join(dir, 'quiz-2026-12-09.db'));
    const copy = new DatabaseSync(path ?? '', { readOnly: true });
    expect(copy.prepare('SELECT COUNT(*) AS n FROM questions').get()).toEqual({ n: 500 });
    copy.close();
    repos.db.close();
  });

  it('happen once a day', () => {
    const { db } = testRepos(false);
    expect(backupDatabase(db, dir, new Date(2026, 11, 9, 1))).not.toBeNull();
    expect(backupDatabase(db, dir, new Date(2026, 11, 9, 23))).toBeNull();
    expect(backupDatabase(db, dir, new Date(2026, 11, 10, 0, 30))).not.toBeNull();
    expect(readdirSync(dir)).toEqual(['quiz-2026-12-09.db', 'quiz-2026-12-10.db']);
  });

  it('keep the last 7 days only, and leave other files alone', () => {
    const { db } = testRepos(false);
    backupDatabase(db, dir, new Date(2026, 11, 1));
    writeFileSync(join(dir, 'notes.txt'), 'à garder');
    for (let day = 2; day <= 10; day++) backupDatabase(db, dir, new Date(2026, 11, day));
    expect(readdirSync(dir).sort()).toEqual([
      'notes.txt',
      'quiz-2026-12-04.db',
      'quiz-2026-12-05.db',
      'quiz-2026-12-06.db',
      'quiz-2026-12-07.db',
      'quiz-2026-12-08.db',
      'quiz-2026-12-09.db',
      'quiz-2026-12-10.db',
    ]);
  });

  it('replace a copy left unfinished by a crash', () => {
    const { db } = testRepos(false);
    backupDatabase(db, dir, new Date(2026, 11, 8));
    writeFileSync(join(dir, 'quiz-2026-12-09.db.partial'), 'à moitié écrit');
    backupDatabase(db, dir, new Date(2026, 11, 9));
    expect(readdirSync(dir).sort()).toEqual(['quiz-2026-12-08.db', 'quiz-2026-12-09.db']);
  });
});
