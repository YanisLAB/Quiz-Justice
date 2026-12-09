import type { FastifyReply, FastifyRequest } from 'fastify';

export interface RateLimitOptions {
  /** Requests allowed per window and per address. */
  limit: number;
  windowMs: number;
  now?: () => number;
}

/** A fixed window per IP address, enough to stop a script hammering a costly route. */
export function rateLimit({ limit, windowMs, now = Date.now }: RateLimitOptions) {
  const windows = new Map<string, { start: number; count: number }>();
  return async (request: FastifyRequest, reply: FastifyReply) => {
    const time = now();
    for (const [ip, window] of windows) if (time - window.start >= windowMs) windows.delete(ip);
    const window = windows.get(request.ip) ?? { start: time, count: 0 };
    window.count++;
    windows.set(request.ip, window);
    if (window.count > limit) return reply.code(429).send({ error: 'rate_limited' });
  };
}
