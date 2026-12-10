<script setup lang="ts">
import { onMounted, ref } from 'vue';
import { ANSWER_MAX, type QuestionView } from '../../../../shared/protocol';
import { QUESTION } from '../../labels';

defineProps<{ question: QuestionView }>();
const emit = defineEmits<{ submit: [] }>();
const selected = defineModel<number | null>('selected', { required: true });
const draft = defineModel<string>('draft', { required: true });

const LETTERS = 'ABCD';
const input = ref<HTMLInputElement | null>(null);

/** The numeric keypad of phones has no minus sign. */
function toggleSign() {
  const value = draft.value.trimStart();
  draft.value = /^[-−]/.test(value) ? value.slice(1) : `-${value}`;
}

onMounted(() => {
  if (!matchMedia('(pointer: coarse)').matches) input.value?.focus({ preventScroll: true });
});
</script>

<template>
  <div v-if="question.type === 'qcm'" class="opts" role="group" :aria-label="QUESTION.choices">
    <button
      v-for="(option, index) in question.options"
      :key="index"
      type="button"
      class="opt"
      :aria-pressed="selected === index"
      @click="selected = index"
    >
      <span class="k">{{ LETTERS[index] }}</span><span>{{ option }}</span>
    </button>
  </div>
  <template v-else>
    <label class="lab" for="answer">
      {{ question.type === 'num' ? QUESTION.numberLabel : QUESTION.textLabel }}
    </label>
    <div class="row">
      <div class="field">
        <input
          id="answer"
          ref="input"
          v-model="draft"
          autocomplete="off"
          autocapitalize="off"
          spellcheck="false"
          enterkeyhint="send"
          :maxlength="ANSWER_MAX"
          :inputmode="question.inputMode"
          @keydown.enter.prevent="emit('submit')"
        />
        <span v-if="question.unit" class="unit">{{ question.unit }}</span>
      </div>
      <button
        v-if="question.inputMode === 'decimal'"
        type="button"
        class="sign"
        :aria-label="QUESTION.sign"
        @pointerdown.prevent
        @click="toggleSign"
      >
        ±
      </button>
    </div>
  </template>
</template>

<style scoped>
.opts {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 10px;
}

.opt {
  display: flex;
  align-items: center;
  gap: 12px;
  min-height: 56px;
  padding: 10px 14px;
  border: 1px solid var(--line);
  border-radius: var(--radius);
  background: var(--surface);
  color: var(--ink);
  font: inherit;
  font-size: 17px;
  font-weight: 500;
  text-align: left;
  cursor: pointer;
  transition:
    border-color var(--speed),
    background var(--speed);
}

.opt:hover {
  border-color: color-mix(in srgb, var(--accent) 45%, transparent);
}

.k {
  flex: none;
  display: grid;
  place-items: center;
  width: 30px;
  height: 30px;
  border-radius: 50%;
  border: 1px solid var(--line);
  font-size: 14px;
  font-weight: 600;
  color: var(--muted);
}

.opt[aria-pressed='true'] {
  border-color: var(--accent);
  background: color-mix(in srgb, var(--accent) 6%, var(--surface));
  box-shadow: inset 0 0 0 1px var(--accent);
}

.opt[aria-pressed='true'] .k {
  background: var(--accent);
  border-color: var(--accent);
  color: #fff;
}

.row {
  display: flex;
  gap: 8px;
  max-width: 560px;
}

.row .field {
  flex: 1;
}

.unit {
  display: grid;
  place-items: center;
  padding: 0 14px;
  border-left: 1px solid var(--line);
  color: var(--muted);
  font-weight: 500;
  white-space: nowrap;
}

.sign {
  flex: none;
  width: 54px;
  border: 1px solid var(--line);
  border-radius: var(--radius);
  background: var(--surface);
  color: var(--accent);
  font: inherit;
  font-size: 22px;
  font-weight: 600;
  cursor: pointer;
}

.sign:hover {
  border-color: var(--accent);
}

@media (max-width: 600px) {
  .opts {
    grid-template-columns: 1fr;
  }
}
</style>
