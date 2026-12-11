<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue';
import { categoryColor } from '../../../../shared/palette';
import type { ThemeReserve, ThemeSummary } from '../../../../shared/types';
import { api } from '../../api';
import { THEME_MODAL, THEMES } from '../../labels';
import { useRoom } from '../../stores/room';
import { useThemes } from '../../stores/themes';
import { apiErrorText } from '../../utils/api-errors';
import { dateFr } from '../../utils/dates';
import ConfirmButton from '../ui/ConfirmButton.vue';
import ModalDialog from '../ui/ModalDialog.vue';

export type ThemeModalMode = 'missing' | 'preparing' | 'manage';

const props = defineProps<{ theme: ThemeSummary; mode: ThemeModalMode }>();
const emit = defineEmits<{ close: []; play: []; complete: [] }>();

const room = useRoom();
const themes = useThemes();
const reserve = ref<ThemeReserve | null>(null);
const message = ref('');

const title = computed(() => {
  if (props.mode === 'missing') return THEME_MODAL.missingTitle(props.theme.missing);
  if (props.mode === 'preparing') return THEME_MODAL.preparingTitle(props.theme.name);
  return props.theme.name;
});
const played = computed(() =>
  props.theme.lastPlayedAt
    ? THEMES.lastPlayed(dateFr(props.theme.lastPlayedAt))
    : THEMES.neverPlayed,
);

async function loadReserve() {
  if (props.mode !== 'missing') reserve.value = await api.reserve(props.theme.id).catch(() => null);
}

onMounted(loadReserve);
// Questions arrive while Gemini writes them.
watch(() => props.theme.missing, loadReserve);

async function remove() {
  if (!room.host) return;
  try {
    await api.deleteTheme(room.host, props.theme.id);
    await themes.load();
    emit('close');
  } catch (error) {
    message.value = apiErrorText(error);
  }
}
</script>

<template>
  <ModalDialog :title="title" @close="emit('close')">
    <template v-if="mode === 'missing'">
      <p>{{ THEME_MODAL.missingLead(theme.name) }}</p>
      <div class="acts">
        <button type="button" class="btn" @click="emit('complete')">
          {{ THEME_MODAL.completeNow }}
        </button>
        <button type="button" class="btn ghost" @click="emit('play')">
          {{ THEME_MODAL.playAnyway }}
        </button>
      </div>
    </template>
    <template v-else>
      <p v-if="mode === 'preparing'">{{ THEME_MODAL.preparingLead(theme.missing) }}</p>
      <p v-else class="hint">{{ theme.description }}</p>
      <h3>{{ THEME_MODAL.reserve }}</h3>
      <ul v-if="reserve" class="reserve">
        <li v-for="(category, index) in reserve.categories" :key="category.name">
          <span><i :style="{ background: categoryColor(index) }" />{{ category.name }}</span>
          <span class="tnum" :class="{ low: category.missing > 0 }">
            {{ THEME_MODAL.category(category.fresh, category.total) }}
          </span>
        </li>
      </ul>
      <p v-else class="hint">{{ THEME_MODAL.loading }}</p>
      <p v-if="mode === 'manage'" class="hint">{{ played }}</p>
      <div class="acts">
        <button v-if="theme.missing > 0" type="button" class="btn" @click="emit('complete')">
          {{ mode === 'preparing' ? THEME_MODAL.completeNow : THEME_MODAL.complete }}
        </button>
        <ConfirmButton
          v-if="mode === 'manage' && !theme.base"
          :label="THEME_MODAL.delete"
          :confirm-label="THEME_MODAL.confirmDelete"
          @confirm="remove"
        />
      </div>
      <p class="msg" role="status">{{ message }}</p>
    </template>
  </ModalDialog>
</template>

<style scoped>
.reserve {
  list-style: none;
  margin: 0;
  padding: 0;
}

.reserve li {
  display: flex;
  flex-wrap: wrap;
  gap: 2px 12px;
  padding: 9px 0;
  border-top: 1px solid var(--line);
}

.reserve li span:first-child {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  font-weight: 600;
}

.reserve i {
  width: 11px;
  height: 11px;
  border-radius: 3px;
  flex: none;
}

.reserve li span:last-child {
  margin-left: auto;
  white-space: nowrap;
}

.low {
  color: var(--half);
  font-weight: 600;
}

/* On a phone, every count goes under its category, aligned with the name. */
@media (max-width: 520px) {
  .reserve li {
    flex-direction: column;
  }

  .reserve li span:last-child {
    margin-left: 19px;
  }
}
</style>
