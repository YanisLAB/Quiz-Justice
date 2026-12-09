import { CATEGORY_COUNT, RESERVE_PER_CATEGORY, TRUE_FALSE_THEME_ID } from '../../shared/constants';
import type { Question, QuestionSlot } from '../../shared/types';
import type { StoredQuestion } from '../db/types';

export interface CategoryState {
  category: number;
  total: number;
  fresh: number;
  missing: number;
  slots: QuestionSlot[];
}

/** The usual make-up of a category: 3 easy, 4 medium, 3 hard; 5 choices, 3 numbers, 2 words. */
const USUAL_SLOTS: readonly QuestionSlot[] = [
  { level: 1, type: 'qcm' },
  { level: 1, type: 'qcm' },
  { level: 1, type: 'num' },
  { level: 2, type: 'qcm' },
  { level: 2, type: 'qcm' },
  { level: 2, type: 'num' },
  { level: 2, type: 'txt' },
  { level: 3, type: 'qcm' },
  { level: 3, type: 'num' },
  { level: 3, type: 'txt' },
];
const TRUE_FALSE_SLOTS = USUAL_SLOTS.map(({ level }): QuestionSlot => ({ level, type: 'qcm' }));

const slotOf = ({ level, type }: Question): QuestionSlot => ({ level, type });

const sameSlot = (a: QuestionSlot, b: QuestionSlot) => a.level === b.level && a.type === b.type;

/** `pool` without one matching slot for each of `taken`. */
function without(pool: readonly QuestionSlot[], taken: readonly QuestionSlot[]): QuestionSlot[] {
  const left = [...pool];
  for (const slot of taken) {
    const i = left.findIndex((other) => sameSlot(other, slot));
    if (i >= 0) left.splice(i, 1);
  }
  return left;
}

const latestFirst = (a: StoredQuestion, b: StoredQuestion) =>
  (b.lastPlayedAt ?? 0) - (a.lastPlayedAt ?? 0) || b.id - a.id;

/**
 * For each category: how many never-played questions are missing to reach 10, and their level
 * and type. A missing question replaces a played one with the same level and type, the most
 * recently played first. When fewer were played than are missing (a new theme), the usual
 * make-up of a category fills the rest.
 */
export function categoryStates(
  themeId: string,
  questions: readonly StoredQuestion[],
): CategoryState[] {
  const usual = themeId === TRUE_FALSE_THEME_ID ? TRUE_FALSE_SLOTS : USUAL_SLOTS;
  return Array.from({ length: CATEGORY_COUNT }, (_, category) => {
    const inCategory = questions.filter((q) => q.question.category === category);
    const fresh = inCategory.filter((q) => q.playCount === 0);
    const missing = Math.max(0, RESERVE_PER_CATEGORY - fresh.length);
    const replaced = inCategory
      .filter((q) => q.playCount > 0)
      .sort(latestFirst)
      .slice(0, missing)
      .map((q) => slotOf(q.question));
    const kept = [...fresh.map((q) => slotOf(q.question)), ...replaced];
    const slots = [...replaced, ...without(usual, kept).slice(0, missing - replaced.length)];
    return { category, total: inCategory.length, fresh: fresh.length, missing, slots };
  });
}

/** A theme is playable once every category has 10 questions; until then it is « en préparation ». */
export const isReady = (totals: readonly number[]): boolean =>
  totals.length === CATEGORY_COUNT && totals.every((total) => total >= RESERVE_PER_CATEGORY);
