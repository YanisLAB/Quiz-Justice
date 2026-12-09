import { GRADE_REASONS } from '../labels';
import type { GradeResult, TextQuestion } from '../types';
import { levenshtein, normalize, typoThreshold } from './normalize';

export interface Nearest {
  distance: number;
  /** The normalized candidate at that distance. */
  match: string;
}

/** Closest candidate to a normalized answer; a candidate of 3+ letters found as a whole word counts as exact. */
export function nearest(answer: string, candidates: readonly string[] = []): Nearest {
  let distance = Infinity;
  let match = '';
  for (const candidate of candidates) {
    const expected = normalize(candidate);
    if (!expected) continue;
    const d =
      expected.length >= 3 && new RegExp(`\\b${expected}\\b`).test(answer)
        ? 0
        : levenshtein(answer, expected);
    if (d < distance) {
      distance = d;
      match = expected;
    }
  }
  return { distance, match };
}

export function gradeText(raw: string, question: TextQuestion): GradeResult {
  const answer = normalize(raw);
  if (!answer) return { points: 0, why: GRADE_REASONS.noAnswer };
  const accepted = nearest(answer, question.accepted);
  const rejected = nearest(answer, question.rejected);
  if (
    accepted.distance <= typoThreshold(accepted.match.length) &&
    accepted.distance < rejected.distance
  ) {
    return {
      points: 1,
      why: accepted.distance === 0 ? GRADE_REASONS.right : GRADE_REASONS.typo,
    };
  }
  return { points: 0, why: GRADE_REASONS.wrong };
}
