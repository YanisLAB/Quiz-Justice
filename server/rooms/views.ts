import { correctAnswer, givenAnswer, toleranceText } from '../../shared/grading/grade';
import type {
  CardView,
  GameView,
  PlayerView,
  QuestionView,
  RankingRow,
  RevealView,
  Role,
  RoomView,
  ThemeView,
} from '../../shared/protocol';
import { rankPlayers, scoreRound } from '../../shared/scoring';
import type { Question } from '../../shared/types';
import { moreQuestions, pickerOf } from './game';
import { lobbyPlayers } from './lobby';
import { publicId } from './public-id';
import { playerIds, roundInput, scoreOf } from './scores';
import type { Card, Game, Member, RoomState } from './types';

export interface Viewer {
  pid: string;
  role: Role;
}

type IdOf = (pid: string) => string;

/** As shown at the reveal; a number without its own unit gets the question's. */
function shownAnswer(question: Question, raw: string): string {
  if (raw === '') return '';
  const unit = question.type === 'num' && question.unit && !/[a-z%°]/i.test(raw);
  return givenAnswer(question, raw) + (unit ? ` ${question.unit}` : '');
}

function cardFields(card: Card) {
  const { category, level, type, text } = card.question;
  return { category, subcategory: card.subcategory, level, type, text };
}

/** Never the answer, nor what the others answered: only who did. */
function questionView(game: Game, position: number, idOf: IdOf): QuestionView {
  const card = game.cards[position];
  const { question } = card;
  const answers = game.answers[position] ?? {};
  const isNumber = question.type === 'num';
  // The keyboard depends on the format only: the sign of the answer must not show.
  const clock = isNumber && (question.hoursMinutes || question.minutesSeconds);
  return {
    position,
    ...cardFields(card),
    options: question.type === 'qcm' ? card.order.map((i) => question.options[i]) : [],
    unit: isNumber ? question.unit : '',
    inputMode: isNumber && !clock ? 'decimal' : 'text',
    endsAt: game.endsAt,
    answered: game.players
      .filter((player) => Object.hasOwn(answers, player.pid))
      .map((player) => idOf(player.pid)),
  };
}

function revealView(game: Game, idOf: IdOf): RevealView {
  const position = game.picks[game.reviewIndex];
  const card = game.cards[position];
  const { question } = card;
  const rows = scoreRound(playerIds(game), roundInput(game, position));
  return {
    position,
    ...cardFields(card),
    correct: correctAnswer(question),
    explanation: question.explanation,
    tolerance: toleranceText(question),
    rows: rows.map((row) => ({
      id: idOf(row.pid),
      answer: row.raw === null ? null : shownAnswer(question, row.raw),
      points: row.points,
      reason: row.grade.why,
      manual: row.manual,
      solo: row.solo,
      pile: row.pile,
      hard: row.hard,
      delta: row.delta,
      total: row.total,
    })),
    index: game.reviewIndex,
    latest: game.reviewIndex >= game.picks.length - 1,
    more: moreQuestions(game),
  };
}

/** Every place is listed, but a player and their score only once revealed. */
function rankingView(state: RoomState, game: Game, idOf: IdOf): RankingRow[] {
  const ranked = rankPlayers(playerIds(game), scoreOf(state, game));
  const firstShown = ranked.length - game.shown;
  return ranked.map((player, i) => ({
    position: player.position,
    player:
      i >= firstShown
        ? { id: idOf(player.pid), total: player.total, categories: player.categories }
        : null,
  }));
}

function gameView(state: RoomState, game: Game, idOf: IdOf): GameView {
  const { phase } = state;
  const cards: CardView[] = game.cards.map((card, position) => {
    const done = game.picks.includes(position);
    const hidden = state.settings.hiddenColors && !done;
    return { category: hidden ? null : card.question.category, done };
  });
  const picker = pickerOf(game);
  const reviewed = game.picks[game.reviewIndex] ?? null;
  return {
    id: game.id,
    mystery: game.mystery,
    round: game.round,
    questionCount: game.questionCount,
    picker: picker && idOf(picker),
    cards,
    current: phase === 'question' ? game.current : phase === 'reveal' ? reviewed : null,
    ended: game.ended,
    question:
      phase === 'question' && game.current !== null ? questionView(game, game.current, idOf) : null,
    reveal: phase === 'reveal' ? revealView(game, idOf) : null,
    adjustments: Object.fromEntries(
      Object.entries(game.adjustments).map(([pid, value]) => [idOf(pid), value]),
    ),
    ranking: phase === 'podium' ? rankingView(state, game, idOf) : null,
  };
}

function themeOf(state: RoomState): ThemeView | null {
  if (state.phase === 'closed') return null;
  if (state.phase === 'lobby')
    return state.selection?.kind === 'mystery' ? null : state.selectedTheme;
  return state.game?.theme ?? null;
}

/** The room as one person sees it: the organizer included, nobody gets an answer early. */
export function roomView(
  state: RoomState,
  viewer: Viewer,
  online: ReadonlySet<string>,
  now: number,
): RoomView {
  const idOf: IdOf = (pid) => publicId(state.code, pid);
  const game = state.phase === 'lobby' || state.phase === 'closed' ? null : state.game;
  const members: Member[] =
    state.phase === 'closed' ? [] : game ? game.players : lobbyPlayers(state, online);
  const players: PlayerView[] = members.map(({ pid, name }) => ({
    id: idOf(pid),
    name,
    online: online.has(pid),
  }));
  return {
    code: state.code,
    serverNow: now,
    you: {
      id: idOf(viewer.pid),
      role: viewer.role,
      playing: members.some((member) => member.pid === viewer.pid),
    },
    phase: state.phase,
    hostName: state.hostName,
    hostPlays: state.hostPlays,
    settings: { ...state.settings },
    choice: state.selection?.kind ?? null,
    theme: themeOf(state),
    players,
    game: game && gameView(state, game, idOf),
  };
}
