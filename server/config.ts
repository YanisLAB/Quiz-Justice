import { dirname, resolve } from 'node:path';

export interface Config {
  host: string;
  port: number;
  clientDir: string;
  dbPath: string;
  seedDir: string;
  /** Daily copies of the database, next to it. */
  backupDir: string;
  hostCode: string;
  geminiApiKey: string;
}

const DEFAULT_PORT = 3080;

export function resolvePort(env: NodeJS.ProcessEnv): number {
  for (const value of [env.SERVER_PORT, env.PORT]) {
    if (!value?.trim()) continue;
    const port = Number(value);
    if (Number.isInteger(port) && port >= 0 && port < 65536) return port;
  }
  return DEFAULT_PORT;
}

export function loadConfig(env: NodeJS.ProcessEnv = process.env, cwd = process.cwd()): Config {
  const dbPath = resolve(cwd, env.DB_PATH?.trim() || 'data/quiz.db');
  return {
    host: '0.0.0.0',
    port: resolvePort(env),
    clientDir: resolve(cwd, 'dist/client'),
    dbPath,
    seedDir: resolve(cwd, 'data/seed'),
    backupDir: resolve(dirname(dbPath), 'backups'),
    hostCode: env.HOST_CODE?.trim() ?? '',
    geminiApiKey: env.GEMINI_API_KEY?.trim() ?? '',
  };
}
