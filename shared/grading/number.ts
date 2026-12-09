import { GRADE_REASONS } from '../labels';
import type { GradeResult, NumberQuestion } from '../types';

type ParseOptions = Pick<
  NumberQuestion,
  'answer' | 'hoursMinutes' | 'minutesSeconds' | 'inMillions'
>;

/** Reads « 1 h 30 », « 2'30 », « 1 234 », « 1.234 », « 2,5 k », « 160 millions », « 3 milliards »… */
export function parseNumber(raw: string, question: ParseOptions): number | null {
  let text = String(raw)
    .toLowerCase()
    .replace(/[−–—]/g, '-')
    .replace(/-\s+(?=\d)/, '-')
    .trim();
  if (!text) return null;
  if (question.hoursMinutes) {
    const match = text.match(/(\d+)\s*h\s*(\d{1,2})?/);
    if (match) return Number(match[1]) * 60 + (match[2] ? Number(match[2]) : 0);
  }
  if (question.minutesSeconds) {
    const match = text.match(/(\d+(?:[.,]\d+)?)\s*(?:minutes?|mins?|mn|m|')\s*(\d{1,2})?/);
    if (match) {
      return parseFloat(match[1].replace(',', '.')) + (match[2] ? Number(match[2]) / 60 : 0);
    }
  }
  text = text.replace(/(\d)[\s\u00a0\u202f']+(?=\d{3}(?!\d))/g, '$1');
  // « 1.234 » or « 1,234 » is a thousands separator only when the expected answer is that large.
  const token = (text.match(/-?[\d.,]+/) ?? [''])[0];
  if (Math.abs(question.answer) >= 1000 && /^-?\d{1,3}([.,]\d{3})+$/.test(token)) {
    text = text.replace(token, token.replace(/[.,]/g, ''));
  }
  text = text.replace(',', '.');
  const match = text.match(/-?\d+(?:\.\d+)?(?:e[+-]?\d+)?/);
  if (!match) return null;
  let value = parseFloat(match[0]);
  const rest = text.slice((match.index ?? 0) + match[0].length);
  if (/^\s*k\b/.test(rest)) value *= 1e3;
  else if (/^\s*millions?/.test(rest)) value *= 1e6;
  else if (/^\s*milliards?/.test(rest)) value *= 1e9;
  if (question.inMillions && Math.abs(value) >= 1e5) value /= 1e6;
  return value;
}

const inRange = (value: number, [min, max]: readonly [number, number]) =>
  value >= min && value <= max;

export function gradeNumber(raw: string, question: NumberQuestion): GradeResult {
  const value = parseNumber(raw, question);
  if (value === null || !Number.isFinite(value)) return { points: 0, why: GRADE_REASONS.notNumber };
  const { fullRange, halfRange, answer } = question;
  const readings: [number, string][] = [
    [value, ''],
    ...(question.conversions ?? []).map(({ factor, label }): [number, string] => [
      value * factor,
      label,
    ]),
  ];
  const exactOnly = fullRange[0] === fullRange[1];
  for (const [reading, label] of readings) {
    if (!inRange(reading, fullRange)) continue;
    const pile = !exactOnly && Math.abs(reading - answer) <= (question.pileMargin || 1e-9);
    const why = pile ? GRADE_REASONS.pile : exactOnly ? GRADE_REASONS.right : GRADE_REASONS.inRange;
    return { points: 1, why: why + label, pile };
  }
  for (const [reading, label] of readings) {
    if (inRange(reading, halfRange)) return { points: 0.5, why: GRADE_REASONS.close + label };
  }
  if (answer < 0 && inRange(-value, fullRange)) {
    return { points: 0.5, why: GRADE_REASONS.wrongSign };
  }
  return { points: 0, why: GRADE_REASONS.wrong };
}
