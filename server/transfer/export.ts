import type { Question } from '../../shared/types';
import type { Repositories } from '../db/repositories';
import type { GamePlayer, Origin } from '../db/types';

export const EXPORT_FORMAT = 'quiz-entre-potes';
export const EXPORT_VERSION = 1;

export interface ExportedTheme {
  id: string;
  name: string;
  description: string;
  categories: string[];
  base: boolean;
  createdAt: number;
}

export type ExportedQuestion = Question & {
  themeId: string;
  origin: Origin;
  addedAt: number;
  playCount: number;
  lastPlayedAt: number | null;
};

/** A played question, by its theme and its text: ids differ from one server to another. */
export type QuestionRef = [themeId: string, text: string];

export interface ExportedGame {
  id: string;
  roomCode: string | null;
  themeId: string;
  themeName: string;
  mystery: boolean;
  startedAt: number;
  endedAt: number | null;
  players: GamePlayer[];
  questions: QuestionRef[];
  source: 'live' | 'legacy';
}

export interface ExportFile {
  format: typeof EXPORT_FORMAT;
  version: number;
  exportedAt: number;
  themes: ExportedTheme[];
  questions: ExportedQuestion[];
  games: ExportedGame[];
}

/** Every theme, every question with its play state, and the history of games. */
export function exportData(repos: Repositories, now: number): ExportFile {
  const themes = repos.themes.list();
  const order = new Map(themes.map((theme, i) => [theme.id, i]));
  const questions = repos.questions
    .listAll()
    .sort((a, b) => (order.get(a.themeId) ?? 0) - (order.get(b.themeId) ?? 0) || a.id - b.id);
  const refs = new Map(
    questions.map((q): [number, QuestionRef] => [q.id, [q.themeId, q.question.text]]),
  );
  return {
    format: EXPORT_FORMAT,
    version: EXPORT_VERSION,
    exportedAt: now,
    themes: themes.map(({ id, name, description, categories, base, createdAt }) => ({
      id,
      name,
      description,
      categories,
      base,
      createdAt,
    })),
    questions: questions.map((q) => ({
      themeId: q.themeId,
      ...q.question,
      origin: q.origin,
      addedAt: q.addedAt,
      playCount: q.playCount,
      lastPlayedAt: q.lastPlayedAt,
    })),
    games: repos.games.listAll().map(({ questionIds, ...game }) => ({
      ...game,
      questions: questionIds.flatMap((id) => {
        const ref = refs.get(id);
        return ref ? [ref] : [];
      }),
    })),
  };
}
