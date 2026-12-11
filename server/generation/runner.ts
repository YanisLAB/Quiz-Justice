import type { GenerationError } from '../../shared/generation';
import type { Clock } from './clock';
import { GeminiError, type Generate } from './gemini';
import type { QuotaBook } from './quota';

/** A task stops with this error, shown to the organizer. */
export class TaskFailure extends Error {
  constructor(readonly code: GenerationError) {
    super(code);
  }
}

export interface Attempt {
  model: string;
  /** A new try after a failure, on this model or the next one. */
  retrying: boolean;
}

export interface RunnerDeps {
  generate: Generate;
  acquire: (signal: AbortSignal) => Promise<void>;
  quota: QuotaBook;
  models: readonly string[];
  clock: Clock;
  log?: (message: string) => void;
}

/** After a 500 or a 503: two more tries on the same model, 10 s then 30 s later. */
export const BUSY_DELAYS_MS = [10_000, 30_000];
/** After a 429 on a per-minute quota, when the API gives no delay. */
export const RATE_DELAY_MS = 60_000;
const RATE_RETRIES = 3;

/**
 * Sends a prompt and returns the answer, trying again and moving to the next model as the
 * free tier requires. Throws a TaskFailure when no model can answer, or the abort reason.
 */
export function createRunner(deps: RunnerDeps) {
  const { generate, acquire, quota, models, clock, log = console.error } = deps;

  return async function ask(
    prompt: string,
    signal: AbortSignal,
    onAttempt: (attempt: Attempt) => void,
  ): Promise<string> {
    let retrying = false;
    for (const model of models) {
      if (quota.isExhausted(model)) continue;
      let busy = 0;
      let rate = 0;
      for (;;) {
        await acquire(signal);
        onAttempt({ model, retrying });
        try {
          return await generate(model, prompt, signal);
        } catch (error) {
          if (signal.aborted || !(error instanceof GeminiError)) throw error;
          log(`Gemini ${model} : ${error.kind}, ${error.message}`);
          retrying = true;
          if (error.kind === 'key') throw new TaskFailure('key');
          if (error.kind === 'daily') quota.exhaust(model);
          let wait: number | null = null;
          if (error.kind === 'busy' && busy < BUSY_DELAYS_MS.length) wait = BUSY_DELAYS_MS[busy++];
          if (error.kind === 'rate' && rate++ < RATE_RETRIES) {
            wait = error.retryAfterMs ?? RATE_DELAY_MS;
          }
          if (wait === null) break;
          onAttempt({ model, retrying });
          await clock.sleep(wait, signal);
        }
      }
    }
    const exhausted = models.every((model) => quota.isExhausted(model));
    throw new TaskFailure(exhausted ? 'quota' : 'unavailable');
  };
}

export type Ask = ReturnType<typeof createRunner>;
