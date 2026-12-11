/**
 * Prints the latest questions Gemini wrote, in full, to check their quality.
 * `npm run review:generated` shows 10, `npm run review:generated -- 30` shows 30.
 * Read-only: safe while the server runs.
 */
import { existsSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { loadConfig } from '../server/config';
import { toStored } from '../server/db/questions';
import { describe, type ReviewEntry } from './review/describe';

const DEFAULT_COUNT = 10;
const MAX_COUNT = 1000;

function wantedCount(argument: string | undefined): number {
  if (argument === undefined) return DEFAULT_COUNT;
  const count = Number(argument);
  if (!Number.isInteger(count) || count < 1 || count > MAX_COUNT) {
    throw new Error(`Nombre de questions invalide : « ${argument} » (entre 1 et ${MAX_COUNT}).`);
  }
  return count;
}

function latestGenerated(db: DatabaseSync, count: number): ReviewEntry[] {
  const rows = db
    .prepare(
      `SELECT q.*, t.name AS theme_name, t.categories AS theme_categories
       FROM questions q JOIN themes t ON t.id = q.theme_id
       WHERE q.origin = 'generated'
       ORDER BY q.added_at DESC, q.id DESC
       LIMIT ?`,
    )
    .all(count);
  return rows.map((row) => {
    const stored = toStored(row);
    const categories = JSON.parse(String(row.theme_categories)) as string[];
    return {
      id: stored.id,
      themeName: String(row.theme_name),
      categoryName:
        categories[stored.question.category] ?? `catégorie ${stored.question.category + 1}`,
      question: stored.question,
      addedAt: stored.addedAt,
      playCount: stored.playCount,
    };
  });
}

function main() {
  if (existsSync('.env')) process.loadEnvFile('.env');
  const { dbPath } = loadConfig();
  if (!existsSync(dbPath)) throw new Error(`Base introuvable : ${dbPath}`);
  const count = wantedCount(process.argv[2]);
  const db = new DatabaseSync(dbPath, { readOnly: true });
  const entries = latestGenerated(db, count);
  db.close();

  if (!entries.length) {
    console.log(`Aucune question générée dans ${dbPath}.`);
    return;
  }
  const title =
    entries.length === 1
      ? 'La dernière question générée :'
      : `Les ${entries.length} dernières questions générées, la plus récente d'abord :`;
  console.log(title + '\n');
  for (const [index, entry] of entries.entries()) {
    console.log(describe(entry, index + 1).join('\n') + '\n');
  }
}

try {
  main();
} catch (error) {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
}
