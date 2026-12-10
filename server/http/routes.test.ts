import { describe, expect, it } from 'vitest';
import { buildApp } from '../app';
import { loadConfig } from '../config';
import { testRepos } from '../test-support';
import { exportData } from '../transfer/export';

const NOW = Date.UTC(2026, 11, 9, 20);
const TOKEN_ONLY = { 'x-room-code': 'ABCD', 'x-host-token': 'jeton' };
const HOST = { ...TOKEN_ONLY, 'x-host-code': 'secret' };
const MB = 1024 * 1024;

async function setup(env: Record<string, string> = { HOST_CODE: 'secret' }) {
  let time = NOW;
  const repos = testRepos();
  const app = await buildApp(loadConfig(env, '/nonexistent'), {
    repos,
    hostAuth: { isHost: (room, token) => room === 'ABCD' && token === 'jeton' },
    now: () => time,
  });
  const advance = (ms: number) => {
    time += ms;
  };
  return { app, repos, advance };
}

const importBody = (padding = 0) =>
  JSON.stringify({ ...exportData(testRepos(), NOW), padding: 'x'.repeat(padding) });

const postImport = (
  app: Awaited<ReturnType<typeof setup>>['app'],
  headers: Record<string, string>,
  payload: string,
) =>
  app.inject({
    method: 'POST',
    url: '/api/import',
    headers: { 'content-type': 'application/json', ...headers },
    payload,
  });

describe('theme routes', () => {
  it('list the themes for their cards', async () => {
    const { app } = await setup();
    const { themes } = (await app.inject('/api/themes')).json();
    expect(themes).toHaveLength(10);
    expect(themes[0]).toMatchObject({ id: 'pop', ready: true, fresh: 50, missing: 0 });
  });

  it('detail the reserve of a theme', async () => {
    const { app } = await setup();
    const res = await app.inject('/api/themes/vf/reserve');
    expect(res.statusCode).toBe(200);
    expect(res.json()).toMatchObject({ themeId: 'vf', ready: true });
    const missing = await app.inject('/api/themes/inconnu/reserve');
    expect(missing.statusCode).toBe(404);
    expect(missing.json()).toEqual({ error: 'not_found' });
  });
});

describe('export route', () => {
  it('asks for the organizer and the host code, since it holds every answer', async () => {
    const { app } = await setup();
    const refused = await app.inject('/api/export');
    expect(refused.statusCode).toBe(401);
    expect(refused.json()).toEqual({ error: 'not_host' });
    const wrongToken = await app.inject({
      url: '/api/export',
      headers: { ...HOST, 'x-host-token': 'x' },
    });
    expect(wrongToken.statusCode).toBe(401);
    const noCode = await app.inject({ url: '/api/export', headers: TOKEN_ONLY });
    expect(noCode.statusCode).toBe(403);
    expect(noCode.json()).toEqual({ error: 'host_code' });

    const res = await app.inject({ url: '/api/export', headers: HOST });
    expect(res.statusCode).toBe(200);
    expect(res.headers['content-disposition']).toBe(
      'attachment; filename="quiz-export-2026-12-09.json"',
    );
    expect(res.json()).toMatchObject({ format: 'quiz-entre-potes', exportedAt: NOW });
  });

  it('is disabled when no host code is set', async () => {
    const { app } = await setup({});
    const res = await app.inject({ url: '/api/export', headers: HOST });
    expect(res.statusCode).toBe(403);
    expect(res.json()).toEqual({ error: 'host_code_unset' });
  });
});

describe('import route', () => {
  it('asks for the organizer, then for the host code', async () => {
    const { app } = await setup();
    expect((await postImport(app, {}, importBody())).statusCode).toBe(401);
    const noCode = await postImport(app, TOKEN_ONLY, importBody());
    expect(noCode.statusCode).toBe(403);
    expect(noCode.json()).toEqual({ error: 'host_code' });
    const wrongCode = await postImport(app, { ...HOST, 'x-host-code': 'secreT' }, importBody());
    expect(wrongCode.statusCode).toBe(403);
    const res = await postImport(app, HOST, importBody());
    expect(res.statusCode).toBe(200);
    expect(res.json()).toEqual({ themes: 0, questions: 0, played: 0, games: 0, ignored: 500 });
  });

  it('is disabled when no host code is set', async () => {
    const { app } = await setup({});
    const res = await postImport(app, HOST, importBody());
    expect(res.statusCode).toBe(403);
    expect(res.json()).toEqual({ error: 'host_code_unset' });
  });

  it('accepts up to 10 MB, more than the other routes', async () => {
    const { app } = await setup();
    expect((await postImport(app, HOST, importBody(2 * MB))).statusCode).toBe(200);
    expect((await postImport(app, HOST, importBody(9.5 * MB))).statusCode).toBe(200);
    const tooLarge = await postImport(app, HOST, importBody(11 * MB));
    expect(tooLarge.statusCode).toBe(413);
    expect(tooLarge.json()).toEqual({ error: 'too_large' });
  });

  it('turns strangers away before reading a large body', async () => {
    const { app } = await setup();
    expect((await postImport(app, {}, importBody(11 * MB))).statusCode).toBe(401);
  });

  it('refuses invalid JSON and unknown content', async () => {
    const { app, repos } = await setup();
    const broken = await postImport(app, HOST, '{"format": ');
    expect(broken.statusCode).toBe(400);
    expect(broken.json()).toEqual({ error: 'bad_request' });
    const unknown = await postImport(app, HOST, '{"hello": "world"}');
    expect(unknown.statusCode).toBe(400);
    expect(unknown.json()).toEqual({ error: 'invalid_import' });
    expect(repos.themes.list()).toHaveLength(10);
  });

  it('allows 5 imports a minute per address', async () => {
    const { app, advance } = await setup();
    for (let i = 0; i < 5; i++) {
      expect((await postImport(app, HOST, '{}')).statusCode).toBe(400);
    }
    const limited = await postImport(app, HOST, importBody());
    expect(limited.statusCode).toBe(429);
    expect(limited.json()).toEqual({ error: 'rate_limited' });
    advance(60_000);
    expect((await postImport(app, HOST, importBody())).statusCode).toBe(200);
  });
});
