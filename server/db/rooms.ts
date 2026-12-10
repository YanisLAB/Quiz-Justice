import type { DatabaseSync } from 'node:sqlite';

export interface StoredRoom {
  code: string;
  /** The room's state, as JSON. */
  state: string;
  updatedAt: number;
}

export function createRoomRepository(db: DatabaseSync) {
  const listAll = db.prepare('SELECT code, state, updated_at FROM rooms ORDER BY code');
  const save = db.prepare(
    `INSERT INTO rooms (code, state, updated_at) VALUES (?, ?, ?)
     ON CONFLICT (code) DO UPDATE SET state = excluded.state, updated_at = excluded.updated_at`,
  );
  const remove = db.prepare('DELETE FROM rooms WHERE code = ?');

  return {
    listAll: (): StoredRoom[] =>
      listAll.all().map((row) => ({
        code: String(row.code),
        state: String(row.state),
        updatedAt: Number(row.updated_at),
      })),

    save(room: StoredRoom): void {
      save.run(room.code, room.state, room.updatedAt);
    },

    remove(code: string): void {
      remove.run(code);
    },
  };
}
