import type { Question } from '../../shared/types';

export const ORIGINS = ['base', 'imported', 'generated'] as const;
export type Origin = (typeof ORIGINS)[number];

export interface Theme {
  id: string;
  name: string;
  description: string;
  categories: string[];
  /** One of the 10 themes shipped with the game: it cannot be deleted. */
  base: boolean;
  position: number;
  createdAt: number;
}

export interface StoredQuestion {
  id: number;
  themeId: string;
  question: Question;
  origin: Origin;
  addedAt: number;
  playCount: number;
  lastPlayedAt: number | null;
}

export interface GamePlayer {
  name: string;
  score: number;
  /** Right answers per category, or per theme in a mix. */
  categories: number[];
}

export interface GameRecord {
  id: string;
  roomCode: string | null;
  /** A theme id, or « mix ». */
  themeId: string;
  themeName: string;
  mystery: boolean;
  startedAt: number;
  endedAt: number | null;
  players: GamePlayer[];
  questionIds: number[];
  /** « legacy » for the history imported from the old site. */
  source: 'live' | 'legacy';
}
