import type { Level, NumberQuestion, Question, Range } from '../../shared/types';
import type { LegacyQuestion } from './load';

const KNOWN_KEYS = new Set([
  'c', 'l', 't', 'q', 'x', 'o', 'a', 'ans', 'f', 'h', 'u', 'show', 'yr', 'hm', 'ms', 'mm', 'pk',
  'alt', 'acc', 'rej',
]);

/**
 * Renames the legacy short keys, value for value, without any check or truncation: a field
 * this function does not know is an error, so that nothing gets lost on the way.
 */
export function fromLegacyQuestion(q: LegacyQuestion): Question {
  const unknown = Object.keys(q).filter((key) => !KNOWN_KEYS.has(key));
  if (unknown.length) throw new Error(`Champs inconnus ${unknown.join(', ')} : ${String(q.q)}`);
  const common = {
    category: q.c as number,
    level: q.l as Level,
    text: q.q as string,
    explanation: q.x as string,
  };
  switch (q.t) {
    case 'qcm':
      return { ...common, type: 'qcm', options: q.o as string[], answerIndex: q.a as number };
    case 'txt':
      return {
        ...common,
        type: 'txt',
        accepted: q.acc as string[],
        rejected: q.rej as string[],
        display: q.show as string,
      };
    case 'num': {
      const question: NumberQuestion = {
        ...common,
        type: 'num',
        answer: q.ans as number,
        fullRange: q.f as Range,
        halfRange: q.h as Range,
        unit: q.u as string,
      };
      if (q.show !== undefined) question.display = q.show as string;
      if (q.yr) question.year = true;
      if (q.hm) question.hoursMinutes = true;
      if (q.ms) question.minutesSeconds = true;
      if (q.mm) question.inMillions = true;
      if (q.pk !== undefined) question.pileMargin = q.pk as number;
      if (q.alt !== undefined) {
        question.conversions = (q.alt as [number, string][]).map(([factor, label]) => ({
          factor,
          label,
        }));
      }
      return question;
    }
    default:
      throw new Error(`Type inconnu ${String(q.t)} : ${String(q.q)}`);
  }
}
