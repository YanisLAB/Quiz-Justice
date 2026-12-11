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

/** Organizer-only route: the room code and host token must match. */
export function requireHost(hostAuth: HostAuth) {
  return async (request: FastifyRequest, reply: FastifyReply) => {
    if (!hostAuth.isHost(header(request, 'x-room-code'), header(request, 'x-host-token'))) {
      return reply.code(401).send({ error: 'not_host' });
    }
  };
}

/**
 * Export, import and generation also need `HOST_CODE`, and are disabled when it is not set:
 * the export holds every answer, and generation uses the quota.
 */
export function requireHostCode(hostCode: string) {
  return async (request: FastifyRequest, reply: FastifyReply) => {
    if (!hostCode) return reply.code(403).send({ error: 'host_code_unset' });
    if (!sameSecret(header(request, 'x-host-code'), hostCode)) {
      return reply.code(403).send({ error: 'host_code' });
    }
  };
}

/** Creating or deleting a theme asks for `HOST_CODE` when it is set, like creating a room. */
export function requireHostCodeIfSet(hostCode: string) {
  return async (request: FastifyRequest, reply: FastifyReply) => {
    if (hostCode && !sameSecret(header(request, 'x-host-code'), hostCode)) {
      return reply.code(403).send({ error: 'host_code' });
    }
  };
}
