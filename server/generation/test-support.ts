import type { Clock } from './clock';

/** A clock that never waits: sleeping only moves its time forward, and is recorded. */
export function fakeClock(start = Date.UTC(2026, 11, 11, 9)) {
  let time = start;
  const sleeps: number[] = [];
  const clock: Clock = {
    now: () => time,
    async sleep(ms, signal) {
      signal.throwIfAborted();
      sleeps.push(ms);
      time += ms;
      await Promise.resolve();
      signal.throwIfAborted();
    },
  };
  return { clock, sleeps, advance: (ms: number) => (time += ms) };
}

/** Waits until `check` holds, or fails after a second. */
export async function until(check: () => boolean, timeoutMs = 2000): Promise<void> {
  const end = Date.now() + timeoutMs;
  while (!check()) {
    if (Date.now() > end) throw new Error('Condition jamais remplie');
    await new Promise((resolve) => setTimeout(resolve, 5));
  }
}
