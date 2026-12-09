import { describe, expect, it } from 'vitest';
import { formatNumber, formatPoints, ordinal } from './format';

describe('formatPoints', () => {
  it.each([
    [0, '0'],
    [0.5, '½'],
    [1, '1'],
    [1.5, '1,5'],
    [2.25, '2,5'],
    [-0.5, '−½'],
    [-1.25, '−1'],
    [-3, '−3'],
    [Number.NaN, '0'],
  ])('%d → %s', (value, expected) => {
    expect(formatPoints(value)).toBe(expected);
  });
});

describe('formatNumber', () => {
  it('uses French separators and a true minus sign', () => {
    expect(formatNumber(1234567.891)).toBe('1\u202f234\u202f567,891');
    expect(formatNumber(0.12345)).toBe('0,123');
    expect(formatNumber(-3.5)).toBe('−3,5');
  });

  it('leaves years alone', () => {
    expect(formatNumber(1998, { year: true })).toBe('1998');
  });
});

describe('ordinal', () => {
  it('writes French positions', () => {
    expect([1, 2, 10].map(ordinal)).toEqual(['1re', '2e', '10e']);
  });
});
