import { scoreGame, type GameScore, type RoundInput } from '../../shared/scoring';
import type { Game, RoomState } from './types';

export const playerIds = (game: Game): string[] => game.players.map((player) => player.pid);

export const roundInput = (game: Game, position: number): RoundInput => ({
  question: game.cards[position].question,
  answers: game.answers[position] ?? {},
  overrides: game.overrides[position] ?? {},
});

/** Positions of the revealed questions: the one being answered does not count yet. */
export const revealedPositions = (state: RoomState, game: Game): number[] =>
  state.phase === 'question' ? game.picks.slice(0, -1) : [...game.picks];

export const scoreOf = (state: RoomState, game: Game): GameScore =>
  scoreGame(
    playerIds(game),
    revealedPositions(state, game).map((position) => roundInput(game, position)),
    game.adjustments,
    game.theme.categories.length,
  );
