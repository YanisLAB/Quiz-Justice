import type { GenerationTask } from './generation';
import type { Level, Points, QuestionType } from './types';

export const MAX_PLAYERS = 12;
export const NAME_MAX = 16;
export const ANSWER_MAX = 80;
export const QUESTION_COUNTS: readonly number[] = [10, 15, 20, 30, 50];
/** Seconds per question; 0 means no limit. */
export const TIME_LIMITS: readonly number[] = [20, 30, 45, 60, 90, 0];
export const DEFAULT_SETTINGS: RoomSettings = {
  questionCount: 20,
  timeLimit: 45,
  hiddenColors: false,
};
/** A player id, kept by the browser to come back after a reload. */
export const PID_PATTERN = /^p[A-Z0-9]{10}$/;
export const ROOM_CODE_PATTERN = /^[A-Z0-9]{4}$/;
/** Characters of room codes and player ids, without the ambiguous ones (0, O, 1, I). */
export const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
export const MYSTERY_CHOICE = 'mystery';

export type Phase = 'lobby' | 'pick' | 'question' | 'reveal' | 'adjust' | 'podium' | 'closed';
export type Role = 'host' | 'player';

export interface RoomSettings {
  questionCount: number;
  timeLimit: number;
  hiddenColors: boolean;
}

/** Players are known by a public id: their private id is what lets them come back. */
export interface PlayerView {
  id: string;
  name: string;
  online: boolean;
}

export interface ThemeView {
  /** A theme id, or « mix ». */
  id: string;
  name: string;
  description: string;
  /** The theme names in a mix. */
  categories: string[];
}

export interface CardView {
  /** Null while the card is face down in the hidden colors mode. */
  category: number | null;
  done: boolean;
}

/** The question being answered: never its answer. */
export interface QuestionView {
  position: number;
  category: number;
  /** In a mix, the question's category within its theme. */
  subcategory: string;
  level: Level;
  type: QuestionType;
  text: string;
  /** A choice question's options, in the order shown for this game. */
  options: string[];
  unit: string;
  /** The numeric keypad for any number, the full keyboard for a duration or words. */
  inputMode: 'decimal' | 'text';
  /** Server time when the time is up, or null without limit. */
  endsAt: number | null;
  /** Who has answered, never what. */
  answered: string[];
}

export interface RevealRow {
  id: string;
  /** Null: no answer; empty: the player passed. */
  answer: string | null;
  points: Points;
  /** Why the automatic verdict is what it is. */
  reason: string;
  /** The host changed the automatic verdict. */
  manual: boolean;
  solo: boolean;
  pile: boolean;
  hard: boolean;
  /** The host's points for this question. */
  delta: number;
  /** Points of this question only: totals stay hidden until the ranking. */
  total: number;
}

export interface RevealView {
  position: number;
  category: number;
  subcategory: string;
  level: Level;
  type: QuestionType;
  text: string;
  correct: string;
  explanation: string;
  tolerance: string;
  rows: RevealRow[];
  /** Which revealed question is shown, from 0. */
  index: number;
  /** It is the latest question. */
  latest: boolean;
  /** Another question can still be played. */
  more: boolean;
}

export interface RankingRow {
  position: number;
  /** Null until this place is revealed. */
  player: { id: string; total: number; categories: number[] } | null;
}

export interface GameView {
  id: string;
  mystery: boolean;
  round: number;
  questionCount: number;
  /** Whose turn it is to pick a card. */
  picker: string | null;
  cards: CardView[];
  /** The card being answered or reviewed. */
  current: number | null;
  /** The host ended the game early. */
  ended: boolean;
  question: QuestionView | null;
  reveal: RevealView | null;
  /** End-of-game bonus and penalties, by player. */
  adjustments: Record<string, number>;
  /** On the podium, from the first place to the last. */
  ranking: RankingRow[] | null;
}

export interface RoomView {
  code: string;
  /** Server clock, to show the countdown right on a device whose clock is off. */
  serverNow: number;
  you: { id: string; role: Role; playing: boolean };
  phase: Phase;
  hostName: string;
  hostPlays: boolean;
  settings: RoomSettings;
  choice: 'theme' | 'mystery' | 'mix' | null;
  /** Null for a mystery theme until the game starts. */
  theme: ThemeView | null;
  /** In the lobby, those who will play; then the players of the game. */
  players: PlayerView[];
  game: GameView | null;
}

export type ErrorCode =
  | 'invalid'
  | 'rate_limited'
  | 'host_code'
  | 'not_found'
  | 'room_full'
  | 'not_in_room'
  | 'not_host'
  | 'wrong_phase'
  | 'stale'
  | 'not_your_turn'
  | 'not_playing'
  | 'no_theme'
  | 'theme_unavailable'
  | 'no_players'
  | 'server_error';

export type Ack<T extends object = object> = ({ ok: true } & T) | { ok: false; error: ErrorCode };
type Request<P, R extends object = object> = (payload: P, ack: (result: Ack<R>) => void) => void;
type Empty = Record<string, never>;

export interface CreateRoomPayload {
  pid: string;
  name: string;
  hostCode?: string;
}

export interface JoinRoomPayload {
  code: string;
  pid: string;
  name: string;
  hostToken?: string;
}

export interface SettingsPayload extends Partial<RoomSettings> {
  hostPlays?: boolean;
  hostName?: string;
}

/** Which game and round an action is about, so that a late message is ignored. */
export interface RoundRef {
  gameId: string;
  round: number;
}

export interface ClientToServerEvents {
  'room:create': Request<CreateRoomPayload, { code: string; hostToken: string }>;
  'room:join': Request<JoinRoomPayload, { role: Role }>;
  'room:leave': Request<Empty>;
  'room:close': Request<Empty>;
  'room:again': Request<Empty>;
  'lobby:settings': Request<SettingsPayload>;
  /** A theme id, « mystery » or « mix ». */
  'lobby:theme': Request<{ choice: string }>;
  'game:start': Request<Empty>;
  /** Without a position, a card drawn at random. */
  'game:pick': Request<RoundRef & { position?: number }>;
  /** A choice answer is the index of the option as shown; an empty answer passes. */
  'game:answer': Request<RoundRef & { answer: string }>;
  'game:reveal': Request<Empty>;
  'game:end': Request<Empty>;
  'review:verdict': Request<{ player: string }>;
  'review:points': Request<{ player: string; step: 1 | -1 }>;
  'review:nav': Request<{ step: 1 | -1 }>;
  'final:points': Request<{ player: string; step: 1 | -1 }>;
  'final:back': Request<Empty>;
  'podium:next': Request<Empty>;
}

export interface ServerToClientEvents {
  'room:state': (view: RoomView) => void;
  /** To organizers: a theme or a reserve changed, the list must be read again. */
  'themes:changed': () => void;
  /** To organizers: the generation tasks, newest first. */
  'generation:progress': (tasks: GenerationTask[]) => void;
}
