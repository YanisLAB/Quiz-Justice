import { describe, expect, it } from 'vitest';
import {
  addAdjustment,
  addDelta,
  cycleVerdict,
  rankPlayers,
  scoreGame,
  scoreRound,
  type RoundInput,
} from './scoring';
import type { ChoiceQuestion, NumberQuestion, TextQuestion } from './types';

const easyChoice: ChoiceQuestion = {
  type: 'qcm',
  category: 0,
  level: 1,
  text: 'Facile ?',
  explanation: '',
  options: ['A', 'B', 'C', 'D'],
  answerIndex: 0,
};
const hardText: TextQuestion = {
  type: 'txt',
  category: 2,
  level: 3,
  text: 'Difficile ?',
  explanation: '',
  accepted: ['Paris'],
  rejected: [],
  display: 'Paris',
};
const estimate: NumberQuestion = {
  type: 'num',
  category: 1,
  level: 2,
  text: 'Combien ?',
  explanation: '',
  answer: 160,
  fullRange: [150, 165],
  halfRange: [120, 190],
  unit: '',
};
const players = ['p1', 'p2', 'p3'];

const totals = (round: RoundInput, ids = players) =>
  Object.fromEntries(scoreRound(ids, round).map((row) => [row.pid, row.total]));

describe('scoreRound', () => {
  it('gives +1 to the only player who found it', () => {
    const rows = scoreRound(players, { question: easyChoice, answers: { p1: '0', p2: '1' } });
    expect(rows.map((row) => [row.pid, row.points, row.solo, row.total])).toEqual([
      ['p1', 1, true, 2],
      ['p2', 0, false, 0],
      ['p3', 0, false, 0],
    ]);
    expect(rows[2].raw).toBeNull();
    expect(rows[2].grade.why).toBe('Pas de réponse');
  });

  it('gives no solo bonus to a lone player', () => {
    expect(totals({ question: easyChoice, answers: { p1: '0' } }, ['p1'])).toEqual({ p1: 1 });
  });

  it('gives +1 on a ★★★ question to everyone who found it', () => {
    const answers = { p1: 'Paris', p2: 'paris', p3: '' };
    expect(totals({ question: hardText, answers })).toEqual({ p1: 2, p2: 2, p3: 0 });
  });

  it('gives +1 for a « Pile », on top of the solo bonus', () => {
    const rows = scoreRound(players, {
      question: estimate,
      answers: { p1: '160', p2: '130', p3: '10' },
    });
    expect(rows.map((row) => [row.points, row.pile, row.solo, row.total])).toEqual([
      [1, true, true, 3],
      [0.5, false, false, 0.5],
      [0, false, false, 0],
    ]);
  });

  it("applies the host's verdict, which also changes the solo bonus", () => {
    const rows = scoreRound(players, {
      question: easyChoice,
      answers: { p1: '0', p2: '1' },
      overrides: { p2: { verdict: 1 } },
    });
    expect(rows.map((row) => [row.points, row.manual, row.solo, row.total])).toEqual([
      [1, false, false, 1],
      [1, true, false, 1],
      [0, false, false, 0],
    ]);
  });

  it('drops the « Pile » bonus when the host lowers the verdict', () => {
    const round = {
      question: estimate,
      answers: { p1: '160' },
      overrides: { p1: { verdict: 0.5 as const } },
    };
    expect(totals(round)).toEqual({ p1: 0.5, p2: 0, p3: 0 });
  });

  it('adds the host delta last, even on a wrong answer', () => {
    const round = {
      question: easyChoice,
      answers: { p1: '0', p2: '1' },
      overrides: { p1: { delta: 2 }, p2: { delta: -1 } },
    };
    expect(totals(round)).toEqual({ p1: 4, p2: -1, p3: 0 });
  });

  it('does not count a verdict equal to the automatic one as manual', () => {
    const [row] = scoreRound(['p1'], {
      question: easyChoice,
      answers: { p1: '0' },
      overrides: { p1: { verdict: 1 } },
    });
    expect(row.manual).toBe(false);
  });
});

describe('scoreGame', () => {
  const rounds: RoundInput[] = [
    { question: easyChoice, answers: { p1: '0', p2: '1' } },
    { question: hardText, answers: { p1: 'Paris', p2: 'Lyon', p3: 'Paris' } },
    { question: estimate, answers: { p1: '130', p2: '160' }, overrides: { p3: { verdict: 1 } } },
  ];

  it('adds rounds and end-of-game adjustments', () => {
    const score = scoreGame(players, rounds, { p2: -1, p3: 2 }, 5);
    expect(score.totals).toEqual({ p1: 2 + 2 + 0.5, p2: 0 + 0 + 2 - 1, p3: 0 + 2 + 1 + 2 });
    expect(score.rounds).toHaveLength(3);
  });

  it('counts right answers per category', () => {
    const score = scoreGame(players, rounds, {}, 5);
    expect(score.categories).toEqual({
      p1: [1, 0, 1, 0, 0],
      p2: [0, 1, 0, 0, 0],
      p3: [0, 1, 1, 0, 0],
    });
  });

  it('ignores categories beyond the given count', () => {
    const score = scoreGame(
      ['p1'],
      [{ question: { ...easyChoice, category: 7 }, answers: { p1: '0' } }],
      {},
      5,
    );
    expect(score.categories.p1).toEqual([0, 0, 0, 0, 0]);
    expect(score.totals.p1).toBe(1);
  });
});

describe('rankPlayers', () => {
  it('sorts by total and lets tied players share a position', () => {
    const score = {
      totals: { a: 3, b: 5, c: 3, d: 1 },
      categories: { a: [1], b: [2], c: [3], d: [0] },
      rounds: [],
    };
    expect(
      rankPlayers(['a', 'b', 'c', 'd'], score).map((p) => [p.pid, p.position, p.categories]),
    ).toEqual([
      ['b', 1, [2]],
      ['a', 2, [1]],
      ['c', 2, [3]],
      ['d', 4, [0]],
    ]);
  });
});

describe('host adjustments', () => {
  const wrong = { points: 0, grade: { points: 0, why: 'Raté' } } as const;

  it('cycles the verdict wrong → ½ → right → wrong, back to no override', () => {
    const half = cycleVerdict(wrong);
    expect(half).toEqual({ verdict: 0.5 });
    const right = cycleVerdict({ ...wrong, points: 0.5 }, half);
    expect(right).toEqual({ verdict: 1 });
    expect(cycleVerdict({ ...wrong, points: 1 }, { ...right, delta: 1 })).toEqual({ delta: 1 });
  });

  it('adds and removes host points, dropping a zero delta', () => {
    expect(addDelta({}, 1)).toEqual({ delta: 1 });
    expect(addDelta({ verdict: 1, delta: 1 }, -1)).toEqual({ verdict: 1 });
  });

  it('keeps end-of-game adjustments that are not zero', () => {
    expect(addAdjustment({}, 'p1', 1)).toEqual({ p1: 1 });
    expect(addAdjustment({ p1: 1, p2: -2 }, 'p1', -1)).toEqual({ p2: -2 });
  });
});
