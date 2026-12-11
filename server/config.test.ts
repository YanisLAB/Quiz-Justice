import { describe, expect, it } from 'vitest';
import { loadConfig, resolvePort } from './config';

describe('resolvePort', () => {
  it('prefers the Pterodactyl port, then PORT, then 3080', () => {
    expect(resolvePort({ SERVER_PORT: '25565', PORT: '4000' })).toBe(25565);
    expect(resolvePort({ PORT: '4000' })).toBe(4000);
    expect(resolvePort({})).toBe(3080);
  });

  it('ignores empty or invalid values', () => {
    expect(resolvePort({ SERVER_PORT: '', PORT: '4000' })).toBe(4000);
    expect(resolvePort({ SERVER_PORT: 'abc', PORT: '70000' })).toBe(3080);
  });
});

describe('loadConfig', () => {
  it('listens on every interface and serves the client build', () => {
    const config = loadConfig({}, '/srv/quiz');
    expect(config.host).toBe('0.0.0.0');
    expect(config.clientDir).toBe('/srv/quiz/dist/client');
  });

  it('keeps the database in data/, with its backups next to it', () => {
    expect(loadConfig({}, '/srv/quiz')).toMatchObject({
      dbPath: '/srv/quiz/data/quiz.db',
      seedDir: '/srv/quiz/data/seed',
      backupDir: '/srv/quiz/data/backups',
    });
    expect(loadConfig({ DB_PATH: '/var/quiz/base.db' }, '/srv/quiz')).toMatchObject({
      dbPath: '/var/quiz/base.db',
      backupDir: '/var/quiz/backups',
    });
  });

  it('trims the host code and the Gemini key', () => {
    const config = loadConfig({ HOST_CODE: ' secret ', GEMINI_API_KEY: '  ' }, '/srv/quiz');
    expect(config.hostCode).toBe('secret');
    expect(config.gemini.apiKey).toBe('');
  });

  it('reads the Gemini models, rate and address, with their defaults', () => {
    expect(loadConfig({}, '/srv/quiz').gemini).toEqual({
      apiKey: '',
      baseUrl: 'https://generativelanguage.googleapis.com',
      models: ['gemini-flash-latest', 'gemini-3.6-flash', 'gemini-3.5-flash'],
      requestsPerMinute: 5,
    });
    const env = {
      GEMINI_MODELS: ' gemini-a , , gemini-b/x ,gemini-c ',
      GEMINI_RPM: '2',
      GEMINI_BASE_URL: 'http://127.0.0.1:9999/',
    };
    expect(loadConfig(env, '/srv/quiz').gemini).toMatchObject({
      baseUrl: 'http://127.0.0.1:9999',
      models: ['gemini-a', 'gemini-c'],
      requestsPerMinute: 2,
    });
    expect(loadConfig({ GEMINI_RPM: '0' }, '/srv/quiz').gemini.requestsPerMinute).toBe(5);
  });
});
