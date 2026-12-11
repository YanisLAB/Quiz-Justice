import type { DatabaseSync } from 'node:sqlite';
import type { GenerationTask } from '../../shared/generation';

/** Generation tasks, kept so that a restart resumes the unfinished ones. */
export function createTaskRepository(db: DatabaseSync) {
  const list = db.prepare('SELECT task FROM generation_tasks ORDER BY created_at, id');
  const save = db.prepare(
    `INSERT INTO generation_tasks (id, status, task, created_at) VALUES (?, ?, ?, ?)
     ON CONFLICT (id) DO UPDATE SET status = excluded.status, task = excluded.task`,
  );
  const prune = db.prepare(
    `DELETE FROM generation_tasks WHERE status IN ('done', 'cancelled', 'failed') AND id NOT IN (
       SELECT id FROM generation_tasks ORDER BY created_at DESC, id DESC LIMIT ?)`,
  );

  return {
    /** Oldest first. */
    list: (): GenerationTask[] =>
      list.all().map((row) => JSON.parse(String(row.task)) as GenerationTask),

    save(task: GenerationTask): void {
      save.run(task.id, task.status, JSON.stringify(task), task.createdAt);
    },

    /** Forgets the finished tasks beyond the `keep` latest ones. */
    prune(keep: number): void {
      prune.run(keep);
    },
  };
}

export type TaskRepository = ReturnType<typeof createTaskRepository>;
