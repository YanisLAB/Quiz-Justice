<script setup lang="ts">
import type { CardView } from '../../../../shared/protocol';
import { categoryColor } from '../../../../shared/palette';

defineProps<{ cards: CardView[]; current: number | null }>();
</script>

<template>
  <div class="strip" aria-hidden="true">
    <i
      v-for="(card, position) in cards"
      :key="position"
      :class="{ cur: position === current, done: card.done, hid: card.category === null }"
      :style="{ '--c': card.category === null ? undefined : categoryColor(card.category) }"
    />
  </div>
</template>

<style scoped>
.strip {
  display: grid;
  grid-template-columns: repeat(50, minmax(0, 1fr));
  gap: 3px;
}

i {
  --c: var(--muted);
  height: 8px;
  border-radius: 2px;
  background: color-mix(in srgb, var(--c) 22%, var(--surface));
}

i.hid {
  background: var(--line);
}

i.done {
  background: var(--c);
}

i.cur {
  background: var(--accent);
  box-shadow: 0 0 0 2px color-mix(in srgb, var(--gold) 70%, transparent);
}

@media (max-width: 600px) {
  .strip {
    grid-template-columns: repeat(25, minmax(0, 1fr));
    gap: 2px;
  }
}
</style>
