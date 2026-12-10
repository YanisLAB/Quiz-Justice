import { randomBytes } from 'node:crypto';
import { MIX_THEME_ID } from '../../shared/constants';
import { MIX_THEME_DESCRIPTION, MIX_THEME_NAME } from '../../shared/labels';
import { MYSTERY_CHOICE, type ThemeView } from '../../shared/protocol';
import type { Repositories } from '../db/repositories';
import type { Theme } from '../db/types';
import type { Random } from '../random';
import type { Reserve } from '../reserve/service';
import { ensure } from './errors';
import { selectTheme, startGame, type GameSetup } from './lobby';
import type { ActionContext, RoomState, Selection } from './types';

const themeView = ({ id, name, description, categories }: Theme): ThemeView => ({
  id,
  name,
  description,
  categories,
});

const mixView = (categories: string[]): ThemeView => ({
  id: MIX_THEME_ID,
  name: MIX_THEME_NAME,
  description: MIX_THEME_DESCRIPTION,
  categories,
});

/** A theme id, « mystery » or « mix »: only among the themes that can be played. */
export function chooseTheme(state: RoomState, choice: string, reserve: Reserve): void {
  const playable = reserve.playableThemes();
  ensure(playable.length, 'theme_unavailable');
  if (choice === MYSTERY_CHOICE) return selectTheme(state, { kind: 'mystery' }, null);
  if (choice === MIX_THEME_ID) {
    return selectTheme(state, { kind: 'mix' }, mixView(playable.map((theme) => theme.name)));
  }
  const theme = playable.find((candidate) => candidate.id === choice);
  ensure(theme, 'theme_unavailable');
  selectTheme(state, { kind: 'theme', themeId: theme.id }, themeView(theme));
}

function drawGame(
  selection: Selection,
  count: number,
  random: Random,
  { reserve, repos }: { reserve: Reserve; repos: Repositories },
): GameSetup | null {
  const id = `g-${randomBytes(9).toString('base64url')}`;
  if (selection.kind === 'mix') {
    const drawn = reserve.drawMix(count, random);
    if (!drawn) return null;
    const theme = mixView(drawn.categories);
    return { id, themeId: MIX_THEME_ID, theme, mystery: false, questions: drawn.questions };
  }
  const theme =
    selection.kind === 'mystery'
      ? reserve.pickMystery(random)
      : repos.themes.get(selection.themeId);
  const drawn = theme && reserve.drawTheme(theme.id, random);
  if (!theme || !drawn) return null;
  const mystery = selection.kind === 'mystery';
  return { id, themeId: theme.id, theme: themeView(theme), mystery, questions: drawn.questions };
}

/** The cards are drawn at the start: the reserve may have changed since the choice. */
export function beginGame(
  state: RoomState,
  context: ActionContext,
  sources: { reserve: Reserve; repos: Repositories },
): void {
  ensure(state.phase === 'lobby', 'wrong_phase');
  ensure(state.selection, 'no_theme');
  const setup = drawGame(state.selection, state.settings.questionCount, context.random, sources);
  ensure(setup, 'theme_unavailable');
  startGame(state, setup, context.online, context.now, context.random);
}
