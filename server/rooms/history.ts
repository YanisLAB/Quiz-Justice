import type { GameRecord } from '../db/types';
import { scoreOf } from './scores';
import type { RoomState } from './types';

/** The game as kept in the history: only revealed questions, scores as they stand. */
export function gameRecord(state: RoomState, endedAt: number): GameRecord | null {
  const { game } = state;
  if (!game) return null;
  const score = scoreOf(state, game);
  return {
    id: game.id,
    roomCode: state.code,
    themeId: game.themeId,
    themeName: game.theme.name,
    mystery: game.mystery,
    startedAt: game.startedAt,
    endedAt,
    players: game.players.map(({ pid, name }) => ({
      name,
      score: score.totals[pid] ?? 0,
      categories: score.categories[pid] ?? [],
    })),
    questionIds: game.picks.map((position) => game.cards[position].questionId),
    source: 'live',
  };
}
