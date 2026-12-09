import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import type { Question } from '../shared/types';
import type { Repositories } from './db/repositories';
import { transaction } from './db/transaction';
import { isCount, isFields, readQuestion, readThemeFields } from './transfer/format';

/** A base theme, as stored in data/seed/<id>.json. */
export interface SeedTheme {
  id: string;
  name: string;
  description: string;
  categories: string[];
  position: number;
  createdAt: number;
  questions: Question[];
}

function readSeedTheme(file: string): SeedTheme {
  const content: unknown = JSON.parse(readFileSync(file, 'utf8'));
  const theme = readThemeFields(content);
  if (!theme || !isFields(content) || !isCount(content.position) || !isCount(content.createdAt)) {
    throw new Error(`Thème de base invalide : ${file}`);
  }
  const list = Array.isArray(content.questions) ? content.questions : [];
  const questions = list.map((item, i) => {
    const question = readQuestion(item);
    if (!question) throw new Error(`Question ${i} invalide dans ${file}`);
    return question;
  });
  return { ...theme, position: content.position, createdAt: content.createdAt, questions };
}

/** The base themes of the seed folder, in their display order. Throws on any invalid file. */
export function readSeedDir(dir: string): SeedTheme[] {
  return readdirSync(dir)
    .filter((name) => name.endsWith('.json'))
    .map((name) => readSeedTheme(join(dir, name)))
    .sort((a, b) => a.position - b.position);
}

/** Adds the base themes and base questions that are missing. Running it twice changes nothing. */
export function seedDatabase(repos: Repositories, themes: readonly SeedTheme[]): number {
  return transaction(repos.db, () => {
    let added = 0;
    for (const { questions, ...theme } of themes) {
      if (!repos.themes.get(theme.id)) repos.themes.insert({ ...theme, base: true });
      for (const question of questions) {
        const meta = { origin: 'base', addedAt: theme.createdAt } as const;
        if (repos.questions.insert(theme.id, question, meta) !== null) added++;
      }
    }
    return added;
  });
}
