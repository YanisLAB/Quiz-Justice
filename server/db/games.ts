import type { DatabaseSync, SQLOutputValue } from 'node:sqlite';
import type { GamePlayer, GameRecord } from './types';

type Row = Record<string, SQLOutputValue>;

const toGame = (row: Row): GameRecord => ({
  id: String(row.id),
  roomCode: row.room_code == null ? null : String(row.room_code),
  themeId: String(row.theme_id),
  themeName: String(row.theme_name),
  mystery: row.mystery === 1,
  startedAt: Number(row.started_at),
  endedAt: row.ended_at == null ? null : Number(row.ended_at),
  players: JSON.parse(String(row.players)) as GamePlayer[],
  questionIds: JSON.parse(String(row.question_ids)) as number[],
  source: row.source === 'legacy' ? 'legacy' : 'live',
});

export function createGameRepository(db: DatabaseSync) {
  const listAll = db.prepare('SELECT * FROM games ORDER BY started_at, id');
  const lastByTheme = db.prepare(
    'SELECT theme_id, MAX(started_at) AS last FROM games GROUP BY theme_id',
  );
  const columns = `INSERT INTO games (id, room_code, theme_id, theme_name, mystery, started_at,
                                       ended_at, players, question_ids, source)
                   VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`;
  const insert = db.prepare(`${columns} ON CONFLICT (id) DO NOTHING`);
  const upsert = db.prepare(
    `${columns} ON CONFLICT (id) DO UPDATE SET
       theme_id = excluded.theme_id, theme_name = excluded.theme_name,
       ended_at = excluded.ended_at, players = excluded.players,
       question_ids = excluded.question_ids`,
  );
  const values = (game: GameRecord) =>
    [
      game.id,
      game.roomCode,
      game.themeId,
      game.themeName,
      game.mystery ? 1 : 0,
      game.startedAt,
      game.endedAt,
      JSON.stringify(game.players),
      JSON.stringify(game.questionIds),
      game.source,
    ] as const;

  return {
    listAll: (): GameRecord[] => listAll.all().map(toGame),

    /** Date of the last game on each theme (« mix » counts as its own theme). */
    lastPlayedByTheme(): Map<string, number> {
      return new Map(lastByTheme.all().map((row) => [String(row.theme_id), Number(row.last)]));
    },

    /** Records a game, unless one with the same id exists: returns whether it was added. */
    insert(game: GameRecord): boolean {
      return Number(insert.run(...values(game)).changes) > 0;
    },

    /** Records a game being played, or updates it: scores change until the ranking. */
    save(game: GameRecord): void {
      upsert.run(...values(game));
    },
  };
}

export type GameRepository = ReturnType<typeof createGameRepository>;
