import type { DatabaseSync } from 'node:sqlite';
import { createGameRepository } from './games';
import { createQuestionRepository } from './questions';
import { createThemeRepository } from './themes';

export function createRepositories(db: DatabaseSync) {
  return {
    db,
    themes: createThemeRepository(db),
    questions: createQuestionRepository(db),
    games: createGameRepository(db),
  };
}

export type Repositories = ReturnType<typeof createRepositories>;
