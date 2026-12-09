import { describe, expect, it } from 'vitest';
import type { QuestionSlot } from '../../shared/types';
import { stored } from '../test-support';
import { categoryStates, isReady } from './missing';

const fullCategory = (category: number) => Array.from({ length: 10 }, () => stored({ category }));

const count = (slots: QuestionSlot[]) => {
  const out: Record<string, number> = {};
  for (const { level, type } of slots) out[`${level}-${type}`] = (out[`${level}-${type}`] ?? 0) + 1;
  return out;
};

describe('categoryStates', () => {
  it('finds nothing missing in a full reserve', () => {
    const questions = [0, 1, 2, 3, 4].flatMap(fullCategory);
    expect(categoryStates('pop', questions).map((state) => state.missing)).toEqual([0, 0, 0, 0, 0]);
  });

  it('replaces played questions with the same level and type', () => {
    const questions = [
      ...Array.from({ length: 8 }, () => stored({ category: 2 })),
      stored({ category: 2, level: 3, type: 'num' }, { playCount: 1, lastPlayedAt: 100 }),
      stored({ category: 2, level: 1, type: 'txt' }, { playCount: 2, lastPlayedAt: 200 }),
    ];
    const state = categoryStates('pop', questions)[2];
    expect(state).toMatchObject({ total: 10, fresh: 8, missing: 2 });
    expect(state.slots).toEqual([
      { level: 1, type: 'txt' },
      { level: 3, type: 'num' },
    ]);
  });

  it('mirrors the most recently played when more were played than are missing', () => {
    const questions = [
      ...Array.from({ length: 9 }, () => stored({ category: 0 })),
      stored({ category: 0, level: 1 }, { playCount: 1, lastPlayedAt: 100 }),
      stored({ category: 0, level: 3 }, { playCount: 1, lastPlayedAt: 300 }),
    ];
    expect(categoryStates('pop', questions)[0].slots).toEqual([{ level: 3, type: 'qcm' }]);
  });

  it('asks for the usual make-up in an empty category', () => {
    const [state] = categoryStates('t1', []);
    expect(state).toMatchObject({ total: 0, fresh: 0, missing: 10 });
    expect(count(state.slots)).toEqual({
      '1-qcm': 2,
      '1-num': 1,
      '2-qcm': 2,
      '2-num': 1,
      '2-txt': 1,
      '3-qcm': 1,
      '3-num': 1,
      '3-txt': 1,
    });
  });

  it('completes a partial category without repeating what it already has', () => {
    const questions = [
      stored({ category: 1, level: 1, type: 'qcm' }),
      stored({ category: 1, level: 1, type: 'qcm' }),
      stored({ category: 1, level: 2, type: 'txt' }),
    ];
    const state = categoryStates('t1', questions)[1];
    expect(state.missing).toBe(7);
    expect(count(state.slots)).toEqual({
      '1-num': 1,
      '2-qcm': 2,
      '2-num': 1,
      '3-qcm': 1,
      '3-num': 1,
      '3-txt': 1,
    });
  });

  it('only asks for true-or-false questions in the « vf » theme', () => {
    const [state] = categoryStates('vf', []);
    expect(state.slots.every((slot) => slot.type === 'qcm')).toBe(true);
    expect(state.slots.map((slot) => slot.level).sort()).toEqual([1, 1, 1, 2, 2, 2, 2, 3, 3, 3]);
  });
});

describe('isReady', () => {
  it('needs 10 questions in each of the 5 categories', () => {
    expect(isReady([10, 10, 10, 10, 10])).toBe(true);
    expect(isReady([12, 10, 30, 10, 10])).toBe(true);
    expect(isReady([10, 10, 9, 10, 10])).toBe(false);
    expect(isReady([10, 10, 10, 10])).toBe(false);
  });
});
