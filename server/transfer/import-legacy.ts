import { CATEGORY_COUNT, MIX_THEME_ID } from '../../shared/constants';
import { MIX_THEME_NAME } from '../../shared/labels';
import { questionKey } from '../../shared/question-key';
import type { ImportReport } from '../../shared/types';
import { cleanCategories, parseQuestion } from '../../shared/validate';
import type { Repositories } from '../db/repositories';
import type { Theme } from '../db/types';
import { emptyReport, listOf, placeTheme } from './common';
import { isFields, readTimestamp } from './format';

/** The localStorage keys of the old site that are worth importing. */
const LEGACY_KEYS = ['qz-themes', 'qz-sets', 'qz-hist', 'qz-pq'];

export const isLegacyData = (input: unknown): input is Record<string, unknown> =>
  isFields(input) && LEGACY_KEYS.some((key) => key in input);

/** localStorage keeps JSON strings: they are accepted as copied, or already parsed. */
function read(input: Record<string, unknown>, key: string): unknown {
  const value = input[key];
  if (typeof value !== 'string') return value;
  try {
    return JSON.parse(value);
  } catch {
    return null;
  }
}

function legacyTheme(input: unknown, now: number): Omit<Theme, 'position'> | null {
  if (!isFields(input) || typeof input.id !== 'string' || typeof input.name !== 'string') {
    return null;
  }
  const name = input.name.trim().slice(0, 40);
  const categories = cleanCategories(input.cats);
  if (!name || categories.length !== CATEGORY_COUNT || !/^[\w-]{1,64}$/.test(input.id)) {
    return null;
  }
  return {
    id: input.id,
    name,
    description: String(input.desc ?? '')
      .trim()
      .slice(0, 300),
    categories,
    base: false,
    createdAt: readTimestamp(input.created) ?? now,
  };
}

/**
 * Imports the old site's data: custom themes, generated series (their questions join the
 * reserve of their theme), history, and played questions (« qz-pq », matched by key).
 * Questions come from an AI, so they go through the same checks as a pasted answer.
 */
export function importLegacy(
  repos: Repositories,
  input: Record<string, unknown>,
  now: number,
): ImportReport {
  const report = emptyReport();
  const themeIds = new Map<string, string>();
  for (const item of listOf(read(input, 'qz-themes'))) {
    const theme = legacyTheme(item, now);
    if (!theme) {
      report.ignored++;
      continue;
    }
    const placed = placeTheme(repos, theme);
    themeIds.set(theme.id, placed.id);
    if (placed.created) report.themes++;
  }
  const themeOf = (id: unknown) =>
    typeof id === 'string' ? (themeIds.get(id) ?? repos.themes.get(id)?.id) : undefined;

  const sets = read(input, 'qz-sets');
  for (const set of isFields(sets) ? Object.values(sets) : []) {
    const items = isFields(set) ? listOf(set.qs) : [];
    const themeId = isFields(set) ? themeOf(set.theme) : undefined;
    const addedAt = (isFields(set) && readTimestamp(set.created)) || now;
    for (const item of items) {
      const question = themeId ? parseQuestion(item, -1) : null;
      const valid = themeId && question && question.category < CATEGORY_COUNT;
      if (
        valid &&
        repos.questions.insert(themeId, question, { origin: 'imported', addedAt }) !== null
      ) {
        report.questions++;
      } else {
        report.ignored++;
      }
    }
  }

  const lastGame = new Map<string, number>();
  for (const item of listOf(read(input, 'qz-hist'))) {
    const at = isFields(item) ? readTimestamp(item.at) : null;
    if (!isFields(item) || typeof item.theme !== 'string' || at === null) {
      report.ignored++;
      continue;
    }
    const themeId = themeOf(item.theme) ?? item.theme;
    lastGame.set(themeId, Math.max(lastGame.get(themeId) ?? 0, at));
    const themeName =
      repos.themes.get(themeId)?.name ?? (themeId === MIX_THEME_ID ? MIX_THEME_NAME : themeId);
    const added = repos.games.insert({
      id: `legacy-${item.theme}-${at}`,
      roomCode: null,
      themeId,
      themeName,
      mystery: false,
      startedAt: at,
      endedAt: null,
      players: [],
      questionIds: [],
      source: 'legacy',
    });
    if (added) report.games++;
    else report.ignored++;
  }

  // The old site did not keep when a question was played: the theme's last game stands in.
  const playedKeys = new Set(listOf(read(input, 'qz-pq')).filter((key) => typeof key === 'string'));
  if (playedKeys.size) {
    for (const stored of repos.questions.listAll()) {
      if (stored.playCount > 0 || !playedKeys.has(questionKey(stored.question.text))) continue;
      repos.questions.mergePlayState(stored.id, 1, lastGame.get(stored.themeId) ?? now);
      report.played++;
    }
  }
  return report;
}
