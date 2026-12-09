import type { ImportReport } from '../../shared/types';
import type { Repositories } from '../db/repositories';
import type { GameRecord } from '../db/types';
import { emptyReport, listOf, placeTheme } from './common';
import { EXPORT_VERSION } from './export';
import {
  isCount,
  isFields,
  isText,
  readOrigin,
  readPlayers,
  readQuestion,
  readThemeFields,
  readTimestamp,
} from './format';

type ThemeOf = (id: unknown) => string | undefined;

function readGame(input: unknown, themeOf: ThemeOf, repos: Repositories): GameRecord | null {
  if (!isFields(input)) return null;
  const { id, roomCode = null, themeId, themeName, startedAt, endedAt = null } = input;
  if (typeof id !== 'string' || !/^[\w:.-]{1,100}$/.test(id)) return null;
  if (!isText(themeId, 64) || !isText(themeName, 80, true)) return null;
  if (roomCode !== null && !isText(roomCode, 8)) return null;
  const start = readTimestamp(startedAt);
  const end = endedAt === null ? null : readTimestamp(endedAt);
  if (start === null || (endedAt !== null && end === null)) return null;
  const players = readPlayers(input.players);
  if (!players || !Array.isArray(input.questions)) return null;
  const questionIds = input.questions.flatMap((ref: unknown) => {
    if (!Array.isArray(ref) || typeof ref[1] !== 'string') return [];
    const theme = themeOf(ref[0]);
    const question = theme ? repos.questions.findByText(theme, ref[1]) : null;
    return question ? [question.id] : [];
  });
  return {
    id,
    roomCode,
    themeId: themeOf(themeId) ?? themeId,
    themeName,
    mystery: input.mystery === true,
    startedAt: start,
    endedAt: end,
    players,
    questionIds,
    source: input.source === 'legacy' ? 'legacy' : 'live',
  };
}

/**
 * Imports a file written by our export. Existing themes and questions are kept: a question
 * already there only takes the higher play count and the later play date.
 */
export function importOwnFormat(
  repos: Repositories,
  file: Record<string, unknown>,
  now: number,
): ImportReport | null {
  if (!isCount(file.version) || file.version > EXPORT_VERSION) return null;
  const report = emptyReport();
  const themeIds = new Map<string, string>();
  for (const item of listOf(file.themes)) {
    const fields = readThemeFields(item);
    if (!fields || !isFields(item)) {
      report.ignored++;
      continue;
    }
    const createdAt = readTimestamp(item.createdAt) ?? now;
    const placed = placeTheme(repos, { ...fields, base: item.base === true, createdAt });
    themeIds.set(fields.id, placed.id);
    if (placed.created) report.themes++;
  }

  const themeOf: ThemeOf = (id) =>
    typeof id === 'string' ? (themeIds.get(id) ?? repos.themes.get(id)?.id) : undefined;

  for (const item of listOf(file.questions)) {
    const question = readQuestion(item);
    const themeId = isFields(item) ? themeOf(item.themeId) : undefined;
    if (!question || !themeId || !isFields(item)) {
      report.ignored++;
      continue;
    }
    const playCount = isCount(item.playCount) ? item.playCount : 0;
    const lastPlayedAt = readTimestamp(item.lastPlayedAt);
    const origin = readOrigin(item.origin) ?? 'imported';
    const addedAt = readTimestamp(item.addedAt) ?? now;
    const meta = { origin, addedAt, playCount, lastPlayedAt };
    if (repos.questions.insert(themeId, question, meta) !== null) {
      report.questions++;
      continue;
    }
    const existing = repos.questions.findByText(themeId, question.text);
    if (existing && existing.playCount === 0 && playCount > 0) report.played++;
    else report.ignored++;
    if (existing) repos.questions.mergePlayState(existing.id, playCount, lastPlayedAt);
  }

  for (const item of listOf(file.games)) {
    const game = readGame(item, themeOf, repos);
    if (game && repos.games.insert(game)) report.games++;
    else report.ignored++;
  }
  return report;
}
