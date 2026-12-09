import Fastify, { type FastifyInstance } from 'fastify';
import type { Config } from './config';
import { registerClient } from './http/client';
import { registerConfigRoute } from './http/config';

export const BODY_LIMIT = 1024 * 1024;

export async function buildApp(config: Config): Promise<FastifyInstance> {
  const app = Fastify({ logger: false, bodyLimit: BODY_LIMIT });
  registerConfigRoute(app, config);
  await registerClient(app, config.clientDir);
  return app;
}
