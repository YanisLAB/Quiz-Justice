import { describe, expect, it } from 'vitest';
import type { TextQuestion } from '../types';
import { levenshtein, normalize, typoThreshold } from './normalize';
import { gradeText, nearest } from './text';

const question = (accepted: string[], rejected: string[] = []): TextQuestion => ({
  type: 'txt',
  category: 0,
  level: 2,
  text: 'Question ?',
  explanation: '',
  accepted,
  rejected,
  display: accepted[0],
});

describe('normalize', () => {
  it.each([
    ["L'Œuvre au noir", 'oeuvre au noir'],
    ["C'est la Tour Eiffel !", 'tour eiffel'],
    ['  The Beatles ', 'beatles'],
    ['ÉLÉPHANT', 'elephant'],
    ['Ex æquo', 'ex aequo'],
    ['H₂O', 'h2o'],
    ["D'Artagnan", 'artagnan'],
    ['les', 'les'],
    ['Le la les', 'les'],
    ['', ''],
  ])('%j → %j', (input, expected) => {
    expect(normalize(input)).toBe(expected);
  });

  it('turns null and undefined into an empty string', () => {
    expect(normalize(null)).toBe('');
    expect(normalize(undefined)).toBe('');
  });
});

describe('levenshtein and typoThreshold', () => {
  it('counts insertions, deletions and substitutions', () => {
    expect(levenshtein('chat', 'chat')).toBe(0);
    expect(levenshtein('chat', 'chats')).toBe(1);
    expect(levenshtein('kitten', 'sitting')).toBe(3);
    expect(levenshtein('', 'abc')).toBe(3);
  });

  it('tolerates more typos on longer answers', () => {
    expect([3, 4, 6, 7, 12, 13].map(typoThreshold)).toEqual([0, 1, 1, 2, 2, 3]);
  });
});

describe('nearest', () => {
  it('counts a candidate found as a whole word as exact', () => {
    expect(nearest('je dirais napoleon', ['Napoléon'])).toEqual({ distance: 0, match: 'napoleon' });
  });

  it('needs 3 letters for the whole-word rule', () => {
    expect(nearest('or massif', ['Or']).distance).toBe(7);
  });

  it('skips empty candidates', () => {
    expect(nearest('abc', ['!!!', ''])).toEqual({ distance: Infinity, match: '' });
  });
});

describe('gradeText', () => {
  const napoleon = question(['Napoléon Bonaparte', 'Napoléon'], ['Napoléon III']);

  it('accepts accents, case and articles', () => {
    expect(gradeText('NAPOLEON', napoleon)).toEqual({ points: 1, why: 'Bonne réponse' });
    expect(gradeText("l'éléphant", question(['éléphant'])).points).toBe(1);
    expect(gradeText('Un éléphant', question(['éléphant'])).points).toBe(1);
  });

  it('accepts a small typo', () => {
    expect(gradeText('Napoleone', napoleon)).toEqual({
      points: 1,
      why: "Accepté malgré l'orthographe",
    });
  });

  it('accepts the answer inside a sentence', () => {
    expect(gradeText("Je pense que c'est Napoléon", napoleon).points).toBe(1);
  });

  it('refuses an answer as close to a rejected one', () => {
    expect(gradeText('Napoléon III', napoleon)).toEqual({ points: 0, why: 'Raté' });
  });

  it('is strict on short answers', () => {
    expect(gradeText('Or', question(['Or'])).points).toBe(1);
    expect(gradeText('Ors', question(['Or'])).points).toBe(0);
  });

  it('refuses answers too far away', () => {
    expect(gradeText('Bonaparte', napoleon).points).toBe(0);
  });

  it('treats punctuation only as no answer', () => {
    expect(gradeText('!!!', napoleon)).toEqual({ points: 0, why: 'Pas de réponse' });
  });
});
