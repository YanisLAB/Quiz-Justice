import type { FastifyInstance } from 'fastify';
import type { Repositories } from '../db/repositories';
import { exportData } from '../transfer/export';
import { importData } from '../transfer/import';
import { requireHost, requireHostCode, type HostAuth } from './auth';
import { rateLimit } from './rate-limit';

/** An export of several thousand questions is well over the usual 1 MB. */
export const IMPORT_BODY_LIMIT = 10 * 1024 * 1024;

export interface TransferDeps {
  repos: Repositories;
  hostAuth: HostAuth;
  hostCode: string;
  now?: () => number;
}

const day = (time: number) => new Date(time).toISOString().slice(0, 10);

export function registerTransferRoutes(app: FastifyInstance, deps: TransferDeps): void {
  const { repos, hostAuth, hostCode, now = Date.now } = deps;
  const organizer = [requireHost(hostAuth), requireHostCode(hostCode)];

  app.get('/api/export', { onRequest: organizer }, async (_, reply) => {
    const time = now();
    reply.header('content-disposition', `attachment; filename="quiz-export-${day(time)}.json"`);
    return exportData(repos, time);
  });

  // Checked on request, before a body of up to 10 MB is read.
  const guards = [rateLimit({ limit: 5, windowMs: 60_000, now }), ...organizer];
  app.post(
    '/api/import',
    { bodyLimit: IMPORT_BODY_LIMIT, onRequest: guards },
    async (request, reply) => {
      const report = importData(repos, request.body, now());
      return report ?? reply.code(400).send({ error: 'invalid_import' });
    },
  );
}
