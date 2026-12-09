import type { LegacyQuestion } from './load';

/** Answers worth trying on any question. */
export const GENERAL_ANSWERS = [
  '', ' ', 'je sais pas', '0', '1', '2', '3', '4', '01', ' 1', '0.0', '-1', '1e3', '1e999', '12abc',
  'k', 'NaN', 'Infinity', '1 000', '1.000', '1,000', '½', '!!!', 'le', "c'est", 'Vrai', 'Faux',
  '10 %', '3h', '3 h 05', "2'", "2'30", '2 min 30', '1 million', '2 milliards', '5k', '2,5 k',
  '− 12', '—7', 'H₂O', 'Œuvre', 'environ 1 500 km',
];

const numbers = (q: LegacyQuestion) => {
  const ans = q.ans as number;
  const [f0, f1] = q.f as number[];
  const [h0, h1] = q.h as number[];
  return [ans, f0, f1, h0, h1, -ans, ans * 1000, ans / 1000, ans * 1e6, ans * 1e9, ans + 0.4,
    ans - 0.6, f0 - 1, f1 + 1, h0 - 1, h1 + 1, Math.round(ans * 1.1), -ans - 1, (f0 + h0) / 2];
};

function numberAnswers(q: LegacyQuestion, format: (value: number) => string): string[] {
  const unit = typeof q.u === 'string' && q.u ? ` ${q.u}` : '';
  const out = typeof q.show === 'string' ? [q.show] : [];
  for (const value of numbers(q)) {
    const plain = String(value);
    out.push(
      plain,
      plain.replace('.', ','),
      format(value),
      format(value) + unit,
      `${value} millions`,
      `${value / 1e3} k`,
      `${value / 1e9} milliards`,
      `− ${Math.abs(value)}`,
      `${Math.floor(value / 60)} h ${Math.round(value % 60)}`,
      `${Math.floor(value)}'${Math.round((value % 1) * 60)}`,
      `${Math.floor(value)} min 30`,
      `environ ${plain}${unit}`,
    );
  }
  return out;
}

function textVariants(text: string): string[] {
  const middle = Math.floor(text.length / 2);
  const stripped = text.normalize('NFD').replace(/[̀-ͯ]/g, '');
  return [
    text,
    text.toUpperCase(),
    stripped,
    `le ${text}`,
    `c'est ${text}`,
    `${text} !`,
    `je crois que ${text}`,
    text.slice(0, middle) + text.slice(middle + 1),
    text.slice(0, middle) + 'x' + text.slice(middle),
    text.slice(0, middle) + text.slice(middle + 1, middle + 2) + text.slice(middle, middle + 1) + text.slice(middle + 2),
    text.slice(0, 3),
    `${text}s`,
  ];
}

/** Many plausible and implausible answers to one legacy question. */
export function answersFor(q: LegacyQuestion, format: (value: number) => string): string[] {
  const specific =
    q.t === 'num'
      ? numberAnswers(q, format)
      : q.t === 'txt'
        ? [...(q.acc as string[]), ...(q.rej as string[]), q.show as string].flatMap(textVariants)
        : [];
  return [...new Set([...GENERAL_ANSWERS, ...specific])];
}

/** Variants of a valid legacy question, some valid, some not, to compare both validations. */
export function mutations(q: LegacyQuestion): unknown[] {
  const out: unknown[] = [
    q,
    { ...q, c: undefined },
    { ...q, c: '3' },
    { ...q, c: 99 },
    { ...q, c: null },
    { ...q, l: 7 },
    { ...q, l: '1' },
    { ...q, q: `  ${String(q.q)}  ` },
    { ...q, q: '' },
    { ...q, x: undefined },
    { ...q, t: String(q.t).charAt(0) },
    { ...q, t: 'autre' },
  ];
  if (q.t === 'qcm') {
    const options = q.o as string[];
    out.push(
      { ...q, o: [...options, 'Encore une'] },
      { ...q, o: [options[0], options[0]] },
      { ...q, o: [options[0], ''] },
      { ...q, a: options.length },
      { ...q, a: '1' },
      { ...q, a: 0.5 },
    );
  }
  if (q.t === 'num') {
    const ans = q.ans as number;
    out.push(
      { ...q, ans: String(ans) },
      { ...q, ans: 'beaucoup' },
      { ...q, ans: null },
      { ...q, f: [ans + 1, ans + 2] },
      { ...q, f: undefined, h: undefined },
      { ...q, h: [ans, ans] },
      { ...q, h: 'large' },
      { ...q, alt: [[-1, 'av. J.-C.'], [0.001, 'en milliers'], [0, 'nul'], ['2', 7]] },
      { ...q, pk: 0 },
      { ...q, pk: '0.5' },
      { ...q, yr: 1, hm: 1, ms: 1, mm: 1 },
      { ...q, show: '   ' },
      { ...q, u: 'u'.repeat(40) },
    );
  }
  if (q.t === 'txt') {
    out.push(
      { ...q, acc: [] },
      { ...q, acc: ['!!!', ...(q.acc as string[])] },
      { ...q, show: undefined },
      { ...q, rej: 'non' },
      { ...q, acc: Array.from({ length: 20 }, (_, i) => `mot ${i}`) },
    );
  }
  return out;
}

/** Inputs that are not questions at all. */
export const NOT_QUESTIONS: unknown[] = [
  null,
  undefined,
  'texte',
  42,
  [],
  { q: 'Seule' },
  { q: 'Liste', t: 'q', o: 'AB', a: 0, c: 0 },
  { q: 'Liste', t: 'q', o: [1, 2], a: 1, c: 0 },
  { q: 'Mots', t: 't', acc: 'Paris', c: 0 },
  { q: 'Nombre', t: 'n', ans: [], c: 0 },
];
