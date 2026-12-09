import { describe, expect, it } from 'vitest';
import { MIX_THEME_NAME } from '../../shared/labels';
import { questionKey } from '../../shared/question-key';
import { createReserve } from '../reserve/service';
import { SEED, testRepos } from '../test-support';
import { importData } from './import';

const NOW = Date.UTC(2026, 11, 9, 20);
const pop = SEED[0];
/** A base question of « pop » that the old site marked as played. */
const playedBase = (() => {
  const found = pop.questions.find((q) => q.category === 1 && q.type === 'num');
  if (!found) throw new Error('Question de base introuvable');
  return found;
})();

const MOON = 'Combien de milliers de km séparent la Terre de la Lune ?';

/** What the old site kept in localStorage. */
function legacyStorage() {
  return {
    'qz-themes': [
      {
        id: 'umk2abc',
        name: '  Astronomie  ',
        desc: 'Le ciel',
        cats: ['Étoiles', 'Planètes', 'Missions', 'Histoire', 'Divers'],
        created: 1000,
      },
      { id: 'ubad', name: 'Trois catégories', cats: ['A', 'B', 'C'] },
    ],
    'qz-sets': {
      g1: {
        theme: 'pop',
        name: 'la série générée le 1er mars',
        created: 2000,
        qs: [
          {
            t: 'q',
            c: 0,
            l: 1,
            q: 'Qui chante « Thriller » ?',
            o: ['Prince', 'Michael Jackson'],
            a: 1,
          },
          { t: 'q', c: 0, l: 1, q: 'Une seule option ?', o: ['A'], a: 0 },
          { t: 'q', c: 1, l: 2, q: playedBase.text, o: ['A', 'B'], a: 0 },
        ],
      },
      g2: {
        theme: 'umk2abc',
        created: 3000,
        qs: [
          {
            t: 'n',
            c: 2,
            l: 2,
            q: MOON,
            ans: 384,
            f: [380, 390],
            h: [370, 400],
            u: 'milliers de km',
            alt: [
              [1000, 'km'],
              [-1, 'à rebours'],
            ],
            x: 'En moyenne 384 400 km.',
          },
          { t: 't', c: 1, l: 3, q: 'Quelle planète est rouge ?', acc: ['mars'], show: 'Mars' },
        ],
      },
      g3: {
        theme: 'disparu',
        created: 4000,
        qs: [{ t: 'q', c: 0, q: 'Perdue ?', o: ['A', 'B'], a: 0 }],
      },
    },
    'qz-hist': [
      { theme: 'pop', setId: 'g1', setName: 'la série', at: 5000 },
      { theme: 'pop', at: 7000 },
      { theme: 'mix', at: 6000 },
      { theme: 'umk2abc', at: 8000 },
      { theme: 'pop' },
    ],
    'qz-pq': [questionKey(playedBase.text), questionKey(MOON), 'inconnue'],
  };
}

describe('import of the old site', () => {
  it('brings custom themes, series, history and played questions', () => {
    const repos = testRepos();
    expect(importData(repos, legacyStorage(), NOW)).toEqual({
      themes: 1,
      questions: 3,
      played: 2,
      games: 4,
      ignored: 5,
    });
    expect(repos.themes.get('umk2abc')).toMatchObject({
      name: 'Astronomie',
      description: 'Le ciel',
      base: false,
      createdAt: 1000,
    });
    expect(repos.questions.listByTheme('pop')).toHaveLength(51);
    expect(repos.questions.findByText('pop', 'Qui chante « Thriller » ?')).toMatchObject({
      origin: 'imported',
      addedAt: 2000,
    });
  });

  it('checks series as AI answers: a negative conversion is dropped', () => {
    const repos = testRepos();
    importData(repos, legacyStorage(), NOW);
    expect(repos.questions.findByText('umk2abc', MOON)?.question).toMatchObject({
      type: 'num',
      category: 2,
      answer: 384,
      conversions: [{ factor: 1000, label: ' km' }],
    });
  });

  it('keeps the history, named after its theme', () => {
    const repos = testRepos();
    importData(repos, legacyStorage(), NOW);
    const games = repos.games.listAll();
    expect(games.map((game) => [game.id, game.themeName, game.source])).toEqual([
      ['legacy-pop-5000', pop.name, 'legacy'],
      ['legacy-mix-6000', MIX_THEME_NAME, 'legacy'],
      ['legacy-pop-7000', pop.name, 'legacy'],
      ['legacy-umk2abc-8000', 'Astronomie', 'legacy'],
    ]);
  });

  it('dates played questions with the last game of their theme', () => {
    const repos = testRepos();
    importData(repos, legacyStorage(), NOW);
    expect(repos.questions.findByText('pop', playedBase.text)).toMatchObject({
      playCount: 1,
      lastPlayedAt: 7000,
    });
    expect(repos.questions.findByText('umk2abc', MOON)).toMatchObject({
      playCount: 1,
      lastPlayedAt: 8000,
    });
  });

  it('shows the played questions as missing from the reserve', () => {
    const repos = testRepos();
    importData(repos, legacyStorage(), NOW);
    const detail = createReserve(repos).reserve('pop');
    expect(detail?.categories.map((c) => c.missing)).toEqual([0, 1, 0, 0, 0]);
    expect(detail?.categories[1].slots).toEqual([{ level: playedBase.level, type: 'num' }]);
  });

  it('reads values left as JSON strings, as localStorage keeps them', () => {
    const storage = legacyStorage();
    const strings = Object.fromEntries(
      Object.entries(storage).map(([key, value]) => [key, JSON.stringify(value)]),
    );
    expect(importData(testRepos(), strings, NOW)).toEqual(importData(testRepos(), storage, NOW));
  });

  it('joins a theme that already has the same name', () => {
    const repos = testRepos();
    repos.themes.insert({
      id: 'astro',
      name: 'ASTRONOMIE',
      description: '',
      categories: ['A', 'B', 'C', 'D', 'E'],
      base: false,
      position: repos.themes.nextPosition(),
      createdAt: 1,
    });
    expect(importData(repos, legacyStorage(), NOW)).toMatchObject({ themes: 0, questions: 3 });
    expect(repos.themes.get('umk2abc')).toBeNull();
    expect(repos.questions.listByTheme('astro')).toHaveLength(2);
    expect(repos.games.listAll().at(-1)).toMatchObject({
      themeId: 'astro',
      themeName: 'ASTRONOMIE',
    });
  });

  it('adds nothing the second time', () => {
    const repos = testRepos();
    importData(repos, legacyStorage(), NOW);
    expect(importData(repos, legacyStorage(), NOW)).toMatchObject({
      themes: 0,
      questions: 0,
      played: 0,
      games: 0,
    });
    expect(repos.questions.listAll()).toHaveLength(503);
  });

  it('ignores what does not look like the old site', () => {
    expect(importData(testRepos(), { 'qz-autre': [] }, NOW)).toBeNull();
    expect(importData(testRepos(), { 'qz-sets': 'pas du JSON' }, NOW)).toEqual({
      themes: 0,
      questions: 0,
      played: 0,
      games: 0,
      ignored: 0,
    });
  });
});
