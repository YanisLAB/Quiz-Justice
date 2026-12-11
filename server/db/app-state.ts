import type { DatabaseSync } from 'node:sqlite';

/** Small values the server keeps across restarts, as JSON. */
export function createAppStateRepository(db: DatabaseSync) {
  const get = db.prepare('SELECT value FROM app_state WHERE key = ?');
  const set = db.prepare(
    `INSERT INTO app_state (key, value) VALUES (?, ?)
     ON CONFLICT (key) DO UPDATE SET value = excluded.value`,
  );

  return {
    get(key: string): unknown {
      const row = get.get(key);
      if (!row) return null;
      try {
        return JSON.parse(String(row.value)) as unknown;
      } catch {
        return null;
      }
    },

    set(key: string, value: unknown): void {
      set.run(key, JSON.stringify(value));
    },
  };
}

export type AppStateRepository = ReturnType<typeof createAppStateRepository>;
