export interface PublicConfig {
  /** A Gemini key is set on the server. */
  gemini: boolean;
  /**
   * `HOST_CODE` is set: creating a room asks for it. Without it, export, import and launching a
   * Gemini generation are disabled, since the export holds every answer and generation uses quota.
   */
  hostCodeRequired: boolean;
}

export const QUESTION_TYPES = ['qcm', 'num', 'txt'] as const;
export type QuestionType = (typeof QUESTION_TYPES)[number];

export const LEVELS = [1, 2, 3] as const;
export type Level = (typeof LEVELS)[number];

/** Points of a verdict: wrong, close, right. */
export type Points = 0 | 0.5 | 1;

export type Range = [min: number, max: number];

/** An alternative reading of a numeric answer, e.g. a year typed with a minus sign. */
export interface Conversion {
  factor: number;
  /** Appended as is to the verdict reason. */
  label: string;
}

interface QuestionCommon {
  category: number;
  level: Level;
  text: string;
  explanation: string;
}

export interface ChoiceQuestion extends QuestionCommon {
  type: 'qcm';
  options: string[];
  answerIndex: number;
}

export interface NumberQuestion extends QuestionCommon {
  type: 'num';
  answer: number;
  /** Range worth 1 point. */
  fullRange: Range;
  /** Wider range worth ½ point. */
  halfRange: Range;
  unit: string;
  display?: string;
  /** Formatted without thousands separator. */
  year?: boolean;
  hoursMinutes?: boolean;
  minutesSeconds?: boolean;
  /** The answer is in millions: a typed value of 100 000 or more is divided by a million. */
  inMillions?: boolean;
  /** Distance to the exact answer that still earns the « Pile » bonus. */
  pileMargin?: number;
  conversions?: Conversion[];
}

export interface TextQuestion extends QuestionCommon {
  type: 'txt';
  accepted: string[];
  rejected: string[];
  display: string;
}

export type Question = ChoiceQuestion | NumberQuestion | TextQuestion;

export interface GradeResult {
  points: Points;
  why: string;
  pile?: boolean;
}

/** One question to write: its level and type. */
export interface QuestionSlot {
  level: Level;
  type: QuestionType;
}

/** A theme card in the lobby. */
export interface ThemeSummary {
  id: string;
  name: string;
  description: string;
  categories: string[];
  base: boolean;
  /** False while a category has fewer than 10 questions: the theme is « en préparation ». */
  ready: boolean;
  /** Never-played questions in the reserve, 10 per category at most. */
  fresh: number;
  /** Never-played questions still missing to reach 10 per category. */
  missing: number;
  /** Questions a generation task is writing or will write. */
  generating: number;
  lastPlayedAt: number | null;
}

export interface ReserveCategory {
  name: string;
  total: number;
  fresh: number;
  missing: number;
  /** Level and type of each missing question. */
  slots: QuestionSlot[];
}

export interface ThemeReserve {
  themeId: string;
  ready: boolean;
  categories: ReserveCategory[];
}

export interface ImportReport {
  themes: number;
  questions: number;
  /** Questions already there that are now marked as played. */
  played: number;
  games: number;
  /** Invalid or duplicate entries. */
  ignored: number;
}
