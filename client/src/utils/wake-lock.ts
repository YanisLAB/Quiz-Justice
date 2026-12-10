let wanted = false;
let lock: WakeLockSentinel | null = null;

async function request(): Promise<void> {
  // Over plain HTTP the API is missing: the phone may then go to sleep.
  if (!('wakeLock' in navigator) || lock || document.visibilityState !== 'visible') return;
  try {
    lock = await navigator.wakeLock.request('screen');
    lock.addEventListener('release', () => {
      lock = null;
    });
  } catch {
    lock = null;
  }
}

/** Keeps the screen on during a game, where the browser allows it. */
export function keepAwake(): void {
  wanted = true;
  void request();
}

document.addEventListener('visibilitychange', () => {
  if (wanted) void request();
});
