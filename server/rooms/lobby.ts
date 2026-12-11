import {
  DEFAULT_SETTINGS,
  MAX_PLAYERS,
  QUESTION_COUNTS,
  TIME_LIMITS,
  type SettingsPayload,
  type ThemeView,
} from '../../shared/protocol';
import type { Question } from '../../shared/types';
import { shuffle, type Random } from '../random';
import type { GameQuestion } from '../reserve/service';
import { ensure } from './errors';
import { ROOM_STATE_VERSION, type Member, type RoomState, type Selection } from './types';

export const DEFAULT_HOST_NAME = 'Organisateur';

export function createRoomState(input: {
  code: string;
  hostPid: string;
  hostName: string;
  hostTokenHash: string;
  now: number;
}): RoomState {
  return {
    version: ROOM_STATE_VERSION,
    code: input.code,
    hostPid: input.hostPid,
    hostTokenHash: input.hostTokenHash,
    hostName: input.hostName,
    hostPlays: true,
    createdAt: input.now,
    phase: 'lobby',
    settings: { ...DEFAULT_SETTINGS },
    selection: null,
    selectedTheme: null,
    lobby: [],
    game: null,
  };
}

/** Who would play if the game started now: the organizer if they play, then the players online. */
export function lobbyPlayers(state: RoomState, online: ReadonlySet<string>): Member[] {
  const players: Member[] = state.hostPlays
    ? [{ pid: state.hostPid, name: state.hostName || DEFAULT_HOST_NAME }]
    : [];
  for (const member of state.lobby) {
    if (online.has(member.pid) && member.pid !== state.hostPid) players.push({ ...member });
  }
  return players;
}

/** A player arriving in the lobby, or coming back with a new name. Later, nothing changes. */
export function joinLobby(state: RoomState, member: Member, online: ReadonlySet<string>): void {
  if (state.phase !== 'lobby') return;
  const others = lobbyPlayers(state, online).filter((player) => player.pid !== member.pid);
  ensure(others.length < MAX_PLAYERS, 'room_full');
  const known = state.lobby.find((entry) => entry.pid === member.pid);
  if (known) known.name = member.name;
  else state.lobby.push({ ...member });
}

export function leaveLobby(state: RoomState, pid: string): void {
  if (state.phase === 'lobby') state.lobby = state.lobby.filter((member) => member.pid !== pid);
}

export function updateSettings(state: RoomState, changes: SettingsPayload): void {
  ensure(state.phase === 'lobby', 'wrong_phase');
  const { questionCount, timeLimit, hiddenColors, hostPlays, hostName } = changes;
  ensure(questionCount === undefined || QUESTION_COUNTS.includes(questionCount), 'invalid');
  ensure(timeLimit === undefined || TIME_LIMITS.includes(timeLimit), 'invalid');
  if (questionCount !== undefined) state.settings.questionCount = questionCount;
  if (timeLimit !== undefined) state.settings.timeLimit = timeLimit;
  if (hiddenColors !== undefined) state.settings.hiddenColors = hiddenColors;
  if (hostPlays !== undefined) state.hostPlays = hostPlays;
  if (hostName !== undefined) state.hostName = hostName;
}

export function selectTheme(state: RoomState, selection: Selection, theme: ThemeView | null): void {
  ensure(state.phase === 'lobby', 'wrong_phase');
  state.selection = selection;
  state.selectedTheme = theme;
}

export function clearTheme(state: RoomState): void {
  state.selection = null;
  state.selectedTheme = null;
}

/** Choice options are shuffled once per game, except true or false, always in that order. */
function optionOrder(question: Question, random: Random): number[] {
  if (question.type !== 'qcm') return [];
  const indexes = question.options.map((_, i) => i);
  return indexes.length === 2 ? indexes : shuffle(indexes, random);
}

export interface GameSetup {
  id: string;
  themeId: string;
  theme: ThemeView;
  mystery: boolean;
  /** In grid order. */
  questions: GameQuestion[];
}

export function startGame(
  state: RoomState,
  setup: GameSetup,
  online: ReadonlySet<string>,
  now: number,
  random: Random,
): void {
  ensure(state.phase === 'lobby', 'wrong_phase');
  const players = lobbyPlayers(state, online);
  ensure(players.length > 0, 'no_players');
  ensure(players.length <= MAX_PLAYERS, 'room_full');
  const cards = setup.questions.map(({ id, question, subcategory }) => ({
    questionId: id,
    question,
    subcategory: subcategory ?? '',
    order: optionOrder(question, random),
  }));
  state.game = {
    id: setup.id,
    themeId: setup.themeId,
    theme: setup.theme,
    mystery: setup.mystery,
    startedAt: now,
    players,
    cards,
    questionCount: Math.min(state.settings.questionCount, cards.length),
    round: 0,
    picks: [],
    current: null,
    endsAt: null,
    answers: {},
    overrides: {},
    adjustments: {},
    reviewIndex: 0,
    shown: 0,
    ended: false,
  };
  state.phase = 'pick';
}

/** « Nouvelle partie »: back to the lobby with those still online, theme to choose again. */
export function playAgain(state: RoomState, online: ReadonlySet<string>): void {
  ensure(state.phase === 'podium', 'wrong_phase');
  state.phase = 'lobby';
  state.selection = null;
  state.selectedTheme = null;
  state.game = null;
  state.lobby = state.lobby.filter((member) => online.has(member.pid));
}

export function closeRoom(state: RoomState): void {
  state.phase = 'closed';
}
