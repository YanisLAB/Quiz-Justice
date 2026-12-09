import type { ImportReport } from '../../shared/types';
import type { Repositories } from '../db/repositories';
import type { Theme } from '../db/types';

export const emptyReport = (): ImportReport => ({
  themes: 0,
  questions: 0,
  played: 0,
  games: 0,
  ignored: 0,
});

export const listOf = (value: unknown): unknown[] => (Array.isArray(value) ? value : []);

/**
 * The id under which an imported theme lives: the theme with the same id, else the one with the
 * same name, else the theme itself, created at the end of the list.
 */
export function placeTheme(
  repos: Repositories,
  theme: Omit<Theme, 'position'>,
): { id: string; created: boolean } {
  const existing = repos.themes.get(theme.id) ?? repos.themes.findByName(theme.name);
  if (existing) return { id: existing.id, created: false };
  repos.themes.insert({ ...theme, position: repos.themes.nextPosition() });
  return { id: theme.id, created: true };
}
