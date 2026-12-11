import type { DatabaseSync, SQLOutputValue } from 'node:sqlite';
import { normalize } from '../../shared/grading/normalize';
import type { Question } from '../../shared/types';
import { transaction } from './transaction';
import type { Origin, StoredQuestion } from './types';

type Row = Record<string, SQLOutputValue>;

export interface QuestionMeta {
  origin: Origin;
  addedAt: number;
  playCount?: number;
  lastPlayedAt?: number | null;
}

/** Questions per category of a theme, and how many were never played. */
export interface CategoryCount {
  themeId: string;
  category: number;
  total: number;
  fresh: number;
}

export function toStored(row: Row): StoredQuestion {
  const data = JSON.parse(String(row.data)) as object;
  const question = {
    ...data,
    category: Number(row.category),
    level: Number(row.level),
    type: String(row.type),
    text: String(row.text),
    explanation: String(row.explanation),
  } as Question;
  return {
    id: Number(row.id),
    themeId: String(row.theme_id),
    question,
    origin: String(row.origin) as Origin,
    addedAt: Number(row.added_at),
    playCount: Number(row.play_count),
    lastPlayedAt: row.last_played_at == null ? null : Number(row.last_played_at),
  };
}

export function createQuestionRepository(db: DatabaseSync) {
  const listAll = db.prepare('SELECT * FROM questions ORDER BY id');
  const listByTheme = db.prepare('SELECT * FROM questions WHERE theme_id = ? ORDER BY id');
  const byKey = db.prepare('SELECT * FROM questions WHERE theme_id = ? AND norm_key = ?');
  const themeIds = db.prepare(
    'SELECT DISTINCT theme_id FROM questions WHERE id IN (SELECT value FROM json_each(?))',
  );
  const counts = db.prepare(
    `SELECT theme_id, category, COUNT(*) AS total, SUM(play_count = 0) AS fresh
     FROM questions GROUP BY theme_id, category`,
  );
  const insert = db.prepare(
    `INSERT INTO questions (theme_id, category, level, type, text, data, explanation, norm_key,
                            origin, added_at, play_count, last_played_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
     ON CONFLICT (theme_id, norm_key) DO NOTHING
     RETURNING id`,
  );
  const played = db.prepare(
    'UPDATE questions SET play_count = play_count + 1, last_played_at = ? WHERE id = ?',
  );
  const mergePlay = db.prepare(
    `UPDATE questions SET
       play_count = MAX(play_count, $count),
       last_played_at = CASE
         WHEN $at IS NULL THEN last_played_at
         WHEN last_played_at IS NULL THEN $at
         ELSE MAX(last_played_at, $at) END
     WHERE id = $id`,
  );

  return {
    listAll: (): StoredQuestion[] => listAll.all().map(toStored),

    listByTheme: (themeId: string): StoredQuestion[] => listByTheme.all(themeId).map(toStored),

    /** The question of this theme with the same text, give or take case, accents and punctuation. */
    findByText(themeId: string, text: string): StoredQuestion | null {
      const row = byKey.get(themeId, normalize(text));
      return row ? toStored(row) : null;
    },

    /** The themes these questions belong to. */
    themeIdsOf: (ids: readonly number[]): string[] =>
      themeIds.all(JSON.stringify(ids)).map((row) => String(row.theme_id)),

    counts: (): CategoryCount[] =>
      counts.all().map((row) => ({
        themeId: String(row.theme_id),
        category: Number(row.category),
        total: Number(row.total),
        fresh: Number(row.fresh),
      })),

    /** Adds a question, unless the theme already has it: then returns null. */
    insert(themeId: string, question: Question, meta: QuestionMeta): number | null {
      const { category, level, type, text, explanation, ...data } = question;
      const row = insert.get(
        themeId,
        category,
        level,
        type,
        text,
        JSON.stringify(data),
        explanation,
        normalize(text),
        meta.origin,
        meta.addedAt,
        meta.playCount ?? 0,
        meta.lastPlayedAt ?? null,
      );
      return row ? Number(row.id) : null;
    },

    markPlayed(ids: readonly number[], at: number): void {
      transaction(db, () => {
        for (const id of ids) played.run(at, id);
      });
    },

    /** Keeps the highest play count and the latest play date of both. */
    mergePlayState(id: number, playCount: number, lastPlayedAt: number | null): void {
      mergePlay.run({ id, count: playCount, at: lastPlayedAt });
    },
  };
}

export type QuestionRepository = ReturnType<typeof createQuestionRepository>;
