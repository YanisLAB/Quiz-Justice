export interface WindowCounterOptions {
  /** Hits allowed per window and per key. */
  limit: number;
  windowMs: number;
  now?: () => number;
}

/** A fixed window per key (an IP address), enough to stop a script hammering a costly action. */
export function createWindowCounter({ limit, windowMs, now = Date.now }: WindowCounterOptions) {
  const windows = new Map<string, { start: number; count: number }>();
  /** Counts one more hit: false once over the limit. */
  return (key: string): boolean => {
    const time = now();
    for (const [other, window] of windows) {
      if (time - window.start >= windowMs) windows.delete(other);
    }
    const window = windows.get(key) ?? { start: time, count: 0 };
    window.count++;
    windows.set(key, window);
    return window.count <= limit;
  };
}
