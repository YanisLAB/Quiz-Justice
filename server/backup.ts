import { existsSync, mkdirSync, readdirSync, renameSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import type { DatabaseSync } from 'node:sqlite';

const KEEP = 7;
const CHECK_EVERY_MS = 60 * 60 * 1000;
const BACKUP_NAME = /^quiz-\d{4}-\d{2}-\d{2}\.db$/;

/** One file per day, named after the server's local date. */
export function backupName(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `quiz-${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}.db`;
}

/** Deletes all but the 7 most recent backups. */
function prune(dir: string): void {
  const backups = readdirSync(dir)
    .filter((name) => BACKUP_NAME.test(name))
    .sort()
    .reverse();
  for (const name of backups.slice(KEEP)) rmSync(join(dir, name));
}

/**
 * Writes today's backup if it is not there yet. `VACUUM INTO` gives a consistent copy even
 * while the server writes; the copy only takes its final name once complete.
 */
export function backupDatabase(db: DatabaseSync, dir: string, now = new Date()): string | null {
  mkdirSync(dir, { recursive: true });
  const target = join(dir, backupName(now));
  let written: string | null = null;
  if (!existsSync(target)) {
    const partial = `${target}.partial`;
    rmSync(partial, { force: true });
    db.prepare('VACUUM INTO ?').run(partial);
    renameSync(partial, target);
    written = target;
  }
  prune(dir);
  return written;
}

/** Backs up now, then checks every hour whether the day changed. Returns a function to stop. */
export function scheduleBackups(db: DatabaseSync, dir: string): () => void {
  const run = () => {
    try {
      backupDatabase(db, dir);
    } catch (error) {
      console.error('Sauvegarde de la base impossible :', error);
    }
  };
  run();
  const timer = setInterval(run, CHECK_EVERY_MS);
  timer.unref();
  return () => clearInterval(timer);
}
