<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue';
import type { ThemeSummary } from '../../../../shared/types';
import { api } from '../../api';
import { THEME_MODAL } from '../../labels';
import { useGeneration } from '../../stores/generation';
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
const generation = useGeneration();
const prompt = ref('');
const paste = ref('');
const message = ref('');
const done = ref(false);
const busy = ref(false);

const task = computed(() => generation.forTheme(props.theme.id));

/** The prompt asks for exactly what is missing now: it changes as questions arrive. */
async function loadPrompt() {
  const host = room.host;
  if (!host) return;
  prompt.value = await api
    .completionPrompt(host, props.theme.id)
    .then((body) => body.prompt)
    .catch(() => '');
}

onMounted(loadPrompt);
watch(() => props.theme.missing, loadPrompt);

async function send(action: () => Promise<unknown>) {
  busy.value = true;
  message.value = '';
  try {
    await action();
  } catch (error) {
    done.value = false;
    message.value = apiErrorText(error);
  } finally {
    busy.value = false;
  }
}

function importQuestions() {
  const host = room.host;
  if (!host || busy.value) return;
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
  if (host) void send(() => generation.start(host, { themeId: props.theme.id }));
}

/** « Arrêter » or « Relancer » the task shown. */
function follow(action: 'cancel' | 'retry') {
  const host = room.host;
  const current = task.value;
  if (host && current) void send(() => generation[action](host, current.id));
}
</script>

<template>
  <ModalDialog :title="THEME_MODAL.completeTitle(theme.name)" wide @close="emit('close')">
    <p>
      {{ theme.missing > 0 ? THEME_MODAL.completeLead(theme.missing) : THEME_MODAL.full }}
    </p>
    <template v-if="theme.missing > 0">
      <PromptSteps v-model="paste" :prompt="prompt" />
      <div class="acts tight">
        <button type="button" class="btn" :disabled="busy" @click="importQuestions">
          {{ THEME_MODAL.importQuestions }}
        </button>
      </div>
    </template>
    <p v-if="message" class="msg" :class="{ ok: done }" role="status">{{ message }}</p>
    <GeminiBlock
      :task="task"
      :theme-id="theme.id"
      :busy="busy"
      :can-start="theme.missing > 0"
      @generate="generate"
      @cancel="follow('cancel')"
      @retry="follow('retry')"
    />
    <div v-if="theme.ready" class="acts">
      <button type="button" class="btn ghost" @click="emit('play')">
        {{ theme.missing > 0 ? THEME_MODAL.playAnyway : THEME_MODAL.play }}
      </button>
    </div>
  </ModalDialog>
</template>
