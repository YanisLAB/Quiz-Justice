import { afterEach, describe, expect, it, vi } from 'vitest';
import { testRepos } from '../test-support';
import { createRateLimiter } from './clock';
import { reply, startFakeGemini, type FakeGemini, type FakeReply } from './fake-gemini';
import { createGeminiClient, GeminiError } from './gemini';
import { createQuotaBook, nextPacificMidnight } from './quota';
import { createRunner, TaskFailure, type Attempt } from './runner';
import { fakeClock } from './test-support';

const KEY = 'cle-secrete-de-test';
const MODELS = ['modele-a', 'modele-b'];
let fake: FakeGemini | null = null;

afterEach(async () => {
  await fake?.close();
  fake = null;
});

/** Replies in this order, then keeps answering « [] ». */
async function scripted(replies: FakeReply[]) {
  fake = await startFakeGemini(() => replies.shift() ?? reply.text('[]'));
  return fake;
}

function runner(url: string, options: { rpm?: number; repos?: ReturnType<typeof testRepos> } = {}) {
  const { clock, sleeps } = fakeClock();
  const repos = options.repos ?? testRepos(false);
  const quota = createQuotaBook(repos.appState, clock);
  const logs: string[] = [];
  const ask = createRunner({
    generate: createGeminiClient({ apiKey: KEY, baseUrl: url }),
    acquire: createRateLimiter(options.rpm ?? 100, clock),
    quota,
    models: MODELS,
    clock,
    log: (message) => logs.push(message),
  });
  const attempts: Attempt[] = [];
  const run = (signal = new AbortController().signal) =>
    ask('Écris 3 questions.', signal, (attempt) => attempts.push(attempt));
  return { run, attempts, sleeps, logs, quota, repos };
}

const failureOf = async (promise: Promise<unknown>) => {
  const error: unknown = await promise.catch((caught: unknown) => caught);
  return error instanceof TaskFailure ? error.code : error;
};

describe('Gemini client', () => {
  it('posts the prompt with the key in a header and asks for JSON', async () => {
    const server = await scripted([reply.text('[1, 2]')]);
    const generate = createGeminiClient({ apiKey: KEY, baseUrl: server.url });
    expect(await generate('gemini-flash-latest', 'Bonjour', new AbortController().signal)).toBe(
      '[1, 2]',
    );
    const [request] = server.requests;
    expect(request.url).toBe('/v1beta/models/gemini-flash-latest:generateContent');
    expect(request.apiKey).toBe(KEY);
    expect(request.url).not.toContain(KEY);
    expect(request.prompt).toBe('Bonjour');
    expect(request.body.generationConfig).toEqual({ responseMimeType: 'application/json' });
  });

  it('leaves out the thoughts of the model', async () => {
    const parts = [{ text: 'je réfléchis', thought: true }, { text: '[' }, { text: ']' }];
    const server = await scripted([
      { status: 200, body: { candidates: [{ content: { parts } }] } },
    ]);
    const generate = createGeminiClient({ apiKey: KEY, baseUrl: server.url });
    expect(await generate('m', 'p', new AbortController().signal)).toBe('[]');
  });

  it('sorts the errors out', async () => {
    const server = await scripted([
      reply.busy(),
      reply.perMinute('1.5s'),
      reply.daily(),
      reply.missing(),
      reply.badKey(),
      { status: 200, body: {}, delayMs: 200 },
    ]);
    const generate = createGeminiClient({ apiKey: KEY, baseUrl: server.url, timeoutMs: 50 });
    const kinds = [];
    for (let i = 0; i < 6; i++) {
      const error = await generate('m', 'p', new AbortController().signal).catch((e: unknown) => e);
      expect(error).toBeInstanceOf(GeminiError);
      const { kind, retryAfterMs, message } = error as GeminiError;
      expect(message).not.toContain(KEY);
      kinds.push(kind === 'rate' ? `${kind} ${retryAfterMs}` : kind);
    }
    expect(kinds).toEqual(['busy', 'rate 1500', 'daily', 'missing', 'key', 'busy']);
  });
});

describe('requests per minute', () => {
  it('never starts more than the limit over a sliding minute', async () => {
    const { clock, sleeps } = fakeClock();
    const acquire = createRateLimiter(5, clock);
    const signal = new AbortController().signal;
    const start = clock.now();
    const starts: number[] = [];
    for (let i = 0; i < 7; i++) {
      await acquire(signal);
      starts.push(clock.now() - start);
    }
    expect(starts).toEqual([0, 0, 0, 0, 0, 60_000, 60_000]);
    expect(sleeps).toEqual([60_000]);
  });
});

describe('retries', () => {
  it('tries again 10 s then 30 s after a 503, then the next model', async () => {
    const server = await scripted([reply.busy(), reply.busy(), reply.busy(), reply.text('[]')]);
    const { run, sleeps, attempts } = runner(server.url);
    expect(await run()).toBe('[]');
    expect(sleeps).toEqual([10_000, 30_000]);
    expect(server.requests.map((r) => r.model)).toEqual([
      'modele-a',
      'modele-a',
      'modele-a',
      'modele-b',
    ]);
    expect(attempts.at(-1)).toEqual({ model: 'modele-b', retrying: true });
  });

  it('waits the delay given by a 429 on the minute quota, or 60 s', async () => {
    const server = await scripted([reply.perMinute('7s'), reply.perMinute(''), reply.text('[]')]);
    const { run, sleeps } = runner(server.url);
    expect(await run()).toBe('[]');
    expect(sleeps).toEqual([7000, 60_000]);
    expect(server.requests.map((r) => r.model)).toEqual(['modele-a', 'modele-a', 'modele-a']);
  });

  it('moves to the next model when the daily quota is out, and remembers it', async () => {
    const server = await scripted([reply.daily(), reply.text('[]')]);
    const { run, quota, repos } = runner(server.url);
    expect(await run()).toBe('[]');
    expect(quota.isExhausted('modele-a')).toBe(true);
    const restarted = runner(server.url, { repos });
    expect(restarted.quota.isExhausted('modele-a')).toBe(true);
    expect(await restarted.run()).toBe('[]');
    expect(server.requests.map((r) => r.model)).toEqual(['modele-a', 'modele-b', 'modele-b']);
  });

  it('stops with the daily quota message once every model is out', async () => {
    const server = await scripted([reply.daily(), reply.daily()]);
    const { run } = runner(server.url);
    expect(await failureOf(run())).toBe('quota');
    expect(await failureOf(run())).toBe('quota');
    expect(server.requests).toHaveLength(2);
  });

  it('stops at once on a refused key, with the detail in the logs only', async () => {
    const server = await scripted([reply.badKey()]);
    const { run, logs } = runner(server.url);
    expect(await failureOf(run())).toBe('key');
    expect(server.requests).toHaveLength(1);
    expect(logs[0]).toContain('API key not valid');
    expect(logs[0]).not.toContain(KEY);
  });

  it('gives up as unavailable when every model stays busy', async () => {
    const server = await scripted(Array.from({ length: 6 }, () => reply.busy()));
    const { run } = runner(server.url);
    expect(await failureOf(run())).toBe('unavailable');
    expect(server.requests).toHaveLength(6);
  });

  it('stops a request in progress when the task is cancelled', async () => {
    const server = await scripted([{ ...reply.text('[]'), delayMs: 1000 }]);
    const controller = new AbortController();
    const { run } = runner(server.url);
    const pending = run(controller.signal);
    await vi.waitFor(() => expect(server.requests).toHaveLength(1));
    controller.abort();
    expect(await failureOf(pending)).toMatchObject({ name: 'AbortError' });
  });
});

describe('daily quota reset', () => {
  it('comes at the next midnight in California, summer or winter', () => {
    expect(new Date(nextPacificMidnight(Date.UTC(2026, 11, 11, 9))).toISOString()).toBe(
      '2026-12-12T08:00:00.000Z',
    );
    expect(new Date(nextPacificMidnight(Date.UTC(2026, 6, 1, 6, 59))).toISOString()).toBe(
      '2026-07-01T07:00:00.000Z',
    );
    // 1 a.m. on the day the clocks go forward: that day only has 23 hours.
    expect(new Date(nextPacificMidnight(Date.UTC(2026, 2, 8, 9))).toISOString()).toBe(
      '2026-03-09T07:00:00.000Z',
    );
  });
});
