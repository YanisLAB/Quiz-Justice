import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { RoomView } from '../../shared/protocol';
import type { Repositories } from '../db/repositories';
import { seededRandom } from '../random';
import { createReserve } from '../reserve/service';
import { testRepos } from '../test-support';
import { RoomError } from './errors';
import {
  addFinalPoints,
  endGame,
  pickCard,
  revealAnswers,
  revealNextPlace,
  reviewStep,
  submitAnswer,
} from './game';
import { closeRoom, updateSettings } from './lobby';
import { createRoomRegistry, ROOM_TTL_MS } from './registry';
import { ALICE, BOB, HOST } from './test-support';

const START = Date.UTC(2026, 11, 10, 20);

function setup(options: { hostCode?: string; repos?: Repositories } = {}) {
  const repos = options.repos ?? testRepos();
  const sent = new Map<string, RoomView>();
  const ended: string[][] = [];
  const rooms = createRoomRegistry({
    repos,
    reserve: createReserve(repos),
    hostCode: options.hostCode ?? '',
    emit: (socketId, view) => sent.set(socketId, view),
    onGameEnd: (themeIds) => ended.push(themeIds),
    random: seededRandom(7),
  });
  /** What a socket last received, once the pending views are sent. */
  const viewOf = (socketId: string): RoomView => {
    vi.advanceTimersByTime(30);
    const view = sent.get(socketId);
    if (!view) throw new Error(`rien reçu par ${socketId}`);
    return view;
  };
  return { repos, rooms, sent, viewOf, ended };
}

type Setup = ReturnType<typeof setup>;

function openRoom({ rooms }: Setup) {
  const created = rooms.create('s-host', { pid: HOST, name: 'Hôte' });
  rooms.join('s-alice', { code: created.code, pid: ALICE, name: 'Alice' });
  rooms.join('s-bob', { code: created.code, pid: BOB, name: 'Bob' });
  return created;
}

function startGame(context: Setup, choice = 'vf', timeLimit = 20) {
  const { rooms } = context;
  rooms.run('s-host', true, (state) => updateSettings(state, { timeLimit, questionCount: 10 }));
  rooms.selectTheme('s-host', choice);
  rooms.start('s-host');
}

const roundOf = (view: RoomView) => ({ gameId: view.game?.id ?? '', round: view.game?.round ?? 0 });

function pick({ rooms, viewOf }: Setup, position?: number) {
  const ref = roundOf(viewOf('s-host'));
  rooms.run('s-host', true, (state, { actor, now, random }) =>
    pickCard(state, actor, { ...ref, position }, now, random),
  );
}

function answer({ rooms, viewOf }: Setup, socketId: string, text: string) {
  const ref = roundOf(viewOf(socketId));
  rooms.run(socketId, false, (state, { actor }) =>
    submitAnswer(state, actor.pid, { ...ref, answer: text }),
  );
}

function errorOf(action: () => void): string {
  try {
    action();
    return 'accepted';
  } catch (error) {
    if (error instanceof RoomError) return error.code;
    throw error;
  }
}

const playedIn = (repos: Repositories, themeId: string) =>
  repos.questions.listByTheme(themeId).filter((q) => q.playCount > 0);

beforeEach(() => {
  vi.useFakeTimers({ now: START });
});

afterEach(() => {
  vi.useRealTimers();
});

describe('creating and joining a room', () => {
  it('gives the organizer a token that makes them the host again', () => {
    const context = setup();
    const { rooms, viewOf } = context;
    const { code, hostToken } = openRoom(context);
    expect(code).toMatch(/^[A-Z0-9]{4}$/);
    expect(viewOf('s-alice')).toMatchObject({ code, phase: 'lobby', you: { role: 'player' } });
    expect(viewOf('s-host').players.map((p) => p.name)).toEqual(['Hôte', 'Alice', 'Bob']);
    expect(rooms.join('s-host-2', { code, pid: 'pOTHER00001', name: 'x', hostToken })).toEqual({
      role: 'host',
    });
    expect(rooms.isHost(code, hostToken)).toBe(true);
    expect(rooms.isHost(code, `${hostToken}x`)).toBe(false);
    expect(rooms.isHost('ZZZZ', hostToken)).toBe(false);
  });

  it('refuses an unknown room, and the organizer’s id without the token', () => {
    const context = setup();
    const { code } = openRoom(context);
    const join = (input: { code: string; pid: string }) => () =>
      context.rooms.join('s-x', { ...input, name: 'X' });
    expect(errorOf(join({ code: 'ZZZZ', pid: 'pOTHER00001' }))).toBe('not_found');
    expect(errorOf(join({ code, pid: HOST }))).toBe('invalid');
  });

  it('asks for HOST_CODE to create a room, when it is set', () => {
    const { rooms } = setup({ hostCode: 'secret' });
    const create = (hostCode?: string) => () =>
      rooms.create('s-host', { pid: HOST, name: 'Hôte', hostCode });
    expect(errorOf(create())).toBe('host_code');
    expect(errorOf(create('SECRET'))).toBe('host_code');
    expect(errorOf(create('secret'))).toBe('accepted');
    expect(errorOf(() => setup().rooms.create('s', { pid: HOST, name: 'Hôte' }))).toBe('accepted');
  });

  it('leaves organizer actions to the organizer', () => {
    const context = setup();
    openRoom(context);
    expect(errorOf(() => context.rooms.run('s-alice', true, closeRoom))).toBe('not_host');
    expect(errorOf(() => context.rooms.run('s-nobody', false, closeRoom))).toBe('not_in_room');
  });
});

describe('choosing the theme', () => {
  it('refuses a theme « en préparation » and starting without a theme', () => {
    const context = setup();
    openRoom(context);
    context.repos.themes.insert({
      id: 'empty',
      name: 'Vide',
      description: '',
      categories: ['A', 'B', 'C', 'D', 'E'],
      base: false,
      position: 99,
      createdAt: 0,
    });
    expect(errorOf(() => context.rooms.start('s-host'))).toBe('no_theme');
    expect(errorOf(() => context.rooms.selectTheme('s-host', 'empty'))).toBe('theme_unavailable');
    expect(errorOf(() => context.rooms.selectTheme('s-host', 'nope'))).toBe('theme_unavailable');
  });

  it('keeps a mystery theme hidden until the game starts', () => {
    const context = setup();
    openRoom(context);
    context.rooms.selectTheme('s-host', 'mystery');
    expect(context.viewOf('s-host')).toMatchObject({ choice: 'mystery', theme: null });
    context.rooms.start('s-host');
    const game = context.viewOf('s-alice');
    expect(game.phase).toBe('pick');
    expect(game.game?.mystery).toBe(true);
    expect(game.theme?.categories).toHaveLength(5);
  });

  it('draws a mix over the themes, which are its categories', () => {
    const context = setup();
    openRoom(context);
    startGame(context, 'mix');
    const view = context.viewOf('s-host');
    expect(view.theme?.name).toBe('Mix de tous les thèmes');
    expect(view.theme?.categories).toHaveLength(10);
    expect(view.game?.cards).toHaveLength(10);
  });
});

describe('the question timer', () => {
  it('ends the question when the time is up, after a 2.5 s grace', () => {
    const context = setup();
    openRoom(context);
    startGame(context, 'vf', 20);
    pick(context, 0);
    expect(context.viewOf('s-alice').game?.question?.endsAt).toBe(Date.now() + 20_000 - 30);
    vi.advanceTimersByTime(20_000 + 2500 - 60);
    expect(context.viewOf('s-alice').phase).toBe('question');
    vi.advanceTimersByTime(30);
    expect(context.viewOf('s-alice').phase).toBe('reveal');
  });

  it('reveals 1.6 s after everyone answered', () => {
    const context = setup();
    openRoom(context);
    startGame(context);
    pick(context, 0);
    answer(context, 's-alice', '0');
    answer(context, 's-bob', '1');
    answer(context, 's-host', '');
    vi.advanceTimersByTime(1600 - 60);
    expect(context.viewOf('s-alice').phase).toBe('question');
    expect(context.viewOf('s-alice').game?.question?.answered).toHaveLength(3);
    vi.advanceTimersByTime(30);
    expect(context.viewOf('s-alice').phase).toBe('reveal');
  });

  it('waits for the answers or the organizer when there is no limit', () => {
    const context = setup();
    openRoom(context);
    startGame(context, 'vf', 0);
    pick(context, 0);
    vi.advanceTimersByTime(60 * 60 * 1000);
    expect(context.viewOf('s-alice').game?.question?.endsAt).toBeNull();
    expect(context.viewOf('s-alice').phase).toBe('question');
  });
});

describe('what a game leaves behind', () => {
  it('counts as played only the questions picked and revealed', () => {
    const context = setup();
    const { repos, rooms, viewOf } = context;
    openRoom(context);
    startGame(context);
    pick(context, 3);
    expect(errorOf(() => rooms.run('s-host', true, (state) => reviewStep(state, 1)))).toBe(
      'wrong_phase',
    );
    vi.advanceTimersByTime(22_500);
    const revealed = viewOf('s-host').game?.reveal?.text;
    expect(playedIn(repos, 'vf').map((q) => q.question.text)).toEqual([revealed]);

    rooms.run('s-host', true, (state) => reviewStep(state, 1));
    pick(context, 7);
    rooms.run('s-host', true, endGame);
    expect(viewOf('s-host').phase).toBe('adjust');
    expect(playedIn(repos, 'vf')).toHaveLength(1);
    expect(
      createReserve(repos)
        .summaries()
        .find((t) => t.id === 'vf'),
    ).toMatchObject({
      fresh: 49,
      missing: 1,
    });
  });

  it('records the game at the bonus and penalties, with its final scores at the ranking', () => {
    const context = setup();
    const { repos, rooms, viewOf } = context;
    openRoom(context);
    startGame(context);
    pick(context, 0);
    answer(context, 's-alice', '0');
    answer(context, 's-bob', '1');
    answer(context, 's-host', '');
    vi.advanceTimersByTime(1600);
    rooms.run('s-host', true, endGame);
    const [recorded] = repos.games.listAll();
    expect(recorded).toMatchObject({
      themeId: 'vf',
      roomCode: viewOf('s-host').code,
      source: 'live',
    });
    expect(recorded.players.map((p) => p.name)).toEqual(['Hôte', 'Alice', 'Bob']);
    expect(recorded.questionIds).toHaveLength(1);

    const before = recorded.players[2].score;
    rooms.run('s-host', true, (state) => addFinalPoints(state, BOB, 1));
    expect(repos.games.listAll()[0].players[2].score).toBe(before);
    rooms.run('s-host', true, revealNextPlace);
    expect(viewOf('s-host').phase).toBe('podium');
    expect(repos.games.listAll()).toHaveLength(1);
    expect(repos.games.listAll()[0].players[2].score).toBe(before + 1);
  });
});

describe('the reserve after a game', () => {
  it('asks to fill the themes a game played from, once it is over', () => {
    const context = setup();
    const { rooms, viewOf, ended } = context;
    openRoom(context);
    startGame(context, 'mix');
    for (const position of [0, 1, 2]) {
      pick(context, position);
      rooms.run('s-host', true, revealAnswers);
      rooms.run('s-host', true, (state) => reviewStep(state, 1));
    }
    expect(ended).toEqual([]);
    rooms.run('s-host', true, endGame);
    expect(viewOf('s-host').phase).toBe('adjust');
    expect(ended).toHaveLength(1);
    expect(ended[0].length).toBeGreaterThan(0);
    const categories = viewOf('s-host')
      .game?.cards.slice(0, 3)
      .map((card) => card.category);
    expect(ended[0]).toHaveLength(new Set(categories).size);
  });

  it('takes a deleted theme off the lobbies that had chosen it', () => {
    const context = setup();
    const { repos, rooms, viewOf } = context;
    openRoom(context);
    rooms.selectTheme('s-host', 'vf');
    rooms.forgetTheme('pop');
    expect(viewOf('s-alice').theme?.id).toBe('vf');
    const categories = ['Un', 'Deux', 'Trois', 'Quatre', 'Cinq'];
    repos.themes.insert({
      id: 'perso',
      name: 'Perso',
      description: '',
      categories,
      base: false,
      position: 99,
      createdAt: START,
    });
    for (const { question } of repos.questions.listByTheme('vf')) {
      repos.questions.insert('perso', question, { origin: 'generated', addedAt: START });
    }
    rooms.selectTheme('s-host', 'perso');
    rooms.forgetTheme('perso');
    expect(viewOf('s-alice')).toMatchObject({ choice: null, theme: null });
  });
});

describe('connections', () => {
  it('lets a player who lost the connection come back to their place', () => {
    const context = setup();
    const { rooms, viewOf } = context;
    openRoom(context);
    startGame(context);
    rooms.disconnect('s-alice');
    expect(viewOf('s-host').players.map((p) => p.online)).toEqual([true, false, true]);
    const { code } = viewOf('s-host');
    expect(rooms.join('s-alice-2', { code, pid: ALICE, name: 'Alice' })).toEqual({
      role: 'player',
    });
    expect(viewOf('s-host').players.map((p) => p.online)).toEqual([true, true, true]);
    expect(viewOf('s-alice-2').you.playing).toBe(true);
    pick(context, 0);
    answer(context, 's-alice-2', '0');
    expect(viewOf('s-host').game?.question?.answered).toEqual([viewOf('s-alice-2').you.id]);
  });

  it('lets the organizer reload the page in the middle of a game', () => {
    const context = setup();
    const { rooms, viewOf } = context;
    const { code, hostToken } = openRoom(context);
    startGame(context);
    pick(context, 0);
    rooms.disconnect('s-host');
    expect(rooms.join('s-host-2', { code, pid: HOST, name: 'Hôte', hostToken })).toEqual({
      role: 'host',
    });
    expect(viewOf('s-host-2')).toMatchObject({ phase: 'question', you: { role: 'host' } });
    rooms.run('s-host-2', true, revealAnswers);
    expect(viewOf('s-alice').phase).toBe('reveal');
  });

  it('takes a player who leaves the lobby off the list', () => {
    const context = setup();
    openRoom(context);
    context.rooms.leave('s-bob');
    expect(context.viewOf('s-host').players.map((p) => p.name)).toEqual(['Hôte', 'Alice']);
    expect(context.sent.has('s-bob')).toBe(false);
  });

  it('shows « Room fermée » to everyone when the organizer closes it', () => {
    const context = setup();
    const { code } = openRoom(context);
    context.rooms.run('s-host', true, closeRoom);
    expect(context.sent.get('s-alice')).toMatchObject({ phase: 'closed', players: [], game: null });
    expect(errorOf(() => context.rooms.join('s-x', { code, pid: ALICE, name: 'A' }))).toBe(
      'not_found',
    );
    expect(context.repos.rooms.listAll()).toEqual([]);
  });
});

describe('a server restart', () => {
  it('keeps the rooms, their game and the question timer', () => {
    const first = setup();
    const { code, hostToken } = openRoom(first);
    startGame(first, 'vf', 30);
    pick(first, 0);
    answer(first, 's-alice', '1');
    const before = first.viewOf('s-alice');
    first.rooms.stop();

    vi.advanceTimersByTime(10_000);
    const second = setup({ repos: first.repos });
    second.rooms.load();
    second.rooms.join('s-host', { code, pid: HOST, name: 'Hôte', hostToken });
    second.rooms.join('s-alice', { code, pid: ALICE, name: 'Alice' });
    const after = second.viewOf('s-alice');
    expect(after.game).toEqual(before.game);
    expect(second.viewOf('s-host').you.role).toBe('host');
    vi.advanceTimersByTime(30_000 + 2500 - 10_000);
    expect(second.viewOf('s-alice').phase).toBe('reveal');
  });

  it('forgets the rooms inactive for more than 3 hours', () => {
    const first = setup();
    const { code } = openRoom(first);
    first.rooms.stop();
    vi.advanceTimersByTime(ROOM_TTL_MS + 60_000);
    const second = setup({ repos: first.repos });
    second.rooms.load();
    expect(errorOf(() => second.rooms.join('s', { code, pid: ALICE, name: 'A' }))).toBe(
      'not_found',
    );
    expect(first.repos.rooms.listAll()).toEqual([]);
  });
});

describe('inactive rooms', () => {
  it('are closed after 3 hours without activity', () => {
    const context = setup();
    const { code } = openRoom(context);
    vi.advanceTimersByTime(ROOM_TTL_MS - 1000);
    context.rooms.sweep();
    expect(context.viewOf('s-alice').phase).toBe('lobby');
    vi.advanceTimersByTime(2000);
    context.rooms.sweep();
    expect(context.sent.get('s-alice')?.phase).toBe('closed');
    expect(errorOf(() => context.rooms.join('s', { code, pid: BOB, name: 'B' }))).toBe('not_found');
  });
});
