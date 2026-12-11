import { randomBytes } from 'node:crypto';
import { CATEGORY_COUNT, RESERVE_PER_CATEGORY } from '../../shared/constants';
import {
  reservePrompt,
  type CategoryNeed,
  type PromptTarget,
  type PromptTheme,
} from '../../shared/prompts';
import type { Question } from '../../shared/types';
import {
  cleanCategories,
  cleanQuestions,
  parseJsonArray,
  parseJsonObject,
} from '../../shared/validate';
import type { Repositories } from '../db/repositories';
import { transaction } from '../db/transaction';
import type { Theme } from '../db/types';
import type { Reserve } from '../reserve/service';
import { keepForNeeds, needsOf } from './needs';

export const NAME_MIN = 2;
export const NAME_MAX = 40;
export const DESCRIPTION_MAX = 300;
/** A pasted new theme needs this many valid questions out of 50, as in the legacy site. */
export const NEW_THEME_MIN_QUESTIONS = 40;
const NEW_THEME_QUESTIONS = CATEGORY_COUNT * RESERVE_PER_CATEGORY;

export type ThemeErrorCode =
  | 'not_found'
  | 'base_theme'
  | 'invalid_name'
  | 'duplicate'
  | 'no_json'
  | 'no_array'
  | 'no_categories'
  | 'too_few'
  | 'none_valid'
  | 'full';

export class ThemeError extends Error {
  constructor(
    readonly code: ThemeErrorCode,
    readonly details: Record<string, number> = {},
  ) {
    super(code);
  }
}

export interface NewTheme {
  name: string;
  description: string;
}

export const promptTheme = (theme: Theme): PromptTheme => ({
  id: theme.id,
  name: theme.name,
  description: theme.description,
  categories: theme.categories,
  custom: !theme.base,
});

const themeId = () => `u${Date.now().toString(36)}${randomBytes(2).toString('hex').slice(0, 3)}`;

/** Themes created by organizers, and the questions added to fill a reserve. */
export function createCatalog(repos: Repositories, reserve: Reserve, now = Date.now) {
  function theme(id: string): Theme {
    const found = repos.themes.get(id);
    if (!found) throw new ThemeError('not_found');
    return found;
  }

  /** The theme's questions by category, oldest first: the prompts ask not to repeat them. */
  function texts(id: string): string[][] {
    const out: string[][] = Array.from({ length: CATEGORY_COUNT }, () => []);
    for (const { question } of repos.questions.listByTheme(id)) {
      out[question.category]?.push(question.text);
    }
    return out;
  }

  /** What the theme misses right now. */
  function needs(id: string): CategoryNeed[] {
    const detail = reserve.reserve(id);
    if (!detail) throw new ThemeError('not_found');
    return needsOf(detail);
  }

  /** Adds new questions, `needs` capping how many each category takes. Returns those added. */
  function add(id: string, questions: readonly Question[], wanted: readonly CategoryNeed[]) {
    return transaction(repos.db, () =>
      keepForNeeds(questions, wanted).filter(
        (question) =>
          repos.questions.insert(id, question, { origin: 'generated', addedAt: now() }) !== null,
      ),
    );
  }

  function checkName({ name, description }: NewTheme): NewTheme {
    const clean = { name: name.trim(), description: description.trim().slice(0, DESCRIPTION_MAX) };
    if (clean.name.length < NAME_MIN || clean.name.length > NAME_MAX) {
      throw new ThemeError('invalid_name');
    }
    if (repos.themes.findByName(clean.name)) throw new ThemeError('duplicate');
    return clean;
  }

  function create(input: NewTheme, categories: string[]): Theme {
    const clean = checkName(input);
    let id = themeId();
    while (repos.themes.get(id)) id = themeId();
    const created: Theme = {
      id,
      ...clean,
      categories,
      base: false,
      position: repos.themes.nextPosition(),
      createdAt: now(),
    };
    repos.themes.insert(created);
    return created;
  }

  return {
    theme,
    texts,
    needs,
    add,
    checkName,
    create,

    /** The copy-paste prompt for exactly what the theme misses, or '' if nothing is missing. */
    completionPrompt(id: string, target: PromptTarget = 'paste'): string {
      const missing = needs(id);
      return missing.length
        ? reservePrompt(promptTheme(theme(id)), missing, texts(id), target)
        : '';
    },

    /** A pasted answer to the completion prompt: keeps every valid new question that fits. */
    addPasted(id: string, text: string): number {
      theme(id);
      const list = parseJsonArray(text);
      if (!list) throw new ThemeError('no_array');
      const missing = needs(id);
      if (!missing.length) throw new ThemeError('full');
      const valid = cleanQuestions(list, { avoid: texts(id).flat() });
      const added = add(id, valid, missing);
      if (!added.length) throw new ThemeError('none_valid', { total: list.length });
      return added.length;
    },

    /** A pasted answer to the new theme prompt: 5 categories and at least 40 valid questions. */
    createPasted(input: NewTheme, text: string): Theme {
      checkName(input);
      const answer = parseJsonObject(text);
      if (!answer) throw new ThemeError('no_json');
      const categories = cleanCategories(answer.cats);
      if (categories.length < CATEGORY_COUNT) throw new ThemeError('no_categories');
      const total = Array.isArray(answer.questions) ? answer.questions.length : 0;
      const valid = cleanQuestions(answer.questions).slice(0, NEW_THEME_QUESTIONS);
      if (valid.length < NEW_THEME_MIN_QUESTIONS) {
        throw new ThemeError('too_few', { valid: valid.length, total });
      }
      return transaction(repos.db, () => {
        const created = create(input, categories);
        for (const question of valid) {
          repos.questions.insert(created.id, question, { origin: 'generated', addedAt: now() });
        }
        return created;
      });
    },

    /** Deletes a custom theme with its questions; the games already played keep their copy. */
    remove(id: string): void {
      if (theme(id).base) throw new ThemeError('base_theme');
      repos.themes.remove(id);
    },
  };
}

export type Catalog = ReturnType<typeof createCatalog>;
