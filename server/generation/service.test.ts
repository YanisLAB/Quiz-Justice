import { afterEach, describe, expect, it } from 'vitest';
import type { GenerationTask } from '../../shared/generation';
import { createReserve } from '../reserve/service';
import { testRepos } from '../test-support';
import { createCatalog } from '../themes/catalog';
import { createRateLimiter } from './clock';
import {
  answerFor,
  reply,
  startFakeGemini,
  wellBehaved,
  type FakeGemini,
  type FakeHandler,
} from './fake-gemini';
import { createGeminiClient } from './gemini';
import { createQuotaBook } from './quota';
import { createRunner } from './runner';
import { createGeneration } from './service';
import { fakeClock, until } from './test-support';

let fake: FakeGemini | null = null;

afterEach(async () => {
  await fake?.close();
  fake = null;
});

async function setup(handler: FakeHandler = wellBehaved) {
  fake = await startFakeGemini(handler);
  const server = fake;
  const repos = testRepos();
  const reserve = createReserve(repos);
  const { clock, advance } = fakeClock();
  const catalog = createCatalog(repos, reserve, clock.now);
  const events = { lists: [] as GenerationTask[][], themes: 0 };
  const start = () =>
    createGeneration({
      repos,
      catalog,
      ask: createRunner({
        generate: createGeminiClient({ apiKey: 'cle', baseUrl: server.url }),
        acquire: createRateLimiter(5, clock),
        quota: createQuotaBook(repos.appState, clock),
        models: ['modele-a', 'modele-b'],
        clock,
        log: () => undefined,
      }),
      notify: { tasks: (tasks) => events.lists.push(tasks), themes: () => events.themes++ },
      clock,
    });
  /** Plays the first `count` questions of a category: they leave the reserve. */
  const play = (themeId: string, category: number, count: number) => {
    const ids = repos.questions
      .listByTheme(themeId)
      .filter((q) => q.question.category === category)
      .slice(0, count)
      .map((q) => q.id);
    repos.questions.markPlayed(ids, clock.now());
    return repos.questions.listByTheme(themeId).filter((q) => ids.includes(q.id));
  };
  return { server, repos, reserve, catalog, start, events, play, advance };
}

const finished = (task: GenerationTask) => () =>
  task.status === 'done' || task.status === 'failed' || task.status === 'cancelled';

describe('filling a reserve', () => {
  it('writes exactly what was played, with the same levels and types, in one request', async () => {
    const { server, repos, reserve, start, events, play } = await setup();
    const played = play('sci', 2, 2).concat(play('sci', 4, 1));
    const generation = start();
    const task = generation.start({ themeId: 'sci' });
    expect(generation.pending().get('sci')).toBe(3);
    await until(finished(task));

    expect(task).toMatchObject({ status: 'done', error: null, model: 'modele-a' });
    expect(server.requests).toHaveLength(1);
    expect(reserve.summaries().find((t) => t.id === 'sci')).toMatchObject({ fresh: 50 });
    const added = repos.questions.listByTheme('sci').filter((q) => q.addedAt && !q.playCount);
    const slots = (list: typeof played) =>
      list.map(({ question: q }) => `${q.category}-${q.level}-${q.type}`).sort();
    expect(slots(added.filter((q) => q.origin === 'generated'))).toEqual(slots(played));
    expect(task.themes[0].categories.map((c) => `${c.status} ${c.added}/${c.wanted}`)).toEqual([
      'ready 0/0',
      'ready 0/0',
      'ready 2/2',
      'ready 0/0',
      'ready 1/1',
    ]);
    expect(events.themes).toBe(1);
    expect(events.lists.at(-1)?.[0]).toMatchObject({ id: task.id, status: 'done' });
    expect(generation.pending().size).toBe(0);
  });

  it('starts no second task for a theme already being filled, nor for a full one', async () => {
    const { start, play } = await setup((request) => ({
      ...wellBehaved(request),
      delayMs: 100,
    }));
    play('sci', 0, 1);
    const generation = start();
    const task = generation.start({ themeId: 'sci' });
    expect(generation.start({ themeId: 'sci' })).toBe(task);
    await until(finished(task));
    expect(() => generation.start({ themeId: 'sci' })).toThrow('full');
    expect(() => generation.start({ themeId: 'inconnu' })).toThrow('not_found');
  });

  it('keeps the valid questions of an incomplete answer, and « Relancer » only asks for the rest', async () => {
    const { server, reserve, start, play } = await setup();
    play('hist', 1, 3);
    server.answerWith((request) => {
      const questions = answerFor(request.prompt) as unknown[];
      return reply.json([...questions.slice(0, 1), { t: 'q', q: 'Cassée ?' }]);
    });
    const generation = start();
    const task = generation.start({ themeId: 'hist' });
    await until(finished(task));
    expect(task).toMatchObject({ status: 'failed', error: 'incomplete' });
    expect(task.themes[0].categories[1]).toMatchObject({ status: 'failed', added: 1, wanted: 3 });

    server.answerWith(wellBehaved);
    generation.retry(task.id);
    await until(finished(task));
    expect(task.status).toBe('done');
    expect(server.requests[1].prompt).toContain('Écris exactement 2 questions NOUVELLES');
    expect(reserve.summaries().find((t) => t.id === 'hist')?.fresh).toBe(50);
  });

  it('adds nothing from a malformed answer', async () => {
    const { reserve, start, play } = await setup(() => reply.text('Désolé, je ne peux pas.'));
    play('hist', 0, 2);
    const task = start().start({ themeId: 'hist' });
    await until(finished(task));
    expect(task).toMatchObject({ status: 'failed', error: 'incomplete' });
    expect(reserve.summaries().find((t) => t.id === 'hist')?.fresh).toBe(48);
  });

  it('stops on « Arrêter », keeps what was added, and goes on with « Relancer »', async () => {
    const slow: FakeHandler = (request) => ({ ...wellBehaved(request), delayMs: 300 });
    const { server, start, play, reserve } = await setup(slow);
    for (let category = 0; category < 5; category++) play('nature', category, 6);
    const generation = start();
    const task = generation.start({ themeId: 'nature' });
    await until(() => server.requests.length === 2);
    generation.cancel(task.id);
    await until(finished(task));
    expect(task.status).toBe('cancelled');
    expect(reserve.summaries().find((t) => t.id === 'nature')?.fresh).toBe(35);
    expect(task.themes[0].categories.map((c) => c.status)).toEqual([
      'ready',
      'ready',
      'waiting',
      'waiting',
      'waiting',
    ]);
    generation.retry(task.id);
    await until(finished(task));
    expect(task.status).toBe('done');
    expect(reserve.summaries().find((t) => t.id === 'nature')?.fresh).toBe(50);
  });

  it('marks a theme deleted during its generation', async () => {
    const { catalog, start } = await setup((request) => ({
      ...wellBehaved(request),
      delayMs: 100,
    }));
    const theme = catalog.create({ name: 'Éphémère', description: '' }, ['a', 'b', 'c', 'd', 'e']);
    const task = start().start({ themeId: theme.id });
    catalog.remove(theme.id);
    await until(finished(task));
    expect(task).toMatchObject({ status: 'failed', error: 'deleted' });
  });
});

describe('a new theme', () => {
  it('asks for the categories, creates the theme, then writes 2 × 25 questions', async () => {
    const { server, repos, reserve, start, events } = await setup();
    let readyAfterCategories: boolean | null = null;
    server.answerWith((request) => {
      if (server.requests.length === 2) {
        readyAfterCategories =
          reserve.summaries().find((t) => t.name === 'Jardinage')?.ready ?? null;
      }
      return wellBehaved(request);
    });
    const generation = start();
    const task = generation.start({ name: ' Jardinage ', description: 'Potager et fleurs.' });
    expect(task.newTheme).toEqual({
      name: 'Jardinage',
      description: 'Potager et fleurs.',
      status: 'waiting',
    });
    await until(finished(task));

    expect(task.status).toBe('done');
    expect(server.requests).toHaveLength(3);
    expect(server.requests[0].prompt).toContain('Propose 5 catégories');
    expect(server.requests[1].prompt).toContain('Écris exactement 25 questions');
    expect(readyAfterCategories).toBe(false);
    const created = repos.themes.findByName('Jardinage');
    expect(created).toMatchObject({
      categories: ['Première', 'Deuxième', 'Troisième', 'Quatrième', 'Cinquième'],
    });
    expect(reserve.summaries().find((t) => t.id === created?.id)).toMatchObject({
      ready: true,
      fresh: 50,
    });
    expect(task.themes[0]).toMatchObject({ themeId: created?.id, name: 'Jardinage' });
    expect(events.themes).toBe(3);
  });

  it('refuses a taken name, and fails without 5 categories', async () => {
    const { repos, start } = await setup(() => reply.json({ cats: ['Seule'] }));
    const generation = start();
    expect(() => generation.start({ name: 'Maths', description: '' })).toThrow('duplicate');
    const task = generation.start({ name: 'Nouveau', description: '' });
    expect(() => generation.start({ name: 'nouveau', description: '' })).toThrow('duplicate');
    await until(finished(task));
    expect(task).toMatchObject({ status: 'failed', error: 'categories' });
    expect(task.newTheme?.status).toBe('failed');
    expect(repos.themes.findByName('Nouveau')).toBeNull();
  });
});

describe('quota and restarts', () => {
  it('stops on the daily quota, and tries again at the next start after midnight', async () => {
    const { server, start, play, advance, reserve } = await setup(() => reply.daily());
    play('sport', 3, 2);
    const task = start().start({ themeId: 'sport' });
    await until(finished(task));
    expect(task).toMatchObject({ status: 'failed', error: 'quota' });
    expect(server.requests).toHaveLength(2);

    // Before midnight, every model is still out: no request is even sent.
    const sameDay = start();
    sameDay.resume();
    const retried = sameDay.list()[0];
    await until(finished(retried));
    expect(retried).toMatchObject({ id: task.id, status: 'failed', error: 'quota' });
    expect(server.requests).toHaveLength(2);

    server.answerWith(wellBehaved);
    advance(24 * 60 * 60 * 1000);
    const restarted = start();
    restarted.resume();
    const resumed = restarted.list()[0];
    await until(finished(resumed));
    expect(resumed).toMatchObject({ id: task.id, status: 'done' });
    expect(reserve.summaries().find((t) => t.id === 'sport')?.fresh).toBe(50);
  });

  it('resumes a task interrupted by a server stop', async () => {
    const slow: FakeHandler = (request) => ({ ...wellBehaved(request), delayMs: 200 });
    const { server, start, play, reserve } = await setup(slow);
    play('y2k', 0, 4);
    const first = start();
    const task = first.start({ themeId: 'y2k' });
    await until(() => server.requests.length === 1);
    await first.stop();

    const second = start();
    second.resume();
    const resumed = second.list()[0];
    expect(resumed).toMatchObject({ id: task.id, status: 'running' });
    await until(finished(resumed));
    expect(resumed.status).toBe('done');
    expect(reserve.summaries().find((t) => t.id === 'y2k')?.fresh).toBe(50);
  });

  it('fills every theme a game left short, in one task, after the game', async () => {
    const { server, start, play } = await setup();
    play('pop', 0, 1);
    play('cg', 2, 2);
    const generation = start();
    generation.fillAfterGame(['pop', 'cg', 'math', 'inconnu', 'pop']);
    const [task] = generation.list();
    expect(task).toMatchObject({ auto: true, kind: 'fill' });
    expect(task.themes.map((t) => t.themeId)).toEqual(['pop', 'cg']);
    await until(finished(task));
    expect(task.status).toBe('done');
    expect(server.requests).toHaveLength(2);
    generation.fillAfterGame(['pop']);
    expect(generation.list()).toHaveLength(1);
  });
});
