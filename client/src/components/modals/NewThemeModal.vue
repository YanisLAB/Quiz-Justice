<script setup lang="ts">
import { computed, ref } from 'vue';
import { normalize } from '../../../../shared/grading/normalize';
import { newThemePrompt } from '../../../../shared/prompts';
import { cleanCategories, parseJsonObject } from '../../../../shared/validate';
import { CATEGORY_COUNT } from '../../../../shared/constants';
import { api } from '../../api';
import { NEW_THEME, PROMPT_STEPS } from '../../labels';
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
const name = ref('');
const description = ref('');
const paste = ref('');
const message = ref('');
const busy = ref(false);
const nameInput = ref<HTMLInputElement | null>(null);

const prompt = computed(() =>
  newThemePrompt(name.value.trim() || PLACEHOLDER_NAME, description.value.trim()),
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

function create() {
  const host = room.host;
  if (!host || busy.value || !checkName()) return;
  const answer = parseJsonObject(paste.value);
  if (!answer) {
    message.value = PROMPT_STEPS.noJson;
    return;
  }
  if (cleanCategories(answer.cats).length < CATEGORY_COUNT) {
    message.value = NEW_THEME.noCategories;
    return;
  }
  void send(async () => {
    const theme = { name: name.value.trim(), description: description.value.trim() };
    const created = await api.createTheme(host, { ...theme, text: paste.value });
    await themes.load();
    emit('created', created.theme.id);
  });
}

function generate() {
  const host = room.host;
  if (!host || busy.value || !checkName()) return;
  void send(async () => {
    await api.generate(host, { name: name.value.trim(), description: description.value.trim() });
  });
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
        :disabled="busy"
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
      :disabled="busy"
    />
    <p class="hint">{{ NEW_THEME.hint }}</p>
    <PromptSteps v-model="paste" :prompt="prompt" :can-copy="checkName" />
    <div class="acts tight">
      <button type="button" class="btn" :disabled="busy" @click="create">
        {{ NEW_THEME.create }}
      </button>
    </div>
    <GeminiBlock :busy="busy" @generate="generate" />
    <p class="msg" role="status">{{ message }}</p>
  </ModalDialog>
</template>

<style scoped>
.spaced {
  margin-top: 14px;
}
</style>
