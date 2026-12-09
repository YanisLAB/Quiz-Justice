import { describe, expect, it } from 'vitest';
import { questionKey } from './question-key';
import {
  cleanCategories,
  cleanQuestions,
  parseJsonArray,
  parseJsonObject,
  parseQuestion,
} from './validate';

const choice = { t: 'q', l: 1, q: ' Question ? ', o: ['A', 'B', 'C', 'D'], a: 2, x: 'Parce que.' };
const number = {
  t: 'n',
  l: 2,
  q: 'Combien ?',
  ans: 206,
  f: [202, 210],
  h: [180, 240],
  u: 'os',
  x: '',
};
const text = { t: 't', l: 3, q: 'Qui ?', acc: ['Paris'], rej: ['Lyon'], show: 'Paris', x: '' };

describe('parseQuestion', () => {
  it('reads a choice question', () => {
    expect(parseQuestion({ ...choice, c: 1 }, -1)).toEqual({
      type: 'qcm',
      category: 1,
      level: 1,
      text: 'Question ?',
      explanation: 'Parce que.',
      options: ['A', 'B', 'C', 'D'],
      answerIndex: 2,
    });
  });

  it('uses the fallback category, and refuses a question without any', () => {
    expect(parseQuestion(choice, 3)?.category).toBe(3);
    expect(parseQuestion({ ...choice, c: '2' }, 3)?.category).toBe(2);
    expect(parseQuestion({ ...choice, c: 70 }, 3)?.category).toBe(3);
    expect(parseQuestion(choice, -1)).toBeNull();
  });

  it('defaults to a medium level', () => {
    expect(parseQuestion({ ...choice, l: 5 }, 0)?.level).toBe(2);
    expect(parseQuestion({ ...choice, l: '3' }, 0)?.level).toBe(3);
  });

  it.each([
    ['no text', { ...choice, q: '  ' }],
    ['an unknown type', { ...choice, t: 'x' }],
    ['a prototype key as type', { ...choice, t: 'toString' }],
    ['a single option', { ...choice, o: ['A'], a: 0 }],
    ['five options', { ...choice, o: ['A', 'B', 'C', 'D', 'E'] }],
    ['duplicate options', { ...choice, o: ['A', 'A', 'C', 'D'] }],
    ['an empty option', { ...choice, o: ['A', ' ', 'C', 'D'] }],
    ['an answer out of range', { ...choice, a: 4 }],
    ['a decimal answer', { ...choice, a: 1.5 }],
    ['a number answer that is not a number', { ...number, ans: 'beaucoup' }],
    ['no accepted word', { ...text, acc: ['', '!!!'] }],
    ['no object', 'texte'],
    ['null', null],
  ])('refuses %s', (_, input) => {
    expect(parseQuestion(input, 0)).toBeNull();
  });

  it('truncates long texts', () => {
    const long = parseQuestion(
      { ...choice, q: 'q'.repeat(400), x: 'x'.repeat(500), o: ['o'.repeat(200), 'B'], a: 0 },
      0,
    );
    expect(long?.text).toHaveLength(320);
    expect(long?.explanation).toHaveLength(420);
    expect(long?.type === 'qcm' && long.options[0]).toHaveLength(140);
  });

  it('reads a number question', () => {
    expect(parseQuestion(number, 0)).toEqual({
      type: 'num',
      category: 0,
      level: 2,
      text: 'Combien ?',
      explanation: '',
      answer: 206,
      fullRange: [202, 210],
      halfRange: [180, 240],
      unit: 'os',
    });
  });

  it('repairs ranges that do not contain the answer', () => {
    const outside = parseQuestion({ ...number, f: [210, 220], h: [200, 230] }, 0);
    expect(outside).toMatchObject({ fullRange: [206, 206], halfRange: [200, 230] });
    const narrow = parseQuestion({ ...number, h: [203, 209] }, 0);
    expect(narrow).toMatchObject({ fullRange: [202, 210], halfRange: [202, 210] });
    const missing = parseQuestion({ ...number, f: undefined, h: 'large' }, 0);
    expect(missing).toMatchObject({ fullRange: [206, 206], halfRange: [206, 206] });
  });

  it('reads the number options, keeping 3 positive conversions at most', () => {
    const question = parseQuestion(
      {
        ...number,
        hm: 1,
        ms: true,
        mm: 1,
        pk: 0.5,
        show: 'Environ 206',
        alt: [
          [0.001, 'en milliers'],
          [0, 'nul'],
          ['a', 'x'],
          [-1, 'négatif'],
          [2],
          [3, 'c'],
          [4, 'd'],
        ],
      },
      0,
    );
    expect(question).toMatchObject({
      hoursMinutes: true,
      minutesSeconds: true,
      inMillions: true,
      pileMargin: 0.5,
      display: 'Environ 206',
      conversions: [
        { factor: 0.001, label: ' en milliers' },
        { factor: 2, label: '' },
        { factor: 3, label: ' c' },
      ],
    });
    expect(parseQuestion({ ...number, pk: 0 }, 0)).not.toHaveProperty('pileMargin');
  });

  it('detects years from the question', () => {
    const year = { ...number, ans: 1789, f: [1789, 1789], h: [1780, 1800] };
    expect(parseQuestion({ ...year, q: 'En quelle année ?' }, 0)).toHaveProperty('year', true);
    expect(parseQuestion({ ...year, q: 'En quelle annee ?' }, 0)).toHaveProperty('year', true);
    expect(parseQuestion(year, 0)).not.toHaveProperty('year');
    expect(parseQuestion({ ...year, yr: 1 }, 0)).toHaveProperty('year', true);
  });

  it('reads a text question', () => {
    expect(parseQuestion(text, 0)).toEqual({
      type: 'txt',
      category: 0,
      level: 3,
      text: 'Qui ?',
      explanation: '',
      accepted: ['Paris'],
      rejected: ['Lyon'],
      display: 'Paris',
    });
  });

  it('cleans the accepted and rejected words', () => {
    const many = Array.from({ length: 15 }, (_, i) => `mot ${i}`);
    const question = parseQuestion(
      { ...text, acc: [' Paris ', '!!!', 42, 'p'.repeat(80)], rej: many, show: '' },
      0,
    );
    expect(question).toMatchObject({
      accepted: ['Paris', '42', 'p'.repeat(60)],
      display: 'Paris',
    });
    expect(question?.type === 'txt' && question.rejected).toHaveLength(12);
  });
});

describe('parseJsonArray and parseJsonObject', () => {
  it('find the JSON inside a pasted answer', () => {
    expect(parseJsonArray('Voici :\n```json\n[1, 2]\n```')).toEqual([1, 2]);
    expect(parseJsonObject('```json\n{"cats":["A"]}\n```')).toEqual({ cats: ['A'] });
  });

  it('return null without valid JSON of the right kind', () => {
    expect(parseJsonArray('rien')).toBeNull();
    expect(parseJsonArray('[1, 2')).toBeNull();
    expect(parseJsonArray('[1, }')).toBeNull();
    expect(parseJsonArray(null)).toBeNull();
    expect(parseJsonObject('{"a": }')).toBeNull();
    expect(parseJsonObject('[]')).toBeNull();
  });
});

describe('cleanCategories', () => {
  it('keeps up to 5 distinct names of 40 characters at most', () => {
    const long = 'A'.repeat(50);
    expect(
      cleanCategories([' Cinéma ', 'cinema', '', null, 'Séries', long, 'x', 'y', 'z']),
    ).toEqual(['Cinéma', 'Séries', 'A'.repeat(40), 'x', 'y']);
    expect(cleanCategories('Cinéma')).toEqual([]);
  });
});

describe('cleanQuestions', () => {
  it('keeps valid questions of the 5 categories', () => {
    const list = [
      { ...choice, c: 0 },
      { ...choice, q: 'Sans catégorie' },
      { ...choice, q: 'Hors thème', c: 5 },
      'texte',
    ];
    expect(cleanQuestions(list).map((q) => q.text)).toEqual(['Question ?']);
  });

  it('can force the category', () => {
    const list = [{ ...choice, c: 4 }, { ...text }];
    expect(cleanQuestions(list, { category: 2 }).map((q) => q.category)).toEqual([2, 2]);
  });

  it('drops duplicates and questions already in the theme', () => {
    const list = [
      { ...choice, c: 0 },
      { ...choice, c: 1, q: 'QUESTION !' },
      { ...text, c: 0 },
      { ...number, c: 0, q: 'Déjà posée ?' },
    ];
    const kept = cleanQuestions(list, { avoid: ['Deja posee'] });
    expect(kept.map((q) => q.text)).toEqual(['Question ?', 'Qui ?']);
  });

  it('returns nothing for something else than a list', () => {
    expect(cleanQuestions(null)).toEqual([]);
  });
});

describe('questionKey', () => {
  it('gives the same key to texts that only differ in accents, case or punctuation', () => {
    expect(questionKey("Qu'est-ce que l'ADN ?")).toBe(questionKey('qu est ce que l adn'));
    expect(questionKey('Paris ?')).not.toBe(questionKey('Lyon ?'));
  });
});
