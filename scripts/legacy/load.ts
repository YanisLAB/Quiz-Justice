import { readFileSync } from 'node:fs';
import vm from 'node:vm';

export interface LegacyTheme {
  id: string;
  name: string;
  desc: string;
  cats: string[];
}

/** A question as written in the legacy file, with its short keys (c, l, t, q, o, a, ans, f…). */
export type LegacyQuestion = Record<string, unknown>;

export interface LegacyData {
  themes: LegacyTheme[];
  questions: Record<string, LegacyQuestion[]>;
}

const LEGACY_FILE = new URL('../../legacy/index.html', import.meta.url);

export const readLegacyHtml = (): string => readFileSync(LEGACY_FILE, 'utf8');

function section(html: string, from: string, to: string): string {
  const start = html.indexOf(from);
  const end = html.indexOf(to, start);
  if (start < 0 || end < 0) throw new Error(`Section introuvable dans le legacy : ${from}`);
  return html.slice(start, end);
}

/** Runs legacy code in a sandbox and returns `globalThis.out`, copied out of the sandbox realm. */
function run(code: string, sandbox: Record<string, unknown> = {}): unknown {
  const context = vm.createContext(sandbox);
  vm.runInContext(code, context);
  return context.out;
}

/** The base themes and their questions, as declared in the legacy script. */
export function loadLegacyData(html = readLegacyHtml()): LegacyData {
  const code = section(html, 'const THEMES=[', '/* ---------- outils');
  const out = run(`${code};globalThis.out=JSON.stringify({themes:THEMES,questions:BASE});`);
  return JSON.parse(String(out)) as LegacyData;
}

export type LegacyFunction = (...args: unknown[]) => unknown;

/**
 * The legacy grading, formatting, validation and prompt functions, to compare the port with.
 * `isUser` tells custom themes apart, and `avoidList` returns the theme's `avoid` field.
 */
export function loadLegacyFunctions(html = readLegacyHtml()): Record<string, LegacyFunction> {
  const code = [
    section(html, '/* ---------- outils ---------- */', '/* ---------- stockage local'),
    section(html, 'const qkey=', '/* Thèmes perso'),
    section(html, 'function tolText(q)', 'function vReveal()'),
    section(html, 'const RULESP=', 'function genPrompt('),
    section(html, 'function parseArr(', 'function saveGen('),
    section(html, 'const ntTheme=', 'const ntNew='),
  ].join('\n');
  const names = [
    'norm', 'lev', 'thr', 'near', 'gradeTxt', 'parseNum', 'gradeNum', 'grade', 'said', 'good',
    'fmt', 'fnum', 'h32', 'qkey', 'fromAny', 'tolText', 'RULESP', 'HEADP', 'parseArr', 'parseObj',
    'cleanList', 'cleanCats', 'ntPrompt', 'ntCatsPrompt',
  ];
  const sandbox = {
    isUser: (id: string) => id.startsWith('u'),
    avoidList: (theme: { avoid?: string[][] }) => theme.avoid ?? [],
  };
  const out = run(`${code};globalThis.out={${names.join(',')}};`, sandbox);
  return out as Record<string, LegacyFunction>;
}
