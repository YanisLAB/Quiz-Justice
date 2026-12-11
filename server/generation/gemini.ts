/** Why a request failed, which decides what to do next. */
export type GeminiFailure =
  /** 500, 503, a timeout or no network: try again a little later, then the next model. */
  | 'busy'
  /** 429 on a per-minute quota: wait, then try again. */
  | 'rate'
  /** 429 on the daily quota: the next model. */
  | 'daily'
  /** 404: this model does not exist (any more). */
  | 'missing'
  /** 400, 401 or 403: the key is refused. */
  | 'key';

export class GeminiError extends Error {
  constructor(
    readonly kind: GeminiFailure,
    /** Details for the server logs, never with the key. */
    detail: string,
    /** The delay asked by the API before trying again. */
    readonly retryAfterMs: number | null = null,
  ) {
    super(detail);
  }
}

export interface GeminiClientOptions {
  apiKey: string;
  baseUrl: string;
  timeoutMs?: number;
}

/** Answers can take one or two minutes on the free tier. */
export const REQUEST_TIMEOUT_MS = 3 * 60 * 1000;
const DETAIL_MAX = 300;

type Fields = Record<string, unknown>;
const fields = (value: unknown): Fields =>
  typeof value === 'object' && value !== null ? (value as Fields) : {};
const list = (value: unknown): unknown[] => (Array.isArray(value) ? value : []);

/** « 37s » or « 1.5s », as written in a RetryInfo. */
function delayMs(value: unknown): number | null {
  const match = /^(\d+(?:\.\d+)?)s$/.exec(String(value ?? ''));
  return match ? Math.ceil(Number(match[1]) * 1000) : null;
}

function failure(status: number, body: unknown): GeminiError {
  const error = fields(fields(body).error);
  const detail = `${status} ${String(error.status ?? '')} ${String(error.message ?? '')}`
    .trim()
    .slice(0, DETAIL_MAX);
  if (status === 429) {
    const details = list(error.details).map(fields);
    const quotaIds = details.flatMap((item) =>
      list(item.violations).map((violation) => String(fields(violation).quotaId ?? '')),
    );
    if (quotaIds.some((id) => /PerDay/i.test(id))) return new GeminiError('daily', detail);
    const retry = details.find((item) => String(item['@type']).endsWith('RetryInfo'));
    return new GeminiError('rate', detail, delayMs(retry?.retryDelay));
  }
  if (status === 404) return new GeminiError('missing', detail);
  if (status === 400 || status === 401 || status === 403) return new GeminiError('key', detail);
  return new GeminiError('busy', detail);
}

/** The text of the first candidate, without the model's thoughts. */
function answerText(body: unknown): string {
  const candidate = fields(list(fields(body).candidates)[0]);
  return list(fields(candidate.content).parts)
    .map(fields)
    .filter((part) => typeof part.text === 'string' && !part.thought)
    .map((part) => String(part.text))
    .join('');
}

/** One call to Gemini, with `fetch`. The key travels in a header, never in the address. */
export function createGeminiClient({
  apiKey,
  baseUrl,
  timeoutMs = REQUEST_TIMEOUT_MS,
}: GeminiClientOptions) {
  return async function generate(
    model: string,
    prompt: string,
    signal: AbortSignal,
  ): Promise<string> {
    const url = `${baseUrl}/v1beta/models/${encodeURIComponent(model)}:generateContent`;
    const timed = AbortSignal.any([signal, AbortSignal.timeout(timeoutMs)]);
    let status: number;
    let body: unknown;
    try {
      const response = await fetch(url, {
        method: 'POST',
        headers: { 'content-type': 'application/json', 'x-goog-api-key': apiKey },
        body: JSON.stringify({
          contents: [{ role: 'user', parts: [{ text: prompt }] }],
          generationConfig: { responseMimeType: 'application/json' },
        }),
        signal: timed,
      });
      status = response.status;
      body = await response.json().catch((error: unknown) => {
        if (timed.aborted) throw error;
        return null;
      });
    } catch (error) {
      if (signal.aborted) throw error;
      const timedOut = error instanceof Error && error.name === 'TimeoutError';
      throw new GeminiError('busy', timedOut ? 'délai dépassé' : 'serveur injoignable');
    }
    if (status < 200 || status >= 300) throw failure(status, body);
    return answerText(body);
  };
}

export type Generate = ReturnType<typeof createGeminiClient>;
