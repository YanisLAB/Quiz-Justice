import { join } from 'node:path';
import type { Question } from '../shared/types';
import { IN_MEMORY, openDatabase } from './db/connection';
import { createRepositories, type Repositories } from './db/repositories';
import type { StoredQuestion } from './db/types';
import { readSeedDir, seedDatabase } from './seed';

export const SEED = readSeedDir(join(import.meta.dirname, '../data/seed'));

/** An in-memory database, with the base themes unless `seed` is false. */
export function testRepos(seed = true): Repositories {
  const repos = createRepositories(openDatabase(IN_MEMORY));
  if (seed) seedDatabase(repos, SEED);
  return repos;
}

let nextId = 1;

/** A stored question for the pure reserve functions. */
export function stored(
  fields: Partial<Question> & { category: number },
  play: { playCount?: number; lastPlayedAt?: number | null; themeId?: string } = {},
): StoredQuestion {
  const id = nextId++;
  const question = {
    type: 'qcm',
    level: 2,
    text: `Question ${id} ?`,
    explanation: '',
    options: ['A', 'B'],
    answerIndex: 0,
    ...fields,
  } as Question;
  return {
    id,
    themeId: play.themeId ?? 'test',
    question,
    origin: 'generated',
    addedAt: 0,
    playCount: play.playCount ?? 0,
    lastPlayedAt: play.lastPlayedAt ?? (play.playCount ? 1 : null),
  };
}
