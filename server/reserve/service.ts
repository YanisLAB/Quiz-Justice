import { CATEGORY_COUNT, RESERVE_PER_CATEGORY } from '../../shared/constants';
import type { Question, ThemeReserve, ThemeSummary } from '../../shared/types';
import type { Repositories } from '../db/repositories';
import type { StoredQuestion, Theme } from '../db/types';
import { pickOne, type Random } from '../random';
import { drawMix, drawThemeGrid } from './draw';
import { categoryStates, isReady } from './missing';

export interface GameQuestion {
  /** The stored question, to count it as played once revealed. */
  id: number;
  /** In a mix, its category is the index of its theme. */
  question: Question;
  /** In a mix, the name of its category within its theme. */
  subcategory?: string;
}

export interface DrawnGame {
  /** Category names; the theme names in a mix. */
  categories: string[];
  questions: GameQuestion[];
}

const perCategory = (count: (category: number) => number) =>
  Array.from({ length: CATEGORY_COUNT }, (_, category) => count(category));

const totalsOf = (questions: readonly StoredQuestion[]) =>
  perCategory((c) => questions.filter((q) => q.question.category === c).length);

export function createReserve(repos: Repositories) {
  function categoryCounts() {
    const counts = repos.questions.counts();
    return (themeId: string, field: 'total' | 'fresh') =>
      perCategory(
        (c) => counts.find((row) => row.themeId === themeId && row.category === c)?.[field] ?? 0,
      );
  }

  /** Themes that can be played, in display order: the others are « en préparation ». */
  function playableThemes(): Theme[] {
    const counts = categoryCounts();
    return repos.themes.list().filter((theme) => isReady(counts(theme.id, 'total')));
  }

  return {
    playableThemes,

    /** The theme cards; `generating` gives the questions being written for each theme. */
    summaries(generating: ReadonlyMap<string, number> = new Map()): ThemeSummary[] {
      const counts = categoryCounts();
      const lastPlayed = repos.games.lastPlayedByTheme();
      return repos.themes.list().map(({ id, name, description, categories, base }) => {
        const fresh = counts(id, 'fresh');
        return {
          id,
          name,
          description,
          categories,
          base,
          ready: isReady(counts(id, 'total')),
          fresh: fresh.reduce((sum, n) => sum + Math.min(n, RESERVE_PER_CATEGORY), 0),
          missing: fresh.reduce((sum, n) => sum + Math.max(0, RESERVE_PER_CATEGORY - n), 0),
          generating: generating.get(id) ?? 0,
          lastPlayedAt: lastPlayed.get(id) ?? null,
        };
      });
    },

    reserve(themeId: string): ThemeReserve | null {
      const theme = repos.themes.get(themeId);
      if (!theme) return null;
      const states = categoryStates(theme.id, repos.questions.listByTheme(theme.id));
      return {
        themeId: theme.id,
        ready: isReady(states.map((state) => state.total)),
        categories: states.map(({ category, total, fresh, missing, slots }) => ({
          name: theme.categories[category],
          total,
          fresh,
          missing,
          slots,
        })),
      };
    },

    /** The 50 cards of a game on this theme, or null if it is unknown or not ready. */
    drawTheme(themeId: string, random: Random = Math.random): DrawnGame | null {
      const theme = repos.themes.get(themeId);
      const questions = theme ? repos.questions.listByTheme(theme.id) : [];
      if (!theme || !isReady(totalsOf(questions))) return null;
      const cards = drawThemeGrid(questions, random);
      return {
        categories: theme.categories,
        questions: cards.map(({ id, question }) => ({ id, question })),
      };
    },

    /** `count` questions from every playable theme, or null if none is. */
    drawMix(count: number, random: Random = Math.random): DrawnGame | null {
      const themes = playableThemes();
      if (!themes.length) return null;
      const pools = themes.map((theme) => repos.questions.listByTheme(theme.id));
      return {
        categories: themes.map((theme) => theme.name),
        questions: drawMix(pools, count, random).map(({ themeIndex, question: stored }) => ({
          id: stored.id,
          question: { ...stored.question, category: themeIndex },
          subcategory: themes[themeIndex].categories[stored.question.category],
        })),
      };
    },

    pickMystery: (random: Random = Math.random): Theme | null =>
      pickOne(playableThemes(), random) ?? null,

    /** Counts revealed questions as played: only they leave the reserve. */
    markPlayed(questionIds: readonly number[], at: number): void {
      repos.questions.markPlayed(questionIds, at);
    },
  };
}

export type Reserve = ReturnType<typeof createReserve>;
