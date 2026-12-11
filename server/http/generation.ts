import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import type { Generation, GenerationRequest } from '../generation/service';
import { requireHost, requireHostCode, type HostAuth } from './auth';
import { rateLimit } from './rate-limit';
import { sendThemeError } from './themes';

export interface GenerationRouteDeps {
  /** Null without a Gemini key or without `HOST_CODE`. */
  generation: () => Generation | null;
  hostAuth: HostAuth;
  hostCode: string;
  now?: () => number;
}

type Body = Record<string, unknown> | null;
type TaskRequest = { Params: { id: string } };

function readRequest(body: Body): GenerationRequest {
  const field = (key: string) => (typeof body?.[key] === 'string' ? body[key] : '');
  if (typeof body?.themeId === 'string') return { themeId: body.themeId };
  return { name: field('name'), description: field('description') };
}

export function registerGenerationRoutes(app: FastifyInstance, deps: GenerationRouteDeps): void {
  const { hostAuth, hostCode, now } = deps;
  const host = requireHost(hostAuth);
  // A generation uses the free quota: it also needs `HOST_CODE`, and a Gemini key.
  const geminiReady = async (_: FastifyRequest, reply: FastifyReply) => {
    if (!deps.generation()) return reply.code(403).send({ error: 'gemini_unset' });
  };
  const organizer = [host, requireHostCode(hostCode), geminiReady];
  const limited = [rateLimit({ limit: 10, windowMs: 60_000, now }), ...organizer];

  app.get('/api/generation', { onRequest: host }, async () => ({
    tasks: deps.generation()?.list() ?? [],
  }));

  app.post<{ Body: Body }>('/api/generation', { onRequest: limited }, async (request, reply) => {
    try {
      return { task: deps.generation()?.start(readRequest(request.body)) };
    } catch (error) {
      return sendThemeError(reply, error);
    }
  });

  app.post<TaskRequest>(
    '/api/generation/:id/cancel',
    { onRequest: organizer },
    async (request, reply) => {
      const task = deps.generation()?.cancel(request.params.id);
      return task ? { task } : reply.code(404).send({ error: 'not_found' });
    },
  );

  app.post<TaskRequest>(
    '/api/generation/:id/retry',
    { onRequest: limited },
    async (request, reply) => {
      const task = deps.generation()?.retry(request.params.id);
      return task ? { task } : reply.code(404).send({ error: 'not_found' });
    },
  );
}
