import { createServer, type IncomingMessage, type ServerResponse } from 'node:http';
import type { AddressInfo } from 'node:net';

/** A request received by the fake server. */
export interface FakeRequest {
  model: string;
  prompt: string;
  apiKey: string;
  url: string;
  body: Record<string, unknown>;
}

export interface FakeReply {
  status: number;
  body: unknown;
  /** Answers after this long, to test timeouts and stopping. */
  delayMs?: number;
}

export type FakeHandler = (request: FakeRequest) => FakeReply | Promise<FakeReply>;

export const reply = {
  text: (text: string): FakeReply => ({
    status: 200,
    body: { candidates: [{ content: { parts: [{ text }] }, finishReason: 'STOP' }] },
  }),
  json: (value: unknown): FakeReply => reply.text(JSON.stringify(value)),
  busy: (): FakeReply => ({
    status: 503,
    body: { error: { code: 503, status: 'UNAVAILABLE', message: 'The model is overloaded.' } },
  }),
  perMinute: (retryDelay = '20s'): FakeReply => quota('PerMinute', retryDelay),
  daily: (): FakeReply => quota('PerDay', '3600s'),
  missing: (): FakeReply => ({
    status: 404,
    body: { error: { code: 404, status: 'NOT_FOUND', message: 'Model not found.' } },
  }),
  badKey: (): FakeReply => ({
    status: 400,
    body: { error: { code: 400, status: 'INVALID_ARGUMENT', message: 'API key not valid.' } },
  }),
};

function quota(period: 'PerMinute' | 'PerDay', retryDelay: string): FakeReply {
  return {
    status: 429,
    body: {
      error: {
        code: 429,
        status: 'RESOURCE_EXHAUSTED',
        message: 'You exceeded your current quota.',
        details: [
          {
            '@type': 'type.googleapis.com/google.rpc.QuotaFailure',
            violations: [{ quotaId: `GenerateRequests${period}PerProjectPerModel-FreeTier` }],
          },
          { '@type': 'type.googleapis.com/google.rpc.RetryInfo', retryDelay },
        ],
      },
    },
  };
}

const LEVEL_WORDS: Record<string, number> = { facile: 1, moyenne: 2, difficile: 3 };
let written = 0;

function question(category: number, level: number, type: string): Record<string, unknown> {
  const n = ++written;
  const common = { c: category, l: level, x: `Explication ${n}.` };
  if (type === 'num') {
    return { ...common, t: 'n', q: `Combien font ${n} et 1 ?`, ans: n + 1, f: [n + 1, n + 1] };
  }
  if (type === 'txt') {
    return { ...common, t: 't', q: `Quel mot porte le numéro ${n} ?`, acc: [`mot ${n}`] };
  }
  return {
    ...common,
    t: 'q',
    q: `Question numéro ${n} ?`,
    o: ['Oui', 'Non', 'Peut-être', 'Jamais'],
    a: 0,
  };
}

/**
 * What a well-behaved model answers: 5 categories for a new theme, or exactly the questions of
 * the breakdown asked by the prompt, category by category, level by level and type by type.
 */
export function answerFor(prompt: string): unknown {
  if (prompt.includes('Propose 5 catégories')) {
    return { cats: ['Première', 'Deuxième', 'Troisième', 'Quatrième', 'Cinquième'] };
  }
  const out: unknown[] = [];
  for (const line of prompt.matchAll(/^- (\d+) = .*, soit (.*)$/gm)) {
    const category = Number(line[1]);
    for (const part of line[2].matchAll(
      /(\d+) (facile|moyenne|difficile)s? \(l = \d\)( en QCM| à réponse en chiffres| à réponse en un)?/g,
    )) {
      const type = part[3]?.includes('chiffres') ? 'num' : part[3]?.includes('un') ? 'txt' : 'qcm';
      for (let i = 0; i < Number(part[1]); i++) {
        out.push(question(category, LEVEL_WORDS[part[2]], type));
      }
    }
  }
  return out;
}

const wellBehaved: FakeHandler = (request) => reply.json(answerFor(request.prompt));

async function readBody(request: IncomingMessage): Promise<Record<string, unknown>> {
  let text = '';
  for await (const chunk of request) text += String(chunk);
  try {
    return JSON.parse(text) as Record<string, unknown>;
  } catch {
    return {};
  }
}

function promptOf(body: Record<string, unknown>): string {
  const contents = body.contents as { parts?: { text?: string }[] }[] | undefined;
  return contents?.[0]?.parts?.[0]?.text ?? '';
}

/** A local server that speaks like the Gemini API, at `GEMINI_BASE_URL`. */
export async function startFakeGemini(handler: FakeHandler = wellBehaved) {
  const requests: FakeRequest[] = [];
  let current = handler;
  const server = createServer((request: IncomingMessage, response: ServerResponse) => {
    void (async () => {
      const body = await readBody(request);
      const model = /\/models\/([^:/]+):generateContent/.exec(request.url ?? '')?.[1] ?? '';
      const received: FakeRequest = {
        model: decodeURIComponent(model),
        prompt: promptOf(body),
        apiKey: String(request.headers['x-goog-api-key'] ?? ''),
        url: request.url ?? '',
        body,
      };
      requests.push(received);
      const answer = await current(received);
      if (answer.delayMs) await new Promise((resolve) => setTimeout(resolve, answer.delayMs));
      if (response.destroyed) return;
      response.writeHead(answer.status, { 'content-type': 'application/json' });
      response.end(JSON.stringify(answer.body));
    })();
  });
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address() as AddressInfo;
  return {
    url: `http://127.0.0.1:${port}`,
    requests,
    /** Changes the answers from now on. */
    answerWith(next: FakeHandler) {
      current = next;
    },
    close: () =>
      new Promise<void>((resolve) => {
        server.closeAllConnections();
        server.close(() => resolve());
      }),
  };
}

export type FakeGemini = Awaited<ReturnType<typeof startFakeGemini>>;
export { wellBehaved };
