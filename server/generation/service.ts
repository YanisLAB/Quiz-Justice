import { randomBytes } from 'node:crypto';
import { normalize } from '../../shared/grading/normalize';
import {
  isActive,
  pendingByTheme,
  type GenerationTask,
  type ThemeProgress,
} from '../../shared/generation';
import type { Repositories } from '../db/repositories';
import { ThemeError, type Catalog, type NewTheme } from '../themes/catalog';
import { realClock, type Clock } from './clock';
import { createJobs, themeProgress } from './jobs';
import { TaskFailure, type Ask } from './runner';

/** Finished tasks shown to the organizers, and kept in the database. */
const KEEP_TASKS = 20;

export interface GenerationNotifier {
  tasks(tasks: GenerationTask[]): void;
  themes(): void;
}

export interface GenerationDeps {
  repos: Repositories;
  catalog: Catalog;
  ask: Ask;
  notify: GenerationNotifier;
  clock?: Clock;
}

export type GenerationRequest = { themeId: string } | NewTheme;

const taskId = () => `t-${randomBytes(9).toString('base64url')}`;

const missingOf = (progress: ThemeProgress) =>
  progress.categories.reduce((sum, category) => sum + category.wanted, 0);

/** Background generation: one task at a time, the others queued, followed live. */
export function createGeneration({
  repos,
  catalog,
  ask,
  notify,
  clock = realClock,
}: GenerationDeps) {
  const tasks = new Map(repos.tasks.list().map((task) => [task.id, task]));
  const queue: string[] = [];
  let running: { task: GenerationTask; controller: AbortController; done: Promise<void> } | null =
    null;
  let stopping = false;

  const list = () => [...tasks.values()].sort((a, b) => b.createdAt - a.createdAt);

  function save(task: GenerationTask): void {
    task.updatedAt = clock.now();
    repos.tasks.save(task);
    notify.tasks(list());
  }

  const jobs = (task: GenerationTask) =>
    createJobs({ catalog, ask, changed: () => save(task), themesChanged: notify.themes });

  function prune(): void {
    for (const task of list().slice(KEEP_TASKS)) {
      if (!isActive(task)) tasks.delete(task.id);
    }
    repos.tasks.prune(KEEP_TASKS);
  }

  async function execute(task: GenerationTask, controller: AbortController): Promise<void> {
    try {
      await jobs(task).run(task, controller.signal);
      task.status = 'done';
    } catch (error) {
      if (stopping) return;
      if (controller.signal.aborted) task.status = 'cancelled';
      else if (error instanceof TaskFailure) {
        task.status = 'failed';
        task.error = error.code;
      } else {
        console.error('Génération interrompue :', error);
        task.status = 'failed';
        task.error = 'unavailable';
      }
    }
    save(task);
  }

  function pump(): void {
    if (running || stopping) return;
    const task = tasks.get(queue.shift() ?? '');
    if (!task) {
      if (queue.length) pump();
      return;
    }
    const controller = new AbortController();
    task.status = 'running';
    task.error = null;
    save(task);
    const done = execute(task, controller).finally(() => {
      running = null;
      prune();
      pump();
    });
    running = { task, controller, done };
  }

  function enqueue(task: GenerationTask): GenerationTask {
    task.status = 'queued';
    task.error = null;
    tasks.set(task.id, task);
    queue.push(task.id);
    save(task);
    pump();
    return task;
  }

  function newTask(fields: Partial<GenerationTask>): GenerationTask {
    const time = clock.now();
    return {
      id: taskId(),
      kind: 'fill',
      auto: false,
      status: 'queued',
      newTheme: null,
      themes: [],
      model: null,
      error: null,
      createdAt: time,
      updatedAt: time,
      ...fields,
    };
  }

  const activeFor = (themeId: string) =>
    list().find((task) => isActive(task) && task.themes.some((theme) => theme.themeId === themeId));

  function fillTask(themeIds: readonly string[], auto: boolean): GenerationTask | null {
    const themes = themeIds
      .filter((id) => !activeFor(id))
      .map((id) => themeProgress(catalog, id))
      .filter((progress) => missingOf(progress) > 0);
    return themes.length ? enqueue(newTask({ auto, themes })) : null;
  }

  return {
    list,

    /** Questions still expected for each theme, for their cards. */
    pending: () => pendingByTheme(list()),

    /** Fills a theme, or creates one: throws a ThemeError if it cannot be done. */
    start(request: GenerationRequest): GenerationTask {
      if ('themeId' in request) {
        const active = activeFor(request.themeId);
        if (active) return active;
        const task = fillTask([request.themeId], false);
        if (!task) throw new ThemeError('full');
        return task;
      }
      const theme = catalog.checkName(request);
      const sameName = list().some(
        (task) =>
          isActive(task) &&
          task.newTheme &&
          normalize(task.newTheme.name) === normalize(theme.name),
      );
      if (sameName) throw new ThemeError('duplicate');
      return enqueue(
        newTask({ kind: 'new_theme', newTheme: { ...theme, status: 'waiting' }, themes: [] }),
      );
    },

    /** At the end of a game: one task for every theme it left short. */
    fillAfterGame(themeIds: readonly string[]): void {
      const existing = themeIds.filter((id) => repos.themes.get(id));
      fillTask([...new Set(existing)], true);
    },

    /** « Arrêter »: the questions already added stay. */
    cancel(id: string): GenerationTask | null {
      const task = tasks.get(id);
      if (!task) return null;
      if (running?.task === task) running.controller.abort();
      else if (task.status === 'queued') {
        queue.splice(queue.indexOf(id), 1);
        task.status = 'cancelled';
        save(task);
      }
      return task;
    },

    /** « Relancer »: only what is still missing. */
    retry(id: string): GenerationTask | null {
      const task = tasks.get(id);
      if (!task) return null;
      return isActive(task) ? task : enqueue(task);
    },

    /** After a restart: the unfinished tasks, and those stopped by the daily quota. */
    resume(): void {
      for (const task of [...tasks.values()].sort((a, b) => a.createdAt - b.createdAt)) {
        if (isActive(task) || task.error === 'quota') enqueue(task);
      }
      prune();
    },

    /** Before the server stops: the running task will resume at the next start. */
    async stop(): Promise<void> {
      stopping = true;
      running?.controller.abort();
      await running?.done;
    },
  };
}

export type Generation = ReturnType<typeof createGeneration>;
