import { formatNumber } from '../../shared/format';
import { correctAnswer, toleranceText } from '../../shared/grading/grade';
import type { Level, NumberQuestion, Question, QuestionType } from '../../shared/types';

export interface ReviewEntry {
  id: number;
  themeName: string;
  categoryName: string;
  question: Question;
  addedAt: number;
  playCount: number;
}

const LEVELS: Record<Level, string> = { 1: 'facile', 2: 'moyenne', 3: 'difficile' };
const TYPES: Record<QuestionType, string> = {
  qcm: 'QCM',
  num: 'réponse en chiffres',
  txt: 'réponse en un ou deux mots',
};

const date = (time: number) =>
  new Date(time).toLocaleString('fr-FR', { dateStyle: 'short', timeStyle: 'short' });

const played = (count: number) => (count ? `jouée ${count} fois` : 'jamais jouée');

const list = (values: readonly string[]) => (values.length ? values.join(' · ') : '(aucune)');

/** What the grading does with a number beyond its ranges: conversions, millions, « Pile ». */
function numberDetails(question: NumberQuestion): string[] {
  const value = (number: number) => formatNumber(number, { year: question.year });
  const details = [
    question.year && 'année',
    question.hoursMinutes && 'heures-minutes',
    question.minutesSeconds && 'minutes-secondes',
    question.inMillions && 'en millions (100 000 et plus divisé par un million)',
    question.pileMargin !== undefined && `marge du bonus « Pile » : ${value(question.pileMargin)}`,
    ...(question.conversions ?? []).map(
      ({ factor, label }) =>
        `aussi lu × ${formatNumber(factor)}${label.trim() ? ` (${label.trim()})` : ''}`,
    ),
  ];
  return details.filter((detail): detail is string => Boolean(detail));
}

function answerLines(question: Question): string[] {
  switch (question.type) {
    case 'qcm':
      return [
        'Options :',
        ...question.options.map(
          (option, index) =>
            `  ${index + 1}. ${option}${index === question.answerIndex ? '   ← bonne réponse' : ''}`,
        ),
        `Bonne réponse : ${correctAnswer(question)}`,
      ];
    case 'num': {
      const details = numberDetails(question);
      return [
        `Bonne réponse : ${correctAnswer(question)}${question.display ? ` (valeur ${formatNumber(question.answer, { year: question.year })})` : ''}`,
        toleranceText(question),
        ...(details.length ? [`Lecture : ${details.join(' ; ')}`] : []),
      ];
    }
    case 'txt':
      return [
        `Bonne réponse : ${correctAnswer(question)}`,
        `Tolérance : acceptées ${list(question.accepted)} ; refusées ${list(question.rejected)}. ${toleranceText(question)}`,
      ];
  }
}

/** One generated question in full, as lines for the terminal. */
export function describe(entry: ReviewEntry, position: number): string[] {
  const { question } = entry;
  return [
    `${position}. ${entry.themeName} › ${entry.categoryName}`,
    `Niveau ${LEVELS[question.level]} · ${TYPES[question.type]} · n° ${entry.id}, ajoutée le ${date(entry.addedAt)}, ${played(entry.playCount)}`,
    `Énoncé : ${question.text}`,
    ...answerLines(question),
    `Explication : ${question.explanation || '(aucune)'}`,
  ];
}
