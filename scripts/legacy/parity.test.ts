import { isDeepStrictEqual } from 'node:util';
import { describe, expect, it } from 'vitest';
import { formatNumber, formatPoints } from '../../shared/format';
import { correctAnswer, givenAnswer, grade, toleranceText } from '../../shared/grading/grade';
import { levenshtein, normalize } from '../../shared/grading/normalize';
import { parseNumber } from '../../shared/grading/number';
import { newThemeCategoriesPrompt, newThemePrompt, reservePrompt } from '../../shared/prompts';
import { questionKey } from '../../shared/question-key';
import type { GradeResult } from '../../shared/types';
import {
  cleanCategories,
  cleanQuestions,
  parseJsonArray,
  parseJsonObject,
  parseQuestion,
} from '../../shared/validate';
import { fromLegacyQuestion } from './convert';
import { GENERAL_ANSWERS, NOT_QUESTIONS, answersFor, mutations } from './corpus';
import { loadLegacyData, loadLegacyFunctions, type LegacyQuestion } from './load';

const legacy = loadLegacyFunctions();
const data = loadLegacyData();
const seeds = data.themes.flatMap((theme) => data.questions[theme.id]);

/** Copies a value out of the sandbox realm, so that it compares like a local one. */
const plain = <T>(value: unknown): T =>
  (value === undefined ? undefined : JSON.parse(JSON.stringify(value))) as T;
const call = <T>(name: string, ...args: unknown[]): T => plain<T>(legacy[name](...args));

/** Synthetic questions for the options no seed question uses. */
const SYNTHETIC: LegacyQuestion[] = [
  { c: 0, l: 2, t: 'num', q: 'Zéro absolu ?', ans: -273, f: [-274, -272], h: [-280, -260], u: '°C', x: '' },
  { c: 0, l: 2, t: 'num', q: 'Durée ?', ans: 3.5, f: [3.4, 3.6], h: [3, 4], u: 'min', x: '', ms: 1 },
  { c: 0, l: 2, t: 'num', q: 'Année ?', ans: 44, f: [44, 44], h: [40, 50], u: '', x: '', alt: [[-1, ' (négatif)'], [0.001, '']] },
  { c: 0, l: 2, t: 'num', q: 'Population ?', ans: 2500, f: [2400, 2600], h: [2000, 3000], u: '', x: '', pk: 10 },
];

/** Compares every input, and reports the differences together rather than one by one. */
function differences<T>(inputs: T[], ours: (input: T) => unknown, theirs: (input: T) => unknown) {
  return inputs
    .map((input) => ({ input, ours: plain(ours(input)), theirs: plain(theirs(input)) }))
    .filter(({ ours, theirs }) => !isDeepStrictEqual(ours, theirs));
}

describe('the port grades like the legacy site', () => {
  const questions = [...seeds, ...SYNTHETIC];
  const fnum = (q: LegacyQuestion) => (value: number) => call<string>('fnum', value, q);

  it.each(questions.map((q) => [String(q.q).slice(0, 60), q] as const))('%s', (_, q) => {
    const converted = fromLegacyQuestion(q);
    const raws: (string | null)[] = [null, ...answersFor(q, fnum(q))];
    const toLegacyShape = (r: GradeResult) => ({ p: r.points, why: r.why, pile: r.pile });
    expect(
      differences(
        raws,
        (raw) => toLegacyShape(grade(converted, raw)),
        (raw) => call('grade', q, raw),
      ),
    ).toEqual([]);
  });

  it('parses numbers the same way, whatever the options', () => {
    const options = [{ ans: 1 }, { ans: 5000 }, { ans: -5, hm: 1 }, { ans: 3.5, ms: 1 }, { ans: 160, mm: 1 }];
    const inputs = options.flatMap((o) => GENERAL_ANSWERS.map((raw) => ({ raw, o })));
    const ours = ({ raw, o }: (typeof inputs)[number]) =>
      String(parseNumber(raw, { answer: o.ans, hoursMinutes: !!o.hm, minutesSeconds: !!o.ms, inMillions: !!o.mm }));
    expect(differences(inputs, ours, ({ raw, o }) => String(legacy.parseNum(raw, o)))).toEqual([]);
  });

  it('normalizes and measures distances the same way', () => {
    const texts = [...new Set(seeds.flatMap((q) => [q.q, q.show, ...((q.acc ?? []) as string[]), ...((q.rej ?? []) as string[]), ...((q.o ?? []) as string[])]))]
      .filter((text): text is string => typeof text === 'string')
      .concat(GENERAL_ANSWERS);
    expect(differences(texts, normalize, (text) => legacy.norm(text))).toEqual([]);
    const pairs = texts.slice(0, 300).map((text, i) => [normalize(text), normalize(texts[(i * 7) % texts.length])]);
    expect(differences(pairs, ([a, b]) => levenshtein(a, b), ([a, b]) => legacy.lev(a, b))).toEqual([]);
    expect(differences(texts, questionKey, (text) => legacy.qkey({ q: text }))).toEqual([]);
  });

  it('shows answers, tolerances and points the same way', () => {
    const questions = [...seeds, ...SYNTHETIC];
    const pairs = questions.map((q) => [fromLegacyQuestion(q), q] as const);
    expect(differences(pairs, ([ours]) => correctAnswer(ours), ([, q]) => legacy.good(q))).toEqual([]);
    expect(differences(pairs, ([ours]) => toleranceText(ours), ([, q]) => legacy.tolText(q))).toEqual([]);
    const choices = pairs.filter(([, q]) => q.t === 'qcm').flatMap(([ours, q]) => ['0', '1', '2', '3', '9'].map((raw) => [ours, q, raw] as const));
    expect(differences(choices, ([ours, , raw]) => givenAnswer(ours, raw), ([, q, raw]) => legacy.said(q, raw))).toEqual([]);
    const values = [-3, -2.75, -1.5, -1.25, -0.5, -0.25, 0, 0.25, 0.5, 0.75, 1, 1.5, 2.25, 10.5, Number.NaN];
    expect(differences(values, formatPoints, (value) => legacy.fmt(value))).toEqual([]);
    const numbers = [0, 1, -1, 1.44, 42.195, 1234.5678, -98765.4321, 1e9, 1825, 160];
    const formats = numbers.flatMap((value) => [{ value, year: false }, { value, year: true }]);
    expect(differences(formats, ({ value, year }) => formatNumber(value, { year }), ({ value, year }) => legacy.fnum(value, year ? { yr: 1 } : {}))).toEqual([]);
  });
});

describe('the port validates like the legacy site', () => {
  const inputs = [...seeds, ...SYNTHETIC].flatMap(mutations).concat(NOT_QUESTIONS);

  it('accepts and cleans the same questions', () => {
    const theirs = (input: unknown) => {
      const out = call<LegacyQuestion | null>('fromAny', input, 2);
      return out && fromLegacyQuestion(out);
    };
    expect(differences(inputs, (input) => parseQuestion(input, 2), theirs)).toEqual([]);
  });

  it('keeps the same questions out of a pasted list', () => {
    const list = inputs.slice(0, 400);
    const avoid = [[String(seeds[0].q)], [String(seeds[3].q)]];
    for (const category of [undefined, 1]) {
      const ours = cleanQuestions(list, { category, avoid: avoid.flat() });
      const theirs = call<LegacyQuestion[]>('cleanList', { avoid }, list, category ?? null);
      expect(ours).toEqual(theirs.map(fromLegacyQuestion));
    }
  });

  it('finds the same JSON and the same categories', () => {
    const texts = ['[1,2]', 'avant [1, [2]] après', '{"cats":["A"]}', '```json\n{"a":[1]}\n```', '[1,', '{"a":}', '', 'rien', '[{"a":1}]'];
    expect(differences(texts, parseJsonArray, (text) => legacy.parseArr(text))).toEqual([]);
    expect(differences(texts, parseJsonObject, (text) => legacy.parseObj(text))).toEqual([]);
    const lists = [[' Cinéma ', 'cinema', '', null, 'Séries', 'A'.repeat(50), 'x', 'y', 'z'], 'Cinéma', [1, 2, 2], undefined];
    expect(differences(lists, cleanCategories, (list) => legacy.cleanCats(list))).toEqual([]);
  });
});

describe('the prompts keep the legacy rules', () => {
  const custom = { id: 'u1', name: 'Astronomie', desc: 'Planètes et étoiles', cats: ['A', 'B', 'C', 'D', 'E'] };

  it.each([...data.themes, custom].map((theme) => [theme.id, theme] as const))('%s', (_, theme) => {
    const promptTheme = {
      id: theme.id,
      name: theme.name,
      description: theme.desc,
      categories: theme.cats,
      custom: theme.id === custom.id,
    };
    const needs = [{ category: 1, slots: [{ level: 2, type: 'qcm' }, { level: 3, type: 'num' }] }] as const;
    const prompt = reservePrompt(promptTheme, needs, [], 'paste');
    expect(prompt.startsWith(`${call<string>('HEADP', theme)}\n`)).toBe(true);
    const lines = new Set(prompt.split('\n'));
    const rules = call<string>('RULESP', theme)
      .split('\n')
      .filter((line) => line && !/^- (Difficulté|Types) par catégorie/.test(line));
    expect(rules.filter((line) => !lines.has(line))).toEqual([]);
  });

  it('writes the new theme prompts word for word', () => {
    const entries = [
      { name: 'Astronomie', desc: 'Planètes et étoiles' },
      { name: '  Cuisine ', desc: '  ' },
      { name: '', desc: '' },
    ];
    for (const { name, desc } of entries) {
      expect(newThemePrompt(name, desc)).toBe(call('ntPrompt', { name, desc }));
      expect(newThemeCategoriesPrompt(name, desc)).toBe(call('ntCatsPrompt', { name, desc }));
    }
  });
});
