<script setup lang="ts">
import { onMounted, ref } from 'vue';
import type { ThemeSummary } from '../../../../shared/types';
import { parseJsonArray } from '../../../../shared/validate';
import { api } from '../../api';
import { PROMPT_STEPS, THEME_MODAL } from '../../labels';
import { useRoom } from '../../stores/room';
import { useThemes } from '../../stores/themes';
import { apiErrorText } from '../../utils/api-errors';
import ModalDialog from '../ui/ModalDialog.vue';
import GeminiBlock from './GeminiBlock.vue';
import PromptSteps from './PromptSteps.vue';

const props = defineProps<{ theme: ThemeSummary }>();
const emit = defineEmits<{ close: []; play: [] }>();

const room = useRoom();
const themes = useThemes();
const prompt = ref('');
const paste = ref('');
const message = ref('');
const done = ref(false);
const busy = ref(false);

onMounted(async () => {
  prompt.value = await api
    .completionPrompt(props.theme.id)
    .then((body) => body.prompt)
    .catch(() => '');
});

async function send(action: () => Promise<unknown>) {
  busy.value = true;
  message.value = '';
  try {
    await action();
  } catch (error) {
    message.value = apiErrorText(error);
  } finally {
    busy.value = false;
  }
}

function importQuestions() {
  const host = room.host;
  if (!host || busy.value) return;
  if (!parseJsonArray(paste.value)) {
    message.value = PROMPT_STEPS.noArray;
    return;
  }
  void send(async () => {
    const { added } = await api.addQuestions(host, props.theme.id, paste.value);
    await themes.load();
    paste.value = '';
    done.value = true;
    message.value = THEME_MODAL.added(added);
  });
}

function generate() {
  const host = room.host;
  if (host) void send(() => api.generate(host, { themeId: props.theme.id }));
}
</script>

<template>
  <ModalDialog :title="THEME_MODAL.completeTitle(theme.name)" wide @close="emit('close')">
    <p>
      {{ theme.missing > 0 ? THEME_MODAL.completeLead(theme.missing) : THEME_MODAL.full }}
    </p>
    <PromptSteps v-model="paste" :prompt="prompt" />
    <div class="acts tight">
      <button type="button" class="btn" :disabled="busy" @click="importQuestions">
        {{ THEME_MODAL.importQuestions }}
      </button>
    </div>
    <GeminiBlock :busy="busy" @generate="generate" />
    <p class="msg" :class="{ ok: done }" role="status">{{ message }}</p>
    <div v-if="theme.ready" class="acts">
      <button type="button" class="btn ghost" @click="emit('play')">
        {{ THEME_MODAL.playAnyway }}
      </button>
    </div>
  </ModalDialog>
</template>
