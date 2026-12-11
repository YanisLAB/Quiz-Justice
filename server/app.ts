import Fastify, { type FastifyInstance } from 'fastify';
import type { Config } from './config';
import type { Repositories } from './db/repositories';
import { createRateLimiter, realClock, type Clock } from './generation/clock';
import { createGeminiClient } from './generation/gemini';
import { createQuotaBook } from './generation/quota';
import { createRunner } from './generation/runner';
import { createGeneration, type Generation } from './generation/service';
import type { HostAuth } from './http/auth';
import { registerClient } from './http/client';
import { registerConfigRoute } from './http/config';
import { registerGenerationRoutes } from './http/generation';
import { registerThemeRoutes } from './http/themes';
import { registerTransferRoutes } from './http/transfer';
import { createReserve } from './reserve/service';
import { attachRooms, type HostChannel } from './rooms/socket';
import { createCatalog, type Catalog } from './themes/catalog';

export const BODY_LIMIT = 1024 * 1024;

export interface AppDeps {
  repos: Repositories;
  now?: () => number;
  /** Who organizes a room; the rooms themselves unless a test says otherwise. */
  hostAuth?: HostAuth;
  /** Waiting between Gemini requests: a test does not really wait. */
  clock?: Clock;
}

/** Gemini generation, only with a key and `HOST_CODE`: it uses the free quota. */
function startGeneration(
  config: Config,
  deps: AppDeps,
  catalog: Catalog,
  hosts: HostChannel,
): Generation | null {
  if (!config.gemini.apiKey || !config.hostCode) return null;
  const clock = deps.clock ?? realClock;
  const ask = createRunner({
    generate: createGeminiClient(config.gemini),
    acquire: createRateLimiter(config.gemini.requestsPerMinute, clock),
    quota: createQuotaBook(deps.repos.appState, clock),
    models: config.gemini.models,
    clock,
  });
  const generation = createGeneration({ repos: deps.repos, catalog, ask, notify: hosts, clock });
  generation.resume();
  return generation;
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
  const { hostCode } = config;
  const reserve = createReserve(repos);
  const catalog = createCatalog(repos, reserve, now);
  let generation: Generation | null = null;
  const { rooms, hosts } = attachRooms(app, {
    repos,
    reserve,
    hostCode,
    now,
    onGameEnd: (themeIds) => generation?.fillAfterGame(themeIds),
  });
  generation = startGeneration(config, deps, catalog, hosts);
  app.addHook('preClose', async () => generation?.stop());

  const hostAuth = deps.hostAuth ?? rooms;
  const current = () => generation;
  registerThemeRoutes(app, {
    reserve,
    catalog,
    generation: current,
    hostAuth,
    hostCode,
    forgetTheme: (id) => rooms.forgetTheme(id),
    hosts,
    now,
  });
  registerGenerationRoutes(app, { generation: current, hostAuth, hostCode, now });
  registerTransferRoutes(app, { repos, hostAuth, hostCode, now });
  await registerClient(app, config.clientDir);
  return app;
}
