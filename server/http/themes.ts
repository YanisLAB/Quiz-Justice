import type { FastifyInstance, FastifyReply } from 'fastify';
import type { ThemeSummary } from '../../shared/types';
import type { Generation } from '../generation/service';
import type { Reserve } from '../reserve/service';
import type { HostChannel } from '../rooms/socket';
import { ThemeError, type Catalog } from '../themes/catalog';
import { requireHost, requireHostCodeIfSet, type HostAuth } from './auth';
import { rateLimit } from './rate-limit';

export interface ThemeRouteDeps {
  reserve: Reserve;
  catalog: Catalog;
  generation: () => Generation | null;
  hostAuth: HostAuth;
  hostCode: string;
  /** Lobbies that had a deleted theme forget it. */
  forgetTheme: (themeId: string) => void;
  hosts: HostChannel;
  now?: () => number;
}

type Body = Record<string, unknown>;
type IdRequest = { Params: { id: string }; Body: Body | null };

const STATUS: Partial<Record<string, number>> = { not_found: 404, base_theme: 403, duplicate: 409 };

const text = (body: Body | null, key: string): string => {
  const value = body?.[key];
  return typeof value === 'string' ? value : '';
};

/** A refused theme action, with its details (« 32 valid questions out of 50 »). */
export function sendThemeError(reply: FastifyReply, error: unknown) {
  if (!(error instanceof ThemeError)) throw error;
  return reply.code(STATUS[error.code] ?? 400).send({ error: error.code, ...error.details });
}

export function registerThemeRoutes(app: FastifyInstance, deps: ThemeRouteDeps): void {
  const { reserve, catalog, hostAuth, hostCode, hosts, now } = deps;
  const host = requireHost(hostAuth);
  const editor = [host, requireHostCodeIfSet(hostCode)];
  const limited = [rateLimit({ limit: 10, windowMs: 60_000, now }), ...editor];

  const summary = (id: string): ThemeSummary | undefined =>
    reserve.summaries(deps.generation()?.pending()).find((theme) => theme.id === id);

  app.get('/api/themes', async () => ({
    themes: reserve.summaries(deps.generation()?.pending()),
  }));

  app.get<IdRequest>('/api/themes/:id/reserve', async (request, reply) => {
    const detail = reserve.reserve(request.params.id);
    return detail ?? reply.code(404).send({ error: 'not_found' });
  });

  // Lists the theme's questions to avoid: for organizers only.
  app.get<IdRequest>('/api/themes/:id/prompt', { onRequest: host }, async (request, reply) => {
    try {
      return { prompt: catalog.completionPrompt(request.params.id) };
    } catch (error) {
      return sendThemeError(reply, error);
    }
  });

  app.post<IdRequest>(
    '/api/themes/:id/questions',
    { onRequest: limited },
    async (request, reply) => {
      try {
        const added = catalog.addPasted(request.params.id, text(request.body, 'text'));
        hosts.themes();
        return { added };
      } catch (error) {
        return sendThemeError(reply, error);
      }
    },
  );

  app.post<{ Body: Body | null }>('/api/themes', { onRequest: limited }, async (request, reply) => {
    try {
      const input = {
        name: text(request.body, 'name'),
        description: text(request.body, 'description'),
      };
      const created = catalog.createPasted(input, text(request.body, 'text'));
      hosts.themes();
      return { theme: summary(created.id) };
    } catch (error) {
      return sendThemeError(reply, error);
    }
  });

  app.delete<IdRequest>('/api/themes/:id', { onRequest: editor }, async (request, reply) => {
    try {
      catalog.remove(request.params.id);
      deps.forgetTheme(request.params.id);
      hosts.themes();
      return { deleted: request.params.id };
    } catch (error) {
      return sendThemeError(reply, error);
    }
  });
}
