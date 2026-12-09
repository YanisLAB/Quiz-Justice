import { describe, expect, it } from 'vitest';
import type { NumberQuestion } from '../../shared/types';
import { SEED } from '../test-support';
import { readQuestion, readThemeFields } from './format';

const caesar: NumberQuestion = {
  type: 'num',
  category: 0,
  level: 2,
  text: 'En quelle année av. J.-C. Jules César a-t-il été assassiné ?',
  explanation: 'Aux ides de mars.',
  answer: 44,
  fullRange: [44, 44],
  halfRange: [40, 50],
  unit: 'av. J.-C.',
  conversions: [{ factor: -1, label: '' }],
};

describe('readQuestion', () => {
  it('accepts every seed question as it is, negative conversions included', () => {
    const questions = SEED.flatMap((theme) => theme.questions);
    expect(questions.filter((q) => !readQuestion(q))).toEqual([]);
    expect(questions.map(readQuestion)).toEqual(questions);
    expect(readQuestion(caesar)).toEqual(caesar);
  });

  it('keeps only the known fields', () => {
    expect(readQuestion({ ...caesar, themeId: 'hist', playCount: 3, extra: true })).toEqual(caesar);
  });

  it.each([
    ['a category out of range', { category: 5 }],
    ['a level out of range', { level: 0 }],
    ['an empty text', { text: '  ' }],
    ['a text too long', { text: 'x'.repeat(501) }],
    ['an explanation that is not text', { explanation: null }],
    ['an unknown type', { type: 'autre' }],
    ['a full range without the answer', { fullRange: [45, 50] }],
    ['a half range narrower than the full one', { halfRange: [44.5, 44.5] }],
    ['a reversed range', { fullRange: [50, 40] }],
    ['a range of three values', { halfRange: [40, 44, 50] }],
    ['a zero conversion factor', { conversions: [{ factor: 0, label: '' }] }],
    ['four conversions', { conversions: Array(4).fill({ factor: -1, label: '' }) }],
    ['a flag that is not a boolean', { year: 1 }],
    ['a zero pile margin', { pileMargin: 0 }],
    ['an empty display', { display: '' }],
  ])('refuses %s instead of repairing it', (_, change) => {
    expect(readQuestion({ ...caesar, ...change })).toBeNull();
  });

  it('checks choices and words', () => {
    const choice = {
      type: 'qcm',
      category: 1,
      level: 1,
      text: 'Q ?',
      explanation: '',
      options: ['A', 'B'],
      answerIndex: 1,
    };
    expect(readQuestion(choice)).toEqual(choice);
    expect(readQuestion({ ...choice, options: ['A', 'A'] })).toBeNull();
    expect(readQuestion({ ...choice, answerIndex: 2 })).toBeNull();
    const words = {
      type: 'txt',
      category: 1,
      level: 3,
      text: 'Q ?',
      explanation: '',
      accepted: ['Paris'],
      rejected: [],
      display: 'Paris',
    };
    expect(readQuestion(words)).toEqual(words);
    expect(readQuestion({ ...words, accepted: [] })).toBeNull();
    expect(readQuestion({ ...words, accepted: ['!!!'] })).toBeNull();
    expect(readQuestion({ ...words, rejected: 'Lyon' })).toBeNull();
  });
});

describe('readThemeFields', () => {
  const theme = {
    id: 't1',
    name: 'Astronomie',
    description: '',
    categories: ['A', 'B', 'C', 'D', 'E'],
  };

  it('accepts a theme with 5 distinct categories', () => {
    expect(readThemeFields({ ...theme, base: false })).toEqual(theme);
  });

  it.each([
    ['an id with spaces', { id: 't 1' }],
    ['a name too long', { name: 'x'.repeat(41) }],
    ['four categories', { categories: ['A', 'B', 'C', 'D'] }],
    ['twice the same category', { categories: ['A', 'a', 'C', 'D', 'E'] }],
  ])('refuses %s', (_, change) => {
    expect(readThemeFields({ ...theme, ...change })).toBeNull();
  });
});
