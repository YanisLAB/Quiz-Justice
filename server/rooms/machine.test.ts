import { describe, expect, it } from 'vitest';
import { seededRandom } from '../random';
import { RoomError } from './errors';
import {
  addFinalPoints,
  addPoints,
  allAnswered,
  backToReview,
  changeVerdict,
  endGame,
  pickCard,
  pickerOf,
  revealAnswers,
  revealNextPlace,
  reviewStep,
  submitAnswer,
} from './game';
import {
  joinLobby,
  leaveLobby,
  lobbyPlayers,
  playAgain,
  selectTheme,
  startGame,
  updateSettings,
} from './lobby';
import { scoreOf } from './scores';
import {
  ALICE,
  BOB,
  choice,
  HOST,
  lobbyRoom,
  number,
  online,
  setupWith,
  TEST_THEME,
  trueFalse,
  words,
} from './test-support';
import type { Game, RoomState } from './types';

const hostActor = { pid: HOST, isHost: true };
const player = (pid: string) => ({ pid, isHost: false });

function refused(action: () => void): string {
  try {
    action();
  } catch (error) {
    if (error instanceof RoomError) return error.code;
    throw error;
  }
  return 'accepted';
}

/** A started game on these questions, with the host and two players. */
function started(questions = [choice, number, words], questionCount = 20): RoomState {
  const state = lobbyRoom();
  joinLobby(state, { pid: ALICE, name: 'Alice' }, online(HOST));
  joinLobby(state, { pid: BOB, name: 'Bob' }, online(HOST, ALICE));
  updateSettings(state, { questionCount, timeLimit: 30 });
  selectTheme(state, { kind: 'theme', themeId: TEST_THEME.id }, TEST_THEME);
  startGame(state, setupWith(questions), online(HOST, ALICE, BOB), 1000, seededRandom(1));
  return state;
}

const gameOf = (state: RoomState): Game => {
  if (!state.game) throw new Error('pas de partie');
  return state.game;
};
const ref = (state: RoomState) => ({ gameId: gameOf(state).id, round: gameOf(state).round });
const shownIndex = (game: Game, position: number, original: number) =>
  String(game.cards[position].order.indexOf(original));

describe('the lobby', () => {
  it('lists the organizer first, then the players online', () => {
    const state = lobbyRoom();
    joinLobby(state, { pid: ALICE, name: 'Alice' }, online(HOST));
    joinLobby(state, { pid: BOB, name: 'Bob' }, online(HOST, ALICE));
    expect(lobbyPlayers(state, online(HOST, BOB)).map((p) => p.name)).toEqual(['Hôte', 'Bob']);
    updateSettings(state, { hostPlays: false });
    expect(lobbyPlayers(state, online(ALICE, BOB)).map((p) => p.name)).toEqual(['Alice', 'Bob']);
    updateSettings(state, { hostPlays: true, hostName: '' });
    expect(lobbyPlayers(state, online())[0].name).toBe('Organisateur');
  });

  it('renames a player who comes back, and forgets one who leaves', () => {
    const state = lobbyRoom();
    joinLobby(state, { pid: ALICE, name: 'Alice' }, online(HOST));
    joinLobby(state, { pid: ALICE, name: 'Alicia' }, online(HOST));
    expect(state.lobby).toEqual([{ pid: ALICE, name: 'Alicia' }]);
    leaveLobby(state, ALICE);
    expect(state.lobby).toEqual([]);
  });

  it('holds 12 players at most', () => {
    const state = lobbyRoom();
    const pids = Array.from({ length: 11 }, (_, i) => `pPLAYER${String(i).padStart(4, '0')}`);
    for (const pid of pids) joinLobby(state, { pid, name: pid }, online(HOST, ...pids));
    expect(refused(() => joinLobby(state, { pid: ALICE, name: 'Alice' }, online(...pids)))).toBe(
      'room_full',
    );
  });

  it('only accepts the settings the lobby offers', () => {
    const state = lobbyRoom();
    expect(refused(() => updateSettings(state, { questionCount: 12 }))).toBe('invalid');
    expect(refused(() => updateSettings(state, { timeLimit: 5 }))).toBe('invalid');
    updateSettings(state, { questionCount: 50, timeLimit: 0, hiddenColors: true });
    expect(state.settings).toEqual({ questionCount: 50, timeLimit: 0, hiddenColors: true });
  });

  it('needs at least one player to start', () => {
    const state = lobbyRoom();
    updateSettings(state, { hostPlays: false });
    const start = () => startGame(state, setupWith([choice]), online(HOST), 0, seededRandom(1));
    expect(refused(start)).toBe('no_players');
  });

  it('keeps true or false in that order, and shuffles other choices once per game', () => {
    const state = started([choice, trueFalse]);
    const [shuffled, fixed] = gameOf(state).cards;
    expect(fixed.order).toEqual([0, 1]);
    expect([...shuffled.order].sort()).toEqual([0, 1, 2, 3]);
    expect(shuffled.order).not.toEqual([0, 1, 2, 3]);
  });
});

describe('a game', () => {
  it('plays through: cards, answers, reveal, review, bonus and podium', () => {
    const state = started();
    const game = gameOf(state);
    expect(state.phase).toBe('pick');
    expect(game.players.map((p) => p.pid)).toEqual([HOST, ALICE, BOB]);
    expect(game.questionCount).toBe(3);

    expect(pickerOf(game)).toBe(HOST);
    expect(
      refused(() =>
        pickCard(state, player(ALICE), { ...ref(state), position: 0 }, 2000, Math.random),
      ),
    ).toBe('not_your_turn');
    pickCard(state, hostActor, { ...ref(state), position: 0 }, 2000, Math.random);
    expect(state.phase).toBe('question');
    expect(game.endsAt).toBe(32_000);

    submitAnswer(state, ALICE, { ...ref(state), answer: shownIndex(game, 0, 0) });
    submitAnswer(state, BOB, { ...ref(state), answer: shownIndex(game, 0, 2) });
    expect(allAnswered(game)).toBe(false);
    submitAnswer(state, HOST, { ...ref(state), answer: '' });
    expect(allAnswered(game)).toBe(true);
    expect(game.answers[0]).toEqual({ [ALICE]: '0', [BOB]: '2', [HOST]: '' });

    revealAnswers(state);
    expect(state.phase).toBe('reveal');
    // Alice alone found a ★★★ question: right, alone, difficult.
    expect(scoreOf(state, game).totals).toEqual({ [HOST]: 0, [ALICE]: 3, [BOB]: 0 });
    changeVerdict(state, BOB);
    addPoints(state, HOST, 1);
    expect(scoreOf(state, game).totals).toEqual({ [HOST]: 1, [ALICE]: 3, [BOB]: 0.5 });

    reviewStep(state, 1);
    expect(state.phase).toBe('pick');
    expect(pickerOf(game)).toBe(ALICE);
    pickCard(state, player(ALICE), { ...ref(state), position: 2 }, 40_000, Math.random);
    submitAnswer(state, ALICE, { ...ref(state), answer: '  Jupitre ' });
    revealAnswers(state);
    reviewStep(state, -1);
    expect(gameOf(state).reviewIndex).toBe(0);
    reviewStep(state, 1);
    reviewStep(state, 1);
    expect(pickerOf(game)).toBe(BOB);
    pickCard(state, player(BOB), ref(state), 60_000, seededRandom(3));
    expect(game.picks.slice(0, 2)).toEqual([0, 2]);
    expect(game.picks[2]).toBe(1);
    revealAnswers(state);
    reviewStep(state, 1);
    expect(state.phase).toBe('adjust');

    addFinalPoints(state, BOB, -1);
    addFinalPoints(state, BOB, -1);
    expect(game.adjustments).toEqual({ [BOB]: -2 });
    revealNextPlace(state);
    expect(state.phase).toBe('podium');
    for (let i = 0; i < 5; i++) revealNextPlace(state);
    expect(game.shown).toBe(3);

    playAgain(state, online(HOST, ALICE));
    expect(state).toMatchObject({ phase: 'lobby', game: null, selection: null });
    expect(state.lobby).toEqual([{ pid: ALICE, name: 'Alice' }]);
  });

  it('ignores a message about another game or round', () => {
    const state = started();
    expect(
      refused(() => pickCard(state, hostActor, { gameId: 'g-old', round: 0 }, 0, Math.random)),
    ).toBe('stale');
    pickCard(state, hostActor, { ...ref(state), position: 1 }, 0, Math.random);
    const late = { gameId: gameOf(state).id, round: 1, answer: '330' };
    expect(refused(() => submitAnswer(state, ALICE, late))).toBe('stale');
  });

  it('only takes answers from the players, and valid choices', () => {
    const state = started();
    pickCard(state, hostActor, { ...ref(state), position: 0 }, 0, Math.random);
    const answer = (pid: string, text: string) => () =>
      submitAnswer(state, pid, { ...ref(state), answer: text });
    expect(refused(answer('pSPECTATOR1', '0'))).toBe('not_playing');
    expect(refused(answer(ALICE, '4'))).toBe('invalid');
    expect(refused(answer(ALICE, '1.0'))).toBe('invalid');
    expect(refused(answer(ALICE, '0'))).toBe('accepted');
  });

  it('cuts long text answers, as the legacy site did', () => {
    const state = started();
    pickCard(state, hostActor, { ...ref(state), position: 2 }, 0, Math.random);
    submitAnswer(state, ALICE, { ...ref(state), answer: 'x'.repeat(200) });
    expect(gameOf(state).answers[2][ALICE]).toHaveLength(80);
  });

  it('stops before the end: the question being answered does not count', () => {
    const state = started();
    const game = gameOf(state);
    pickCard(state, hostActor, { ...ref(state), position: 0 }, 0, Math.random);
    submitAnswer(state, ALICE, { ...ref(state), answer: shownIndex(game, 0, 0) });
    revealAnswers(state);
    reviewStep(state, 1);
    pickCard(state, player(ALICE), { ...ref(state), position: 1 }, 0, Math.random);
    submitAnswer(state, ALICE, { ...ref(state), answer: '330' });
    endGame(state);
    expect(state.phase).toBe('adjust');
    expect(game).toMatchObject({ picks: [0], ended: true, current: null, reviewIndex: 0 });
    expect(game.answers[1]).toBeUndefined();
    expect(scoreOf(state, game).totals[ALICE]).toBe(3);

    backToReview(state);
    expect(state.phase).toBe('reveal');
    reviewStep(state, 1);
    expect(state.phase).toBe('adjust');
  });

  it('goes back to the lobby when stopped before any question', () => {
    const state = started();
    pickCard(state, hostActor, { ...ref(state), position: 0 }, 0, Math.random);
    endGame(state);
    expect(state).toMatchObject({ phase: 'lobby', game: null });
    expect(state.selection).toEqual({ kind: 'theme', themeId: TEST_THEME.id });
  });

  it('stops after the number of questions chosen', () => {
    const questions = Array.from({ length: 12 }, (_, i) => ({ ...trueFalse, text: `Q${i}` }));
    const state = started(questions, 10);
    const game = gameOf(state);
    for (let round = 0; round < 10; round++) {
      pickCard(state, hostActor, ref(state), 0, Math.random);
      revealAnswers(state);
      reviewStep(state, 1);
    }
    expect(state.phase).toBe('adjust');
    expect(game.picks).toHaveLength(10);
  });

  it('refuses the actions of another phase', () => {
    const state = started();
    expect(refused(() => revealAnswers(state))).toBe('wrong_phase');
    expect(refused(() => addFinalPoints(state, ALICE, 1))).toBe('wrong_phase');
    expect(refused(() => updateSettings(state, { timeLimit: 20 }))).toBe('wrong_phase');
    expect(refused(() => playAgain(state, online()))).toBe('wrong_phase');
  });
});
