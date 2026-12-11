import { QUESTIONS_PER_REQUEST } from '../../shared/generation';
import type { CategoryNeed } from '../../shared/prompts';
import type { Question, QuestionSlot, ThemeReserve } from '../../shared/types';

/** The categories that miss never-played questions, with the level and type of each. */
export const needsOf = (reserve: ThemeReserve): CategoryNeed[] =>
  reserve.categories
    .map(({ slots }, category) => ({ category, slots }))
    .filter((need) => need.slots.length > 0);

/**
 * Splits the needs into requests of `max` questions at most, as even as possible: 30 questions
 * make 2 requests of 15, not 25 and 5.
 */
export function splitNeeds(
  needs: readonly CategoryNeed[],
  max = QUESTIONS_PER_REQUEST,
): CategoryNeed[][] {
  const flat = needs.flatMap(({ category, slots }) => slots.map((slot) => ({ category, slot })));
  const parts = Math.ceil(flat.length / max);
  const requests: CategoryNeed[][] = [];
  let start = 0;
  for (let part = 0; part < parts; part++) {
    const size = Math.floor(flat.length / parts) + (part < flat.length % parts ? 1 : 0);
    const chunk = flat.slice(start, start + size);
    start += size;
    const byCategory = new Map<number, QuestionSlot[]>();
    for (const { category, slot } of chunk) {
      byCategory.set(category, [...(byCategory.get(category) ?? []), slot]);
    }
    requests.push([...byCategory].map(([category, slots]) => ({ category, slots })));
  }
  return requests;
}

const fits = (question: Question, slot: QuestionSlot) =>
  question.level === slot.level && question.type === slot.type;

/**
 * At most as many questions per category as it misses. Those with the requested level and type
 * come first; the others still fill a gap, since the AI does not always follow the breakdown.
 */
export function keepForNeeds(
  questions: readonly Question[],
  needs: readonly CategoryNeed[],
): Question[] {
  return needs.flatMap(({ category, slots }) => {
    const candidates = questions.filter((question) => question.category === category);
    const kept: Question[] = [];
    for (const slot of slots) {
      const match = candidates.find((question) => !kept.includes(question) && fits(question, slot));
      if (match) kept.push(match);
    }
    for (const question of candidates) {
      if (kept.length >= slots.length) break;
      if (!kept.includes(question)) kept.push(question);
    }
    return kept;
  });
}
