import { CATEGORY_COUNT } from '../../shared/constants';
import { normalize } from '../../shared/grading/normalize';
import {
  LEVELS,
  type Conversion,
  type Level,
  type NumberQuestion,
  type Question,
  type Range,
} from '../../shared/types';
import { ORIGINS, type GamePlayer, type Origin } from '../db/types';

/**
 * Our own format, used by the seed files and by the export. Unlike the checks on what an AI
 * writes, nothing is repaired or truncated here: an invalid entry is refused as a whole.
 */
const LIMITS = {
  themeId: 64,
  themeName: 40,
  themeDescription: 300,
  categoryName: 40,
  text: 500,
  explanation: 600,
  option: 200,
  unit: 40,
  display: 120,
  textAnswer: 100,
  textAnswers: 20,
  conversions: 3,
  conversionLabel: 60,
  playerName: 40,
  players: 12,
};

type Fields = Record<string, unknown>;

export const isFields = (value: unknown): value is Fields =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

export const isFiniteNumber = (value: unknown): value is number =>
  typeof value === 'number' && Number.isFinite(value);

export const isCount = (value: unknown): value is number =>
  Number.isInteger(value) && Number(value) >= 0;

export function isText(value: unknown, max: number, allowEmpty = false): value is string {
  return typeof value === 'string' && value.length <= max && (allowEmpty || value.trim() !== '');
}

function isRange(value: unknown): value is Range {
  return (
    Array.isArray(value) &&
    value.length === 2 &&
    value.every(isFiniteNumber) &&
    value[0] <= value[1]
  );
}

function isTextList(value: unknown, max: number, count: number): value is string[] {
  return Array.isArray(value) && value.length <= count && value.every((item) => isText(item, max));
}

const isLevel = (value: unknown): value is Level => LEVELS.some((level) => level === value);

function readConversions(value: unknown): Conversion[] | null {
  if (!Array.isArray(value) || value.length > LIMITS.conversions) return null;
  const conversions: Conversion[] = [];
  for (const item of value) {
    if (!isFields(item) || !isFiniteNumber(item.factor) || item.factor === 0) return null;
    if (!isText(item.label, LIMITS.conversionLabel, true)) return null;
    conversions.push({ factor: item.factor, label: item.label });
  }
  return conversions;
}

type NumberFields = Omit<NumberQuestion, 'category' | 'level' | 'text' | 'explanation'>;

function readNumberFields(o: Fields): NumberFields | null {
  const { answer, fullRange, halfRange, unit } = o;
  if (!isFiniteNumber(answer) || !isRange(fullRange) || !isRange(halfRange)) return null;
  if (fullRange[0] > answer || fullRange[1] < answer) return null;
  if (halfRange[0] > fullRange[0] || halfRange[1] < fullRange[1]) return null;
  if (!isText(unit, LIMITS.unit, true)) return null;
  const out: NumberFields = {
    type: 'num',
    answer,
    fullRange: [fullRange[0], fullRange[1]],
    halfRange: [halfRange[0], halfRange[1]],
    unit,
  };
  for (const flag of ['year', 'hoursMinutes', 'minutesSeconds', 'inMillions'] as const) {
    if (o[flag] === undefined) continue;
    if (typeof o[flag] !== 'boolean') return null;
    if (o[flag]) out[flag] = true;
  }
  if (o.display !== undefined) {
    if (!isText(o.display, LIMITS.display)) return null;
    out.display = o.display;
  }
  if (o.pileMargin !== undefined) {
    if (!isFiniteNumber(o.pileMargin) || o.pileMargin <= 0) return null;
    out.pileMargin = o.pileMargin;
  }
  if (o.conversions !== undefined) {
    const conversions = readConversions(o.conversions);
    if (!conversions) return null;
    out.conversions = conversions;
  }
  return out;
}

/** A question in our format, with only its known fields, or null if anything is wrong. */
export function readQuestion(input: unknown): Question | null {
  if (!isFields(input)) return null;
  const { category, level, text, explanation } = input;
  if (!isCount(category) || category >= CATEGORY_COUNT || !isLevel(level)) return null;
  if (!isText(text, LIMITS.text) || !isText(explanation, LIMITS.explanation, true)) return null;
  const common = { category, level, text, explanation };
  switch (input.type) {
    case 'qcm': {
      const { options, answerIndex } = input;
      if (!isTextList(options, LIMITS.option, 4) || options.length < 2) return null;
      if (new Set(options).size < options.length) return null;
      if (!isCount(answerIndex) || answerIndex >= options.length) return null;
      return { ...common, type: 'qcm', options: [...options], answerIndex };
    }
    case 'num': {
      const fields = readNumberFields(input);
      return fields && { ...common, ...fields };
    }
    case 'txt': {
      const { accepted, rejected, display } = input;
      if (!isTextList(accepted, LIMITS.textAnswer, LIMITS.textAnswers) || !accepted.length)
        return null;
      if (!accepted.every((answer) => normalize(answer))) return null;
      if (!isTextList(rejected, LIMITS.textAnswer, LIMITS.textAnswers)) return null;
      if (!isText(display, LIMITS.display)) return null;
      return { ...common, type: 'txt', accepted: [...accepted], rejected: [...rejected], display };
    }
    default:
      return null;
  }
}

export interface ThemeFields {
  id: string;
  name: string;
  description: string;
  categories: string[];
}

/** Theme id, name, description and 5 distinct categories, as stored. */
export function readThemeFields(input: unknown): ThemeFields | null {
  if (!isFields(input)) return null;
  const { id, name, description, categories } = input;
  if (typeof id !== 'string' || !/^[\w-]+$/.test(id) || id.length > LIMITS.themeId) return null;
  if (!isText(name, LIMITS.themeName) || !isText(description, LIMITS.themeDescription, true)) {
    return null;
  }
  if (!isTextList(categories, LIMITS.categoryName, CATEGORY_COUNT)) return null;
  const distinct = new Set(categories.map(normalize));
  if (categories.length !== CATEGORY_COUNT || distinct.size !== CATEGORY_COUNT) return null;
  return { id, name, description, categories: [...categories] };
}

export const readOrigin = (value: unknown): Origin | null =>
  ORIGINS.find((origin) => origin === value) ?? null;

export function readTimestamp(value: unknown): number | null {
  return isCount(value) ? Number(value) : null;
}

export function readPlayers(value: unknown): GamePlayer[] | null {
  if (!Array.isArray(value) || value.length > LIMITS.players) return null;
  const players: GamePlayer[] = [];
  for (const item of value) {
    if (!isFields(item) || !isText(item.name, LIMITS.playerName, true)) return null;
    if (!isFiniteNumber(item.score)) return null;
    const { categories } = item;
    if (!Array.isArray(categories) || categories.length > 64 || !categories.every(isCount)) {
      return null;
    }
    players.push({ name: item.name, score: item.score, categories: [...categories] });
  }
  return players;
}
