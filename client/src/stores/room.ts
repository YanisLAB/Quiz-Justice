import { defineStore } from 'pinia';
import { computed, ref, shallowRef } from 'vue';
import type { RoomView } from '../../../shared/protocol';
import type { HostCredentials } from '../api';
import { ERRORS, NO_SERVER } from '../labels';
import { request, socket, type EventName, type Outcome, type PayloadOf } from '../socket';
import { useSession } from './session';

const NOTICE_MS = 4000;
/** Errors that only mean the room has already moved on: nothing to tell. */
const SILENT = new Set(['stale', 'wrong_phase']);

export const errorText = (error: string): string =>
  error === 'offline' ? NO_SERVER : (ERRORS[error as keyof typeof ERRORS] ?? ERRORS.server_error);

export const useRoom = defineStore('room', () => {
  const session = useSession();
  const code = ref<string | null>(null);
  const view = shallowRef<RoomView | null>(null);
  const connected = ref(socket.connected);
  /** Server clock minus this device's clock. */
  const offset = ref(0);
  /** A short message about a refused action. */
  const notice = ref('');
  /** A message for the home page, after leaving a room that is gone. */
  const homeMessage = ref('');
  let creating = false;
  let rejoin = false;
  let noticeTimer: ReturnType<typeof setTimeout> | undefined;

  const isHost = computed(() => view.value?.you.role === 'host');
  const host = computed<HostCredentials | null>(() => {
    const token = code.value ? session.tokenFor(code.value) : undefined;
    return code.value && token ? { code: code.value, token, hostCode: session.hostCode } : null;
  });
  const serverNow = () => Date.now() + offset.value;

  socket.on('room:state', (next) => {
    if (code.value ? next.code !== code.value : !creating) return;
    offset.value = next.serverNow - Date.now();
    view.value = next;
  });
  // A new connection is a new socket for the server: the room must be joined again.
  socket.on('connect', () => {
    connected.value = true;
    if (rejoin && code.value) void join(code.value);
    rejoin = false;
  });
  socket.on('disconnect', () => {
    connected.value = false;
    rejoin = code.value !== null;
  });

  function showNotice(text: string) {
    notice.value = text;
    clearTimeout(noticeTimer);
    noticeTimer = setTimeout(() => (notice.value = ''), NOTICE_MS);
  }

  function reset() {
    code.value = null;
    view.value = null;
  }

  /** Joins, or comes back after a reload or a lost connection. */
  async function join(roomCode: string) {
    code.value = roomCode;
    const result = await request('room:join', {
      code: roomCode,
      pid: session.pid,
      name: session.name,
      hostToken: session.tokenFor(roomCode),
    });
    if (!result.ok && result.error !== 'offline') {
      if (result.error === 'not_found') session.forgetRoom(roomCode);
      homeMessage.value = errorText(result.error);
      reset();
    }
    return result;
  }

  async function create() {
    creating = true;
    const result = await request('room:create', {
      pid: session.pid,
      name: session.name,
      hostCode: session.hostCode || undefined,
    });
    creating = false;
    if (result.ok) {
      session.saveHostToken(result.code, result.hostToken);
      code.value = result.code;
    }
    return result;
  }

  async function leave() {
    if (code.value && view.value?.phase !== 'closed') await request('room:leave', {});
    if (code.value && view.value?.phase === 'closed') session.forgetRoom(code.value);
    reset();
  }

  /** An action whose refusal the screen shows itself. */
  const send = request;

  /** A game action: a refusal is shown briefly, unless the room has simply moved on. */
  async function act<E extends EventName>(event: E, payload: PayloadOf<E>): Promise<Outcome<E>> {
    const result = await request(event, payload);
    if (!result.ok && !SILENT.has(result.error)) showNotice(errorText(result.error));
    return result;
  }

  return {
    code,
    view,
    connected,
    notice,
    homeMessage,
    isHost,
    host,
    serverNow,
    join,
    create,
    leave,
    send,
    act,
  };
});
