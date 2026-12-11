import { describe, expect, it } from 'vitest';
import type { CategoryNeed } from '../../shared/prompts';
import type { Question, QuestionSlot } from '../../shared/types';
import { stored } from '../test-support';
import { keepForNeeds, splitNeeds } from './needs';

const slots = (count: number, slot: QuestionSlot = { level: 2, type: 'qcm' }) =>
  Array.from({ length: count }, () => slot);

const question = (fields: Partial<Question> & { category: number }) => stored(fields).question;

describe('splitNeeds', () => {
  it('keeps a small deficit in one request', () => {
    const needs: CategoryNeed[] = [
      { category: 1, slots: slots(2) },
      { category: 3, slots: slots(3) },
    ];
    expect(splitNeeds(needs)).toEqual([needs]);
  });

  it('splits by 25 at most, as evenly as possible', () => {
    const theme = Array.from({ length: 5 }, (_, category) => ({ category, slots: slots(10) }));
    const requests = splitNeeds(theme);
    expect(requests.map((r) => r.reduce((sum, need) => sum + need.slots.length, 0))).toEqual([
      25, 25,
    ]);
    expect(requests[0].map((need) => need.category)).toEqual([0, 1, 2]);
    expect(requests[1].map((need) => need.category)).toEqual([2, 3, 4]);

    const thirty = splitNeeds([{ category: 0, slots: slots(30) }]);
    expect(thirty.map((r) => r[0].slots.length)).toEqual([15, 15]);
    expect(splitNeeds([])).toEqual([]);
  });
});

describe('keepForNeeds', () => {
  it('takes no more questions per category than it misses', () => {
    const answer = [0, 0, 0, 1].map((category) => question({ category }));
    const kept = keepForNeeds(answer, [{ category: 0, slots: slots(2) }]);
    expect(kept).toEqual(answer.slice(0, 2));
  });

  it('prefers the requested level and type, and fills the gaps with the others', () => {
    const easy = question({ category: 0, level: 1 });
    const hardNumber = question({
      category: 0,
      level: 3,
      type: 'num',
      answer: 1,
      fullRange: [1, 1],
      halfRange: [1, 1],
      unit: '',
    });
    const medium = question({ category: 0, level: 2 });
    const wanted = [{ level: 3, type: 'num' } as const, { level: 2, type: 'txt' } as const];
    const kept = keepForNeeds([easy, medium, hardNumber], [{ category: 0, slots: wanted }]);
    expect(kept).toEqual([hardNumber, easy]);
  });
});
