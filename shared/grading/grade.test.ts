import { describe, expect, it } from 'vitest';
import type { ChoiceQuestion, NumberQuestion, TextQuestion } from '../types';
import { correctAnswer, givenAnswer, grade, toleranceText } from './grade';

const common = { category: 0, level: 2, text: 'Question ?', explanation: '' } as const;
const choice: ChoiceQuestion = {
  ...common,
  type: 'qcm',
  options: ['A', 'B', 'C', 'D'],
  answerIndex: 2,
};
const text: TextQuestion = {
  ...common,
  type: 'txt',
  accepted: ['Paris'],
  rejected: [],
  display: 'Paris',
};
const number = (fields: Partial<NumberQuestion>): NumberQuestion => ({
  ...common,
  type: 'num',
  answer: 44,
  fullRange: [44, 44],
  halfRange: [44, 44],
  unit: '',
  ...fields,
});

describe('grade', () => {
  it('tells no answer from a pass', () => {
    expect(grade(choice, null)).toEqual({ points: 0, why: 'Pas de réponse' });
    expect(grade(text, '')).toEqual({ points: 0, why: 'Passé' });
  });

  it('grades a choice by its original option index', () => {
    expect(grade(choice, '2')).toEqual({ points: 1, why: 'Bonne réponse' });
    expect(grade(choice, '1')).toEqual({ points: 0, why: 'Raté' });
  });

  it('sends numbers and words to their own grading', () => {
    expect(grade(number({}), '44').points).toBe(1);
    expect(grade(text, 'paris').points).toBe(1);
  });
});

describe('givenAnswer', () => {
  it('shows the chosen option, or « ? » for an unknown one', () => {
    expect(givenAnswer(choice, '1')).toBe('B');
    expect(givenAnswer(choice, '7')).toBe('?');
    expect(givenAnswer(text, 'Lyon')).toBe('Lyon');
  });
});

describe('correctAnswer', () => {
  it('shows the right option, the display text or the formatted number', () => {
    expect(correctAnswer(choice)).toBe('C');
    expect(correctAnswer(text)).toBe('Paris');
    expect(correctAnswer(number({ answer: 1440, unit: 'Mo' }))).toBe('1\u202f440 Mo');
    expect(correctAnswer(number({ answer: -44 }))).toBe('−44');
    expect(correctAnswer(number({ answer: 1825, year: true }))).toBe('1825');
    expect(correctAnswer(number({ display: 'Environ 194 min (3 h 14)' }))).toBe(
      'Environ 194 min (3 h 14)',
    );
  });
});

describe('toleranceText', () => {
  it('explains the lenient spelling and says nothing for choices', () => {
    expect(toleranceText(text)).toBe("Les petites fautes d'orthographe sont acceptées.");
    expect(toleranceText(choice)).toBe('');
  });

  it('describes an exact value', () => {
    expect(
      toleranceText(
        number({ answer: 145, fullRange: [145, 145], halfRange: [145, 145], unit: 'min' }),
      ),
    ).toBe('Tolérance : 1 pt pour 145\u00a0min pile.');
    expect(toleranceText(number({ halfRange: [40, 50], unit: 'av. J.-C.' }))).toBe(
      'Tolérance : 1 pt pour 44\u00a0av. J.-C. pile, ½ pt entre 40 et 50\u00a0av. J.-C..',
    );
  });

  it('describes ranges and the « Pile » bonus, with a no-break space before the unit', () => {
    const ps2 = number({
      answer: 160,
      fullRange: [150, 165],
      halfRange: [120, 190],
      unit: 'millions',
    });
    expect(toleranceText(ps2)).toBe(
      'Tolérance : 1 pt entre 150 et 165\u00a0millions, ½ pt entre 120 et 190\u00a0millions. Valeur exacte : bonus « Pile ».',
    );
  });

  it('formats years without separator and large numbers with one', () => {
    const year = number({
      answer: 1830,
      fullRange: [1825, 1840],
      halfRange: [1800, 1860],
      year: true,
    });
    expect(toleranceText(year)).toBe(
      'Tolérance : 1 pt entre 1825 et 1840, ½ pt entre 1800 et 1860. Valeur exacte : bonus « Pile ».',
    );
    const large = number({ answer: 1440, fullRange: [1400, 1500], halfRange: [1400, 1500] });
    expect(toleranceText(large)).toBe(
      'Tolérance : 1 pt entre 1\u202f400 et 1\u202f500. Valeur exacte : bonus « Pile ».',
    );
  });
});
