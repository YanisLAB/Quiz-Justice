import { createHash, timingSafeEqual } from 'node:crypto';
import type { FastifyReply, FastifyRequest } from 'fastify';

/** Tells whether a host token belongs to the organizer of a room. */
export interface HostAuth {
  isHost(roomCode: string, hostToken: string): boolean;
}

const header = (request: FastifyRequest, name: string): string => {
  const value = request.headers[name];
  return typeof value === 'string' ? value : '';
};

const digest = (value: string) => createHash('sha256').update(value).digest();

/** Constant-time comparison, whatever the lengths. */
export const sameSecret = (a: string, b: string): boolean => timingSafeEqual(digest(a), digest(b));

/**
 * Organizer-only route: the room code and host token must match, and, when `HOST_CODE` is set
 * and the action needs it, the host code too.
 */
export function requireHost(hostAuth: HostAuth, hostCode: string, needsHostCode: boolean) {
  return async (request: FastifyRequest, reply: FastifyReply) => {
    if (!hostAuth.isHost(header(request, 'x-room-code'), header(request, 'x-host-token'))) {
      return reply.code(401).send({ error: 'not_host' });
    }
    if (needsHostCode && hostCode && !sameSecret(header(request, 'x-host-code'), hostCode)) {
      return reply.code(403).send({ error: 'host_code' });
    }
  };
}
