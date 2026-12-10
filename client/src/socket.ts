import { io, type Socket } from 'socket.io-client';
import type { ClientToServerEvents, ErrorCode, ServerToClientEvents } from '../../shared/protocol';

type Events = ClientToServerEvents;
export type EventName = keyof Events;
export type PayloadOf<E extends EventName> = Parameters<Events[E]>[0];
type AckOf<E extends EventName> = Parameters<Parameters<Events[E]>[1]>[0];
/** The server's answer, or « offline » when it did not answer in time. */
export type Outcome<E extends EventName> = AckOf<E> | { ok: false; error: ErrorCode | 'offline' };

const ACK_TIMEOUT_MS = 10_000;

/** One connection for the whole app, to the page's own server, on the default path. */
export const socket: Socket<ServerToClientEvents, ClientToServerEvents> = io({
  autoConnect: false,
});

const RESTART_DELAY_MS = 1000;
// A server that shuts down closes the sockets itself: Socket.IO then never reconnects on its own.
socket.on('disconnect', (reason) => {
  if (reason === 'io server disconnect') setTimeout(() => socket.connect(), RESTART_DELAY_MS);
});

export async function request<E extends EventName>(
  event: E,
  payload: PayloadOf<E>,
): Promise<Outcome<E>> {
  if (!socket.connected) socket.connect();
  // The typed overloads do not resolve for a generic event name.
  const timed = socket.timeout(ACK_TIMEOUT_MS) as unknown as {
    emitWithAck(event: E, payload: PayloadOf<E>): Promise<AckOf<E>>;
  };
  try {
    return await timed.emitWithAck(event, payload);
  } catch {
    return { ok: false, error: 'offline' };
  }
}
