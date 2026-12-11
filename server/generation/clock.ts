import { setTimeout as delay } from 'node:timers/promises';

/** Time and waiting, replaced in the tests so that nothing really waits. */
export interface Clock {
  now(): number;
  sleep(ms: number, signal: AbortSignal): Promise<void>;
}

export const realClock: Clock = {
  now: () => Date.now(),
  sleep: (ms, signal) => delay(ms, undefined, { signal }),
};

const MINUTE_MS = 60_000;

/**
 * At most `perMinute` requests started over any sliding minute, for the whole server: the free
 * tier allows 5 per minute and per model.
 */
export function createRateLimiter(perMinute: number, clock: Clock) {
  const starts: number[] = [];
  return async function acquire(signal: AbortSignal): Promise<void> {
    for (;;) {
      signal.throwIfAborted();
      const time = clock.now();
      while (starts.length && time - starts[0] >= MINUTE_MS) starts.shift();
      if (starts.length < perMinute) {
        starts.push(time);
        return;
      }
      await clock.sleep(starts[0] + MINUTE_MS - time, signal);
    }
  };
}
