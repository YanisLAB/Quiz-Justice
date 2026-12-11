import { randomBytes } from 'node:crypto';
import type { Phase, Role, RoomView } from '../../shared/protocol';
import type { Repositories } from '../db/repositories';
import { sameSecret } from '../http/auth';
import type { Random } from '../random';
import type { Reserve } from '../reserve/service';
import { ensure } from './errors';
import { allAnswered, revealAnswers } from './game';
import { gameRecord } from './history';
import { clearTheme, closeRoom, createRoomState, joinLobby, leaveLobby } from './lobby';
import { randomCode, readState, tokenHash } from './stored';
import { beginGame, chooseTheme } from './theme-choice';
import type { Actor, RoomAction, RoomState } from './types';
import { roomView } from './views';

/** Changes are sent together, and written to the database a little later. */
const BROADCAST_DELAY_MS = 30;
const SAVE_DELAY_MS = 500;
/** After the time is up, late answers still have this long to arrive. */
const GRACE_MS = 2500;
/** Once everyone answered, the reveal comes after this pause. */
const ALL_ANSWERED_DELAY_MS = 1600;
export const ROOM_TTL_MS = 3 * 60 * 60 * 1000;

export interface RoomRegistryOptions {
  repos: Repositories;
  reserve: Reserve;
  hostCode: string;
  emit: (socketId: string, view: RoomView) => void;
  /** A game is over: the themes it played from. */
  onGameEnd?: (themeIds: string[]) => void;
  now?: () => number;
  random?: Random;
}

interface LiveRoom {
  state: RoomState;
  sockets: Set<string>;
  lastActivity: number;
  deadline?: NodeJS.Timeout;
  allAnswered?: NodeJS.Timeout;
  broadcast?: NodeJS.Timeout;
  save?: NodeJS.Timeout;
}

interface Connection {
  code: string;
  pid: string;
  role: Role;
}

/** Every room of the server: who is connected where, timers, saving and sending the views. */
export function createRoomRegistry(options: RoomRegistryOptions) {
  const {
    repos,
    reserve,
    hostCode,
    emit,
    onGameEnd,
    now = Date.now,
    random = Math.random,
  } = options;
  const rooms = new Map<string, LiveRoom>();
  const connections = new Map<string, Connection>();

  function onlineOf(room: LiveRoom): Set<string> {
    const online = new Set<string>();
    for (const socketId of room.sockets) {
      const connection = connections.get(socketId);
      if (connection) online.add(connection.pid);
    }
    return online;
  }

  function sendNow(room: LiveRoom): void {
    clearTimeout(room.broadcast);
    room.broadcast = undefined;
    const online = onlineOf(room);
    const time = now();
    const views = new Map<string, RoomView>();
    for (const socketId of room.sockets) {
      const connection = connections.get(socketId);
      if (!connection) continue;
      const key = `${connection.role}:${connection.pid}`;
      const view = views.get(key) ?? roomView(room.state, connection, online, time);
      views.set(key, view);
      emit(socketId, view);
    }
  }

  function persist(room: LiveRoom): void {
    clearTimeout(room.save);
    room.save = undefined;
    const { code } = room.state;
    repos.rooms.save({ code, state: JSON.stringify(room.state), updatedAt: room.lastActivity });
  }

  function scheduleBroadcast(room: LiveRoom): void {
    room.broadcast ??= setTimeout(() => sendNow(room), BROADCAST_DELAY_MS);
  }

  function touch(room: LiveRoom): void {
    room.lastActivity = now();
    room.save ??= setTimeout(() => persist(room), SAVE_DELAY_MS);
    scheduleBroadcast(room);
  }

  function clearQuestionTimers(room: LiveRoom): void {
    clearTimeout(room.deadline);
    clearTimeout(room.allAnswered);
    room.deadline = room.allAnswered = undefined;
  }

  function revealLater(room: LiveRoom, delay: number): NodeJS.Timeout {
    return setTimeout(() => {
      if (rooms.get(room.state.code) === room && room.state.phase === 'question') {
        apply(room, revealAnswers);
      }
    }, delay);
  }

  /** The server decides when the question ends: time up, or everyone answered. */
  function armQuestion(room: LiveRoom): void {
    const { game } = room.state;
    if (room.state.phase !== 'question' || !game) return;
    if (!room.deadline && game.endsAt !== null) {
      room.deadline = revealLater(room, Math.max(0, game.endsAt + GRACE_MS - now()));
    }
    if (allAnswered(game)) {
      clearTimeout(room.allAnswered);
      room.allAnswered = revealLater(room, ALL_ANSWERED_DELAY_MS);
    }
  }

  function remove(room: LiveRoom): void {
    clearQuestionTimers(room);
    clearTimeout(room.save);
    sendNow(room);
    for (const socketId of room.sockets) connections.delete(socketId);
    rooms.delete(room.state.code);
    repos.rooms.remove(room.state.code);
  }

  function afterChange(room: LiveRoom, previous: Phase): void {
    const { phase, game } = room.state;
    if (previous === 'question' && phase !== 'question') clearQuestionTimers(room);
    // Only a question revealed counts as played: not the cards left, nor one interrupted.
    if (previous === 'question' && phase === 'reveal' && game) {
      reserve.markPlayed([game.cards[game.picks[game.picks.length - 1]].questionId], now());
    }
    if (phase === 'question') armQuestion(room);
    // The game joins the history at the bonus and penalties, its scores final at the ranking.
    if (
      (phase === 'adjust' && previous !== 'adjust') ||
      (phase === 'podium' && previous === 'adjust')
    ) {
      const record = gameRecord(room.state, now());
      if (record) repos.games.save(record);
      if (record && phase === 'adjust') onGameEnd?.(repos.questions.themeIdsOf(record.questionIds));
    }
    if (phase === 'closed') remove(room);
    else touch(room);
  }

  /** Applies a change to a copy: an action refused halfway leaves the room as it was. */
  function apply(room: LiveRoom, action: RoomAction, actor: Actor = { pid: '', isHost: true }) {
    const previous = room.state.phase;
    const draft = structuredClone(room.state);
    action(draft, { actor, online: onlineOf(room), now: now(), random });
    room.state = draft;
    afterChange(room, previous);
  }

  function detach(socketId: string): LiveRoom | undefined {
    const connection = connections.get(socketId);
    if (!connection) return undefined;
    connections.delete(socketId);
    const room = rooms.get(connection.code);
    room?.sockets.delete(socketId);
    return room;
  }

  function attach(socketId: string, room: LiveRoom, pid: string, role: Role): void {
    const previous = detach(socketId);
    if (previous && previous !== room) scheduleBroadcast(previous);
    connections.set(socketId, { code: room.state.code, pid, role });
    room.sockets.add(socketId);
    touch(room);
  }

  function roomOf(socketId: string): { room: LiveRoom; connection: Connection } {
    const connection = connections.get(socketId);
    const room = connection && rooms.get(connection.code);
    ensure(connection && room, 'not_in_room');
    return { room, connection };
  }

  /** An action of a connected player, or of the organizer when `hostOnly`. */
  function run(socketId: string, hostOnly: boolean, action: RoomAction): void {
    const { room, connection } = roomOf(socketId);
    ensure(!hostOnly || connection.role === 'host', 'not_host');
    apply(room, action, { pid: connection.pid, isHost: connection.role === 'host' });
  }

  function freshCode(): string {
    let code = randomCode();
    while (rooms.has(code)) code = randomCode();
    return code;
  }

  return {
    /** Rooms saved before a restart, unless inactive for too long. */
    load(): void {
      for (const stored of repos.rooms.listAll()) {
        const state = readState(stored.state, stored.code);
        if (!state || state.phase === 'closed' || now() - stored.updatedAt > ROOM_TTL_MS) {
          repos.rooms.remove(stored.code);
          continue;
        }
        const room: LiveRoom = { state, sockets: new Set(), lastActivity: stored.updatedAt };
        rooms.set(state.code, room);
        armQuestion(room);
      }
    },

    create(socketId: string, input: { pid: string; name: string; hostCode?: string }) {
      ensure(!hostCode || sameSecret(input.hostCode ?? '', hostCode), 'host_code');
      const code = freshCode();
      const hostToken = randomBytes(24).toString('base64url');
      const state = createRoomState({
        code,
        hostPid: input.pid,
        hostName: input.name,
        hostTokenHash: tokenHash(hostToken),
        now: now(),
      });
      const room: LiveRoom = { state, sockets: new Set(), lastActivity: now() };
      rooms.set(code, room);
      attach(socketId, room, input.pid, 'host');
      return { code, hostToken };
    },

    /** Joining, and coming back after a reload or a lost connection. */
    join(socketId: string, input: { code: string; pid: string; name: string; hostToken?: string }) {
      const room = rooms.get(input.code);
      ensure(room && room.state.phase !== 'closed', 'not_found');
      const { state } = room;
      if (input.hostToken && sameSecret(tokenHash(input.hostToken), state.hostTokenHash)) {
        attach(socketId, room, state.hostPid, 'host');
        return { role: 'host' as const };
      }
      ensure(input.pid !== state.hostPid, 'invalid');
      const draft = structuredClone(state);
      joinLobby(draft, { pid: input.pid, name: input.name }, onlineOf(room));
      room.state = draft;
      attach(socketId, room, input.pid, 'player');
      return { role: 'player' as const };
    },

    /** « Quitter la room »: a player leaves the lobby; later, they stay in the game. */
    leave(socketId: string): void {
      const connection = connections.get(socketId);
      const room = detach(socketId);
      if (!room || !connection) return;
      if (connection.role === 'player') apply(room, (state) => leaveLobby(state, connection.pid));
      else touch(room);
    },

    /** The player shows as offline, nothing else changes. */
    disconnect(socketId: string): void {
      const room = detach(socketId);
      if (room) scheduleBroadcast(room);
    },

    run,

    selectTheme(socketId: string, choice: string): void {
      run(socketId, true, (state) => chooseTheme(state, choice, reserve));
    },

    start(socketId: string): void {
      run(socketId, true, (state, context) => beginGame(state, context, { reserve, repos }));
    },

    roleOf: (socketId: string): Role | null => connections.get(socketId)?.role ?? null,

    /** A deleted theme is no longer chosen in the lobbies that had it. */
    forgetTheme(themeId: string): void {
      for (const room of rooms.values()) {
        const { phase, selection } = room.state;
        if (phase === 'lobby' && selection?.kind === 'theme' && selection.themeId === themeId) {
          apply(room, clearTheme);
        }
      }
    },

    isHost(code: string, token: string): boolean {
      const room = rooms.get(code.trim().toUpperCase());
      return Boolean(room && token && sameSecret(tokenHash(token), room.state.hostTokenHash));
    },

    /** Closes the rooms inactive for more than 3 hours. */
    sweep(): void {
      for (const room of [...rooms.values()]) {
        if (now() - room.lastActivity > ROOM_TTL_MS) apply(room, closeRoom);
      }
    },

    /** Writes what is pending and stops the timers, before the server stops. */
    stop(): void {
      for (const room of rooms.values()) {
        if (room.save) persist(room);
        clearQuestionTimers(room);
        clearTimeout(room.broadcast);
      }
    },
  };
}

export type RoomRegistry = ReturnType<typeof createRoomRegistry>;
