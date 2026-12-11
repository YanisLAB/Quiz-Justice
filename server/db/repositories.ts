import type { DatabaseSync } from 'node:sqlite';
import { createAppStateRepository } from './app-state';
import { createGameRepository } from './games';
import { createQuestionRepository } from './questions';
import { createRoomRepository } from './rooms';
import { createTaskRepository } from './tasks';
import { createThemeRepository } from './themes';

export function createRepositories(db: DatabaseSync) {
  return {
    db,
    themes: createThemeRepository(db),
    questions: createQuestionRepository(db),
    games: createGameRepository(db),
    rooms: createRoomRepository(db),
    tasks: createTaskRepository(db),
    appState: createAppStateRepository(db),
  };
}

export type Repositories = ReturnType<typeof createRepositories>;
