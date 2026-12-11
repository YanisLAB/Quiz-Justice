import type { DatabaseSync, SQLOutputValue } from 'node:sqlite';
import { normalize } from '../../shared/grading/normalize';
import type { Theme } from './types';

type Row = Record<string, SQLOutputValue>;

const toTheme = (row: Row): Theme => ({
  id: String(row.id),
  name: String(row.name),
  description: String(row.description),
  categories: JSON.parse(String(row.categories)) as string[],
  base: row.is_base === 1,
  position: Number(row.position),
  createdAt: Number(row.created_at),
});

export function createThemeRepository(db: DatabaseSync) {
  const list = db.prepare('SELECT * FROM themes ORDER BY position, id');
  const byId = db.prepare('SELECT * FROM themes WHERE id = ?');
  const byNameKey = db.prepare('SELECT * FROM themes WHERE name_key = ?');
  const lastPosition = db.prepare('SELECT MAX(position) AS last FROM themes');
  const remove = db.prepare('DELETE FROM themes WHERE id = ? AND is_base = 0');
  const insert = db.prepare(
    `INSERT INTO themes (id, name, name_key, description, categories, is_base, position, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
  );

  return {
    list: (): Theme[] => list.all().map(toTheme),

    get(id: string): Theme | null {
      const row = byId.get(id);
      return row ? toTheme(row) : null;
    },

    /** The theme whose name only differs by case, accents or punctuation. */
    findByName(name: string): Theme | null {
      const row = byNameKey.get(normalize(name));
      return row ? toTheme(row) : null;
    },

    nextPosition(): number {
      const last = lastPosition.get()?.last;
      return last == null ? 0 : Number(last) + 1;
    },

    insert(theme: Theme): void {
      insert.run(
        theme.id,
        theme.name,
        normalize(theme.name),
        theme.description,
        JSON.stringify(theme.categories),
        theme.base ? 1 : 0,
        theme.position,
        theme.createdAt,
      );
    },

    /** Deletes a custom theme and, by cascade, its questions. Base themes stay. */
    remove(id: string): boolean {
      return remove.run(id).changes > 0;
    },
  };
}

export type ThemeRepository = ReturnType<typeof createThemeRepository>;
