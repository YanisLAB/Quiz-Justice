import type { FastifyInstance } from 'fastify';
import { Server } from 'socket.io';
import type { GenerationTask } from '../../shared/generation';
import type { ClientToServerEvents, ServerToClientEvents } from '../../shared/protocol';
import type { Repositories } from '../db/repositories';
import type { Reserve } from '../reserve/service';
import { createWindowCounter } from '../window-counter';
import { ensure, RoomError } from './errors';
import {
  addFinalPoints,
  addPoints,
  backToReview,
  changeVerdict,
  endGame,
  pickCard,
  revealAnswers,
  reviewStep,
  revealNextPlace,
  submitAnswer,
} from './game';
import { closeRoom, DEFAULT_HOST_NAME, playAgain, updateSettings } from './lobby';
import {
  asFields,
  readAnswer,
  readChoice,
  readCode,
  readName,
  readPid,
  readPlayer,
  readPosition,
  readRoundRef,
  readSecret,
  readSettings,
  readStep,
  type Fields,
} from './payloads';
import { memberByPublicId } from './public-id';
import { createRoomRegistry, type RoomRegistry } from './registry';
import type { RoomState } from './types';

const SWEEP_EVERY_MS = 10 * 60 * 1000;
const CREATIONS_PER_MINUTE = 10;
const DEFAULT_PLAYER_NAME = 'Joueur';

/** Everything a client sends is checked here: the declared types only describe the client. */
type Incoming = { [E in keyof ClientToServerEvents]: (payload: unknown, ack: unknown) => void };
type Handler = (fields: Fields, socketId: string, address: string) => unknown;

function respond(handle: () => unknown) {
  try {
    const result = handle();
    return { ok: true, ...(typeof result === 'object' ? result : {}) };
  } catch (error) {
    if (error instanceof RoomError) return { ok: false, error: error.code };
    console.error('Action de room impossible :', error);
    return { ok: false, error: 'server_error' };
  }
}

function pidOf(state: RoomState, publicId: string): string {
  const member = memberByPublicId(state, publicId);
  ensure(member, 'invalid');
  return member.pid;
}

function handlers(rooms: RoomRegistry, canCreate: (address: string) => boolean) {
  const host = (socketId: string, action: (state: RoomState) => void) =>
    rooms.run(socketId, true, action);

  const table: Record<keyof ClientToServerEvents, Handler> = {
    'room:create': (fields, socketId, address) => {
      ensure(canCreate(address), 'rate_limited');
      const name = readName(fields.name, DEFAULT_HOST_NAME);
      const hostCode = readSecret(fields.hostCode);
      return rooms.create(socketId, { pid: readPid(fields.pid), name, hostCode });
    },
    'room:join': (fields, socketId) =>
      rooms.join(socketId, {
        code: readCode(fields.code),
        pid: readPid(fields.pid),
        name: readName(fields.name, DEFAULT_PLAYER_NAME),
        hostToken: readSecret(fields.hostToken),
      }),
    'room:leave': (_, socketId) => rooms.leave(socketId),
    'room:close': (_, socketId) => host(socketId, closeRoom),
    'room:again': (_, socketId) =>
      rooms.run(socketId, true, (state, { online }) => playAgain(state, online)),
    'lobby:settings': (fields, socketId) => {
      const changes = readSettings(fields);
      host(socketId, (state) => updateSettings(state, changes));
    },
    'lobby:theme': (fields, socketId) => rooms.selectTheme(socketId, readChoice(fields.choice)),
    'game:start': (_, socketId) => rooms.start(socketId),
    'game:pick': (fields, socketId) => {
      const ref = { ...readRoundRef(fields), position: readPosition(fields.position) };
      rooms.run(socketId, false, (state, { actor, now, random }) =>
        pickCard(state, actor, ref, now, random),
      );
    },
    'game:answer': (fields, socketId) => {
      const ref = { ...readRoundRef(fields), answer: readAnswer(fields.answer) };
      rooms.run(socketId, false, (state, { actor }) => submitAnswer(state, actor.pid, ref));
    },
    'game:reveal': (_, socketId) => host(socketId, revealAnswers),
    'game:end': (_, socketId) => host(socketId, endGame),
    'review:verdict': (fields, socketId) => {
      const player = readPlayer(fields.player);
      host(socketId, (state) => changeVerdict(state, pidOf(state, player)));
    },
    'review:points': (fields, socketId) => {
      const player = readPlayer(fields.player);
      const step = readStep(fields.step);
      host(socketId, (state) => addPoints(state, pidOf(state, player), step));
    },
    'review:nav': (fields, socketId) => {
      const step = readStep(fields.step);
      host(socketId, (state) => reviewStep(state, step));
    },
    'final:points': (fields, socketId) => {
      const player = readPlayer(fields.player);
      const step = readStep(fields.step);
      host(socketId, (state) => addFinalPoints(state, pidOf(state, player), step));
    },
    'final:back': (_, socketId) => host(socketId, backToReview),
    'podium:next': (_, socketId) => host(socketId, revealNextPlace),
  };
  return table;
}

export interface RoomServerOptions {
  repos: Repositories;
  reserve: Reserve;
  hostCode: string;
  onGameEnd?: (themeIds: string[]) => void;
  now?: () => number;
}

/** What only organizers hear about: changes of the themes and the generation in progress. */
export interface HostChannel {
  themes(): void;
  tasks(tasks: GenerationTask[]): void;
}

const HOSTS = 'hosts';

/** Socket.IO on the same server and port, at its default path. */
export function attachRooms(
  app: FastifyInstance,
  options: RoomServerOptions,
): { rooms: RoomRegistry; hosts: HostChannel } {
  const io = new Server<Incoming, ServerToClientEvents>(app.server, { serveClient: false });
  const rooms = createRoomRegistry({
    ...options,
    emit: (socketId, view) => io.to(socketId).emit('room:state', view),
  });
  const hosts: HostChannel = {
    themes: () => io.to(HOSTS).emit('themes:changed'),
    tasks: (tasks) => io.to(HOSTS).emit('generation:progress', tasks),
  };
  rooms.load();
  const canCreate = createWindowCounter({
    limit: CREATIONS_PER_MINUTE,
    windowMs: 60_000,
    now: options.now,
  });
  const table = handlers(rooms, canCreate);

  io.on('connection', (socket) => {
    for (const [event, handle] of Object.entries(table)) {
      socket.on(event as keyof Incoming, (payload: unknown, ack: unknown) => {
        if (typeof ack !== 'function') return;
        ack(respond(() => handle(asFields(payload), socket.id, socket.handshake.address)));
        if (rooms.roleOf(socket.id) === 'host') void socket.join(HOSTS);
        else void socket.leave(HOSTS);
      });
    }
    socket.on('disconnect', () => rooms.disconnect(socket.id));
  });

  const sweeper = setInterval(() => rooms.sweep(), SWEEP_EVERY_MS);
  sweeper.unref();
  app.addHook('preClose', async () => {
    clearInterval(sweeper);
    rooms.stop();
    io.disconnectSockets(true);
    io.engine.close();
  });
  return { rooms, hosts };
}
