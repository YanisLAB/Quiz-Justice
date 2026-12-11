import { describe, expect, it } from 'vitest';
import { answerFor } from '../generation/fake-gemini';
import { createReserve } from '../reserve/service';
import { testRepos } from '../test-support';
import { createCatalog, ThemeError } from './catalog';

const NOW = Date.UTC(2026, 11, 11, 9);

function setup() {
  const repos = testRepos();
  const reserve = createReserve(repos);
  return { repos, reserve, catalog: createCatalog(repos, reserve, () => NOW) };
}

/** Plays the first `count` questions of a category of a theme. */
function play(
  repos: ReturnType<typeof testRepos>,
  themeId: string,
  category: number,
  count: number,
) {
  const ids = repos.questions
    .listByTheme(themeId)
    .filter((q) => q.question.category === category)
    .slice(0, count);
  repos.questions.markPlayed(
    ids.map((q) => q.id),
    NOW - 1000,
  );
  return ids;
}

const codeOf = (action: () => unknown) => {
  try {
    action();
  } catch (error) {
    if (error instanceof ThemeError) return { code: error.code, ...error.details };
    throw error;
  }
  return null;
};

describe('completion prompt', () => {
  it('asks for exactly what was played, with the same levels and types, and the questions to avoid', () => {
    const { repos, catalog } = setup();
    const played = play(repos, 'pop', 1, 2);
    const prompt = catalog.completionPrompt('pop');
    expect(prompt).toContain('Écris exactement 2 questions NOUVELLES');
    expect(prompt).toContain('- 1 = Séries : 2 questions');
    expect(prompt).not.toMatch(/^- 0 = /m);
    for (const { question } of played) {
      expect(prompt).toContain(`(l = ${question.level})`);
      expect(prompt).toContain(`- [1] ${question.text.slice(0, 160)}`);
    }
    expect(prompt).toContain('dans un seul bloc de code');
  });

  it('is empty when nothing is missing, and refuses an unknown theme', () => {
    const { catalog } = setup();
    expect(catalog.completionPrompt('pop')).toBe('');
    expect(codeOf(() => catalog.completionPrompt('inconnu'))).toEqual({ code: 'not_found' });
  });
});

describe('pasted completion', () => {
  it('keeps the valid new questions, capped at what each category misses', () => {
    const { repos, reserve, catalog } = setup();
    play(repos, 'pop', 1, 2);
    play(repos, 'pop', 3, 1);
    const answer = answerFor(catalog.completionPrompt('pop')) as Record<string, unknown>[];
    expect(answer).toHaveLength(3);
    const extra = { ...answer[0], q: 'Une question de trop ?' };
    const invalid = { t: 'q', c: 1, q: 'Sans options ?' };
    const text = `Voici :\n${JSON.stringify([...answer, extra, invalid])}\nBon jeu !`;
    expect(catalog.addPasted('pop', text)).toBe(3);
    expect(reserve.reserve('pop')?.categories.map((c) => c.fresh)).toEqual([10, 10, 10, 10, 10]);
    expect(codeOf(() => catalog.addPasted('pop', text))).toEqual({ code: 'full' });
  });

  it('explains what is wrong with the answer', () => {
    const { repos, catalog } = setup();
    play(repos, 'pop', 0, 1);
    expect(codeOf(() => catalog.addPasted('pop', 'rien'))).toEqual({ code: 'no_array' });
    const existing = repos.questions.listByTheme('pop')[3].question;
    const duplicate = [{ t: 'q', c: 0, l: 1, q: existing.text, o: ['a', 'b'], a: 0 }];
    expect(codeOf(() => catalog.addPasted('pop', JSON.stringify(duplicate)))).toEqual({
      code: 'none_valid',
      total: 1,
    });
  });
});

describe('pasted new theme', () => {
  const input = { name: 'Cinéma français', description: '  Des films.  ' };
  const answer = (count: number) =>
    JSON.stringify({
      cats: ['Années 90', 'Années 2000', 'Comédies', 'Acteurs', 'Réalisateurs'],
      questions: Array.from({ length: count }, (_, i) => ({
        t: 'q',
        c: i % 5,
        l: 2,
        q: `Film numéro ${i} ?`,
        o: ['A', 'B', 'C', 'D'],
        a: 0,
      })),
    });

  it('creates a custom theme at the end of the list with its questions', () => {
    const { reserve, catalog } = setup();
    const theme = catalog.createPasted(input, answer(50));
    expect(theme).toMatchObject({
      name: 'Cinéma français',
      description: 'Des films.',
      base: false,
    });
    expect(theme.id).toMatch(/^u/);
    const summary = reserve.summaries().at(-1);
    expect(summary).toMatchObject({ id: theme.id, ready: true, fresh: 50, generating: 0 });
  });

  it('needs a free name, 5 categories and 40 valid questions out of 50', () => {
    const { catalog } = setup();
    expect(codeOf(() => catalog.createPasted({ name: 'x', description: '' }, answer(50)))).toEqual({
      code: 'invalid_name',
    });
    expect(
      codeOf(() => catalog.createPasted({ name: 'MATHS', description: '' }, answer(50))),
    ).toEqual({ code: 'duplicate' });
    expect(codeOf(() => catalog.createPasted(input, 'pas de json'))).toEqual({ code: 'no_json' });
    expect(codeOf(() => catalog.createPasted(input, '{"cats":["a"],"questions":[]}'))).toEqual({
      code: 'no_categories',
    });
    expect(codeOf(() => catalog.createPasted(input, answer(39)))).toEqual({
      code: 'too_few',
      valid: 39,
      total: 39,
    });
  });

  it('leaves a theme short of 10 questions in a category « en préparation »', () => {
    const { reserve, catalog } = setup();
    const theme = catalog.createPasted(input, answer(42));
    expect(reserve.summaries().find((t) => t.id === theme.id)).toMatchObject({
      ready: false,
      missing: 8,
    });
  });
});

describe('theme deletion', () => {
  it('deletes a custom theme with its questions, never a base theme', () => {
    const { repos, catalog } = setup();
    const theme = catalog.create({ name: 'Perso', description: '' }, ['a', 'b', 'c', 'd', 'e']);
    catalog.remove(theme.id);
    expect(repos.themes.get(theme.id)).toBeNull();
    expect(codeOf(() => catalog.remove('pop'))).toEqual({ code: 'base_theme' });
    expect(codeOf(() => catalog.remove(theme.id))).toEqual({ code: 'not_found' });
  });
});
