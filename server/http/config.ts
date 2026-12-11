import type { FastifyInstance } from 'fastify';
import type { PublicConfig } from '../../shared/types';
import type { Config } from '../config';

export function registerConfigRoute(app: FastifyInstance, config: Config): void {
  app.get('/api/config', async (): Promise<PublicConfig> => ({
    gemini: config.gemini.apiKey !== '',
    hostCodeRequired: config.hostCode !== '',
  }));
}
