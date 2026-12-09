import { CATEGORY_COUNT, RESERVE_PER_CATEGORY } from '../../shared/constants';
import type { StoredQuestion } from '../db/types';
import { shuffle, type Random } from '../random';

/** Never-played questions first, in random order, then the least recently played. */
export function freshFirst(questions: readonly StoredQuestion[], random: Random): StoredQuestion[] {
  const fresh = questions.filter((q) => q.playCount === 0);
  const played = shuffle(
    questions.filter((q) => q.playCount > 0),
    random,
  ).sort((a, b) => (a.lastPlayedAt ?? 0) - (b.lastPlayedAt ?? 0));
  return [...shuffle(fresh, random), ...played];
}

/** The 50 cards of a game on one theme: 10 per category, in random order. */
export function drawThemeGrid(
  questions: readonly StoredQuestion[],
  random: Random,
): StoredQuestion[] {
  const cards = Array.from({ length: CATEGORY_COUNT }, (_, category) =>
    freshFirst(
      questions.filter((q) => q.question.category === category),
      random,
    ).slice(0, RESERVE_PER_CATEGORY),
  ).flat();
  return shuffle(cards, random);
}

export interface MixCard {
  /** Index of the question's theme among the mixed themes. */
  themeIndex: number;
  question: StoredQuestion;
}

/**
 * `count` questions spread evenly over the themes; the remainder goes to themes drawn at
 * random, one extra question each.
 */
export function drawMix(
  themes: readonly (readonly StoredQuestion[])[],
  count: number,
  random: Random,
): MixCard[] {
  if (!themes.length) return [];
  const share = Math.floor(count / themes.length);
  const extra = new Set(shuffle([...themes.keys()], random).slice(0, count % themes.length));
  const cards = themes.flatMap((questions, themeIndex) =>
    freshFirst(questions, random)
      .slice(0, share + (extra.has(themeIndex) ? 1 : 0))
      .map((question) => ({ themeIndex, question })),
  );
  return shuffle(cards, random);
}
