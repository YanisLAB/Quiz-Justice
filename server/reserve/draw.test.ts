import { describe, expect, it } from 'vitest';
import { seededRandom } from '../random';
import { stored } from '../test-support';
import { drawMix, drawThemeGrid, freshFirst } from './draw';

describe('freshFirst', () => {
  it('puts never-played questions first, then the least recently played', () => {
    const played = [300, 100, 200].map((at) =>
      stored({ category: 0 }, { playCount: 1, lastPlayedAt: at }),
    );
    const fresh = [stored({ category: 0 }), stored({ category: 0 })];
    const order = freshFirst([...played, ...fresh], seededRandom(1));
    expect(order.slice(0, 2).map((q) => q.playCount)).toEqual([0, 0]);
    expect(order.slice(2).map((q) => q.lastPlayedAt)).toEqual([100, 200, 300]);
  });
});

describe('drawThemeGrid', () => {
  it('draws 10 cards per category, never-played first', () => {
    const questions = [0, 1, 2, 3, 4].flatMap((category) => [
      ...Array.from({ length: 12 }, () => stored({ category })),
      ...Array.from({ length: 5 }, () => stored({ category }, { playCount: 1 })),
    ]);
    const grid = drawThemeGrid(questions, seededRandom(2));
    expect(grid).toHaveLength(50);
    expect(
      [0, 1, 2, 3, 4].map((c) => grid.filter((q) => q.question.category === c).length),
    ).toEqual([10, 10, 10, 10, 10]);
    expect(grid.every((q) => q.playCount === 0)).toBe(true);
  });

  it('completes a category with the questions played the least recently', () => {
    const fresh = Array.from({ length: 7 }, () => stored({ category: 0 }));
    const played = [500, 100, 400, 200, 300].map((at) =>
      stored({ category: 0 }, { playCount: 1, lastPlayedAt: at }),
    );
    const grid = drawThemeGrid([...fresh, ...played], seededRandom(3));
    expect(grid).toHaveLength(10);
    const replayed = grid
      .filter((q) => q.playCount > 0)
      .map((q) => q.lastPlayedAt)
      .sort();
    expect(replayed).toEqual([100, 200, 300]);
  });

  it('shuffles the cards', () => {
    const questions = [0, 1, 2, 3, 4].flatMap((category) =>
      Array.from({ length: 10 }, () => stored({ category })),
    );
    const categories = drawThemeGrid(questions, seededRandom(4)).map((q) => q.question.category);
    expect(categories).not.toEqual([...categories].sort());
  });
});

describe('drawMix', () => {
  const theme = () => Array.from({ length: 50 }, (_, i) => stored({ category: i % 5 }));

  it('spreads the questions evenly over the themes', () => {
    const cards = drawMix([theme(), theme(), theme(), theme()], 20, seededRandom(5));
    expect([0, 1, 2, 3].map((i) => cards.filter((card) => card.themeIndex === i).length)).toEqual([
      5, 5, 5, 5,
    ]);
  });

  it('gives the remainder to themes drawn at random, one question each', () => {
    const themes = Array.from({ length: 10 }, theme);
    const shares = (seed: number) => {
      const cards = drawMix(themes, 15, seededRandom(seed));
      return themes.map((_, i) => cards.filter((card) => card.themeIndex === i).length);
    };
    expect(shares(6).sort()).toEqual([1, 1, 1, 1, 1, 2, 2, 2, 2, 2]);
    expect(shares(6)).not.toEqual(shares(7));
  });

  it('takes never-played questions first in each theme', () => {
    const mixed = [
      ...Array.from({ length: 3 }, () => stored({ category: 0 })),
      ...Array.from({ length: 10 }, () => stored({ category: 1 }, { playCount: 1 })),
    ];
    const cards = drawMix([mixed, theme()], 6, seededRandom(8));
    expect(
      cards.filter((card) => card.themeIndex === 0).every((card) => card.question.playCount === 0),
    ).toBe(true);
  });

  it('returns nothing without themes', () => {
    expect(drawMix([], 20, seededRandom(9))).toEqual([]);
  });
});
