import type { Phase, RoomSettings, ThemeView } from '../../shared/protocol';
import type { Override } from '../../shared/scoring';
import type { Question } from '../../shared/types';
import type { Random } from '../random';

export interface Member {
  pid: string;
  name: string;
}

export type Selection = { kind: 'theme'; themeId: string } | { kind: 'mystery' } | { kind: 'mix' };

export interface Card {
  /** The stored question, counted as played once revealed. */
  questionId: number;
  /** A copy: deleting the theme does not break the game. */
  question: Question;
  subcategory: string;
  /** Original indexes of a choice question's options, in the order shown. */
  order: number[];
}

export interface Game {
  id: string;
  /** A theme id, or « mix ». */
  themeId: string;
  theme: ThemeView;
  mystery: boolean;
  startedAt: number;
  players: Member[];
  /** In grid order. */
  cards: Card[];
  questionCount: number;
  round: number;
  /** Positions of the chosen cards, in order. */
  picks: number[];
  current: number | null;
  endsAt: number | null;
  /** Raw answers by position, then by player id; a choice answer is the original option index. */
  answers: Record<number, Record<string, string>>;
  overrides: Record<number, Record<string, Override>>;
  adjustments: Record<string, number>;
  /** Index in `picks` of the question shown at the reveal. */
  reviewIndex: number;
  /** Places revealed on the podium, from the last one. */
  shown: number;
  ended: boolean;
}

export const ROOM_STATE_VERSION = 1;

/** Everything a room needs to survive a restart. */
export interface RoomState {
  version: typeof ROOM_STATE_VERSION;
  code: string;
  hostPid: string;
  /** SHA-256 of the organizer's token: the token itself is never stored. */
  hostTokenHash: string;
  hostName: string;
  hostPlays: boolean;
  createdAt: number;
  phase: Phase;
  settings: RoomSettings;
  selection: Selection | null;
  /** The chosen theme as shown in the lobby; null for a mystery theme. */
  selectedTheme: ThemeView | null;
  /** Players who joined while in the lobby, online or not. */
  lobby: Member[];
  game: Game | null;
}

/** Who acts: the organizer, or a player by private id. */
export interface Actor {
  pid: string;
  isHost: boolean;
}

export interface ActionContext {
  actor: Actor;
  online: ReadonlySet<string>;
  now: number;
  random: Random;
}

export type RoomAction = (state: RoomState, context: ActionContext) => void;
