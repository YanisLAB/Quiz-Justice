import { describe, expect, it } from 'vitest';
import { PID_PATTERN } from '../../../shared/protocol';
import { newPid } from './pid';
import { previewCategories } from './preview';

describe('newPid', () => {
  it('makes ids the server accepts, different each time', () => {
    const ids = Array.from({ length: 50 }, newPid);
    expect(ids.every((id) => PID_PATTERN.test(id))).toBe(true);
    expect(new Set(ids).size).toBe(ids.length);
  });
});

describe('previewCategories', () => {
  it('spreads the cards evenly over the categories', () => {
    const cards = previewCategories(50, 5, 'ABCD');
    const counts = [0, 1, 2, 3, 4].map((c) => cards.filter((card) => card === c).length);
    expect(counts).toEqual([10, 10, 10, 10, 10]);
  });

  it('gives the same grid for the same room, another for another room', () => {
    expect(previewCategories(20, 5, 'ABCD')).toEqual(previewCategories(20, 5, 'ABCD'));
    expect(previewCategories(20, 5, 'ABCD')).not.toEqual(previewCategories(20, 5, 'WXYZ'));
  });
});
