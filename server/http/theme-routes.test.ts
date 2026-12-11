import { afterEach, describe, expect, it } from 'vitest';
import { buildApp } from '../app';
import { loadConfig } from '../config';
import { answerFor, startFakeGemini, type FakeGemini } from '../generation/fake-gemini';
import { fakeClock, until } from '../generation/test-support';
import { testRepos } from '../test-support';

const TOKEN_ONLY = { 'x-room-code': 'ABCD', 'x-host-token': 'jeton' };
const HOST = { ...TOKEN_ONLY, 'x-host-code': 'secret' };
let fake: FakeGemini | null = null;
let close: (() => Promise<unknown>) | null = null;

afterEach(async () => {
  await close?.();
  await fake?.close();
  fake = close = null;
});

async function setup(env: Record<string, string> = { HOST_CODE: 'secret' }) {
  fake = await startFakeGemini();
  const repos = testRepos();
  const { clock } = fakeClock();
  const config = loadConfig({ GEMINI_BASE_URL: fake.url, ...env }, '/nonexistent');
  const app = await buildApp(config, {
    repos,
    hostAuth: { isHost: (room, token) => room === 'ABCD' && token === 'jeton' },
    clock,
  });
  close = () => app.close();
  const play = (themeId: string, category: number, count: number) => {
    const ids = repos.questions
      .listByTheme(themeId)
      .filter((q) => q.question.category === category)
      .slice(0, count)
      .map((q) => q.id);
    repos.questions.markPlayed(ids, Date.now());
  };
  const send = (
    method: 'GET' | 'POST' | 'DELETE',
    url: string,
    headers: Record<string, string> = HOST,
    body?: object,
  ) => app.inject({ method, url, headers, ...(body ? { payload: body } : {}) });
  return { app, repos, play, send, server: fake };
}

const newTheme = (count: number) =>
  JSON.stringify({
    cats: ['Un', 'Deux', 'Trois', 'Quatre', 'Cinq'],
    questions: Array.from({ length: count }, (_, i) => ({
      t: 'q',
      c: i % 5,
      l: 1 + (i % 3),
      q: `Question collée ${i} ?`,
      o: ['A', 'B'],
      a: 1,
    })),
  });

describe('completing a theme by copy-paste', () => {
  it('gives the organizer the prompt for exactly what is missing', async () => {
    const { send, play } = await setup();
    play('logic', 4, 3);
    expect((await send('GET', '/api/themes/logic/prompt', {})).statusCode).toBe(401);
    const res = await send('GET', '/api/themes/logic/prompt', TOKEN_ONLY);
    expect(res.statusCode).toBe(200);
    const { prompt } = res.json<{ prompt: string }>();
    expect(prompt).toContain('Écris exactement 3 questions NOUVELLES');
    expect(prompt).toContain('- 4 = Casse-têtes : 3 questions');
    expect(prompt).toContain('Questions déjà jouées, à ne pas reprendre ni reformuler');
    expect((await send('GET', '/api/themes/inconnu/prompt', TOKEN_ONLY)).statusCode).toBe(404);
  });

  it('adds the pasted questions, with the host code when it is set', async () => {
    const { send, play } = await setup();
    play('logic', 4, 3);
    const prompt = (await send('GET', '/api/themes/logic/prompt')).json<{ prompt: string }>();
    const text = `\`\`\`json\n${JSON.stringify(answerFor(prompt.prompt))}\n\`\`\``;
    const noCode = await send('POST', '/api/themes/logic/questions', TOKEN_ONLY, { text });
    expect(noCode.json()).toEqual({ error: 'host_code' });
    const res = await send('POST', '/api/themes/logic/questions', HOST, { text });
    expect(res.json()).toEqual({ added: 3 });
    const themes = (await send('GET', '/api/themes')).json<{ themes: { id: string }[] }>();
    expect(themes.themes.find((t) => t.id === 'logic')).toMatchObject({ fresh: 50, missing: 0 });
    const again = await send('POST', '/api/themes/logic/questions', HOST, { text });
    expect(again.statusCode).toBe(400);
    expect(again.json()).toEqual({ error: 'full' });
  });

  it('works without a host code when none is set', async () => {
    const { send, play } = await setup({});
    play('logic', 0, 1);
    const res = await send('POST', '/api/themes/logic/questions', TOKEN_ONLY, { text: 'rien' });
    expect(res.json()).toEqual({ error: 'no_array' });
  });
});

describe('creating and deleting a theme', () => {
  it('creates a pasted theme, refuses a taken name and too few questions', async () => {
    const { send } = await setup();
    const body = { name: 'Bricolage', description: 'Outils.', text: newTheme(50) };
    const res = await send('POST', '/api/themes', HOST, body);
    expect(res.statusCode).toBe(200);
    expect(res.json().theme).toMatchObject({ name: 'Bricolage', ready: true, fresh: 50 });
    const taken = await send('POST', '/api/themes', HOST, body);
    expect(taken.statusCode).toBe(409);
    expect(taken.json()).toEqual({ error: 'duplicate' });
    const few = await send('POST', '/api/themes', HOST, {
      ...body,
      name: 'Autre',
      text: newTheme(12),
    });
    expect(few.json()).toEqual({ error: 'too_few', valid: 12, total: 12 });
  });

  it('deletes a custom theme only, for the organizer with the host code', async () => {
    const { send } = await setup();
    const body = { name: 'Bricolage', description: '', text: newTheme(50) };
    const { theme } = (await send('POST', '/api/themes', HOST, body)).json<{
      theme: { id: string };
    }>();
    expect((await send('DELETE', `/api/themes/${theme.id}`, TOKEN_ONLY)).statusCode).toBe(403);
    const base = await send('DELETE', '/api/themes/pop');
    expect(base.statusCode).toBe(403);
    expect(base.json()).toEqual({ error: 'base_theme' });
    expect((await send('DELETE', `/api/themes/${theme.id}`)).json()).toEqual({ deleted: theme.id });
    expect((await send('DELETE', `/api/themes/${theme.id}`)).statusCode).toBe(404);
  });
});

describe('generation routes', () => {
  it('need the host code: without it, generation is off', async () => {
    const { send } = await setup({ GEMINI_API_KEY: 'cle' });
    const res = await send('POST', '/api/generation', HOST, { themeId: 'pop' });
    expect(res.statusCode).toBe(403);
    expect(res.json()).toEqual({ error: 'host_code_unset' });
    expect((await send('GET', '/api/generation', TOKEN_ONLY)).json()).toEqual({ tasks: [] });
  });

  it('need a Gemini key', async () => {
    const { send } = await setup();
    const res = await send('POST', '/api/generation', HOST, { themeId: 'pop' });
    expect(res.json()).toEqual({ error: 'gemini_unset' });
  });

  it('launch, list, stop and restart a task', async () => {
    const { send, play, server } = await setup({ HOST_CODE: 'secret', GEMINI_API_KEY: 'cle' });
    play('pop', 1, 2);
    expect((await send('POST', '/api/generation', TOKEN_ONLY, { themeId: 'pop' })).statusCode).toBe(
      403,
    );
    const res = await send('POST', '/api/generation', HOST, { themeId: 'pop' });
    expect(res.statusCode).toBe(200);
    const { task } = res.json<{ task: { id: string } }>();
    await until(() => server.requests.length === 1);
    expect(server.requests[0].apiKey).toBe('cle');

    const listed = (await send('GET', '/api/generation', TOKEN_ONLY)).json();
    expect(listed.tasks[0]).toMatchObject({ id: task.id, kind: 'fill' });
    expect((await send('POST', `/api/generation/${task.id}/cancel`)).statusCode).toBe(200);
    expect((await send('POST', `/api/generation/${task.id}/retry`)).statusCode).toBe(200);
    expect((await send('POST', '/api/generation/inconnue/retry')).statusCode).toBe(404);
    const invalid = await send('POST', '/api/generation', HOST, { name: 'x', description: '' });
    expect(invalid.json()).toEqual({ error: 'invalid_name' });
  });
});
