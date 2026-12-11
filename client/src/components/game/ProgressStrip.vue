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
  --c: var(--line);
  height: 8px;
  border-radius: 2px;
  background: var(--c);
}

i.hid {
  background: var(--line);
}

i.done {
  opacity: 0.35;
}

i.cur {
  opacity: 1;
  background: var(--gold-metal);
  box-shadow:
    0 0 0 1px var(--gold),
    0 0 10px rgba(212, 175, 55, 0.55);
}

@media (max-width: 600px) {
  .strip {
    grid-template-columns: repeat(25, minmax(0, 1fr));
    gap: 2px;
  }
}
</style>
