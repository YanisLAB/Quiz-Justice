/** Questions asked of Gemini in one request, at most. */
export const QUESTIONS_PER_REQUEST = 25;

export type TaskStatus = 'queued' | 'running' | 'done' | 'failed' | 'cancelled';

/** A step of a task: the categories of a new theme, or the questions of one category. */
export type StepStatus = 'waiting' | 'running' | 'retrying' | 'ready' | 'failed';

export type GenerationError =
  /** Every model is out of its free daily quota. */
  | 'quota'
  /** Gemini refused the key (400, 401 or 403). */
  | 'key'
  /** Gemini stayed overloaded or out of reach on every model. */
  | 'unavailable'
  /** No 5 usable categories for a new theme. */
  | 'categories'
  /** Another theme took the new theme's name meanwhile. */
  | 'duplicate'
  /** Some categories got fewer questions than missing. */
  | 'incomplete'
  /** The theme was deleted while being filled. */
  | 'deleted';

export interface CategoryProgress {
  name: string;
  /** Questions missing when the task started on this theme. */
  wanted: number;
  added: number;
  status: StepStatus;
}

export interface ThemeProgress {
  /** Null for a new theme until its categories arrive. */
  themeId: string | null;
  name: string;
  categories: CategoryProgress[];
}

export interface GenerationTask {
  id: string;
  kind: 'fill' | 'new_theme';
  /** Queued by the server at the end of a game. */
  auto: boolean;
  status: TaskStatus;
  /** A new theme: its description, and how the request for its categories went. */
  newTheme: { name: string; description: string; status: StepStatus } | null;
  themes: ThemeProgress[];
  /** The model of the request in progress, or of the last one. */
  model: string | null;
  error: GenerationError | null;
  createdAt: number;
  updatedAt: number;
}

export const isActive = (task: GenerationTask): boolean =>
  task.status === 'queued' || task.status === 'running';

/** Questions still expected from an active task, by theme id. */
export function pendingByTheme(tasks: readonly GenerationTask[]): Map<string, number> {
  const pending = new Map<string, number>();
  for (const task of tasks.filter(isActive)) {
    for (const theme of task.themes) {
      if (!theme.themeId) continue;
      const left = theme.categories.reduce(
        (sum, category) =>
          category.status === 'failed' ? sum : sum + Math.max(0, category.wanted - category.added),
        0,
      );
      pending.set(theme.themeId, (pending.get(theme.themeId) ?? 0) + left);
    }
  }
  return pending;
}
