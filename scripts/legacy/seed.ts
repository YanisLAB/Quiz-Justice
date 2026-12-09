import { isDeepStrictEqual } from 'node:util';
import { CATEGORY_COUNT } from '../../shared/constants';
import type { SeedTheme } from '../../server/seed';
import { fromLegacyQuestion, toLegacyQuestion } from './convert';
import type { LegacyData, LegacyQuestion } from './load';

/** Creation date given to the base themes and their questions, the same on every server. */
export const SEED_CREATED_AT = Date.UTC(2026, 11, 9);

const QUESTIONS_PER_THEME = 50;
const THEME_KEYS = ['id', 'name', 'desc', 'cats'];

interface Correction {
  themeId: string;
  text: string;
  removeAccepted: string;
}

/** Fixes asked for by the organizer after reading the step 2 report. */
export const SEED_CORRECTIONS: readonly Correction[] = [
  {
    themeId: 'nature',
    text: "Quelle méduse australienne est considérée comme l'animal le plus venimeux du monde ?",
    removeAccepted: 'meduse boite',
  },
];

function corrected(data: LegacyData): Record<string, LegacyQuestion[]> {
  const questions = structuredClone(data.questions);
  for (const { themeId, text, removeAccepted } of SEED_CORRECTIONS) {
    const matches = (questions[themeId] ?? []).filter((q) => q.q === text);
    const accepted = matches[0]?.acc;
    if (matches.length !== 1 || !Array.isArray(accepted) || !accepted.includes(removeAccepted)) {
      throw new Error(`Correction impossible : ${themeId}, « ${text} »`);
    }
    matches[0].acc = accepted.filter((answer) => answer !== removeAccepted);
  }
  return questions;
}

/**
 * The 10 base themes in the new format. Throws if the legacy data is not 10 themes of 50
 * questions, 10 per category, or if any field would be lost on the way.
 */
export function buildSeed(data: LegacyData): SeedTheme[] {
  if (data.themes.length !== 10) throw new Error(`${data.themes.length} thèmes au lieu de 10`);
  const questions = corrected(data);
  return data.themes.map((theme, position) => {
    const extra = Object.keys(theme).filter((key) => !THEME_KEYS.includes(key));
    if (extra.length) throw new Error(`Champs de thème inconnus : ${extra.join(', ')}`);
    const list = questions[theme.id] ?? [];
    const perCategory = Array.from(
      { length: CATEGORY_COUNT },
      (_, c) => list.filter((q) => q.c === c).length,
    );
    if (list.length !== QUESTIONS_PER_THEME || perCategory.some((n) => n !== 10)) {
      throw new Error(`${theme.id} : ${list.length} questions, ${perCategory.join('/')}`);
    }
    return {
      id: theme.id,
      name: theme.name,
      description: theme.desc,
      categories: theme.cats,
      position,
      createdAt: SEED_CREATED_AT,
      questions: list.map((legacy) => {
        const question = fromLegacyQuestion(legacy);
        if (!isDeepStrictEqual(toLegacyQuestion(question), legacy)) {
          throw new Error(`Conversion avec perte : ${String(legacy.q)}`);
        }
        return question;
      }),
    };
  });
}
