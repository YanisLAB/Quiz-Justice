import { ANSWER_MAX, type Phase, type RoundRef } from '../../shared/protocol';
import {
  addAdjustment,
  addDelta,
  cycleVerdict,
  scoreRound,
  type Override,
} from '../../shared/scoring';
import { pickOne, type Random } from '../random';
import { ensure } from './errors';
import { playerIds, roundInput } from './scores';
import type { Actor, Card, Game, RoomState } from './types';

function gameIn(state: RoomState, ...phases: Phase[]): Game {
  ensure(phases.includes(state.phase) && state.game, 'wrong_phase');
  return state.game;
}

/** A message about another game or round arrived too late. */
function ensureCurrent(game: Game, ref: RoundRef): void {
  ensure(ref.gameId === game.id && ref.round === game.round, 'stale');
}

function ensurePlayer(game: Game, pid: string): void {
  ensure(
    game.players.some((player) => player.pid === pid),
    'invalid',
  );
}

/** Each round, the next player picks the card. */
export const pickerOf = (game: Game): string | null =>
  game.players[game.round % game.players.length]?.pid ?? null;

export const moreQuestions = (game: Game): boolean =>
  !game.ended && game.round + 1 < game.questionCount && game.picks.length < game.cards.length;

export function pickCard(
  state: RoomState,
  actor: Actor,
  ref: RoundRef & { position?: number },
  now: number,
  random: Random,
): void {
  const game = gameIn(state, 'pick');
  ensureCurrent(game, ref);
  ensure(actor.isHost || pickerOf(game) === actor.pid, 'not_your_turn');
  const free = game.cards.map((_, position) => position).filter((p) => !game.picks.includes(p));
  const position = ref.position ?? pickOne(free, random);
  ensure(position !== undefined && free.includes(position), 'invalid');
  game.picks.push(position);
  game.current = position;
  game.answers[position] = {};
  const { timeLimit } = state.settings;
  game.endsAt = timeLimit ? now + timeLimit * 1000 : null;
  state.phase = 'question';
}

/** What is stored: the original option index for a choice, the trimmed text otherwise. */
function rawAnswer(card: Card, answer: string): string {
  if (card.question.type !== 'qcm') return answer.trim().slice(0, ANSWER_MAX);
  if (answer === '') return '';
  ensure(/^\d$/.test(answer) && Number(answer) < card.order.length, 'invalid');
  return String(card.order[Number(answer)]);
}

export function submitAnswer(state: RoomState, pid: string, ref: RoundRef & { answer: string }) {
  const game = gameIn(state, 'question');
  ensureCurrent(game, ref);
  ensure(
    game.players.some((player) => player.pid === pid),
    'not_playing',
  );
  const position = game.current ?? -1;
  (game.answers[position] ??= {})[pid] = rawAnswer(game.cards[position], ref.answer);
}

export function allAnswered(game: Game): boolean {
  const answers = game.answers[game.current ?? -1] ?? {};
  return game.players.every((player) => Object.hasOwn(answers, player.pid));
}

/** Time is up, everyone answered, or the host reveals: answers and points of this question. */
export function revealAnswers(state: RoomState): void {
  const game = gameIn(state, 'question');
  game.endsAt = null;
  game.reviewIndex = game.picks.length - 1;
  state.phase = 'reveal';
}

/** Back one question, forward one, or on to the next card once on the latest. */
export function reviewStep(state: RoomState, step: 1 | -1): void {
  const game = gameIn(state, 'reveal');
  if (step < 0) {
    if (game.reviewIndex > 0) game.reviewIndex--;
  } else if (game.reviewIndex < game.picks.length - 1) {
    game.reviewIndex++;
  } else if (moreQuestions(game)) {
    game.round++;
    game.current = null;
    state.phase = 'pick';
  } else {
    state.phase = 'adjust';
  }
}

type OverrideChange = (current: Override, game: Game, position: number) => Override;

const omit = <T>(record: Readonly<Record<string, T>>, key: string | number): Record<string, T> =>
  Object.fromEntries(Object.entries(record).filter(([other]) => other !== String(key)));

function changeOverride(state: RoomState, pid: string, change: OverrideChange): void {
  const game = gameIn(state, 'reveal');
  ensurePlayer(game, pid);
  const position = game.picks[game.reviewIndex];
  const overrides = game.overrides[position] ?? {};
  const next = change(overrides[pid] ?? {}, game, position);
  game.overrides[position] = Object.keys(next).length
    ? { ...overrides, [pid]: next }
    : omit(overrides, pid);
}

/** The host's verdict button: wrong, then ½, then right. */
export function changeVerdict(state: RoomState, pid: string): void {
  changeOverride(state, pid, (current, game, position) => {
    const row = scoreRound(playerIds(game), roundInput(game, position)).find((r) => r.pid === pid);
    return row ? cycleVerdict(row, current) : current;
  });
}

export function addPoints(state: RoomState, pid: string, step: 1 | -1): void {
  changeOverride(state, pid, (current) => addDelta(current, step));
}

/**
 * « Terminer la partie »: the question being answered does not count. Without any question
 * played, back to the lobby; otherwise on to the end-of-game bonus and penalties.
 */
export function endGame(state: RoomState): void {
  const game = gameIn(state, 'pick', 'question', 'reveal');
  if (state.phase === 'question') {
    const position = game.picks.pop() ?? -1;
    game.answers = omit(game.answers, position);
    game.overrides = omit(game.overrides, position);
    game.current = null;
    game.endsAt = null;
  }
  if (!game.picks.length) {
    state.game = null;
    state.phase = 'lobby';
    return;
  }
  game.ended = true;
  game.reviewIndex = game.picks.length - 1;
  state.phase = 'adjust';
}

export function addFinalPoints(state: RoomState, pid: string, step: 1 | -1): void {
  const game = gameIn(state, 'adjust');
  ensurePlayer(game, pid);
  game.adjustments = addAdjustment(game.adjustments, pid, step);
}

/** « Revoir la dernière question » from the bonus and penalties. */
export function backToReview(state: RoomState): void {
  const game = gameIn(state, 'adjust');
  game.reviewIndex = game.picks.length - 1;
  state.phase = 'reveal';
}

/** On to the podium, then one more place, from the last one. */
export function revealNextPlace(state: RoomState): void {
  const game = gameIn(state, 'adjust', 'podium');
  if (state.phase === 'adjust') {
    state.phase = 'podium';
    game.shown = 0;
  } else if (game.shown < game.players.length) {
    game.shown++;
  }
}
