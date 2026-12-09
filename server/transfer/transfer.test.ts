import { describe, expect, it } from 'vitest';
import type { Question } from '../../shared/types';
import type { Repositories } from '../db/repositories';
import { testRepos } from '../test-support';
import { EXPORT_FORMAT, EXPORT_VERSION, exportData, type ExportFile } from './export';
import { importData } from './import';

const NOW = Date.UTC(2026, 11, 9, 20);

const astronomy: Question[] = [
  {
    type: 'num',
    category: 0,
    level: 2,
    text: 'À quelle température (en °C) l’azote devient-il liquide ?',
    explanation: 'Environ −196 °C.',
    answer: -196,
    fullRange: [-200, -190],
    halfRange: [-210, -180],
    unit: '°C',
    conversions: [{ factor: -1, label: '' }],
  },
  {
    type: 'txt',
    category: 1,
    level: 3,
    text: 'Quelle planète a la plus grande lune du système solaire ?',
    explanation: 'Ganymède tourne autour de Jupiter.',
    accepted: ['jupiter'],
    rejected: ['saturne'],
    display: 'Jupiter',
  },
  {
    type: 'qcm',
    category: 4,
    level: 1,
    text: 'Combien de planètes compte le système solaire ?',
    explanation: '',
    options: ['7', '8', '9'],
    answerIndex: 1,
  },
];

/** A database with a bit of everything an export carries. */
function richDatabase(): Repositories {
  const repos = testRepos();
  repos.themes.insert({
    id: 'astro-1',
    name: 'Astronomie',
    description: 'Le ciel et au-delà',
    categories: ['Étoiles', 'Planètes', 'Missions', 'Histoire', 'Divers'],
    base: false,
    position: repos.themes.nextPosition(),
    createdAt: NOW - 5000,
  });
  for (const question of astronomy) {
    repos.questions.insert('astro-1', question, { origin: 'generated', addedAt: NOW - 4000 });
  }
  repos.questions.insert(
    'pop',
    { ...astronomy[2], text: 'Combien de films compte la saga Star Wars principale ?' },
    { origin: 'imported', addedAt: NOW - 3000 },
  );
  const played = [
    ...repos.questions.listByTheme('hist').slice(0, 4),
    ...repos.questions.listByTheme('astro-1').slice(0, 2),
  ].map((q) => q.id);
  repos.questions.markPlayed(played, NOW - 2000);
  repos.questions.markPlayed(played.slice(0, 1), NOW - 1000);
  repos.games.insert({
    id: 'game-1',
    roomCode: 'ABCD',
    themeId: 'hist',
    themeName: 'Histoire',
    mystery: true,
    startedAt: NOW - 2500,
    endedAt: NOW - 1000,
    players: [
      { name: 'Léa', score: 12.5, categories: [1, 0, 2, 0, 1] },
      { name: 'Hugo', score: -3, categories: [0, 0, 0, 0, 0] },
    ],
    questionIds: played,
    source: 'live',
  });
  repos.games.insert({
    id: 'legacy-mix-100',
    roomCode: null,
    themeId: 'mix',
    themeName: 'Mix de tous les thèmes',
    mystery: false,
    startedAt: 100,
    endedAt: null,
    players: [],
    questionIds: [],
    source: 'legacy',
  });
  return repos;
}

const withoutDate = (file: ExportFile) => ({ ...file, exportedAt: 0 });

/** The file as it travels: written as JSON, read back. */
const travel = (file: ExportFile): ExportFile => JSON.parse(JSON.stringify(file)) as ExportFile;

describe('export and import of our own format', () => {
  it('exports every theme, question and game, with their play state', () => {
    const file = exportData(richDatabase(), NOW);
    expect(file).toMatchObject({ format: EXPORT_FORMAT, version: EXPORT_VERSION, exportedAt: NOW });
    expect(file.themes.map((theme) => theme.id)).toEqual([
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
      'astro-1',
    ]);
    expect(file.themes.at(-1)).toEqual({
      id: 'astro-1',
      name: 'Astronomie',
      description: 'Le ciel et au-delà',
      categories: ['Étoiles', 'Planètes', 'Missions', 'Histoire', 'Divers'],
      base: false,
      createdAt: NOW - 5000,
    });
    expect(file.questions).toHaveLength(504);
    expect(file.questions.at(-3)).toMatchObject({ ...astronomy[0], themeId: 'astro-1' });
    const first = file.games.find((game) => game.id === 'game-1');
    expect(first?.questions).toHaveLength(6);
    expect(first?.questions[4]).toEqual(['astro-1', astronomy[0].text]);
  });

  it.each([
    ['a database with the base themes', true],
    ['an empty database', false],
  ])('comes back identical after an import into %s', (_, seeded) => {
    const original = exportData(richDatabase(), NOW);
    const target = testRepos(seeded);
    expect(importData(target, travel(original), NOW + 1)).not.toBeNull();
    expect(withoutDate(exportData(target, NOW + 2))).toEqual(withoutDate(original));
  });

  it('reports what an import added', () => {
    const original = travel(exportData(richDatabase(), NOW));
    expect(importData(testRepos(), original, NOW)).toEqual({
      themes: 1,
      questions: 4,
      played: 4,
      games: 2,
      ignored: 496,
    });
    expect(importData(testRepos(false), original, NOW)).toEqual({
      themes: 11,
      questions: 504,
      played: 0,
      games: 2,
      ignored: 0,
    });
  });

  it('changes nothing when the same file is imported twice', () => {
    const repos = testRepos();
    const file = travel(exportData(richDatabase(), NOW));
    importData(repos, file, NOW);
    const before = exportData(repos, NOW);
    expect(importData(repos, file, NOW)).toMatchObject({ themes: 0, questions: 0, games: 0 });
    expect(exportData(repos, NOW)).toEqual(before);
  });

  it('keeps the highest play count and the latest play date', () => {
    const repos = richDatabase();
    const file = exportData(repos, NOW);
    const question = file.questions.find((q) => q.text === astronomy[0].text);
    if (!question) throw new Error('question manquante');
    question.playCount = 5;
    question.lastPlayedAt = 10;
    importData(repos, travel(file), NOW);
    const stored = repos.questions.findByText('astro-1', astronomy[0].text);
    expect(stored).toMatchObject({ playCount: 5, lastPlayedAt: NOW - 2000 });
  });

  it('joins a theme that has the same name under another id', () => {
    const repos = richDatabase();
    const file = exportData(testRepos(), NOW);
    file.themes.push({ ...file.themes[0], id: 'astro-2', name: 'ASTRONOMIE', base: false });
    file.questions.push({
      ...astronomy[2],
      text: 'Quelle est la plus grosse planète ?',
      themeId: 'astro-2',
      origin: 'generated',
      addedAt: NOW,
      playCount: 0,
      lastPlayedAt: null,
    });
    expect(importData(repos, travel(file), NOW)).toMatchObject({ themes: 0, questions: 1 });
    expect(repos.themes.get('astro-2')).toBeNull();
    expect(repos.questions.listByTheme('astro-1')).toHaveLength(4);
  });

  it('ignores the entries it cannot trust, and counts them', () => {
    const repos = testRepos(false);
    const file = travel(exportData(richDatabase(), NOW));
    file.themes.push({ ...file.themes[0], id: 'bad', categories: ['A'] });
    file.questions.push({ ...file.questions[0], text: 'Nouvelle question ?', category: 7 });
    file.questions.push({ ...file.questions[1], text: 'Orpheline ?', themeId: 'nowhere' });
    file.games.push({ ...file.games[0], id: 'bad id with spaces' });
    expect(importData(repos, file, NOW)).toMatchObject({ themes: 11, questions: 504, ignored: 4 });
  });

  it('refuses an unknown content or a newer version, without writing anything', () => {
    const repos = testRepos(false);
    expect(importData(repos, null, NOW)).toBeNull();
    expect(importData(repos, [1, 2], NOW)).toBeNull();
    expect(importData(repos, { hello: 'world' }, NOW)).toBeNull();
    const newer = { ...travel(exportData(richDatabase(), NOW)), version: EXPORT_VERSION + 1 };
    expect(importData(repos, newer, NOW)).toBeNull();
    expect(repos.themes.list()).toHaveLength(0);
  });
});
