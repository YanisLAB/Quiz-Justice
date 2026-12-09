import type { FastifyInstance } from 'fastify';
import type { Reserve } from '../reserve/service';

export function registerThemeRoutes(app: FastifyInstance, reserve: Reserve): void {
  app.get('/api/themes', async () => ({ themes: reserve.summaries() }));

  app.get<{ Params: { id: string } }>('/api/themes/:id/reserve', async (request, reply) => {
    const detail = reserve.reserve(request.params.id);
    return detail ?? reply.code(404).send({ error: 'not_found' });
  });
}
