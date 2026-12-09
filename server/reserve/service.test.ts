import { describe, expect, it } from 'vitest';
import type { Question } from '../../shared/types';
import type { Repositories } from '../db/repositories';
import { seededRandom } from '../random';
import { testRepos } from '../test-support';
import { createReserve } from './service';

/** A custom theme with `perCategory[c]` questions in category c. */
function addTheme(repos: Repositories, id: string, perCategory: number[]) {
  repos.themes.insert({
    id,
    name: `Thème ${id}`,
    description: '',
    categories: ['A', 'B', 'C', 'D', 'E'],
    base: false,
    position: repos.themes.nextPosition(),
    createdAt: 1,
  });
  perCategory.forEach((n, category) => {
    for (let i = 0; i < n; i++) {
      const question: Question = {
        type: 'qcm',
        category,
        level: 2,
        text: `${id} ${category} ${i} ?`,
        explanation: '',
        options: ['Vrai', 'Faux'],
        answerIndex: 0,
      };
      repos.questions.insert(id, question, { origin: 'generated', addedAt: 1 });
    }
  });
}

describe('reserve service', () => {
  it('summarizes each theme for its card', () => {
    const repos = testRepos();
    repos.games.insert({
      id: 'g1',
      roomCode: 'ABCD',
      themeId: 'pop',
      themeName: 'Pop culture',
      mystery: false,
      startedAt: 1000,
      endedAt: 2000,
      players: [],
      questionIds: [],
      source: 'live',
    });
    const summaries = createReserve(repos).summaries();
    expect(summaries).toHaveLength(10);
    expect(summaries[0]).toMatchObject({
      id: 'pop',
      ready: true,
      fresh: 50,
      missing: 0,
      lastPlayedAt: 1000,
    });
    expect(summaries[1].lastPlayedAt).toBeNull();
  });

  it('only counts the questions marked as played, not the whole grid', () => {
    const repos = testRepos();
    const reserve = createReserve(repos);
    const game = reserve.drawTheme('cg', seededRandom(1));
    expect(game?.questions).toHaveLength(50);
    expect(reserve.summaries()[1]).toMatchObject({ fresh: 50, missing: 0 });
    const revealed = game?.questions.slice(0, 3).map((q) => q.id) ?? [];
    reserve.markPlayed(revealed, 5000);
    const after = reserve.summaries()[1];
    expect(after).toMatchObject({ fresh: 47, missing: 3, ready: true });
    const played = repos.questions.listByTheme('cg').filter((q) => q.playCount > 0);
    expect(played.map((q) => q.id).sort()).toEqual([...revealed].sort());
    expect(played.every((q) => q.lastPlayedAt === 5000)).toBe(true);
  });

  it('asks exactly for what a mix consumed, in the right categories, levels and types', () => {
    const repos = testRepos();
    const reserve = createReserve(repos);
    const science = repos.questions.listByTheme('sci');
    const played = [
      ...science.filter((q) => q.question.category === 0).slice(0, 2),
      ...science.filter((q) => q.question.category === 3).slice(0, 3),
    ];
    const mix = reserve.drawMix(20, seededRandom(2));
    expect(mix?.categories).toHaveLength(10);
    reserve.markPlayed(
      played.map((q) => q.id),
      9000,
    );

    const detail = reserve.reserve('sci');
    expect(detail?.categories.map((c) => c.missing)).toEqual([2, 0, 0, 3, 0]);
    const slotsOf = (category: number) =>
      played
        .filter((q) => q.question.category === category)
        .map(({ question: { level, type } }) => ({ level, type }))
        .sort((a, b) => a.level - b.level || a.type.localeCompare(b.type));
    const sorted = (category: number) =>
      [...(detail?.categories[category].slots ?? [])].sort(
        (a, b) => a.level - b.level || a.type.localeCompare(b.type),
      );
    expect(sorted(0)).toEqual(slotsOf(0));
    expect(sorted(3)).toEqual(slotsOf(3));
    expect(
      reserve
        .summaries()
        .filter((theme) => theme.missing > 0)
        .map((theme) => theme.id),
    ).toEqual(['sci']);
  });

  it('gives mix questions their theme as category and their category as subcategory', () => {
    const reserve = createReserve(testRepos());
    const mix = reserve.drawMix(10, seededRandom(3));
    expect(mix?.questions).toHaveLength(10);
    const themes = mix?.questions.map((q) => q.question.category).sort((a, b) => a - b);
    expect(themes).toEqual([0, 1, 2, 3, 4, 5, 6, 7, 8, 9]);
    const pop = mix?.questions.find((q) => q.question.category === 0);
    expect(['Cinéma', 'Séries', 'Musique', 'Jeux vidéo', 'Manga et BD']).toContain(
      pop?.subcategory,
    );
  });

  describe('a theme « en préparation »', () => {
    const setup = () => {
      const repos = testRepos();
      addTheme(repos, 'partial', [10, 10, 9, 10, 10]);
      addTheme(repos, 'complete', [10, 10, 10, 10, 10]);
      return { repos, reserve: createReserve(repos) };
    };

    it('is shown as not ready, with what it misses', () => {
      const { reserve } = setup();
      const partial = reserve.summaries().find((theme) => theme.id === 'partial');
      expect(partial).toMatchObject({ ready: false, fresh: 49, missing: 1 });
      expect(reserve.reserve('partial')).toMatchObject({ ready: false });
      expect(reserve.reserve('partial')?.categories[2]).toMatchObject({ total: 9, missing: 1 });
    });

    it('cannot be played, drawn as mystery or mixed', () => {
      const { reserve } = setup();
      expect(reserve.drawTheme('partial')).toBeNull();
      expect(reserve.drawTheme('complete')?.questions).toHaveLength(50);
      expect(reserve.playableThemes().map((theme) => theme.id)).not.toContain('partial');
      for (let seed = 0; seed < 50; seed++) {
        expect(reserve.pickMystery(seededRandom(seed))?.id).not.toBe('partial');
      }
      const mix = reserve.drawMix(50, seededRandom(4));
      expect(mix?.categories).toHaveLength(11);
      expect(mix?.categories).not.toContain('Thème partial');
    });
  });

  it('knows nothing of an unknown theme', () => {
    const reserve = createReserve(testRepos());
    expect(reserve.reserve('nope')).toBeNull();
    expect(reserve.drawTheme('nope')).toBeNull();
  });

  it('has no mix and no mystery without a playable theme', () => {
    const reserve = createReserve(testRepos(false));
    expect(reserve.drawMix(20)).toBeNull();
    expect(reserve.pickMystery()).toBeNull();
  });
});
