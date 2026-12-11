import { CATEGORY_COUNT } from '../../shared/constants';
import type {
  CategoryProgress,
  GenerationTask,
  StepStatus,
  ThemeProgress,
} from '../../shared/generation';
import { newThemeCategoriesPrompt, reservePrompt, type CategoryNeed } from '../../shared/prompts';
import {
  cleanCategories,
  cleanQuestions,
  parseJsonArray,
  parseJsonObject,
} from '../../shared/validate';
import { promptTheme, ThemeError, type Catalog } from '../themes/catalog';
import { splitNeeds } from '../themes/needs';
import { TaskFailure, type Ask, type Attempt } from './runner';

export interface JobDeps {
  catalog: Catalog;
  ask: Ask;
  /** The task changed: save it and tell the organizers. */
  changed: () => void;
  /** Questions or themes were added. */
  themesChanged: () => void;
}

const UNFINISHED: ReadonlySet<StepStatus> = new Set(['waiting', 'running', 'retrying']);
type Step = { status: StepStatus };

/** The theme's progress, from what it misses now: « Relancer » only redoes what is still missing. */
export function themeProgress(catalog: Catalog, themeId: string): ThemeProgress {
  const theme = catalog.theme(themeId);
  const needs = catalog.needs(themeId);
  return {
    themeId,
    name: theme.name,
    categories: theme.categories.map((name, category): CategoryProgress => {
      const wanted = needs.find((need) => need.category === category)?.slots.length ?? 0;
      return { name, wanted, added: 0, status: wanted ? 'waiting' : 'ready' };
    }),
  };
}

function failUnfinished(steps: readonly Step[]): void {
  for (const step of steps) if (UNFINISHED.has(step.status)) step.status = 'failed';
}

/** A stopped task: what was in progress waits for « Relancer ». */
function pauseUnfinished(steps: readonly Step[]): void {
  for (const step of steps) if (UNFINISHED.has(step.status)) step.status = 'waiting';
}

const allSteps = (task: GenerationTask): Step[] => [
  ...(task.newTheme ? [task.newTheme] : []),
  ...task.themes.flatMap((theme) => theme.categories),
];

export function createJobs({ catalog, ask, changed, themesChanged }: JobDeps) {
  function follow(task: GenerationTask, steps: readonly Step[]) {
    return ({ model, retrying }: Attempt) => {
      task.model = model;
      for (const step of steps) step.status = retrying ? 'retrying' : 'running';
      changed();
    };
  }

  async function createTheme(task: GenerationTask, signal: AbortSignal): Promise<void> {
    const request = task.newTheme;
    if (!request || task.themes.length) return;
    const text = await ask(
      newThemeCategoriesPrompt(request.name, request.description),
      signal,
      follow(task, [request]),
    );
    const categories = cleanCategories(parseJsonObject(text)?.cats);
    if (categories.length < CATEGORY_COUNT) throw new TaskFailure('categories');
    let id: string;
    try {
      id = catalog.create(request, categories).id;
    } catch (error) {
      if (error instanceof ThemeError) throw new TaskFailure('duplicate');
      throw error;
    }
    request.status = 'ready';
    task.themes = [themeProgress(catalog, id)];
    themesChanged();
    changed();
  }

  async function fill(task: GenerationTask, index: number, signal: AbortSignal): Promise<void> {
    const id = task.themes[index].themeId;
    if (!id) return;
    const progress = themeProgress(catalog, id);
    task.themes[index] = progress;
    changed();
    const requests = splitNeeds(catalog.needs(id));
    for (const [position, request] of requests.entries()) {
      const steps = request.map((need) => progress.categories[need.category]);
      const prompt = reservePrompt(
        promptTheme(catalog.theme(id)),
        request,
        catalog.texts(id),
        'api',
      );
      const text = await ask(prompt, signal, follow(task, steps));
      // Throws if the theme was deleted during the request.
      catalog.theme(id);
      const valid = cleanQuestions(parseJsonArray(text), { avoid: catalog.texts(id).flat() });
      for (const question of catalog.add(id, valid, request)) {
        progress.categories[question.category].added++;
      }
      const later = new Set(requests.slice(position + 1).flatMap(categoriesOf));
      for (const { category } of request) {
        const step = progress.categories[category];
        if (later.has(category)) step.status = 'waiting';
        else step.status = step.added >= step.wanted ? 'ready' : 'failed';
      }
      themesChanged();
      changed();
    }
  }

  return {
    /** Runs a task to its end; throws a TaskFailure, or the abort reason when stopped. */
    async run(task: GenerationTask, signal: AbortSignal): Promise<void> {
      try {
        await createTheme(task, signal);
        for (let index = 0; index < task.themes.length; index++) {
          try {
            await fill(task, index, signal);
          } catch (error) {
            if (!(error instanceof ThemeError)) throw error;
            failUnfinished(task.themes[index].categories);
            task.error = 'deleted';
          }
        }
      } catch (error) {
        if (signal.aborted) pauseUnfinished(allSteps(task));
        else failUnfinished(allSteps(task));
        throw error;
      }
      if (task.error) throw new TaskFailure(task.error);
      const failed = task.themes.some((theme) =>
        theme.categories.some((category) => category.status === 'failed'),
      );
      if (failed) throw new TaskFailure('incomplete');
    },
  };
}

const categoriesOf = (request: CategoryNeed[]) => request.map((need) => need.category);
