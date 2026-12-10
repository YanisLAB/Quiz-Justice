<script setup lang="ts">
import { computed } from 'vue';
import { CATEGORY_COUNT, RESERVE_PER_CATEGORY } from '../../../../shared/constants';
import { HEADER } from '../../labels';
import { useRoom } from '../../stores/room';
import { previewCategories } from '../../utils/preview';
import CardTable from '../game/CardTable.vue';
import CategoryLegend from '../game/CategoryLegend.vue';

/** What the grid will look like: the cards themselves are drawn at the start. */
const THEME_CARDS = CATEGORY_COUNT * RESERVE_PER_CATEGORY;
const room = useRoom();

const mystery = computed(() => room.view?.choice === 'mystery');
const cards = computed(() => {
  const view = room.view;
  if (!view || (!view.theme && !mystery.value)) return [];
  if (mystery.value) {
    return Array.from({ length: THEME_CARDS }, () => ({ category: null, done: false }));
  }
  // A theme deals its whole reserve; a mix deals only the questions to play.
  const count = view.choice === 'mix' ? view.settings.questionCount : THEME_CARDS;
  const categories = previewCategories(count, view.theme?.categories.length ?? 1, view.code);
  const hidden = view.settings.hiddenColors;
  return categories.map((category) => ({ category: hidden ? null : category, done: false }));
});
</script>

<template>
  <div v-if="cards.length" class="preview">
    <CardTable :cards="cards" kind="mini" />
    <p v-if="mystery" class="hint2">{{ HEADER.mysteryHint }}</p>
    <CategoryLegend v-else-if="room.view?.theme" :categories="room.view.theme.categories" />
  </div>
</template>

<style scoped>
.preview {
  margin-bottom: clamp(20px, 4vw, 36px);
}
</style>
