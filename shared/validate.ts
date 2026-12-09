import { normalize } from './grading/normalize';
import {
  LEVELS,
  type Conversion,
  type NumberQuestion,
  type Question,
  type QuestionType,
  type Range,
} from './types';

/** Categories per theme. */
export const CATEGORY_COUNT = 5;

const MAX_CATEGORY_INDEX = 63;
const MAX_LENGTH = {
  text: 320,
  explanation: 420,
  option: 140,
  unit: 24,
  conversionLabel: 40,
  display: 90,
  textAnswer: 60,
  category: 40,
};
const MAX_TEXT_ANSWERS = 12;
const MAX_CONVERSIONS = 3;

/** Short keys of the copy-paste format (and of the legacy site), full names accepted too. */
const TYPE_ALIASES = new Map<string, QuestionType>([
  ['q', 'qcm'],
  ['qcm', 'qcm'],
  ['n', 'num'],
  ['num', 'num'],
  ['t', 'txt'],
  ['txt', 'txt'],
]);

type Fields = Record<string, unknown>;
type NumberFields = Omit<NumberQuestion, 'type' | 'category' | 'level' | 'text' | 'explanation'>;

const isFields = (value: unknown): value is Fields => typeof value === 'object' && value !== null;

/** Trimmed and truncated string, or '' for anything else. */
function cleanString(value: unknown, max: number): string {
  return typeof value === 'string' && value.trim() ? value.trim().slice(0, max) : '';
}

const stringOf = (value: unknown, max: number) => cleanString(String(value ?? ''), max);

function numberPair(value: unknown): Range | null {
  if (!Array.isArray(value) || value.length !== 2) return null;
  const pair = value.map(Number);
  return pair.every(Number.isFinite) ? [pair[0], pair[1]] : null;
}

function textAnswers(value: unknown): string[] {
  return (Array.isArray(value) ? value : [])
    .map((item) => stringOf(item, MAX_LENGTH.textAnswer))
    .filter((item) => normalize(item))
    .slice(0, MAX_TEXT_ANSWERS);
}

function numberFields(o: Fields, text: string): NumberFields | null {
  const answer = Number(o.ans);
  if (!Number.isFinite(answer)) return null;
  let fullRange = numberPair(o.f) ?? [answer, answer];
  if (fullRange[0] > answer || fullRange[1] < answer) fullRange = [answer, answer];
  let halfRange = numberPair(o.h) ?? fullRange;
  if (halfRange[0] > fullRange[0] || halfRange[1] < fullRange[1]) halfRange = fullRange;
  const fields: NumberFields = {
    answer,
    fullRange,
    halfRange,
    unit: cleanString(o.u, MAX_LENGTH.unit),
  };
  const looksLikeYear =
    Number.isInteger(answer) && answer >= 1000 && answer <= 2100 && /ann[ée]e/i.test(text);
  if (o.yr || looksLikeYear) fields.year = true;
  if (o.hm) fields.hoursMinutes = true;
  if (o.ms) fields.minutesSeconds = true;
  if (o.mm) fields.inMillions = true;
  const pileMargin = Number(o.pk);
  if (Number.isFinite(pileMargin) && pileMargin > 0) fields.pileMargin = pileMargin;
  if (Array.isArray(o.alt)) {
    fields.conversions = o.alt
      .filter(
        (item) => Array.isArray(item) && Number(item[0]) > 0 && Number.isFinite(Number(item[0])),
      )
      .slice(0, MAX_CONVERSIONS)
      .map(([factor, label]): Conversion => {
        const clean = stringOf(label, MAX_LENGTH.conversionLabel);
        return { factor: Number(factor), label: clean ? ` ${clean}` : '' };
      });
  }
  const display = cleanString(o.show, MAX_LENGTH.display);
  if (display) fields.display = display;
  return fields;
}

/**
 * A question written by an AI, pasted by hand or imported from the legacy site, checked field
 * by field. `fallbackCategory` is used when the question carries no valid "c".
 */
export function parseQuestion(input: unknown, fallbackCategory: number): Question | null {
  if (!isFields(input)) return null;
  const text = cleanString(input.q, MAX_LENGTH.text);
  if (!text) return null;
  const rawLevel = Number(input.l);
  const level = LEVELS.find((l) => l === rawLevel) ?? 2;
  const explanation = cleanString(input.x, MAX_LENGTH.explanation);
  const rawCategory = Number(input.c);
  const category =
    Number.isInteger(rawCategory) && rawCategory >= 0 && rawCategory <= MAX_CATEGORY_INDEX
      ? rawCategory
      : fallbackCategory;
  if (!(category >= 0 && category <= MAX_CATEGORY_INDEX)) return null;
  const common = { category, level, text, explanation };

  switch (TYPE_ALIASES.get(String(input.t))) {
    case 'qcm': {
      const raw = input.o;
      if (!Array.isArray(raw) || raw.length < 2 || raw.length > 4) return null;
      const options = raw.map((option) => stringOf(option, MAX_LENGTH.option));
      if (options.some((option) => !option) || new Set(options).size < options.length) return null;
      const answerIndex = Number(input.a);
      if (!(Number.isInteger(answerIndex) && answerIndex >= 0 && answerIndex < options.length)) {
        return null;
      }
      return { ...common, type: 'qcm', options, answerIndex };
    }
    case 'num': {
      const fields = numberFields(input, text);
      return fields && { ...common, type: 'num', ...fields };
    }
    case 'txt': {
      const accepted = textAnswers(input.acc);
      if (!accepted.length) return null;
      return {
        ...common,
        type: 'txt',
        accepted,
        rejected: textAnswers(input.rej),
        display: cleanString(input.show, MAX_LENGTH.display) || accepted[0],
      };
    }
    default:
      return null;
  }
}

/** The JSON array found between the first « [ » and the last « ] » of a pasted answer. */
export function parseJsonArray(text: unknown): unknown[] | null {
  const value = parseBetween(text, '[', ']');
  return Array.isArray(value) ? value : null;
}

/** The JSON object found between the first « { » and the last « } » of a pasted answer. */
export function parseJsonObject(text: unknown): Fields | null {
  const value = parseBetween(text, '{', '}');
  return isFields(value) && !Array.isArray(value) ? value : null;
}

function parseBetween(text: unknown, open: string, close: string): unknown {
  const source = String(text || '');
  const start = source.indexOf(open);
  const end = source.lastIndexOf(close);
  if (start < 0 || end <= start) return null;
  try {
    return JSON.parse(source.slice(start, end + 1));
  } catch {
    return null;
  }
}

/** Up to 5 distinct category names. */
export function cleanCategories(value: unknown): string[] {
  const out: string[] = [];
  for (const item of Array.isArray(value) ? value : []) {
    const name = String(item ?? '')
      .trim()
      .slice(0, MAX_LENGTH.category);
    if (name && !out.some((other) => normalize(other) === normalize(name))) out.push(name);
  }
  return out.slice(0, CATEGORY_COUNT);
}

export interface CleanOptions {
  /** Forces every question into this category. */
  category?: number;
  /** Question texts already in the theme: their duplicates are dropped. */
  avoid?: readonly string[];
}

/** Valid questions of a theme's categories, without duplicates. */
export function cleanQuestions(list: unknown, options: CleanOptions = {}): Question[] {
  const { category, avoid = [] } = options;
  const seen = new Set(avoid.map(normalize));
  const out: Question[] = [];
  for (const item of Array.isArray(list) ? list : []) {
    const input = category === undefined ? item : { ...(isFields(item) ? item : {}), c: category };
    const question = parseQuestion(input, category ?? -1);
    if (!question || question.category >= CATEGORY_COUNT) continue;
    const key = normalize(question.text);
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(question);
  }
  return out;
}
