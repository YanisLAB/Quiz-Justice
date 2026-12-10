<script setup lang="ts">
import { ref } from 'vue';
import { api, ApiError } from '../../api';
import { LOBBY } from '../../labels';
import { useRoom } from '../../stores/room';
import { useThemes } from '../../stores/themes';
import { apiErrorText } from '../../utils/api-errors';

const IMPORT_MAX_BYTES = 10 * 1024 * 1024;

const room = useRoom();
const themes = useThemes();
const message = ref('');
const done = ref(false);
const busy = ref(false);
const fileInput = ref<HTMLInputElement | null>(null);

function show(text: string, ok = false) {
  message.value = text;
  done.value = ok;
}

async function exportData() {
  if (!room.host) return;
  show('');
  await api
    .exportData(room.host)
    .catch((error: unknown) => show(apiErrorText(error, LOBBY.transferFailed)));
}

async function importFile(event: Event) {
  const input = event.target as HTMLInputElement;
  const file = input.files?.[0];
  input.value = '';
  if (!file || !room.host) return;
  if (file.size > IMPORT_MAX_BYTES) return show(LOBBY.importTooBig);
  busy.value = true;
  show(LOBBY.importing, true);
  try {
    const report = await api.importData(room.host, await file.text());
    await themes.load();
    show(LOBBY.imported(report), true);
  } catch (error) {
    const invalid = error instanceof ApiError && error.status === 400;
    show(invalid ? LOBBY.importInvalid : apiErrorText(error, LOBBY.transferFailed));
  } finally {
    busy.value = false;
  }
}
</script>

<template>
  <h3>{{ LOBBY.data }}</h3>
  <template v-if="themes.config.hostCodeRequired">
    <p class="hint">{{ LOBBY.dataLead }}</p>
    <div class="acts tight">
      <button type="button" class="btn ghost small" :disabled="busy" @click="exportData">
        {{ LOBBY.export }}
      </button>
      <button type="button" class="btn ghost small" :disabled="busy" @click="fileInput?.click()">
        {{ LOBBY.import }}
      </button>
      <input
        ref="fileInput"
        type="file"
        accept=".json,application/json"
        hidden
        @change="importFile"
      />
    </div>
    <p class="msg" :class="{ ok: done }" role="status">{{ message }}</p>
  </template>
  <p v-else class="hint">{{ LOBBY.hostCodeUnset }}</p>
</template>
