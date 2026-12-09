import { describe, expect, it } from 'vitest';
import type { NumberQuestion } from '../types';
import { gradeNumber, parseNumber } from './number';

const question = (
  fields: Partial<NumberQuestion> & Pick<NumberQuestion, 'answer'>,
): NumberQuestion => ({
  type: 'num',
  category: 0,
  level: 2,
  text: 'Combien ?',
  explanation: '',
  fullRange: [fields.answer, fields.answer],
  halfRange: fields.fullRange ?? [fields.answer, fields.answer],
  unit: '',
  ...fields,
});

describe('parseNumber', () => {
  const plain = { answer: 1 };
  const large = { answer: 1440 };

  it.each([
    ['42', plain, 42],
    ['42,195', plain, 42.195],
    ['  −12 ', plain, -12],
    ['– 12', plain, -12],
    ['1 440', large, 1440],
    ['1\u202f440', large, 1440],
    ['1\u00a0440', large, 1440],
    ["1'440", large, 1440],
    ['1.440', large, 1440],
    ['1,440', large, 1440],
    ['1.440', plain, 1.44],
    ['2,5 k', plain, 2500],
    ['2.5k', plain, 2500],
    ['3 milliards', plain, 3e9],
    ['1 million', plain, 1e6],
    ['1e3', plain, 1000],
    ['environ 300 km', plain, 300],
  ])('%j → %d', (raw, options, expected) => {
    expect(parseNumber(raw, options)).toBe(expected);
  });

  it('returns null without a number', () => {
    expect(parseNumber('', plain)).toBeNull();
    expect(parseNumber('beaucoup', plain)).toBeNull();
  });

  it('reads hours and minutes', () => {
    const options = { answer: 145, hoursMinutes: true };
    expect(parseNumber('2 h 25', options)).toBe(145);
    expect(parseNumber('2h25', options)).toBe(145);
    expect(parseNumber('2 h', options)).toBe(120);
    expect(parseNumber('145', options)).toBe(145);
  });

  it('reads minutes and seconds', () => {
    const options = { answer: 3.5, minutesSeconds: true };
    expect(parseNumber("3'30", options)).toBe(3.5);
    expect(parseNumber('3 min 30', options)).toBe(3.5);
    expect(parseNumber('3,5', options)).toBe(3.5);
  });

  it('brings large values back to millions', () => {
    const options = { answer: 160, inMillions: true };
    expect(parseNumber('160 millions', options)).toBe(160);
    expect(parseNumber('160 000 000', options)).toBe(160);
    expect(parseNumber('160', options)).toBe(160);
  });
});

describe('gradeNumber', () => {
  const ps2 = question({
    answer: 160,
    fullRange: [150, 165],
    halfRange: [120, 190],
    inMillions: true,
  });

  it('gives the « Pile » bonus on the exact value of a range', () => {
    expect(gradeNumber('160 millions', ps2)).toEqual({ points: 1, why: 'Pile !', pile: true });
  });

  it('gives 1 point inside the range and ½ in the wider one', () => {
    expect(gradeNumber('155', ps2)).toEqual({ points: 1, why: 'Dans la tolérance', pile: false });
    expect(gradeNumber('130', ps2)).toEqual({ points: 0.5, why: 'Pas loin' });
    expect(gradeNumber('100', ps2)).toEqual({ points: 0, why: 'Raté' });
    expect(gradeNumber('plein', ps2)).toEqual({ points: 0, why: 'Pas un nombre' });
  });

  it('never gives « Pile » when only the exact value counts', () => {
    const exact = question({ answer: 145, halfRange: [140, 150], hoursMinutes: true });
    expect(gradeNumber('2 h 25', exact)).toEqual({ points: 1, why: 'Bonne réponse', pile: false });
    expect(gradeNumber('2 h 20', exact)).toEqual({ points: 0.5, why: 'Pas loin' });
  });

  it('uses the pile margin', () => {
    const marathon = question({
      answer: 42.195,
      fullRange: [42, 42.3],
      halfRange: [40, 45],
      pileMargin: 0.001,
    });
    expect(gradeNumber('42,195', marathon).pile).toBe(true);
    expect(gradeNumber('42.2', marathon)).toEqual({
      points: 1,
      why: 'Dans la tolérance',
      pile: false,
    });
  });

  describe('conversions', () => {
    const caesar = question({
      answer: 44,
      halfRange: [40, 50],
      unit: 'av. J.-C.',
      conversions: [{ factor: -1, label: '' }],
    });

    it('accepts « -44 » for a year before Christ', () => {
      expect(gradeNumber('-44', caesar)).toEqual({ points: 1, why: 'Bonne réponse', pile: false });
      expect(gradeNumber('−44', caesar).points).toBe(1);
      expect(gradeNumber('- 44', caesar).points).toBe(1);
      expect(gradeNumber('44', caesar).points).toBe(1);
      expect(gradeNumber('-45', caesar)).toEqual({ points: 0.5, why: 'Pas loin' });
    });

    it('appends the conversion label to the reason', () => {
      const labelled = { ...caesar, conversions: [{ factor: -1, label: ' (en négatif)' }] };
      expect(gradeNumber('-44', labelled).why).toBe('Bonne réponse (en négatif)');
      expect(gradeNumber('-48', labelled).why).toBe('Pas loin (en négatif)');
    });
  });

  it('gives ½ point for the right number with the wrong sign', () => {
    const zero = question({ answer: -273, fullRange: [-274, -272], halfRange: [-280, -260] });
    expect(gradeNumber('273', zero)).toEqual({ points: 0.5, why: 'Bon chiffre, mauvais signe' });
    expect(gradeNumber('-273', zero)).toEqual({ points: 1, why: 'Pile !', pile: true });
  });
});
