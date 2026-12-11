import type { AddressInfo } from 'node:net';
import type { FastifyInstance } from 'fastify';
import { io, type Socket } from 'socket.io-client';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { ClientToServerEvents, RoomView, ServerToClientEvents } from '../../shared/protocol';
import { buildApp } from '../app';
import { until } from '../generation/test-support';
import { loadConfig } from '../config';
import { testRepos } from '../test-support';
import { ALICE, BOB, HOST } from './test-support';

type Client = Socket<ServerToClientEvents, ClientToServerEvents>;

let app: FastifyInstance;
let url: string;
const clients: Client[] = [];

beforeEach(async () => {
  app = await buildApp(loadConfig({ HOST_CODE: 'secret' }, '/nonexistent'), {
    repos: testRepos(),
  });
  await app.listen({ host: '127.0.0.1', port: 0 });
  url = `http://127.0.0.1:${(app.server.address() as AddressInfo).port}`;
});

afterEach(async () => {
  for (const client of clients.splice(0)) client.disconnect();
  await app.close();
});

/** A client, with every state it receives. */
function connect(): { socket: Client; states: RoomView[] } {
  const socket: Client = io(url, { transports: ['websocket'], forceNew: true });
  clients.push(socket);
  const states: RoomView[] = [];
  socket.on('room:state', (view) => states.push(view));
  return { socket, states };
}

function stateWhere(states: RoomView[], test: (view: RoomView) => boolean): Promise<RoomView> {
  return new Promise((resolve, reject) => {
    const started = Date.now();
    const check = () => {
      const found = states.findLast(test);
      if (found) resolve(found);
      else if (Date.now() - started > 3000) reject(new Error('état jamais reçu'));
      else setTimeout(check, 10);
    };
    check();
  });
}

async function openRoom() {
  const host = connect();
  const alice = connect();
  const bob = connect();
  const created = await host.socket.emitWithAck('room:create', {
    pid: HOST,
    name: 'Hôte',
    hostCode: 'secret',
  });
  if (!created.ok) throw new Error(created.error);
  const { code, hostToken } = created;
  await alice.socket.emitWithAck('room:join', { code, pid: ALICE, name: 'Alice' });
  await bob.socket.emitWithAck('room:join', { code, pid: BOB, name: 'Bob' });
  return { host, alice, bob, code, hostToken };
}

const ANSWER_KEYS =
  /"(answerIndex|accepted|rejected|fullRange|halfRange|explanation|correct|tolerance|rows|totals)"/;

describe('rooms over Socket.IO', () => {
  it('never sends the organizer the answer before the reveal', async () => {
    const { host, alice, bob } = await openRoom();
    await host.socket.emitWithAck('lobby:settings', { timeLimit: 0, questionCount: 10 });
    expect(await host.socket.emitWithAck('lobby:theme', { choice: 'vf' })).toEqual({ ok: true });
    await host.socket.emitWithAck('game:start', {});
    const picking = await stateWhere(host.states, (view) => view.phase === 'pick');
    const ref = { gameId: picking.game?.id ?? '', round: 0 };
    expect(await host.socket.emitWithAck('game:pick', { ...ref, position: 4 })).toEqual({
      ok: true,
    });
    await alice.socket.emitWithAck('game:answer', { ...ref, answer: '0' });
    await bob.socket.emitWithAck('game:answer', { ...ref, answer: '1' });
    await stateWhere(host.states, (view) => view.game?.question?.answered.length === 2);

    await host.socket.emitWithAck('game:reveal', {});
    const reveal = await stateWhere(host.states, (view) => view.phase === 'reveal');
    const { explanation, correct } = reveal.game?.reveal ?? { explanation: '', correct: '' };
    expect(correct).toMatch(/^(Vrai|Faux)$/);

    const asked = host.states.filter((view) => view.phase === 'question');
    expect(asked.length).toBeGreaterThan(0);
    for (const view of asked) {
      const json = JSON.stringify(view);
      expect(json).not.toMatch(ANSWER_KEYS);
      if (explanation) expect(json).not.toContain(explanation);
      expect(view.game?.question?.options).toEqual(['Vrai', 'Faux']);
    }
  });

  it('tells why an action is refused', async () => {
    const { alice, host, code } = await openRoom();
    expect(await alice.socket.emitWithAck('game:start', {})).toEqual({
      ok: false,
      error: 'not_host',
    });
    expect(
      await alice.socket.emitWithAck('room:join', { code: '??', pid: ALICE, name: 'A' }),
    ).toEqual({
      ok: false,
      error: 'invalid',
    });
    expect(
      await host.socket.emitWithAck('lobby:settings', { questionCount: '20' } as never),
    ).toEqual({
      ok: false,
      error: 'invalid',
    });
    expect(await host.socket.emitWithAck('game:start', {})).toEqual({
      ok: false,
      error: 'no_theme',
    });
    const stranger = connect();
    expect(
      await stranger.socket.emitWithAck('room:join', { code, pid: HOST, name: 'Faux hôte' }),
    ).toEqual({ ok: false, error: 'invalid' });
  });

  it('gives the organizer, and only them, the token for export and import', async () => {
    const { alice, code, hostToken } = await openRoom();
    await stateWhere(alice.states, (view) => view.players.length === 3);
    expect(JSON.stringify(alice.states)).not.toContain(hostToken);
    const headers = { 'x-room-code': code, 'x-host-token': hostToken, 'x-host-code': 'secret' };
    expect((await app.inject({ url: '/api/export', headers })).statusCode).toBe(200);
    const withoutCode = { 'x-room-code': code, 'x-host-token': hostToken };
    expect((await app.inject({ url: '/api/export', headers: withoutCode })).statusCode).toBe(403);
  });

  it('limits room creations to 10 a minute per address', async () => {
    const { socket } = connect();
    const create = () =>
      socket.emitWithAck('room:create', { pid: HOST, name: 'Hôte', hostCode: 'secret' });
    for (let i = 0; i < 10; i++) expect((await create()).ok).toBe(true);
    expect(await create()).toEqual({ ok: false, error: 'rate_limited' });
  });

  it('stops cleanly with players connected', async () => {
    const { alice } = await openRoom();
    await stateWhere(alice.states, (view) => view.players.length === 3);
    await app.close();
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(alice.socket.connected).toBe(false);
    app = await buildApp(loadConfig({}, '/nonexistent'), { repos: testRepos() });
  });
});

describe('what only organizers hear', () => {
  const newTheme = JSON.stringify({
    cats: ['Un', 'Deux', 'Trois', 'Quatre', 'Cinq'],
    questions: Array.from({ length: 50 }, (_, i) => ({
      t: 'q',
      c: i % 5,
      q: `Question ${i} ?`,
      o: ['A', 'B'],
      a: 0,
    })),
  });

  it('tells the organizer that the themes changed, even after a reload, and never the players', async () => {
    const { host, alice, code, hostToken } = await openRoom();
    host.socket.disconnect();
    const reloaded = connect();
    const joined = await reloaded.socket.emitWithAck('room:join', {
      code,
      pid: HOST,
      name: 'Hôte',
      hostToken,
    });
    expect(joined).toEqual({ ok: true, role: 'host' });
    const heard = { host: 0, alice: 0 };
    reloaded.socket.on('themes:changed', () => heard.host++);
    alice.socket.on('themes:changed', () => heard.alice++);

    const res = await app.inject({
      method: 'POST',
      url: '/api/themes',
      headers: { 'x-room-code': code, 'x-host-token': hostToken, 'x-host-code': 'secret' },
      payload: { name: 'Nouveau', description: '', text: newTheme },
    });
    expect(res.statusCode).toBe(200);
    await until(() => heard.host === 1);
    // An organizer's ping round trip: anything sent to Alice would have arrived by now.
    await alice.socket.emitWithAck('room:join', { code, pid: ALICE, name: 'Alice' });
    expect(heard).toEqual({ host: 1, alice: 0 });
  });
});
