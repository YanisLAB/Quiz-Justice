import { grade } from './grading/grade';
import type { GradeResult, Points, Question } from './types';

/** The host's changes to one player's answer. */
export interface Override {
  verdict?: Points;
  delta?: number;
}

export interface RoundInput {
  question: Question;
  /** Raw answers by player id; a player missing here sent nothing. */
  answers: Readonly<Record<string, string>>;
  overrides?: Readonly<Record<string, Override>>;
}

export interface ScoredAnswer {
  pid: string;
  raw: string | null;
  grade: GradeResult;
  points: Points;
  /** The host changed the automatic verdict. */
  manual: boolean;
  delta: number;
  solo: boolean;
  pile: boolean;
  hard: boolean;
  total: number;
}

export interface GameScore {
  totals: Record<string, number>;
  /** Right answers per category, by player id. */
  categories: Record<string, number[]>;
  rounds: ScoredAnswer[][];
}

export interface RankedPlayer {
  pid: string;
  total: number;
  categories: number[];
  /** Tied players share a position. */
  position: number;
}

const own = <T>(record: Readonly<Record<string, T>>, key: string): T | undefined =>
  Object.hasOwn(record, key) ? record[key] : undefined;

/**
 * Right 1, close ½. A right answer earns +1 on a ★★★ question, +1 if nobody else found it
 * (from 2 players), +1 for a « Pile » on an estimate. The host's delta is added last.
 */
export function scoreRound(playerIds: readonly string[], round: RoundInput): ScoredAnswer[] {
  const { question, answers, overrides = {} } = round;
  const rows = playerIds.map((pid) => {
    const raw = own(answers, pid) ?? null;
    const result = grade(question, raw);
    const override = own(overrides, pid) ?? {};
    const verdict = override.verdict;
    return {
      pid,
      raw,
      grade: result,
      points: verdict ?? result.points,
      manual: verdict !== undefined && verdict !== result.points,
      delta: Number(override.delta) || 0,
    };
  });
  const rightCount = rows.filter((row) => row.points === 1).length;
  return rows.map((row) => {
    const right = row.points === 1;
    const solo = right && playerIds.length > 1 && rightCount === 1;
    const pile = right && Boolean(row.grade.pile);
    const hard = right && question.level === 3;
    const total = row.points + Number(solo) + Number(pile) + Number(hard) + row.delta;
    return { ...row, solo, pile, hard, total };
  });
}

/** Scores the revealed rounds only: the question being answered does not count yet. */
export function scoreGame(
  playerIds: readonly string[],
  rounds: readonly RoundInput[],
  finalAdjustments: Readonly<Record<string, number>>,
  categoryCount: number,
): GameScore {
  const totals: Record<string, number> = {};
  const categories: Record<string, number[]> = {};
  for (const pid of playerIds) {
    totals[pid] = 0;
    categories[pid] = Array<number>(categoryCount).fill(0);
  }
  const scored = rounds.map((round) => {
    const rows = scoreRound(playerIds, round);
    const { category } = round.question;
    for (const row of rows) {
      totals[row.pid] += row.total;
      if (row.points === 1 && category < categoryCount) categories[row.pid][category]++;
    }
    return rows;
  });
  for (const pid of playerIds) totals[pid] += Number(own(finalAdjustments, pid)) || 0;
  return { totals, categories, rounds: scored };
}

export function rankPlayers(playerIds: readonly string[], score: GameScore): RankedPlayer[] {
  const ranked = playerIds
    .map((pid) => ({ pid, total: score.totals[pid] ?? 0, categories: score.categories[pid] ?? [] }))
    .sort((a, b) => b.total - a.total);
  const out: RankedPlayer[] = [];
  ranked.forEach((player, i) => {
    const previous = out[i - 1];
    const position = previous && previous.total === player.total ? previous.position : i + 1;
    out.push({ ...player, position });
  });
  return out;
}

/** The host's verdict button: wrong → ½ → right → wrong. Back on the automatic verdict, the override goes. */
export function cycleVerdict(
  answer: Pick<ScoredAnswer, 'points' | 'grade'>,
  override: Override = {},
): Override {
  const verdict: Points = answer.points === 0 ? 0.5 : answer.points === 0.5 ? 1 : 0;
  const next: Override = { ...override, verdict };
  if (verdict === answer.grade.points) delete next.verdict;
  return next;
}

export function addDelta(override: Override, step: number): Override {
  const next: Override = { ...override, delta: (Number(override.delta) || 0) + step };
  if (!next.delta) delete next.delta;
  return next;
}

/** End-of-game bonus or penalty; a zero adjustment is removed. */
export function addAdjustment(
  adjustments: Readonly<Record<string, number>>,
  pid: string,
  step: number,
): Record<string, number> {
  const value = (Number(own(adjustments, pid)) || 0) + step;
  const others = Object.entries(adjustments).filter(([key]) => key !== pid);
  return Object.fromEntries(value ? [...others, [pid, value]] : others);
}
