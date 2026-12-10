import Fastify, { type FastifyInstance } from 'fastify';
import type { Config } from './config';
import type { Repositories } from './db/repositories';
import type { HostAuth } from './http/auth';
import { registerClient } from './http/client';
import { registerConfigRoute } from './http/config';
import { registerThemeRoutes } from './http/themes';
import { registerTransferRoutes } from './http/transfer';
import { createReserve } from './reserve/service';
import { attachRooms } from './rooms/socket';

export const BODY_LIMIT = 1024 * 1024;

export interface AppDeps {
  repos: Repositories;
  now?: () => number;
  /** Who organizes a room; the rooms themselves unless a test says otherwise. */
  hostAuth?: HostAuth;
}

export async function buildApp(config: Config, deps: AppDeps): Promise<FastifyInstance> {
  const app = Fastify({ logger: false, bodyLimit: BODY_LIMIT });
  app.setErrorHandler((error: { code?: string; statusCode?: number }, _, reply) => {
    if (error.code === 'FST_ERR_CTP_BODY_TOO_LARGE') {
      return reply.code(413).send({ error: 'too_large' });
    }
    if (error.statusCode && error.statusCode < 500) {
      return reply.code(error.statusCode).send({ error: 'bad_request' });
    }
    console.error(error);
    return reply.code(500).send({ error: 'server_error' });
  });
  registerConfigRoute(app, config);
  const { repos, now } = deps;
  const reserve = createReserve(repos);
  const rooms = attachRooms(app, { repos, reserve, hostCode: config.hostCode, now });
  registerThemeRoutes(app, reserve);
  registerTransferRoutes(app, {
    repos,
    hostAuth: deps.hostAuth ?? rooms,
    hostCode: config.hostCode,
    now,
  });
  await registerClient(app, config.clientDir);
  return app;
}
