import { formatNumber } from '../format';
import { GRADE_REASONS, TOLERANCE } from '../labels';
import type { GradeResult, NumberQuestion, Question } from '../types';
import { gradeNumber } from './number';
import { gradeText } from './text';

/** `null`: no answer sent; empty string: the player passed. A choice answer is the original option index. */
export function grade(question: Question, raw: string | null): GradeResult {
  if (raw == null) return { points: 0, why: GRADE_REASONS.noAnswer };
  if (raw === '') return { points: 0, why: GRADE_REASONS.skipped };
  if (question.type === 'qcm') {
    return Number(raw) === question.answerIndex
      ? { points: 1, why: GRADE_REASONS.right }
      : { points: 0, why: GRADE_REASONS.wrong };
  }
  return question.type === 'num' ? gradeNumber(raw, question) : gradeText(raw, question);
}

/** What the player answered, as shown at the reveal. */
export function givenAnswer(question: Question, raw: string): string {
  return question.type === 'qcm' ? (question.options[Number(raw)] ?? '?') : raw;
}

const formatValue = (value: number, question: NumberQuestion) =>
  formatNumber(value, { year: question.year });

export function correctAnswer(question: Question): string {
  switch (question.type) {
    case 'qcm':
      return question.options[question.answerIndex];
    case 'num':
      return (
        question.display ||
        formatValue(question.answer, question) + (question.unit ? ` ${question.unit}` : '')
      );
    case 'txt':
      return question.display;
  }
}

export function toleranceText(question: Question): string {
  if (question.type === 'txt') return TOLERANCE.text;
  if (question.type !== 'num') return '';
  const unit = question.unit ? `\u00a0${question.unit}` : '';
  const [fullMin, fullMax] = question.fullRange;
  const [halfMin, halfMax] = question.halfRange;
  const format = (value: number) => formatValue(value, question);
  const full =
    fullMin === fullMax
      ? TOLERANCE.exact(format(fullMin) + unit)
      : TOLERANCE.full(format(fullMin), format(fullMax) + unit);
  const half =
    halfMin === fullMin && halfMax === fullMax
      ? ''
      : TOLERANCE.half(format(halfMin), format(halfMax) + unit);
  return TOLERANCE.sentence(full, half, fullMin !== fullMax);
}
