import { describe, expect, it } from 'vitest';
import type { RoomView } from '../../shared/protocol';
import type { Question } from '../../shared/types';
import { seededRandom } from '../random';
import { pickCard, revealAnswers, revealNextPlace, reviewStep, submitAnswer } from './game';
import { joinLobby, selectTheme, startGame, updateSettings } from './lobby';
import { publicId } from './public-id';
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
  words,
} from './test-support';
import type { RoomState } from './types';
import { roomView, type Viewer } from './views';

const everyone = online(HOST, ALICE, BOB);
const asHost: Viewer = { pid: HOST, role: 'host' };
const asAlice: Viewer = { pid: ALICE, role: 'player' };
const asSpectator: Viewer = { pid: 'pLATE000001', role: 'player' };
const idOf = (pid: string) => publicId('ABCD', pid);
const view = (state: RoomState, viewer: Viewer) => roomView(state, viewer, everyone, 5000);

function started(options: { hostPlays?: boolean; hiddenColors?: boolean } = {}): RoomState {
  const state = lobbyRoom();
  joinLobby(state, { pid: ALICE, name: 'Alice' }, online(HOST));
  joinLobby(state, { pid: BOB, name: 'Bob' }, everyone);
  updateSettings(state, options);
  selectTheme(state, { kind: 'theme', themeId: TEST_THEME.id }, TEST_THEME);
  startGame(state, setupWith([choice, number, words]), everyone, 1000, seededRandom(1));
  return state;
}

function play(state: RoomState, position: number, answers: Record<string, string>) {
  const game = state.game;
  if (!game) throw new Error('pas de partie');
  pickCard(
    state,
    { pid: HOST, isHost: true },
    { gameId: game.id, round: game.round, position },
    2000,
    Math.random,
  );
  for (const [pid, answer] of Object.entries(answers)) {
    submitAnswer(state, pid, { gameId: game.id, round: game.round, answer });
  }
}

/** Keys holding a value, anywhere in the view. */
function keysOf(value: unknown, keys = new Set<string>()): Set<string> {
  if (Array.isArray(value)) value.forEach((item) => keysOf(item, keys));
  else if (value && typeof value === 'object') {
    for (const [key, item] of Object.entries(value)) {
      if (item !== null && item !== undefined) keys.add(key);
      keysOf(item, keys);
    }
  }
  return keys;
}

const ANSWER_KEYS = [
  'answerIndex',
  'accepted',
  'rejected',
  'fullRange',
  'halfRange',
  'conversions',
  'display',
  'explanation',
  'correct',
  'tolerance',
  'rows',
  'answers',
  'overrides',
  'totals',
];

/** Neither the answer, nor its explanation, nor what anyone answered, nor private ids. */
function expectNothingToCopy(sent: RoomView, question: Question, typed: string[]) {
  const keys = keysOf(sent);
  for (const key of ANSWER_KEYS) expect(keys, key).not.toContain(key);
  const json = JSON.stringify(sent).toLowerCase();
  expect(json).not.toContain(question.explanation.toLowerCase());
  if (question.type === 'txt')
    for (const answer of question.accepted) expect(json).not.toContain(answer);
  for (const answer of typed) expect(json).not.toContain(answer.toLowerCase());
  for (const pid of [HOST, ALICE, BOB]) expect(json).not.toContain(pid.toLowerCase());
}

describe('the view during a question', () => {
  it.each([
    ['who plays', true],
    ['who does not play', false],
  ])('gives the organizer %s no answer, only who has answered', (_, hostPlays) => {
    const state = started({ hostPlays });
    play(state, 2, { [ALICE]: 'Jupiter', [BOB]: 'Saturne' });
    const sent = view(state, asHost);
    expect(sent.you).toEqual({ id: idOf(HOST), role: 'host', playing: hostPlays });
    expect(sent.game?.question).toMatchObject({
      text: words.text,
      type: 'txt',
      answered: [idOf(ALICE), idOf(BOB)],
    });
    expectNothingToCopy(sent, words, ['Jupiter', 'Saturne']);
  });

  it.each([
    ['a choice', 0, choice],
    ['a number', 1, number],
  ] as const)('hides the answer to %s from everyone', (_, position, question) => {
    const state = started();
    play(state, position, { [ALICE]: position === 0 ? '1' : '331' });
    for (const viewer of [asHost, asAlice, asSpectator]) {
      expectNothingToCopy(view(state, viewer), question, position === 0 ? [] : ['331']);
    }
  });

  it('shows the options in this game’s order, the unit and the keyboard', () => {
    const state = started();
    play(state, 0, {});
    const order = state.game?.cards[0].order ?? [];
    const options = view(state, asAlice).game?.question?.options;
    expect(options).toEqual(order.map((i) => choice.options[i]));
    revealAnswers(state);
    reviewStep(state, 1);
    play(state, 1, {});
    expect(view(state, asAlice).game?.question).toMatchObject({ unit: 'm', inputMode: 'decimal' });
  });

  it('gives the same keyboard whatever the sign of the answer', () => {
    const negative = { ...number, answer: -40, fullRange: [-41, -39] as [number, number] };
    const duration = { ...number, hoursMinutes: true };
    const state = lobbyRoom();
    startGame(state, setupWith([number, negative, duration]), online(HOST), 0, seededRandom(1));
    const modes = [0, 1, 2].map((position) => {
      play(state, position, {});
      const mode = view(state, asHost).game?.question?.inputMode;
      revealAnswers(state);
      reviewStep(state, 1);
      return mode;
    });
    expect(modes).toEqual(['decimal', 'decimal', 'text']);
  });

  it('tells a late arrival they watch', () => {
    const state = started();
    expect(view(state, asSpectator).you.playing).toBe(false);
    expect(view(state, asAlice).you.playing).toBe(true);
  });
});

describe('the view of the grid', () => {
  it('hides the colors of the cards still face down', () => {
    const state = started({ hiddenColors: true });
    play(state, 1, {});
    const cards = view(state, asHost).game?.cards;
    expect(cards).toEqual([
      { category: null, done: false },
      { category: number.category, done: true },
      { category: null, done: false },
    ]);
  });

  it('hides a mystery theme from everyone, organizer included, until the start', () => {
    const state = lobbyRoom();
    selectTheme(state, { kind: 'mystery' }, null);
    for (const viewer of [asHost, asAlice]) {
      expect(roomView(state, viewer, everyone, 0)).toMatchObject({
        choice: 'mystery',
        theme: null,
      });
    }
  });
});

describe('the view of the reveal', () => {
  it('shows the answer, the explanation and each answer, but no total', () => {
    const state = started();
    play(state, 1, { [ALICE]: '330', [BOB]: '' });
    revealAnswers(state);
    const reveal = view(state, asAlice).game?.reveal;
    expect(reveal).toMatchObject({
      correct: '330 m',
      explanation: number.explanation,
      tolerance: expect.stringContaining('entre 320 et 340'),
      latest: true,
      more: true,
    });
    expect(reveal?.rows).toEqual([
      expect.objectContaining({ id: idOf(HOST), answer: null, total: 0 }),
      expect.objectContaining({
        id: idOf(ALICE),
        answer: '330 m',
        points: 1,
        pile: true,
        total: 3,
      }),
      expect.objectContaining({ id: idOf(BOB), answer: '', total: 0 }),
    ]);
    expect(keysOf(view(state, asAlice))).not.toContain('totals');
  });

  it('reveals the podium one place at a time, from the last', () => {
    const state = started();
    play(state, 0, { [ALICE]: String(state.game?.cards[0].order.indexOf(0)) });
    revealAnswers(state);
    reviewStep(state, 1);
    play(state, 1, { [BOB]: '310' });
    revealAnswers(state);
    if (state.game) state.game.questionCount = 2;
    reviewStep(state, 1);
    revealNextPlace(state);
    revealNextPlace(state);
    const ranking = view(state, asHost).game?.ranking;
    expect(ranking?.map((row) => row.position)).toEqual([1, 2, 3]);
    expect(ranking?.map((row) => row.player?.id ?? null)).toEqual([null, null, idOf(HOST)]);
    revealNextPlace(state);
    revealNextPlace(state);
    expect(view(state, asHost).game?.ranking?.[0].player).toEqual({
      id: idOf(ALICE),
      total: 3,
      categories: [1, 0, 0, 0, 0],
    });
  });
});
