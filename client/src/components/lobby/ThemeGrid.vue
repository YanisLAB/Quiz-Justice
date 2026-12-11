<script setup lang="ts">
import { computed, ref } from 'vue';
import { MIX_THEME_ID } from '../../../../shared/constants';
import { MIX_THEME_NAME } from '../../../../shared/labels';
import { categoryColor } from '../../../../shared/palette';
import { MYSTERY_CHOICE } from '../../../../shared/protocol';
import type { ThemeSummary } from '../../../../shared/types';
import { THEMES } from '../../labels';
import { useRoom } from '../../stores/room';
import { useThemes } from '../../stores/themes';
import CompleteModal from '../modals/CompleteModal.vue';
import NewThemeModal from '../modals/NewThemeModal.vue';
import ThemeModal, { type ThemeModalMode } from '../modals/ThemeModal.vue';
import ThemeCard from './ThemeCard.vue';

type Modal =
  | { kind: 'theme'; id: string; mode: ThemeModalMode }
  | { kind: 'complete'; id: string }
  | { kind: 'new' };

const MIX_DOTS_MAX = 12;
const room = useRoom();
const themes = useThemes();
const modal = ref<Modal | null>(null);

const playable = computed(() => themes.list.filter((theme) => theme.ready));
const modalTheme = computed(() => {
  const open = modal.value;
  return open && open.kind !== 'new'
    ? themes.list.find((theme) => theme.id === open.id)
    : undefined;
});
const choice = computed(() => room.view?.choice ?? null);
const isSelected = (theme: ThemeSummary) =>
  choice.value === 'theme' && room.view?.theme?.id === theme.id;

async function choose(id: string) {
  modal.value = null;
  await room.act('lobby:theme', { choice: id });
}

function pick(theme: ThemeSummary) {
  if (!theme.ready) modal.value = { kind: 'theme', id: theme.id, mode: 'preparing' };
  else if (theme.missing > 0) modal.value = { kind: 'theme', id: theme.id, mode: 'missing' };
  else void choose(theme.id);
}

/** A new theme is chosen if it can be played; otherwise it shows what it still misses. */
async function created(id: string) {
  await themes.load();
  const theme = themes.list.find((candidate) => candidate.id === id);
  if (theme) pick(theme);
}

const manage = (theme: ThemeSummary) =>
  (modal.value = { kind: 'theme', id: theme.id, mode: 'manage' });
const complete = (id: string) => (modal.value = { kind: 'complete', id });
</script>

<template>
  <div class="themes">
    <ThemeCard
      v-for="theme in themes.list"
      :key="theme.id"
      :theme="theme"
      :selected="isSelected(theme)"
      @pick="pick(theme)"
      @manage="manage(theme)"
    />
    <button
      type="button"
      class="tcard"
      :class="{ on: choice === 'mystery' }"
      :aria-pressed="choice === 'mystery'"
      @click="choose(MYSTERY_CHOICE)"
    >
      <b>{{ THEMES.mystery }}</b>
      <span class="desc">{{ THEMES.mysteryDesc(playable.length) }}</span>
      <span class="cats"><i class="q">?</i></span>
      <em v-if="choice === 'mystery'">{{ THEMES.mysteryOn }}</em>
    </button>
    <button
      type="button"
      class="tcard"
      :class="{ on: choice === 'mix' }"
      :aria-pressed="choice === 'mix'"
      @click="choose(MIX_THEME_ID)"
    >
      <b>{{ MIX_THEME_NAME }}</b>
      <span class="desc">{{ THEMES.mixDesc }}</span>
      <span class="cats" aria-hidden="true">
        <i
          v-for="index in Math.min(playable.length, MIX_DOTS_MAX)"
          :key="index"
          :style="{ background: categoryColor(index - 1) }"
        />
      </span>
    </button>
    <button v-if="room.host" type="button" class="tcard add" @click="modal = { kind: 'new' }">
      <b>{{ THEMES.add }}</b>
      <span class="desc">{{ THEMES.addDesc }}</span>
    </button>
  </div>

  <ThemeModal
    v-if="modal?.kind === 'theme' && modalTheme"
    :theme="modalTheme"
    :mode="modal.mode"
    @close="modal = null"
    @play="choose(modalTheme.id)"
    @complete="complete(modalTheme.id)"
  />
  <CompleteModal
    v-else-if="modal?.kind === 'complete' && modalTheme"
    :theme="modalTheme"
    @close="modal = null"
    @play="choose(modalTheme.id)"
  />
  <NewThemeModal v-else-if="modal?.kind === 'new'" @close="modal = null" @created="created" />
</template>

<style scoped>
.themes {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(14em, 1fr));
  gap: 10px;
}
</style>
