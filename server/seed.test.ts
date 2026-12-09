import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { formatNumber } from '../shared/format';
import { correctAnswer, grade } from '../shared/grading/grade';
import type { Question } from '../shared/types';
import { readSeedDir, seedDatabase } from './seed';
import { SEED, testRepos } from './test-support';

describe('seed files', () => {
  it('hold the 10 base themes in their legacy order, 50 questions each', () => {
    expect(SEED.map((theme) => theme.id)).toEqual([
      'pop',
      'cg',
      'math',
      'logic',
      'sci',
      'hist',
      'sport',
      'nature',
      'vf',
      'y2k',
    ]);
    expect(SEED.every((theme) => theme.questions.length === 50)).toBe(true);
  });

  it('refuse an invalid file', () => {
    const dir = mkdtempSync(join(tmpdir(), 'quiz-seed-'));
    const broken = { ...SEED[0], questions: [{ ...SEED[0].questions[0], level: 4 }] };
    writeFileSync(join(dir, 'pop.json'), JSON.stringify(broken));
    expect(() => readSeedDir(dir)).toThrow(/Question 0 invalide/);
    rmSync(dir, { recursive: true, force: true });
  });
});

describe('seedDatabase', () => {
  it('adds the base themes and questions once', () => {
    const repos = testRepos(false);
    expect(seedDatabase(repos, SEED)).toBe(500);
    expect(seedDatabase(repos, SEED)).toBe(0);
    const themes = repos.themes.list();
    expect(themes.map((theme) => [theme.id, theme.position, theme.base])).toEqual(
      SEED.map((theme, i) => [theme.id, i, true]),
    );
    const [first] = repos.questions.listByTheme('pop');
    expect(first).toMatchObject({ origin: 'base', playCount: 0, lastPlayedAt: null });
    expect(first.addedAt).toBe(SEED[0].createdAt);
    expect(first.question).toEqual(SEED[0].questions[0]);
  });

  it('adds base questions missing from a theme already there', () => {
    const repos = testRepos(false);
    const trimmed = SEED.map((theme) => ({ ...theme, questions: theme.questions.slice(0, 40) }));
    expect(seedDatabase(repos, trimmed)).toBe(400);
    expect(seedDatabase(repos, SEED)).toBe(100);
  });
});

/** The ways a player could write the right answer. */
function rightAnswers(question: Question): string[] {
  switch (question.type) {
    case 'qcm':
      return [String(question.answerIndex)];
    case 'num': {
      const formatted = formatNumber(question.answer, { year: question.year });
      return [
        String(question.answer),
        formatted,
        `${formatted} ${question.unit}`,
        correctAnswer(question),
      ];
    }
    case 'txt':
      return [question.display, ...question.accepted];
  }
}

describe('seed answers', () => {
  it('grade the right answer of every question as right', () => {
    const failures = SEED.flatMap((theme) =>
      theme.questions.flatMap((question) =>
        rightAnswers(question)
          .filter((raw) => grade(question, raw).points !== 1)
          .map((raw) => `${theme.id} : « ${question.text} » ← ${JSON.stringify(raw)}`),
      ),
    );
    expect(failures).toEqual([]);
  });
});
