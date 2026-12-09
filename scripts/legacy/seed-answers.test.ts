import { describe, expect, it } from 'vitest';
import { formatNumber } from '../../shared/format';
import { correctAnswer, grade } from '../../shared/grading/grade';
import type { Question } from '../../shared/types';
import { fromLegacyQuestion } from './convert';
import { loadLegacyData } from './load';

/**
 * Seed questions whose own right answer is not graded right. They are reported to the
 * organizer, not fixed here: the legacy site grades them the same way.
 */
const KNOWN_FAILURES = [
  // « meduse » is rejected and appears as a whole word in « meduse boite », so the rejection wins.
  'nature : « Quelle méduse australienne est considérée comme l\'animal le plus venimeux du monde ? » ← "meduse boite"',
];

/** The ways a player could write the right answer. */
function rightAnswers(question: Question): string[] {
  switch (question.type) {
    case 'qcm':
      return [String(question.answerIndex)];
    case 'num': {
      const formatted = formatNumber(question.answer, { year: question.year });
      return [String(question.answer), formatted, `${formatted} ${question.unit}`, correctAnswer(question)];
    }
    case 'txt':
      return [question.display, ...question.accepted];
  }
}

describe('seed questions', () => {
  const data = loadLegacyData();

  it('has 10 themes of 50 questions, 10 per category', () => {
    expect(data.themes).toHaveLength(10);
    for (const theme of data.themes) {
      const perCategory = [0, 1, 2, 3, 4].map(
        (c) => data.questions[theme.id].filter((q) => q.c === c).length,
      );
      expect(perCategory, theme.id).toEqual([10, 10, 10, 10, 10]);
    }
  });

  it('grades the right answer of each question as right', () => {
    const failures = data.themes.flatMap((theme) =>
      data.questions[theme.id].flatMap((legacy) => {
        const question = fromLegacyQuestion(legacy);
        return rightAnswers(question)
          .filter((raw) => grade(question, raw).points !== 1)
          .map((raw) => `${theme.id} : « ${question.text} » ← ${JSON.stringify(raw)}`);
      }),
    );
    expect(failures).toEqual(KNOWN_FAILURES);
  });
});
