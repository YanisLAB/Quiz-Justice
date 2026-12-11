import type { AppStateRepository } from '../db/app-state';
import type { Clock } from './clock';

const KEY = 'gemini_exhausted';
const HOUR_MS = 60 * 60 * 1000;
const PACIFIC = new Intl.DateTimeFormat('en-US', {
  timeZone: 'America/Los_Angeles',
  hourCycle: 'h23',
  hour: 'numeric',
  minute: 'numeric',
  second: 'numeric',
});

function pacificClock(time: number): { hour: number; ms: number } {
  const parts = Object.fromEntries(PACIFIC.formatToParts(time).map((p) => [p.type, p.value]));
  const [hour, minute, second] = [parts.hour, parts.minute, parts.second].map(Number);
  return { hour, ms: ((hour * 60 + minute) * 60 + second) * 1000 + (time % 1000) };
}

/** The free daily quotas start again at midnight, Pacific time. */
export function nextPacificMidnight(time: number): number {
  let midnight = time - pacificClock(time).ms + 24 * HOUR_MS;
  // A day of 23 or 25 hours, when the clocks change.
  const { hour } = pacificClock(midnight);
  if (hour === 23) midnight += HOUR_MS;
  else if (hour === 1) midnight -= HOUR_MS;
  return midnight;
}

/** The models out of their daily quota, remembered across restarts until it starts again. */
export function createQuotaBook(appState: AppStateRepository, clock: Clock) {
  const stored = appState.get(KEY);
  const until = new Map<string, number>(
    typeof stored === 'object' && stored !== null
      ? Object.entries(stored).filter((entry): entry is [string, number] => {
          return typeof entry[1] === 'number';
        })
      : [],
  );

  return {
    isExhausted: (model: string): boolean => (until.get(model) ?? 0) > clock.now(),

    exhaust(model: string): void {
      until.set(model, nextPacificMidnight(clock.now()));
      appState.set(KEY, Object.fromEntries(until));
    },
  };
}

export type QuotaBook = ReturnType<typeof createQuotaBook>;
