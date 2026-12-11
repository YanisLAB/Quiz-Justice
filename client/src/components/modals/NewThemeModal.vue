<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import { isActive } from '../../../../shared/generation';
import { normalize } from '../../../../shared/grading/normalize';
import { newThemePrompt } from '../../../../shared/prompts';
import { api } from '../../api';
import { NEW_THEME } from '../../labels';
import { useGeneration } from '../../stores/generation';
import { useRoom } from '../../stores/room';
import { useThemes } from '../../stores/themes';
import { apiErrorText } from '../../utils/api-errors';
import ModalDialog from '../ui/ModalDialog.vue';
import GeminiBlock from './GeminiBlock.vue';
import PromptSteps from './PromptSteps.vue';

const emit = defineEmits<{ close: []; created: [id: string] }>();

const NAME_MAX = 40;
const DESCRIPTION_MAX = 300;
const PLACEHOLDER_NAME = '(à remplir)';

const room = useRoom();
const themes = useThemes();
const generation = useGeneration();
const name = ref('');
const description = ref('');
const paste = ref('');
const message = ref('');
const busy = ref(false);
const taskId = ref<string | null>(null);
const nameInput = ref<HTMLInputElement | null>(null);

const task = computed(() => generation.byId(taskId.value));
const generating = computed(() => task.value !== null && isActive(task.value));
const prompt = computed(() =>
  newThemePrompt(name.value.trim() || PLACEHOLDER_NAME, description.value.trim()),
);

// The theme is chosen once Gemini has written all its questions.
watch(
  () => task.value?.status,
  (status) => {
    const id = task.value?.themes[0]?.themeId;
    if (status === 'done' && id) emit('created', id);
  },
);

function checkName(): boolean {
  const value = name.value.trim();
  const taken = themes.list.some((theme) => normalize(theme.name) === normalize(value));
  message.value = value.length < 2 ? NEW_THEME.noName : taken ? NEW_THEME.duplicate : '';
  if (message.value) nameInput.value?.focus();
  return !message.value;
}

async function send(action: () => Promise<void>) {
  busy.value = true;
  try {
    await action();
  } catch (error) {
    message.value = apiErrorText(error);
  } finally {
    busy.value = false;
  }
}

const theme = () => ({ name: name.value.trim(), description: description.value.trim() });

function create() {
  const host = room.host;
  if (!host || busy.value || !checkName()) return;
  void send(async () => {
    const created = await api.createTheme(host, { ...theme(), text: paste.value });
    await themes.load();
    emit('created', created.theme.id);
  });
}

function generate() {
  const host = room.host;
  if (!host || busy.value || !checkName()) return;
  void send(async () => {
    taskId.value = (await generation.start(host, theme())).id;
  });
}

function follow(action: 'cancel' | 'retry') {
  const host = room.host;
  const current = taskId.value;
  if (host && current) void send(async () => void (await generation[action](host, current)));
}
</script>

<template>
  <ModalDialog :title="NEW_THEME.title" wide @close="emit('close')">
    <label class="lab" for="theme-name">{{ NEW_THEME.name }}</label>
    <div class="field">
      <input
        id="theme-name"
        ref="nameInput"
        v-model="name"
        :maxlength="NAME_MAX"
        autocomplete="off"
        :placeholder="NEW_THEME.namePlaceholder"
        :disabled="busy || generating"
        @input="message = ''"
      />
    </div>
    <label class="lab spaced" for="theme-description">{{ NEW_THEME.description }}</label>
    <textarea
      id="theme-description"
      v-model="description"
      rows="3"
      :maxlength="DESCRIPTION_MAX"
      :placeholder="NEW_THEME.descriptionPlaceholder"
      :disabled="busy || generating"
    />
    <p class="hint">{{ NEW_THEME.hint }}</p>
    <PromptSteps v-model="paste" :prompt="prompt" :can-copy="checkName" />
    <div class="acts tight">
      <button type="button" class="btn" :disabled="busy || generating" @click="create">
        {{ NEW_THEME.create }}
      </button>
    </div>
    <p v-if="message" class="msg" role="status">{{ message }}</p>
    <GeminiBlock
      :task="task"
      :busy="busy"
      :can-start="true"
      @generate="generate"
      @cancel="follow('cancel')"
      @retry="follow('retry')"
    />
  </ModalDialog>
</template>

<style scoped>
.spaced {
  margin-top: 14px;
}
</style>
