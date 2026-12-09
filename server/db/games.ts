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
  const insert = db.prepare(
    `INSERT INTO games (id, room_code, theme_id, theme_name, mystery, started_at, ended_at,
                        players, question_ids, source)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
     ON CONFLICT (id) DO NOTHING`,
  );

  return {
    listAll: (): GameRecord[] => listAll.all().map(toGame),

    /** Date of the last game on each theme (« mix » counts as its own theme). */
    lastPlayedByTheme(): Map<string, number> {
      return new Map(lastByTheme.all().map((row) => [String(row.theme_id), Number(row.last)]));
    },

    /** Records a game, unless one with the same id exists: returns whether it was added. */
    insert(game: GameRecord): boolean {
      const { changes } = insert.run(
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
      );
      return Number(changes) > 0;
    },
  };
}

export type GameRepository = ReturnType<typeof createGameRepository>;
