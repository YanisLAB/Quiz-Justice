<script setup lang="ts">
import { ref } from 'vue';
import { PROMPT_STEPS } from '../../labels';
import { copyText } from '../../utils/copy';

const props = defineProps<{ prompt: string; canCopy?: () => boolean }>();
const paste = defineModel<string>({ required: true });

const CLAUDE_URL = 'https://claude.ai/new';
const label = ref(PROMPT_STEPS.copy);
const details = ref<HTMLDetailsElement | null>(null);
const promptArea = ref<HTMLTextAreaElement | null>(null);

function copy() {
  if (props.canCopy && !props.canCopy()) return;
  if (props.prompt && copyText(props.prompt)) {
    label.value = PROMPT_STEPS.copied;
    return;
  }
  if (details.value) details.value.open = true;
  promptArea.value?.focus();
  promptArea.value?.select();
  label.value = PROMPT_STEPS.selected;
}
</script>

<template>
  <h3>{{ PROMPT_STEPS.title }}</h3>
  <ol class="steps">
    <li v-for="step in PROMPT_STEPS.steps" :key="step">{{ step }}</li>
  </ol>
  <div class="acts tight">
    <button type="button" class="btn ghost" @click="copy">{{ label }}</button>
    <a class="btn ghost" :href="CLAUDE_URL" target="_blank" rel="noopener noreferrer">
      {{ PROMPT_STEPS.open }}
    </a>
  </div>
  <details ref="details">
    <summary>{{ PROMPT_STEPS.show }}</summary>
    <textarea
      ref="promptArea"
      :value="prompt"
      readonly
      rows="6"
      :aria-label="PROMPT_STEPS.promptLabel"
    />
  </details>
  <label class="lab" for="paste">{{ PROMPT_STEPS.answer }}</label>
  <textarea id="paste" v-model="paste" rows="5" :placeholder="PROMPT_STEPS.answerPlaceholder" />
</template>

<style scoped>
.steps {
  margin: 0 0 6px;
  padding-left: 22px;
}

.steps li::marker {
  color: var(--gold-ink);
  font-weight: 600;
}

.lab {
  margin-top: 6px;
}
</style>
