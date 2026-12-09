import Fastify, { type FastifyInstance } from 'fastify';
import type { Config } from './config';
import type { Repositories } from './db/repositories';
import type { HostAuth } from './http/auth';
import { registerClient } from './http/client';
import { registerConfigRoute } from './http/config';
import { registerThemeRoutes } from './http/themes';
import { registerTransferRoutes } from './http/transfer';
import { createReserve } from './reserve/service';

export const BODY_LIMIT = 1024 * 1024;

export interface AppDeps {
  repos: Repositories;
  hostAuth: HostAuth;
  now?: () => number;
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
  registerThemeRoutes(app, createReserve(deps.repos));
  registerTransferRoutes(app, { ...deps, hostCode: config.hostCode });
  await registerClient(app, config.clientDir);
  return app;
}
