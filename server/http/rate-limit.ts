import type { FastifyReply, FastifyRequest } from 'fastify';
import { createWindowCounter, type WindowCounterOptions } from '../window-counter';

/** Per IP address, on a costly route. */
export function rateLimit(options: WindowCounterOptions) {
  const hit = createWindowCounter(options);
  return async (request: FastifyRequest, reply: FastifyReply) => {
    if (!hit(request.ip)) return reply.code(429).send({ error: 'rate_limited' });
  };
}
