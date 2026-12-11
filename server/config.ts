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
  gemini: GeminiConfig;
}

export interface GeminiConfig {
  apiKey: string;
  baseUrl: string;
  /** Tried in this order: the next one when a model stays unavailable or runs out of quota. */
  models: string[];
  /** Requests per sliding minute, for the whole server. */
  requestsPerMinute: number;
}

const DEFAULT_GEMINI_URL = 'https://generativelanguage.googleapis.com';
const DEFAULT_GEMINI_MODELS = ['gemini-flash-latest', 'gemini-3.6-flash', 'gemini-3.5-flash'];
const DEFAULT_GEMINI_RPM = 5;

const DEFAULT_PORT = 3080;

export function resolvePort(env: NodeJS.ProcessEnv): number {
  for (const value of [env.SERVER_PORT, env.PORT]) {
    if (!value?.trim()) continue;
    const port = Number(value);
    if (Number.isInteger(port) && port >= 0 && port < 65536) return port;
  }
  return DEFAULT_PORT;
}

function geminiConfig(env: NodeJS.ProcessEnv): GeminiConfig {
  const models = (env.GEMINI_MODELS ?? '')
    .split(',')
    .map((model) => model.trim())
    .filter((model) => /^[\w.-]+$/.test(model));
  const rpm = Number(env.GEMINI_RPM);
  return {
    apiKey: env.GEMINI_API_KEY?.trim() ?? '',
    baseUrl: (env.GEMINI_BASE_URL?.trim() || DEFAULT_GEMINI_URL).replace(/\/+$/, ''),
    models: models.length ? models : DEFAULT_GEMINI_MODELS,
    requestsPerMinute: Number.isInteger(rpm) && rpm > 0 ? rpm : DEFAULT_GEMINI_RPM,
  };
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
    gemini: geminiConfig(env),
  };
}
