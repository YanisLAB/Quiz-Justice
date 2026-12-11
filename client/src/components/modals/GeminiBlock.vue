<script setup lang="ts">
import { computed } from 'vue';
import {
  isActive,
  type CategoryProgress,
  type GenerationTask,
  type StepStatus,
} from '../../../../shared/generation';
import { categoryColor } from '../../../../shared/palette';
import { GEMINI } from '../../labels';
import { useGeneration } from '../../stores/generation';
import { useThemes } from '../../stores/themes';

const props = defineProps<{
  task: GenerationTask | null;
  /** Only this theme's progress, in a task that fills several. */
  themeId?: string;
  busy?: boolean;
  /** Something is left to generate. */
  canStart: boolean;
}>();
const emit = defineEmits<{ generate: []; cancel: []; retry: [] }>();
const themes = useThemes();
const generation = useGeneration();

const active = computed(() => props.task !== null && isActive(props.task));
const shown = computed(() =>
  (props.task?.themes ?? []).filter((theme) => !props.themeId || theme.themeId === props.themeId),
);

function stepText(status: StepStatus): string {
  const model = props.task?.model ?? 'Gemini';
  if (status === 'running') return GEMINI.steps.running(model);
  if (status === 'retrying') return GEMINI.steps.retrying(model);
  return GEMINI.steps[status];
}

const categoryText = (category: CategoryProgress) =>
  category.status === 'failed' && category.added > 0
    ? GEMINI.partial(category.added, category.wanted)
    : stepText(category.status);

/** Green once done, red on a failure, neutral while waiting or after « Arrêter ». */
const tone = computed(() => {
  const status = props.task?.status;
  return { ok: status === 'done', info: status !== 'done' && status !== 'failed' };
});

const message = computed(() => {
  const task = props.task;
  if (!task) return '';
  if (task.status === 'queued') return `${GEMINI.queued} ${GEMINI.closeHint}`;
  if (task.status === 'running') return GEMINI.closeHint;
  if (task.status === 'cancelled') return GEMINI.stopped;
  if (task.status === 'failed' && task.error) return GEMINI.errors[task.error];
  return GEMINI.done;
});
</script>

<template>
  <details v-if="themes.config.gemini" :open="task !== null">
    <summary>{{ GEMINI.summary }}</summary>
    <ul v-if="task" class="gl" aria-live="polite">
      <li v-if="task.newTheme">
        <span>{{ GEMINI.categories }}</span>
        <span :class="task.newTheme.status">
          <i v-if="task.newTheme.status === 'running'" class="spin" aria-hidden="true" />
          {{ stepText(task.newTheme.status) }}
        </span>
      </li>
      <template v-for="theme in shown" :key="theme.themeId ?? theme.name">
        <li v-if="task.themes.length > 1" class="theme">{{ theme.name }}</li>
        <template v-for="(category, index) in theme.categories" :key="index">
          <li v-if="category.wanted > 0">
            <span
              ><i class="sq" :style="{ background: categoryColor(index) }" />{{
                category.name
              }}</span
            >
            <span :class="category.status">
              <i v-if="category.status === 'running'" class="spin" aria-hidden="true" />
              {{ categoryText(category) }}
            </span>
          </li>
        </template>
      </template>
    </ul>
    <div class="acts tight">
      <button
        v-if="active"
        type="button"
        class="btn ghost"
        :disabled="busy"
        @click="emit('cancel')"
      >
        {{ GEMINI.stop }}
      </button>
      <button
        v-else-if="task && task.status !== 'done'"
        type="button"
        class="btn"
        :disabled="busy || !generation.enabled"
        @click="emit('retry')"
      >
        {{ GEMINI.retry }}
      </button>
      <button
        v-else-if="canStart"
        type="button"
        class="btn"
        :disabled="busy || !generation.enabled"
        @click="emit('generate')"
      >
        {{ GEMINI.generate }}
      </button>
    </div>
    <p v-if="message" class="msg" :class="tone" role="status">
      {{ message }}
    </p>
    <p class="hint">
      {{ themes.config.hostCodeRequired ? GEMINI.help : GEMINI.hostCodeUnset }}
    </p>
  </details>
</template>

<style scoped>
.gl {
  margin: 6px 0 2px;
  padding: 0;
  list-style: none;
}

.gl li {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 2px 12px;
  padding: 8px 0;
  border-top: 1px solid var(--line);
  font-size: 14.5px;
}

.gl li > span:first-child {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  font-weight: 600;
}

.gl li > span:last-child {
  display: inline-flex;
  align-items: center;
  gap: 7px;
  margin-left: auto;
  color: var(--muted);
}

.gl li.theme {
  color: var(--gold);
  font-size: 12.5px;
  font-weight: 700;
  letter-spacing: 0.14em;
  text-transform: uppercase;
}

.sq {
  width: 11px;
  height: 11px;
  border-radius: 3px;
  flex: none;
}

.gl li > span.ready {
  color: var(--ok);
  font-weight: 600;
}

.gl li > span.failed {
  color: var(--ko);
  font-weight: 600;
}

.gl li > span.retrying {
  color: var(--half);
}

.spin {
  width: 13px;
  height: 13px;
  border: 2px solid var(--line-gold);
  border-top-color: var(--gold);
  border-radius: 50%;
  animation: spin 0.9s linear infinite;
}

@keyframes spin {
  to {
    transform: rotate(360deg);
  }
}

@media (prefers-reduced-motion: reduce) {
  .spin {
    animation: none;
  }
}

/* On a phone, every status goes under its category, aligned with the name. */
@media (max-width: 520px) {
  .gl li {
    flex-direction: column;
    align-items: flex-start;
  }

  .gl li > span:last-child:not(:first-child) {
    margin-left: 19px;
  }
}
</style>
